const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');
const path = require('path');

// Prevent node server from crashing on unhandled errors
process.on('uncaughtException', (err) => {
    console.error('[CRITICAL] Uncaught Exception:', err.message);
});
process.on('unhandledRejection', (reason, promise) => {
    console.error('[CRITICAL] Unhandled Rejection:', reason);
});

const app = express();
const PORT = process.env.PORT || 3000;

// Enable CORS just in case
app.use(cors());

// Serve the frontend static files (HTML, CSS, JS) directly from this server
app.use(express.static(path.join(__dirname)));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Active Moviesda mirror configuration with automatic fallback & request timeouts (prevents Render 502/504 hangs)
const MOVIESDA_MIRRORS = [
    process.env.MOVIESDA_BASE_URL,
    'https://moviesda39.com',
    'https://moviesda38.com',
    'https://moviesda34.com',
    'https://moviesda33.com'
].filter((url, idx, arr) => url && arr.indexOf(url) === idx).map(u => u.replace(/\/+$/, ''));

let activeMoviesdaBase = MOVIESDA_MIRRORS[0];

const DEFAULT_SCRAPE_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.5'
};

function isMoviesdaUrl(urlStr) {
    try {
        const parsed = new URL(urlStr);
        return /(^|\.)moviesda\d*\.[a-z.]+$/i.test(parsed.hostname);
    } catch {
        return false;
    }
}

async function fetchMoviesda(targetUrl, extraHeaders = {}) {
    const headers = { ...DEFAULT_SCRAPE_HEADERS, ...extraHeaders };

    // Non-Moviesda external URLs (e.g. download.moviespage.xyz, onestream)
    if (targetUrl.startsWith('http') && !isMoviesdaUrl(targetUrl)) {
        const response = await axios.get(targetUrl, {
            headers: { Referer: `${activeMoviesdaBase}/`, ...headers },
            timeout: 10000
        });
        return { response, baseUrl: activeMoviesdaBase };
    }

    // Extract path + query so we can try across mirrors
    let pathAndQuery = targetUrl;
    if (targetUrl.startsWith('http')) {
        const parsed = new URL(targetUrl);
        pathAndQuery = parsed.pathname + parsed.search;
    } else if (!pathAndQuery.startsWith('/')) {
        pathAndQuery = '/' + pathAndQuery;
    }

    const candidates = [activeMoviesdaBase, ...MOVIESDA_MIRRORS.filter(m => m !== activeMoviesdaBase)];
    let lastError = null;

    for (const base of candidates) {
        const fullUrl = `${base}${pathAndQuery}`;
        try {
            const response = await axios.get(fullUrl, { headers, timeout: 8000 });
            activeMoviesdaBase = base;
            return { response, baseUrl: base };
        } catch (err) {
            lastError = err;
            const status = err.response?.status;
            // Don't retry other mirrors on a genuine 404 from a live mirror
            if (status === 404) throw err;
            console.warn(`[Mirror Fallback] ${fullUrl} failed (${status || err.code || err.message})`);
        }
    }

    throw lastError || new Error('All Moviesda mirrors failed');
}

// API endpoint to fetch and parse Moviesda pages
app.get(['/api/extract', '/extract'], async (req, res) => {
    const targetUrl = req.query.url;

    if (!targetUrl) {
        return res.status(400).json({ error: 'Please provide a url parameter.' });
    }

    try {
        console.log(`[Proxy] Fetching: ${targetUrl}`);
        
        const { response } = await fetchMoviesda(targetUrl);

        // The URL they provide might ALREADY have the ID in it (e.g. /movie/leo-100534)
        // Let's first check if the targetUrl itself has it
        const urlIdMatch = targetUrl.match(/(\d{6,8})/);
        if (urlIdMatch) {
            return res.json({ 
                success: true, 
                source: 'url',
                pageId: urlIdMatch[1], 
                finalLink: `https://play.onestream.today/stream/page/${urlIdMatch[1]}` 
            });
        }

        // If not in the URL, let's parse the HTML using Cheerio
        const $ = cheerio.load(response.data);
        
        // Find any OneStream links on the page
        let extractedId = null;
        
        // Look through all anchor tags
        $('a').each((i, el) => {
            const href = $(el).attr('href');
            if (href && href.includes('onestream.today/stream/page/')) {
                // We found a OneStream link! Extract the ID.
                const match = href.match(/\/page\/(\d+)/);
                if (match && match[1]) {
                    extractedId = match[1];
                    return false; // Break the loop
                }
            }
        });

        if (extractedId) {
            return res.json({ 
                success: true, 
                source: 'html',
                pageId: extractedId, 
                finalLink: `https://play.onestream.today/stream/page/${extractedId}` 
            });
        } else {
            return res.status(404).json({ 
                success: false, 
                error: 'Could not find a valid OneStream Page ID on the provided page.' 
            });
        }

    } catch (error) {
        console.error(`[Proxy Error]`, error.message);
        return res.status(500).json({ 
            success: false, 
            error: 'Failed to fetch the target URL. The site might be blocking the request or it might be down.',
            details: error.message
        });
    }
});

