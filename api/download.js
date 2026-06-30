const { Readable } = require('node:stream');

module.exports = async function handler(req, res) {
    // CORS Заголовки
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    const { slug } = req.query;
    if (!slug) {
        return res.status(400).json({ error: "Slug parameter is required" });
    }

    const gqlUrl = "https://gql.twitch.tv/gql";
    const clientID = "kimne78kx3ncx6brgo4mv6wki5h1ko";
    
    const body = [
        {
            "operationName": "VideoAccessToken_Clip",
            "variables": {
                "slug": slug,
                "platform": "web"
            },
            "extensions": {
                "persistedQuery": {
                    "version": 1,
                    "sha256Hash": "4f35f1ac933d76b1da008c806cd5546a7534dfaff83e033a422a81f24e5991b3"
                }
            }
        }
    ];

    try {
        const gqlRes = await fetch(gqlUrl, {
            method: 'POST',
            headers: {
                'Client-ID': clientID,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(body)
        });
        
        if (!gqlRes.ok) {
            return res.status(500).json({ error: "Failed to query Twitch GraphQL" });
        }
        
        const data = await gqlRes.json();
        
        if (!data || !data[0] || !data[0].data || !data[0].data.clip) {
            return res.status(404).json({ error: "Clip not found or GQL error", details: data });
        }
        
        const clipData = data[0].data.clip;
        const sig = clipData.playbackAccessToken.signature;
        const token = clipData.playbackAccessToken.value;
        const sourceUrl = clipData.videoQualities[0].sourceURL;
        
        const finalUrl = `${sourceUrl}?sig=${sig}&token=${encodeURIComponent(token)}`;
        
        const videoRes = await fetch(finalUrl);
        if (!videoRes.ok) {
            return res.status(videoRes.status).json({ error: "Failed to fetch video from Twitch CDN" });
        }
        
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', `attachment; filename="${slug}.mp4"`);
        
        if (videoRes.body) {
            Readable.fromWeb(videoRes.body).pipe(res);
        } else {
            res.status(500).json({ error: "Video stream body is empty" });
        }
    } catch (error) {
        return res.status(500).json({ error: "Internal server error", details: error.message });
    }
};
