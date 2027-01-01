const axios = require('axios');
const cheerio = require('cheerio');

async function test() {
    const url = "https://moviesda33.com/idhayam-murali-2026-tamil-movie/";
    console.log("Fetching: " + url);
    try {
        const response = await axios.get(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.5',
                'Connection': 'keep-alive',
                'Upgrade-Insecure-Requests': '1'
            }
        });
        const $ = cheerio.load(response.data);
        console.log("Page Title:", $('title').text());
        console.log("Links:");
        $('a').each((i, el) => {
            console.log(" -", $(el).text(), "=>", $(el).attr('href'));
        });
    } catch (err) {
        console.error("Error:", err.message);
    }
}
test();
