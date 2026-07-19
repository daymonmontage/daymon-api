module.exports = async function handler(req, res) {
    // CORS Headers
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const channelName = 'daymonstream';
        const url = `https://t.me/s/${channelName}`;
        
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            }
        });

        if (!response.ok) {
            return res.status(500).json({ error: "Failed to fetch Telegram web preview" });
        }

        const html = await response.text();

        // Parse messages
        const messageBlocks = html.split('class="tgme_widget_message_wrap');
        const posts = [];

        for (let i = 1; i < messageBlocks.length; i++) {
            const block = messageBlocks[i];
            
            // Extract post ID
            const postMatch = block.match(/data-post="[^"]+\/(\d+)"/);
            if (!postMatch) continue;
            const postId = postMatch[1];

            // Extract link
            const link = `https://t.me/${channelName}/${postId}`;

            // Extract date
            const dateMatch = block.match(/class="tgme_widget_message_date"[^>]*href="[^"]+"[^>]*><time\s+datetime="([^"]+)"/);
            const date = dateMatch ? dateMatch[1] : new Date().toISOString();

            // Extract text
            let text = "";
            const textStart = block.indexOf('class="tgme_widget_message_text');
            if (textStart !== -1) {
                const contentStart = block.indexOf('>', textStart) + 1;
                let divCount = 1;
                let textEnd = contentStart;
                while (divCount > 0 && textEnd < block.length) {
                    const nextOpen = block.indexOf('<div', textEnd);
                    const nextClose = block.indexOf('</div>', textEnd);
                    if (nextClose === -1) break;
                    if (nextOpen !== -1 && nextOpen < nextClose) {
                        divCount++;
                        textEnd = nextOpen + 4;
                    } else {
                        divCount--;
                        textEnd = nextClose + 6;
                    }
                }
                const rawTextHtml = block.substring(contentStart, textEnd - 6);
                text = rawTextHtml
                    .replace(/<br\s*\/?>/gi, '\n')
                    .replace(/<\/?[^>]+(>|$)/g, "")
                    .trim();
            }

            // Extract image (specific photo wrap)
            const photoMatch = block.match(/class="[^"]*tgme_widget_message_photo[^"]*"[^>]*style="[^"]*background-image:\s*url\('([^']+)'\)/);
            const imageUrl = photoMatch ? photoMatch[1] : null;

            // Filter out automated category changes and completely empty posts
            if (text.includes("СМЕНА КАТЕГОРИИ") || text.includes("Смена категории")) {
                continue;
            }
            if (!text && !imageUrl) {
                continue;
            }

            posts.push({
                id: postId,
                link: link,
                date: date,
                text: text,
                image: imageUrl
            });
        }

        // Return latest 3 posts (chronologically sorted, so reverse to show newest first)
        const latestPosts = posts.reverse().slice(0, 3);

        return res.status(200).json({ posts: latestPosts });
    } catch (error) {
        return res.status(500).json({ error: "Internal server error", details: error.message });
    }
};