// --- Proxy Player Endpoint (Strips Ads & UI, with direct MP4 fallback if OneStream is down) ---
app.get(['/api/proxy-player', '/proxy-player'], async (req, res) => {
    const { url, fallback } = req.query;
    if (!url && !fallback) return res.status(400).send('No URL provided');

    const renderFallbackVideo = (videoUrl) => {
        const safeUrl = String(videoUrl).replace(/"/g, '&quot;');
        return res.send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; overflow: hidden; }
    video { width: 100vw; height: 100vh; object-fit: contain; background: #000; }
  </style>
</head>
<body>
  <video controls autoplay playsinline preload="metadata" src="${safeUrl}"></video>
</body>
</html>`);
    };

    try {
        if (!url && fallback) {
            return renderFallbackVideo(fallback);
        }

        const playerTimeout = fallback ? 4500 : 8000;
        let response;
        let $;
        for (let attempt = 0; attempt < 3; attempt++) {
            response = await axios.get(url, {
                headers: {
                    ...DEFAULT_SCRAPE_HEADERS,
                    'Referer': `${activeMoviesdaBase}/`
                },
                timeout: playerTimeout
            });
            $ = cheerio.load(response.data);
            const videoSrc = $('video source').attr('src') || '';
            if (!/download\.fastbytes\.xyz/i.test(videoSrc)) {
                break;
            }
            console.log(`[Proxy Player] Got blocked fastbytes.xyz host, retrying (${attempt + 1}/3)...`);
            await new Promise(r => setTimeout(r, 200));
        }

        // Remove Ad Scripts completely
        $('#aclib').remove();
        $('script').filter((i, el) => {
            return $(el).html() && $(el).html().includes('aclib.runPop');
        }).remove();

        const upstreamCookies = (response.headers['set-cookie'] || [])
            .map(c => c.split(';')[0])
            .join('; ');

        // Proxy blocked video sources (e.g. fastbytes.xyz) through this server with Range support
        $('video source').each((i, el) => {
            const src = $(el).attr('src');
            if (src && /fastbytes\.xyz|onestream\.today/i.test(src)) {
                const ckParam = upstreamCookies ? `&ck=${encodeURIComponent(upstreamCookies)}` : '';
                $(el).attr('src', `/api/proxy-stream?url=${encodeURIComponent(src)}${ckParam}`);
            }
        });

        // Inject Custom CSS to hide their UI and make video true fullscreen inside iframe
        $('head').append(`
            <style>
                body { margin: 0; padding: 0; background: #000; overflow: hidden; }
                .wrapper { display: block !important; max-width: none !important; padding: 0 !important; margin: 0 !important; width: 100vw !important; height: 100vh !important; }
                h1, h2, .controls, .buffer-note, .theme-label { display: none !important; }
                .player-container { margin: 0 !important; padding: 0 !important; width: 100vw !important; height: 100vh !important; border-radius: 0 !important; border: none !important; position: static !important; max-width: none !important; }
                video { aspect-ratio: auto !important; position: static !important; width: 100vw !important; height: 100vh !important; object-fit: contain !important; border-radius: 0 !important; }
            </style>
        `);

        res.send($.html());

    } catch (error) {
        console.error(`[Proxy Player Error]`, error.message);
        if (fallback && /\.mp4(\?|$)/i.test(fallback)) {
            console.log(`[Proxy Player] Falling back to direct MP4 stream: ${fallback}`);
            return renderFallbackVideo(fallback);
        }
        res.status(502).send(`<!DOCTYPE html>
<html><body style="margin:0;background:#0a0a0f;color:#e5e7eb;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;padding:24px;">
  <div>
    <h3 style="margin:0 0 8px;color:#f87171;">Stream Server Unreachable</h3>
    <p style="margin:0;color:#9ca3af;font-size:14px;">The upstream host (OneStream / Fastbytes) for this movie is currently down or blocked on this network.</p>
  </div>
</body></html>`);
    }
});

// --- Video Stream Range Proxy (Allows browser to play fastbytes.xyz through Render/server) ---
app.get(['/api/proxy-stream', '/proxy-stream'], async (req, res) => {
    const { url, ck } = req.query;
    if (!url || !/^https?:\/\//i.test(url)) {
        return res.status(400).send('Invalid stream URL');
    }

    const fetchStream = (withReferer) => {
        const headers = {
            'User-Agent': DEFAULT_SCRAPE_HEADERS['User-Agent']
        };
        if (withReferer) headers['Referer'] = 'https://play.onestream.today/';
        if (ck) headers['Cookie'] = ck;
        if (req.headers.range) headers['Range'] = req.headers.range;

        return axios.get(url, {
            headers,
            responseType: 'stream',
            timeout: 20000,
            maxRedirects: 5,
            validateStatus: (status) => status >= 200 && status < 400
        });
    };

    try {
        let upstream;
        try {
            // Original <video> uses referrerpolicy="no-referrer", so try without Referer first
            upstream = await fetchStream(false);
        } catch (firstErr) {
            const st = firstErr.response?.status;
            if (st === 401 || st === 403) {
                upstream = await fetchStream(true);
            } else {
                throw firstErr;
            }
        }

        res.status(upstream.status);
        ['content-type', 'content-length', 'content-range', 'accept-ranges'].forEach((h) => {
            if (upstream.headers[h]) {
                res.setHeader(h, upstream.headers[h]);
            }
        });

        upstream.data.pipe(res);
        req.on('close', () => {
            if (upstream.data && typeof upstream.data.destroy === 'function') {
                upstream.data.destroy();
            }
        });
    } catch (error) {
        const detail = error.response
            ? `HTTP ${error.response.status}`
            : (error.code || error.message);
        console.error('[Proxy Stream Error]', detail);
        if (!res.headersSent) {
            res.status(502).send(`Failed to proxy video stream (${detail})`);
        }
    }
});

function resolveDirectMp4FromDownloadLink(href) {
    if (!href) return href;
    if (/\.mp4(\?|$)/i.test(href)) return href;
    try {
        const parsed = new URL(href);
        const dl = parsed.searchParams.get('dl');
        if (!dl) return href;
        const decoded = Buffer.from(dl, 'base64').toString('utf8');
        const params = new URLSearchParams(decoded);
        const server = params.get('server');
        const filePath = params.get('path');
        if (server && server.includes('.') && filePath && /\.mp4$/i.test(filePath)) {
            const cleanPath = filePath.replace(/^\/+/, '');
            return `https://${server}/${encodeURI(cleanPath)}`;
        }
    } catch {
        // Keep original href if decoding fails
    }
    return href;
}

// Helper function to recursively find the Onestream link by following directories
// If depth=0, it expects a category page. 
// If depth=1, it expects a specific movie page (like /jailer-2023-tamil-movie/).
async function deepScrape(currentUrl, targetMovieName, depth = 0) {
    if (depth > 8) return null; // Prevent infinite loops
    console.log(`[DeepScrape] Depth ${depth}: Fetching ${currentUrl}`);

    try {
        const { response, baseUrl } = await fetchMoviesda(currentUrl, {
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1'
        });
        
        const $ = cheerio.load(response.data);
        
        // 1. Check if the current page HAS the final stream or download link directly
        let streamLink = null;
        let downloadLink = null;
        
        // Find Onestream and direct download links
        $('a').each((i, el) => {
            const href = $(el).attr('href');
            if (href) {
                if (href.includes('onestream.today/stream/page/')) {
                    streamLink = href;
                } else if (
                    href.includes('download.php?dl=') ||
                    href.includes('open.php?dl=') ||
                    /\.mp4(\?|$)/i.test(href)
                ) {
                    // Only grab the first download link, and resolve direct hotshare MP4 if encoded in dl=
                    if (!downloadLink) downloadLink = resolveDirectMp4FromDownloadLink(href);
                }
            }
        });

        if (streamLink || downloadLink) {
            console.log(`[DeepScrape] FOUND FINAL STREAM: ${streamLink}`);
            console.log(`[DeepScrape] FOUND FINAL DOWNLOAD: ${downloadLink}`);
            return { streamLink, downloadLink }; // Return object with both
        }

        // 2. We are on an intermediate page. We need to find the NEXT link to click.
        let nextUrl = null;
        let redirectLinks = [];
        
        // Use the first word of the search term for robust matching if searching by name
        let searchWord = targetMovieName ? targetMovieName.split(' ')[0].toLowerCase() : null;
        
        $('a').each((i, el) => {
            const href = $(el).attr('href');
            const text = $(el).text().toLowerCase();
            
            if (href) {
                // Handle relative links on Moviesda
                if (href.startsWith('/')) {
                    if (depth === 0 && searchWord) {
                        if (text.includes(searchWord)) {
                            nextUrl = `${baseUrl}${href}`;
                            return false; 
                        }
                    } 
                    else {
                        // Depth >= 1: Match qualities or the movie name itself
                        if (text.includes('original') || text.includes('1080p') || text.includes('720p') || 
                            text.includes('single part') || text.includes('server') || text.includes('predvd') || 
                            text.includes('hq') || text.includes('cam') || (searchWord && text.includes(searchWord))) {
                            
                            // Avoid pagination or home links
                            if (!text.includes('page ') && href.length > 5) {
                                redirectLinks.push(`${baseUrl}${href}`);
                            }
                        }
                    }
                } 
                // Handle cross-domain download/view links (which lead to the actual Onestream page)
                else if (
                    href.includes('download.moviespage.xyz') ||
                    href.includes('movies.downloadpage.xyz') ||
                    href.includes('kollyview.xyz') ||
                    href.includes('kollydown.xyz') ||
                    ($(el).closest('div.dlink').length > 0 && href.startsWith('http') && !href.includes('onestream.today'))
                ) {
                    if (href !== currentUrl) {
                        redirectLinks.push(href);
                    }
                }
            }
        });

        // PAGINATION SUPPORT: If we are on a category page (depth 0) and didn't find the movie, check for a "Next" page!
        if (!nextUrl && depth === 0 && searchWord) {
            let nextPageHref = null;
            $('ul.pagination li a.next').each((i, el) => {
                nextPageHref = $(el).attr('href');
            });
            
            if (nextPageHref) {
                console.log(`[DeepScrape] Movie not on this page. Paginating to: ${nextPageHref}`);
                await new Promise(r => setTimeout(r, 300)); // Anti-bot delay
                return await deepScrape(`${baseUrl}${nextPageHref}`, targetMovieName, 0); // Keep depth 0
            }
        }

        if (!nextUrl && redirectLinks.length > 0) {
            // Prioritize Single Part and 1080p
            const bestLink = redirectLinks.find(l => l.includes('single-part') || l.includes('1080p')) || redirectLinks[0];
            nextUrl = bestLink;
        }

        if (nextUrl) {
            // Wait a tiny bit to avoid being blocked
            await new Promise(r => setTimeout(r, 500));
            const childResult = await deepScrape(nextUrl, targetMovieName, depth + 1);
            if (childResult) return childResult;
        }

        // 3. Fallback: If we couldn't find a Onestream link after following redirects,
        // see if the CURRENT page has a download link we can return instead.
        let fallbackDownload = null;
        $('div.dlink a').each((i, el) => {
            const href = $(el).attr('href');
            if (href && href.includes('download')) {
                // Ensure we don't fallback to the exact same url if we just visited it
                fallbackDownload = href;
                return false;
            }
        });
        
        if (fallbackDownload) {
             console.log(`[DeepScrape] Falling back to download link: ${fallbackDownload}`);
             return { streamLink: null, downloadLink: fallbackDownload };
        }

        return null; // Dead end

    } catch (error) {
        console.error(`[DeepScrape] Error fetching ${currentUrl}`, error.message);
        return null;
    }
}

// --- TMDB Scraper Endpoint ---
app.get(['/api/tmdb-search', '/tmdb-search'], async (req, res) => {
    const { query } = req.query;
    if (!query) return res.status(400).json({ success: false, error: 'No query provided' });

    console.log(`[TMDB Scrape] Searching for: ${query}`);
    try {
        const response = await axios.get(`https://www.themoviedb.org/search?query=${encodeURIComponent(query)}`, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            }
        });
        
        const $ = cheerio.load(response.data);
        let tmdbId = null;
        
        // Find the first movie link in search results
        $('a[data-media-type="movie"]').each((i, el) => {
            const href = $(el).attr('href');
            if (href && href.startsWith('/movie/')) {
                const match = href.match(/\/movie\/(\d+)/);
                if (match && match[1]) {
                    tmdbId = match[1];
                    return false; // Break loop
                }
            }
        });

        if (tmdbId) {
            console.log(`[TMDB Scrape] Found ID: ${tmdbId}`);
            res.json({ success: true, id: tmdbId });
        } else {
            console.log(`[TMDB Scrape] No ID found`);
            res.json({ success: false, error: 'Not found' });
        }
    } catch (error) {
        console.error('[TMDB Scrape] Error:', error.message);
        res.status(500).json({ success: false, error: 'Scrape failed' });
    }
});

// API endpoint for deep auto-scraping
app.get(['/api/autoscrape', '/autoscrape'], async (req, res) => {
    const { categoryUrl, movieName } = req.query;

    if (!categoryUrl || !movieName) {
        return res.status(400).json({ error: 'Please provide categoryUrl and movieName.' });
    }

    try {
        console.log(`\n[Proxy] Starting AutoScrape for: ${movieName} in ${categoryUrl}`);
        
        // If categoryUrl is ALREADY a specific movie page, we can pass it directly with depth 1
        let startDepth = 0;
        if (categoryUrl.includes('-movie/') || categoryUrl.includes('-hd/')) {
            startDepth = 1; 
        }

        const scrapeResult = await deepScrape(categoryUrl, movieName, startDepth);

        if (scrapeResult) {
            let finalUrl = typeof scrapeResult === 'string' ? scrapeResult : scrapeResult.streamLink;
            let downloadLink = typeof scrapeResult === 'string' ? null : scrapeResult.downloadLink;
            
            // If we ONLY found a download link and no stream link, finalUrl could be null.
            // We should still return it so the user can at least download.
            
            let pageId = null;
            if (finalUrl && finalUrl.includes('onestream')) {
                const match = finalUrl.match(/\/page\/(\d+)/);
                if (match) pageId = match[1];
            }

            return res.json({ 
                success: true, 
                source: 'autoscrape',
                pageId: pageId, 
                finalLink: finalUrl,
                downloadLink: downloadLink
            });
        } else {
            return res.status(404).json({ 
                success: false, 
                error: 'Could not automatically navigate to the Onestream link for this movie. The site structure may have changed.' 
            });
        }

    } catch (error) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

// NEW API endpoint: List all movies in a directory
app.get(['/api/list-movies', '/list-movies'], async (req, res) => {
    const { dirUrl } = req.query;

    if (!dirUrl) {
        return res.status(400).json({ error: 'Please provide dirUrl.' });
    }

    try {
        console.log(`\n[Proxy] Listing movies from: ${dirUrl}`);
        
        const { response, baseUrl } = await fetchMoviesda(dirUrl);
        
        const $ = cheerio.load(response.data);
        const movies = [];
        
        // Moviesda lists movies inside <div class="f"> <a href="...">...</a> </div>
        $('div.f a').each((i, el) => {
            const href = $(el).attr('href');
            const text = $(el).text().trim();
            
            // Avoid pagination links or random non-movie links
            if (href && href.startsWith('/') && text && !text.includes('Moviesda') && !text.includes('Page')) {
                movies.push({
                    title: text,
                    url: `${baseUrl}${href}`
                });
            }
        });
        
        // Also get pagination links so frontend knows if there are more pages
        let nextUrl = null;
        $('ul.pagination li a.next').each((i, el) => {
            nextUrl = `${baseUrl}${$(el).attr('href')}`;
        });

        return res.json({ 
            success: true, 
            movies: movies,
            nextUrl: nextUrl
        });

    } catch (error) {
        console.error(`[ListMovies Error]`, error.message);
        return res.status(500).json({ success: false, error: error.message });
    }
});

// NEW API endpoint: Universal Search via A-Z Index
app.get(['/api/search', '/search'], async (req, res) => {
    const { q } = req.query;
    if (!q) return res.status(400).json({ error: 'Search query required.' });

    const query = q.toLowerCase().trim();
    let letter = query.charAt(0);
    if (/[0-9]/.test(letter)) {
        letter = '0-9';
    } else if (!/[a-z]/.test(letter)) {
        return res.json({ success: true, movies: [] });
    }

    try {
        console.log(`\n[Proxy Search] Searching entire A-Z index for: "${query}" (Letter: ${letter})`);
        const searchPath = `/tamil-movies/${letter}/`;

        const { response: firstPageResp, baseUrl } = await fetchMoviesda(searchPath, {
            'Connection': 'keep-alive',
            'Upgrade-Insecure-Requests': '1'
        });
        const $1 = cheerio.load(firstPageResp.data);
        
        let totalPages = 1;
        const totalPagesText = $1('#totalPages').text();
        if (totalPagesText) {
            totalPages = parseInt(totalPagesText, 10);
        }
        
        let allMovies = [];
        
        const extractMovies = ($) => {
            $('div.f a').each((i, el) => {
                const href = $(el).attr('href');
                const text = $(el).text().trim();
                if (href && href.startsWith('/') && text.toLowerCase().includes(query)) {
                    if (!text.toLowerCase().includes('page ')) {
                        allMovies.push({
                            title: text,
                            url: `${baseUrl}${href}`
                        });
                    }
                }
            });
        };
        
        extractMovies($1);
        
        // Fetch sequentially to completely avoid Cloudflare ECONNRESET
        console.log(`[Proxy Search] ${totalPages} pages found for letter ${letter}. Processing sequentially...`);
        for (let p = 2; p <= totalPages; p++) {
            try {
                // Short delay to avoid rate limiting
                await new Promise(r => setTimeout(r, 400));
                
                const { response: resp } = await fetchMoviesda(`${baseUrl}${searchPath}?page=${p}`, {
                    'Connection': 'keep-alive',
                    'Upgrade-Insecure-Requests': '1'
                });
                if (resp && resp.data) {
                    extractMovies(cheerio.load(resp.data));
                }
            } catch (err) {
                console.error(`[Proxy Search] Failed to fetch page ${p}: ${err.message}`);
            }
        }
        
        console.log(`[Proxy Search] Found ${allMovies.length} results for "${query}"`);
        
        // Remove duplicates just in case
        const uniqueMovies = Array.from(new Set(allMovies.map(m => m.url)))
            .map(url => allMovies.find(m => m.url === url));
            
        return res.json({ 
            success: true, 
            movies: uniqueMovies 
        });

    } catch (error) {
        console.error(`[Search Error]`, error.message);
        return res.status(500).json({ success: false, error: error.message });
    }
});

// --- AethoFlix Direct (Ad-Free) Page & TMDB Endpoints ---
const TMDB_API_KEY = process.env.TMDB_API_KEY || 'fca1c3fa675f74cf4aa8d24b72dd4807';

app.get(['/aetho', '/aetho/'], (req, res) => {
    res.sendFile(path.join(__dirname, 'aetho.html'));
});

app.get('/api/aetho/genres', async (req, res) => {
    const type = req.query.type === 'tv' ? 'tv' : 'movie';
    try {
        const resp = await axios.get(
            `https://api.themoviedb.org/3/genre/${type}/list?api_key=${TMDB_API_KEY}`,
            { timeout: 8000 }
        );
        res.json({ success: true, genres: resp.data.genres || [] });
    } catch (err) {
        console.error('[Aetho Genres Error]', err.message);
        res.status(502).json({ success: false, error: err.message });
    }
});

app.get('/api/aetho/discover', async (req, res) => {
    const category = req.query.category || 'trending';
    const genre = req.query.genre || '';
    const page = Number(req.query.page) || 1;

    let url;
    let forcedType = null;
    if (genre && (category === 'movies' || category === 'top_rated' || category === 'trending')) {
        forcedType = 'movie';
        url = `https://api.themoviedb.org/3/discover/movie?api_key=${TMDB_API_KEY}&with_genres=${encodeURIComponent(genre)}&sort_by=popularity.desc&page=${page}`;
    } else if (genre && (category === 'tv' || category === 'kdrama' || category === 'anime')) {
        forcedType = 'tv';
        const extra = category === 'kdrama' ? '&with_original_language=ko' : category === 'anime' ? '&with_original_language=ja' : '';
        url = `https://api.themoviedb.org/3/discover/tv?api_key=${TMDB_API_KEY}&with_genres=${encodeURIComponent(genre)}${extra}&sort_by=popularity.desc&page=${page}`;
    } else {
        const endpoints = {
            trending: `https://api.themoviedb.org/3/trending/all/day?api_key=${TMDB_API_KEY}&page=${page}`,
            movies: `https://api.themoviedb.org/3/movie/popular?api_key=${TMDB_API_KEY}&page=${page}`,
            tv: `https://api.themoviedb.org/3/tv/popular?api_key=${TMDB_API_KEY}&page=${page}`,
            kdrama: `https://api.themoviedb.org/3/discover/tv?api_key=${TMDB_API_KEY}&with_original_language=ko&sort_by=popularity.desc&page=${page}`,
            anime: `https://api.themoviedb.org/3/discover/tv?api_key=${TMDB_API_KEY}&with_genres=16&with_original_language=ja&sort_by=popularity.desc&page=${page}`,
            top_rated: `https://api.themoviedb.org/3/movie/top_rated?api_key=${TMDB_API_KEY}&page=${page}`
        };
        url = endpoints[category] || endpoints.trending;
    }

    try {
        const resp = await axios.get(url, { timeout: 8000 });
        const results = (resp.data.results || [])
            .filter(item => item.media_type !== 'person')
            .map(item => ({
                id: item.id,
                mediaType: item.media_type || (category === 'tv' || category === 'anime' ? 'tv' : 'movie'),
                mediaType: forcedType || item.media_type || (category === 'tv' || category === 'kdrama' || category === 'anime' ? 'tv' : 'movie'),
                title: item.title || item.name,
                year: (item.release_date || item.first_air_date || '').slice(0, 4),
                rating: item.vote_average ? item.vote_average.toFixed(1) : 'NR',
                poster: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : null,
                overview: item.overview || ''
            }));
        res.json({ success: true, results, page: resp.data.page, totalPages: resp.data.total_pages });
    } catch (err) {
        console.error('[Aetho Discover Error]', err.message);
        res.status(502).json({ success: false, error: err.message });
    }
});

app.get('/api/aetho/search', async (req, res) => {
    const q = (req.query.q || '').trim();
    if (!q) return res.status(400).json({ success: false, error: 'Query required' });
    try {
        const resp = await axios.get(
            `https://api.themoviedb.org/3/search/multi?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(q)}&include_adult=false`,
            { timeout: 8000 }
        );
        const results = (resp.data.results || [])
            .filter(item => item.media_type === 'movie' || item.media_type === 'tv')
            .map(item => ({
                id: item.id,
                mediaType: item.media_type,
                title: item.title || item.name,
                year: (item.release_date || item.first_air_date || '').slice(0, 4),
                rating: item.vote_average ? item.vote_average.toFixed(1) : 'NR',
                poster: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : null,
                overview: item.overview || ''
            }));
        res.json({ success: true, results });
    } catch (err) {
        console.error('[Aetho Search Error]', err.message);
        res.status(502).json({ success: false, error: err.message });
    }
});

app.get('/api/aetho/details', async (req, res) => {
    const { type, id } = req.query;
    if (!id || (type !== 'movie' && type !== 'tv')) {
        return res.status(400).json({ success: false, error: 'Valid type (movie|tv) and id required' });
    }
    try {
        const resp = await axios.get(
            `https://api.themoviedb.org/3/${type}/${id}?api_key=${TMDB_API_KEY}`,
            { timeout: 8000 }
        );
        const d = resp.data;
        res.json({
            success: true,
            id: d.id,
            mediaType: type,
            title: d.title || d.name,
            year: (d.release_date || d.first_air_date || '').slice(0, 4),
            rating: d.vote_average ? d.vote_average.toFixed(1) : 'NR',
            overview: d.overview || '',
            poster: d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : null,
            seasons: type === 'tv'
                ? (d.seasons || []).filter(s => s.season_number > 0).map(s => ({
                    season: s.season_number,
                    name: s.name,
                    episodes: s.episode_count
                }))
                : []
        });
    } catch (err) {
        console.error('[Aetho Details Error]', err.message);
        res.status(502).json({ success: false, error: err.message });
    }
});

app.get('/api/aetho/embed-proxy', async (req, res) => {
    const { url } = req.query;
    if (!url || !/^https?:\/\//i.test(url)) {
        return res.status(400).send('Invalid embed URL');
    }

    try {
        const parsed = new URL(url);
        const origin = parsed.origin;
        const resp = await axios.get(url, {
            headers: {
                ...DEFAULT_SCRAPE_HEADERS,
                'Referer': 'https://aethoflix.site/'
            },
            timeout: 12000
        });

        const $ = cheerio.load(resp.data);

        // Strip known popup/ad scripts
        const AD_PATTERN = /aclib|popads|profiton|red-suspect|llvpn|adsterra|monetag|propeller|clickadu|hilltopads|exoclick|juicyads|onclickalgo|runPop/i;
        $('script').each((i, el) => {
            const src = $(el).attr('src') || '';
            const body = $(el).html() || '';
            if (AD_PATTERN.test(src) || AD_PATTERN.test(body)) {
                $(el).remove();
            }
        });

        // Inject <base> + early popup/ad blocker + relative fetch forwarder
        const guardScript = `<base href="${origin}/">
<script>
(function() {
  const ORIGIN = ${JSON.stringify(origin)};
  const AD_RE = /aclib|popads|profiton|red-suspect|llvpn|adsterra|monetag|propeller|clickadu|hilltopads|exoclick|juicyads|onclickalgo|kpkt\\.top|doubleclick/i;

  // 1. Lock window.open so popups/popunders cannot open
  const noopWin = () => ({ closed: false, focus: () => {}, close: () => {}, location: {} });
  try {
    Object.defineProperty(window, 'open', { value: noopWin, writable: false, configurable: false });
  } catch (e) {
    window.open = noopWin;
  }

  // 2. Block synthetic <a target="_blank"> ad clicks
  const origAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function() {
    if (this.target === '_blank' || AD_RE.test(this.href || '')) return;
    return origAnchorClick.apply(this, arguments);
  };

  // 3. Block dynamically injected ad scripts/iframes
  const origCreate = Document.prototype.createElement;
  Document.prototype.createElement = function(tag) {
    const el = origCreate.apply(this, arguments);
    if (String(tag).toLowerCase() === 'script') {
      const origSetAttr = el.setAttribute.bind(el);
      el.setAttribute = function(k, v) {
        if (k === 'src' && AD_RE.test(String(v))) return;
        return origSetAttr(k, v);
      };
    }
    return el;
  };

  // 4. Forward relative root fetch() calls back to the original embed origin
  const origFetch = window.fetch.bind(window);
  window.fetch = function(input, init) {
    if (typeof input === 'string' && input.startsWith('/') && !input.startsWith('/api/aetho/')) {
      return origFetch('/api/aetho/forward?origin=' + encodeURIComponent(ORIGIN) + '&path=' + encodeURIComponent(input), init);
    }
    return origFetch(input, init);
  };
})();
</script>`;

        if ($('head').length) {
            $('head').prepend(guardScript);
        } else {
            $.root().prepend(guardScript);
        }

        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send($.html());
    } catch (err) {
        console.error('[Aetho Embed Proxy Error]', err.message);
        res.status(502).send('Failed to load embed player');
    }
});

app.all('/api/aetho/forward', async (req, res) => {
    const { origin, path: reqPath } = req.query;
    if (!origin || !reqPath || !/^https?:\/\//i.test(origin)) {
        return res.status(400).send('Invalid forward params');
    }
    try {
        const target = `${origin.replace(/\/+$/, '')}${reqPath}`;
        const resp = await axios({
            method: req.method,
            url: target,
            headers: {
                'User-Agent': DEFAULT_SCRAPE_HEADERS['User-Agent'],
                'Referer': `${origin}/`
            },
            responseType: 'arraybuffer',
            timeout: 12000,
            validateStatus: () => true
        });
        res.status(resp.status);
        if (resp.headers['content-type']) res.setHeader('Content-Type', resp.headers['content-type']);
        res.send(resp.data);
    } catch (err) {
        res.status(502).send(err.message);
    }
});

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`\n===========================================`);
        console.log(`🚀 StreamDirect Proxy Server Running!`);
        console.log(`🔗 Local URL: http://localhost:${PORT}`);
        console.log(`👉 Keep this window open while using the website.`);
        console.log(`===========================================\n`);
    });
}

module.exports = app;
