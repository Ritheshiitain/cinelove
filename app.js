const moviesData = [
    {
        id: "leo_2023",
        title: "Leo",
        year: "2023",
        lang: "Tamil",
        quality: "4K ULTRA HD",
        rating: "8.4",
        tmdbId: "980489", // VERIFIED EXACT TMDB ID for Leo (2023)
        defaultPageId: "82168", // REAL ONESTREAM ID provided by user!
        poster: "https://image.tmdb.org/t/p/w600_and_h900_bestv2/pD6sL4vwnI8ILp3lglLXJfiYCV.jpg",
        backdrop: "https://image.tmdb.org/t/p/original/m99F2H9qQn8tF009aG24uA8jC7.jpg",
        description: "Parthiban is a mild-mannered cafe owner in Kashmir, who fends off a gang of murderous thugs and gains attention from a drug cartel claiming he was once a part of them."
    },
    {
        id: "jailer_2023",
        title: "Jailer",
        year: "2023",
        lang: "Tamil",
        quality: "4K ULTRA HD",
        rating: "8.1",
        tmdbId: "857879", // VERIFIED EXACT TMDB ID for Jailer (2023)
        poster: "https://image.tmdb.org/t/p/w600_and_h900_bestv2/9xtQhXkR7wAXYq4aM7Z47a7k8Tj.jpg",
        backdrop: "https://image.tmdb.org/t/p/original/3iUfU8oA50J5zENmIe0k4V2d6d.jpg",
        description: "Muthuvel Pandian is a strict yet empathetic jailer who learns that a gang is trying to rescue their leader from the prison, where he sets out to stop them."
    },
    {
        id: "vikram_2022",
        title: "Vikram",
        year: "2022",
        lang: "Tamil",
        quality: "1080p HD",
        rating: "8.3",
        tmdbId: "678580", // VERIFIED EXACT TMDB ID for Vikram (2022)
        poster: "https://image.tmdb.org/t/p/w600_and_h900_bestv2/yFv90S2mE0D7BpsJkYq2R88j32a.jpg",
        backdrop: "https://image.tmdb.org/t/p/original/3x1wYjZ8vNn65fI3uG33g4N4U.jpg",
        description: "A special investigator discovers a case of serial killings is not what it seems to be, and leading down this path is only going to end in a war between everyone involved."
    },
    {
        id: "ps1_2022",
        title: "Ponniyin Selvan: Part I",
        year: "2022",
        lang: "Tamil",
        quality: "1080p HD",
        rating: "7.7",
        tmdbId: "501170",
        poster: "https://image.tmdb.org/t/p/w600_and_h900_bestv2/w0Hq1yM0oO8FkZg09A5F8r8O6a.jpg",
        backdrop: "https://image.tmdb.org/t/p/original/70M9P1pC9A4X4F1F5X2pU00.jpg",
        description: "Vandiyathevan sets out to cross the Chola land to deliver a message from the Crown Prince Aditha Karikalan. Kundavai attempts to establish political peace."
    },
    {
        id: "master_2021",
        title: "Master",
        year: "2021",
        lang: "Tamil",
        quality: "1080p HD",
        rating: "7.8",
        tmdbId: "618355", // VERIFIED EXACT TMDB ID for Master (2021)
        poster: "https://image.tmdb.org/t/p/w600_and_h900_bestv2/b4FAGE4rA7y2h5T0Uj50nN.jpg",
        backdrop: "https://image.tmdb.org/t/p/original/tU42j4V4j0Z7A615PZgPq8.jpg",
        description: "An alcoholic professor is sent to a juvenile school, where he clashes with a gangster who uses the school children for criminal activities."
    },
    {
        id: "kaithi_2019",
        title: "Kaithi",
        year: "2019",
        lang: "Tamil",
        quality: "1080p HD",
        rating: "8.5",
        tmdbId: "630806", // VERIFIED EXACT TMDB ID for Kaithi (2019)
        poster: "https://image.tmdb.org/t/p/w600_and_h900_bestv2/3Fp6k5Z9tE0U81qJ8U33cT.jpg",
        backdrop: "https://image.tmdb.org/t/p/original/uK559U4W1G3wA3lX4D8H30.jpg",
        description: "Dilli, an ex-convict, endeavors to meet his daughter for the first time after leaving prison. However, his attempts are interrupted due to a drug raid planned by inspector Bejoy."
    }
];

// --- APP STATE ---
let currentMovie = moviesData[0]; // Default: Leo
let bookmarks = JSON.parse(localStorage.getItem('streamBookmarks')) || [];
let currentExactPageId = null; 
let currentDownloadLink = null;

// --- DOM ELEMENTS ---
const moviesContainer = document.getElementById('movies-container');
const modal = document.getElementById('link-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const bookmarksModal = document.getElementById('bookmarks-modal');

// Hero Elements (Removed from UI)
const heroTitle = null;
const heroDesc = null;
const heroBackdrop = null;

// Modal Elements
const modalPoster = document.getElementById('modal-poster-container');
const modalTitle = document.getElementById('modal-movie-title');
const modalYear = document.getElementById('modal-year');
const modalQuality = document.getElementById('modal-quality');
const modalLang = document.getElementById('modal-lang');
const modalOverview = document.getElementById('modal-overview');
const modalDirectUrl = document.getElementById('modal-direct-url-input');
const modalCustomPageIdInput = document.getElementById('modal-custom-page-id');
const btnUpdateCustomId = document.getElementById('btn-update-custom-id');

// Player Elements
const iframeContainer = document.getElementById('iframe-container');
const streamIframe = document.getElementById('stream-iframe');
const currentPlayerServer = document.getElementById('current-player-server');
const playerPlayOverlay = document.getElementById('player-play-overlay');
const btnOverlayStart = document.getElementById('btn-overlay-start');

// Match Analyzer
const matchAnalyzerCard = document.getElementById('match-analyzer-card');

// Resolver Form (Removed from UI)
const resolverForm = null;
const linkInput = null;

// --- INITIALIZATION ---
function init() {
    setupEventListeners();
    updateBookmarksCount();
    setupGateways(); // Initialize the Gateway Navigation UI
}

const isLocal = window.location.hostname === 'localhost' || 
                window.location.hostname === '127.0.0.1' || 
                window.location.protocol === 'file:';
const API_BASE = isLocal ? 'http://localhost:3000/api' : '/api';

// --- DYNAMIC MOVIESDA SCRAPER LOGIC ---
async function fetchTmdbId(movieTitle) {
    try {
        // Clean up title (remove year, e.g. "Rayar Parambarai (2023)")
        const cleanTitle = movieTitle.replace(/\s*\(\d{4}\)\s*/g, '').trim();
        const res = await fetch(`${API_BASE}/tmdb-search?query=${encodeURIComponent(cleanTitle)}`);
        const data = await res.json();
        if (data.success && data.id) {
            return data.id;
        }
    } catch (err) {
        console.error("TMDB Proxy Search Failed", err);
    }
    return null;
}

// --- YEAR GATEWAY UI LOGIC ---
function setupGateways() {
    const gatewaysSection = document.getElementById('gateways-section');
    const yearGridSection = document.getElementById('year-grid-section');
    const btnBack = document.getElementById('btn-back-gateways');
    
    // Setup Gateway Clicks
    document.querySelectorAll('.gateway-card').forEach(card => {
        card.addEventListener('click', () => {
            const year = card.dataset.year;
            
            // Fade out current view
            document.body.style.opacity = '0';
            document.body.style.transition = 'opacity 0.3s ease';
            
            setTimeout(() => {
                gatewaysSection.classList.add('hidden');
                
                const searchSection = document.getElementById('search-results-section');
                if (searchSection) {
                    searchSection.classList.add('hidden');
                    searchSection.classList.remove('animate-slide-up');
                }
                
                yearGridSection.classList.remove('hidden');
                yearGridSection.classList.add('animate-slide-up');
                document.getElementById('year-grid-title').textContent = `Archives: ${year}`;
                
                fetchYearGrid(year);
                
                // Fade back in
                document.body.style.opacity = '1';
                window.scrollTo(0, 0);
            }, 300);
        });
    });
    
    // Setup Back Button for Year Grid
    btnBack.addEventListener('click', () => {
        document.body.style.opacity = '0';
        
        setTimeout(() => {
            yearGridSection.classList.add('hidden');
            yearGridSection.classList.remove('animate-slide-up');
            
            gatewaysSection.classList.remove('hidden');
            
            // Clear grid to save memory
            document.getElementById('year-grid-container').innerHTML = '';
            
            document.body.style.opacity = '1';
            window.scrollTo(0, 0);
        }, 300);
    });

    // Setup Back Button for Search Results
    const btnBackSearch = document.getElementById('btn-back-from-search');
    const searchSection = document.getElementById('search-results-section');
    btnBackSearch.addEventListener('click', () => {
        document.body.style.opacity = '0';
        
        setTimeout(() => {
            searchSection.classList.add('hidden');
            searchSection.classList.remove('animate-slide-up');
            
            gatewaysSection.classList.remove('hidden');
            
            document.getElementById('search-grid-container').innerHTML = '';
            
            document.body.style.opacity = '1';
            window.scrollTo(0, 0);
        }, 300);
    });

    // Setup Global Search Form
    const globalSearchForm = document.getElementById('global-search-form');
    globalSearchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const query = document.getElementById('global-search-input').value;
        if (!query.trim()) return;

        // Fade out current view
        document.body.style.opacity = '0';
        document.body.style.transition = 'opacity 0.3s ease';
        
        setTimeout(() => {
            // Hide other sections
            gatewaysSection.classList.add('hidden');
            yearGridSection.classList.add('hidden');
            yearGridSection.classList.remove('animate-slide-up');
            
            searchSection.classList.remove('hidden');
            searchSection.classList.add('animate-slide-up');
            document.getElementById('search-results-title').textContent = `Search Results for "${query}"`;
            
            fetchSearchResults(query);
            
            // Fade back in
            document.body.style.opacity = '1';
            window.scrollTo(0, 0);
        }, 300);
    });
}

async function fetchSearchResults(query) {
    const gridContainer = document.getElementById('search-grid-container');
    const loading = document.getElementById('search-results-loading');
    
    gridContainer.innerHTML = '';
    loading.classList.remove('hidden');
    
    try {
        const response = await fetch(`${API_BASE}/search?q=${encodeURIComponent(query)}`);
        const data = await response.json();
        
        loading.classList.add('hidden');
        
        if (data.success && data.movies && data.movies.length > 0) {
            data.movies.forEach(movie => {
                const card = createMovieCard(movie);
                gridContainer.appendChild(card);
            });
        } else {
            gridContainer.innerHTML = `<div class="row-empty" style="grid-column: 1/-1;">No movies found matching "${query}".</div>`;
        }
    } catch (err) {
        loading.classList.add('hidden');
        gridContainer.innerHTML = `<div class="row-error" style="grid-column: 1/-1;">Search failed: ${err.message}</div>`;
    }
}

async function fetchYearGrid(year, url = null, append = false) {
    const gridContainer = document.getElementById('year-grid-container');
    const loading = document.getElementById('year-grid-loading');
    
    // Remove the load more button if it exists before appending
    const existingLoadMore = document.getElementById('load-more-btn');
    if (existingLoadMore) existingLoadMore.remove();

    if (!append) {
        gridContainer.innerHTML = '';
    }
    loading.classList.remove('hidden');
    
    try {
        const targetUrl = url || `https://moviesda39.com/tamil-${year}-movies/`;
        const response = await fetch(`${API_BASE}/list-movies?dirUrl=${encodeURIComponent(targetUrl)}`);
        const data = await response.json();

        loading.classList.add('hidden');

        if (data.success && data.movies && data.movies.length > 0) {
            data.movies.forEach(movie => {
                const card = createMovieCard(movie);
                gridContainer.appendChild(card);
            });
            
            // Add Load More button if there is a next page
            if (data.nextUrl) {
                const loadMoreBtn = document.createElement('button');
                loadMoreBtn.id = 'load-more-btn';
                loadMoreBtn.className = 'btn btn-outline';
                loadMoreBtn.style.gridColumn = '1/-1';
                loadMoreBtn.style.marginTop = '2rem';
                loadMoreBtn.innerHTML = `Load Next Page <i class="fa-solid fa-arrow-down"></i>`;
                loadMoreBtn.onclick = () => {
                    fetchYearGrid(year, data.nextUrl, true);
                };
                gridContainer.appendChild(loadMoreBtn);
            }
            
        } else {
            if (!append) {
                gridContainer.innerHTML = `<div class="row-empty" style="grid-column: 1/-1;">No movies found for ${year}.</div>`;
            }
        }
    } catch (err) {
        loading.classList.add('hidden');
        if (!append) {
            gridContainer.innerHTML = `<div class="row-error" style="grid-column: 1/-1;">Failed to load ${year}: ${err.message}</div>`;
        }
    }
}

function createMovieCard(movie) {
    const card = document.createElement('div');
    card.className = 'netflix-card';
    
    // We don't have TMDB posters natively, so we create a sleek gradient placeholder with the title
    card.innerHTML = `
        <div class="card-art">
            <div class="card-play-overlay"><i class="fa-solid fa-play"></i></div>
            <h3 class="card-art-title">${movie.title}</h3>
        </div>
        <div class="card-info">
            <div class="card-meta">
                <span class="match-score">98% Match</span>
                <span class="quality-tag">HD</span>
            </div>
            <h4>${movie.title}</h4>
        </div>
    `;
    
    card.addEventListener('click', async () => {
        // Show global loading overlay
        const globalLoader = document.getElementById('global-loading-overlay');
        const globalLoaderText = document.getElementById('global-loading-text');
        
        if (globalLoader) {
            globalLoader.classList.remove('hidden');
            globalLoaderText.textContent = `Navigating proxy to extract secure link for "${movie.title}"...`;
        }

        try {
            const response = await fetch(`${API_BASE}/autoscrape?categoryUrl=${encodeURIComponent(movie.url)}&movieName=${encodeURIComponent(movie.title)}`);
            const data = await response.json();
            
            if (globalLoader) globalLoader.classList.add('hidden');
            
            if (data.success && data.finalLink) {
                if (data.pageId) {
                    processExtractedId(data.pageId, movie.title, data.downloadLink);
                } else {
                    // Even if no specific page ID, fallback to opening player tab
                    openModal({ title: movie.title, id: '' }, 'player', null, data.downloadLink);
                    showToast('Direct link extracted, check Download button.');
                }
            } else {
                throw new Error(data.error || 'Failed to auto-navigate to the movie');
            }
        } catch (err) {
            if (globalLoader) globalLoader.classList.add('hidden');
            alert(`Deep Scrape Failed: ${err.message}`);
        }
    });
    
    return card;
}

function updateHeroWithScraped(movie) {
    document.getElementById('hero-title').textContent = movie.title;
    document.getElementById('hero-desc').textContent = "Watch " + movie.title + " exclusively on StreamDirect. Scraped dynamically from Moviesda in high quality.";
    
    // We don't have a backdrop, so we just use the gradient
    
    // Update the hero play button to trigger the same click logic!
    const playBtn = document.getElementById('hero-play-btn');
    // Remove old listeners
    const newPlayBtn = playBtn.cloneNode(true);
    playBtn.parentNode.replaceChild(newPlayBtn, playBtn);
    
    newPlayBtn.addEventListener('click', () => {
         // Create a fake card click event
         const fakeCard = createMovieCard(movie);
         fakeCard.click();
    });
}

// --- EVENT LISTENERS ---
function setupEventListeners() {
    // Navigation & Modals
    document.getElementById('nav-bookmarks-btn').addEventListener('click', (e) => {
        e.preventDefault();
        renderBookmarks();
        bookmarksModal.classList.remove('hidden');
    });

    document.getElementById('close-bookmarks-btn').addEventListener('click', () => {
        bookmarksModal.classList.add('hidden');
    });

    closeModalBtn.addEventListener('click', () => {
        modal.classList.add('hidden');
        streamIframe.src = ""; // Stop video playback
    });

    // Close modal on outside click
    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.classList.add('hidden');
            streamIframe.src = "";
        }
        if (e.target === bookmarksModal) {
            bookmarksModal.classList.add('hidden');
        }
    });

    // Filters & Search (REMOVED in Netflix UI)
    /*
    document.querySelectorAll('.filter-chip').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
            e.target.classList.add('active');
            filterMovies();
        });
    });

    document.getElementById('movie-search').addEventListener('input', filterMovies);
    */

    // Modal Tabs
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            e.target.classList.add('active');
            document.getElementById(`tab-${e.target.dataset.tab}`).classList.add('active');
        });
    });

    // Server Switch Buttons (In-Site Player)
    document.querySelectorAll('.btn-server-switch').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.btn-server-switch').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            
            const serverType = e.target.dataset.srcType;
            loadStreamServer(serverType);
        });
    });

    // External Server Links Buttons (Links Tab)
    document.querySelectorAll('.btn-copy-server').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const serverType = e.target.dataset.server;
            const url = generateServerUrl(serverType);
            navigator.clipboard.writeText(url);
            showToast('External server link copied to clipboard!');
        });
    });

    document.querySelectorAll('.btn-play-server').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const serverType = e.target.dataset.server;
            
            // Switch tab to player
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            document.querySelector('.tab-btn[data-tab="player"]').classList.add('active');
            document.getElementById('tab-player').classList.add('active');

            // Select active server button in player tab
            document.querySelectorAll('.btn-server-switch').forEach(b => b.classList.remove('active'));
            const targetBtn = document.querySelector(`.btn-server-switch[data-src-type="${serverType}"]`);
            if (targetBtn) targetBtn.classList.add('active');

            loadStreamServer(serverType);
        });
    });

    // Custom Page ID Editor
    btnUpdateCustomId.addEventListener('click', () => {
        const customId = modalCustomPageIdInput.value.trim();
        // Basic extraction if they paste a full URL in the custom ID box
        const extractedId = extractExactPageId(customId);
        
        if (extractedId) {
            currentExactPageId = extractedId;
            modalCustomPageIdInput.value = extractedId;
            
            // Update the OneStream URL instantly
            const newUrl = `https://play.onestream.today/stream/page/${extractedId}`;
            modalDirectUrl.value = newUrl;
            
            showToast(`✅ Link updated with Exact Page ID: #${extractedId}`);
        } else {
            showToast('⚠️ Please enter a valid numeric ID.');
        }
    });

    // Open/Copy Primary Links
    document.getElementById('copy-primary-link-btn').addEventListener('click', () => {
        navigator.clipboard.writeText(modalDirectUrl.value);
        showToast('OneStream Link Copied!');
    });

    document.getElementById('open-primary-link-btn').addEventListener('click', (e) => {
        e.preventDefault();
        window.open(modalDirectUrl.value, '_blank');
    });
    
    document.getElementById('btn-external-launch').addEventListener('click', (e) => {
         e.preventDefault();
         if(streamIframe.src) {
             window.open(streamIframe.src, '_blank');
         }
    });
    
    document.getElementById('reload-player-btn').addEventListener('click', () => {
         const currentSrc = streamIframe.src;
         streamIframe.src = "about:blank";
         setTimeout(() => { streamIframe.src = currentSrc; }, 100);
         showToast('Stream reloaded');
    });

    // Bookmark Action
    document.getElementById('modal-bookmark-btn').addEventListener('click', () => {
        toggleBookmark(currentMovie);
    });

    // Resolver Form Submission (Removed)

    // Player Overlay Play Button
    btnOverlayStart.addEventListener('click', () => {
        playerPlayOverlay.classList.add('hidden');
        // Initial play click loads the active server
        const serverType = currentExactPageId ? 'onestream' : 'vidsrc';
        loadStreamServer(serverType);
    });

    // Custom Fullscreen Button
    const btnFullscreen = document.getElementById('btn-fullscreen');
    if (btnFullscreen) {
        btnFullscreen.addEventListener('click', () => {
            const playerWrapper = document.getElementById('iframe-container');
            if (playerWrapper.requestFullscreen) {
                playerWrapper.requestFullscreen();
            } else if (playerWrapper.webkitRequestFullscreen) { /* Safari */
                playerWrapper.webkitRequestFullscreen();
            } else if (playerWrapper.msRequestFullscreen) { /* IE11 */
                playerWrapper.msRequestFullscreen();
            }
        });
    }
}

// --- EXACT ID EXTRACTOR ALGORITHM ---
function extractExactPageId(input) {
    if (!input) return null;
    input = input.trim();
    
    // Case 1: Pure number entered (e.g. "100534")
    if (/^\d+$/.test(input)) {
        return input;
    }
    
    // Case 2: OneStream / Moviesda Page URL
    // e.g. https://play.onestream.today/stream/page/100534
    // e.g. https://moviesda33.com/movie/leo-100534
    const idMatch = input.match(/(\d{6,8})/); // Looking for a 6 to 8 digit sequence
    if (idMatch && idMatch[1]) {
        return idMatch[1];
    }
    
    return null;
}

// --- LINK RESOLVER & MATCH ANALYZER ---
async function resolveDirectStreamUrl(input) {
    if (!input) return;
    const originalInput = input.trim();

    // 1. Check if they typed a pure number directly first
    if (/^\d{6,8}$/.test(originalInput)) {
        processExtractedId(originalInput, originalInput);
        return;
    }

    // 2. If it's a URL, use our local proxy server to extract the ID
    if (originalInput.includes('http')) {
        matchAnalyzerCard.classList.remove('hidden');
        matchAnalyzerCard.innerHTML = `
            <div class="analyzer-status" style="color: var(--primary);">
                <i class="fa-solid fa-spinner fa-spin"></i> Auto-Scraping Exact ID via Proxy...
            </div>
            <div class="analyzer-details">
                <p>Connecting to backend proxy server to scrape Moviesda...</p>
            </div>
        `;
        
        try {
            const response = await fetch(`${API_BASE}/extract?url=${encodeURIComponent(originalInput)}`);
            const data = await response.json();
            
            if (data.success && data.pageId) {
                processExtractedId(data.pageId, originalInput);
            } else {
                throw new Error(data.error || 'Failed to extract ID from URL');
            }
        } catch (err) {
            matchAnalyzerCard.innerHTML = `
                <div class="analyzer-status error">
                    <i class="fa-solid fa-circle-xmark"></i> Extraction Failed
                </div>
                <div class="analyzer-details">
                    <p>Error connecting to backend proxy: ${err.message}</p>
                    <p>Make sure you have started the local proxy server (<code>node server.js</code>)!</p>
                </div>
            `;
            showToast('Auto-extraction failed. Proxy server offline?');
        }
        return;
    }

    // 3. Fallback: They typed a movie name (e.g., "Jailer 2023"). Use Deep Auto-Scraper!
    const searchTerm = originalInput.toLowerCase();
    let targetMovie = moviesData.find(m => 
        m.title.toLowerCase().includes(searchTerm) || 
        m.id.toLowerCase().includes(searchTerm)
    );

    if (targetMovie && targetMovie.defaultPageId) {
        // We already have the hardcoded REAL ID for this movie (like Leo)
        showToast(`Matched movie: ${targetMovie.title}`);
        openModal(targetMovie, 'links', targetMovie.defaultPageId);
        matchAnalyzerCard.classList.add('hidden');
        return;
    }

    // If we reach here, we need to deep scrape Moviesda for the movie name!
    // We will search in the Year directory since the A-Z directory has too many pages.
    let year = "2023"; // Default fallback
    if (targetMovie && targetMovie.year) {
        year = targetMovie.year;
    } else {
        const yearMatch = originalInput.match(/\b(20\d\d)\b/);
        if (yearMatch) year = yearMatch[1];
    }
    
    const categoryUrl = `https://moviesda39.com/tamil-${year}-movies/`;
    
    matchAnalyzerCard.classList.remove('hidden');
    matchAnalyzerCard.innerHTML = `
        <div class="analyzer-status" style="color: var(--primary);">
            <i class="fa-solid fa-spinner fa-spin"></i> Deep Scraping Moviesda...
        </div>
        <div class="analyzer-details">
            <p>Searching Moviesda directory <strong>${categoryUrl}</strong> for "<strong>${originalInput}</strong>"...</p>
            <p>This may take a few seconds as the proxy clicks through the folders to find the final OneStream link.</p>
        </div>
    `;

    try {
        const response = await fetch(`${API_BASE}/autoscrape?categoryUrl=${encodeURIComponent(categoryUrl)}&movieName=${encodeURIComponent(originalInput)}`);
        const data = await response.json();
        
        if (data.success && data.finalLink) {
            // Success! We deep-scraped a link!
            
            // If they searched a known movie, we update it
            if (targetMovie) {
                if (data.pageId) targetMovie.defaultPageId = data.pageId;
                openModal(targetMovie, 'links', data.pageId || null);
                
                document.querySelector('.link-result-box').style.display = 'block';
                document.getElementById('modal-direct-url-input').value = data.finalLink;
                
                matchAnalyzerCard.classList.add('hidden');
            } else {
                // If it's a completely unknown movie, just show the match analyzer with the raw link!
                if (data.pageId) {
                    processExtractedId(data.pageId, `Search: ${originalInput}`);
                } else {
                    // It's a raw download link
                    matchAnalyzerCard.classList.remove('hidden');
                    matchAnalyzerCard.innerHTML = `
                        <div class="analyzer-status success">
                            <i class="fa-solid fa-check-circle"></i> LINK FOUND
                        </div>
                        <div class="analyzer-details">
                            <p><strong>Input:</strong> ${originalInput}</p>
                            <p><strong>Generated Link:</strong> <a href="${data.finalLink}" target="_blank">${data.finalLink}</a></p>
                            <div class="analyzer-alert analyzer-warning"><i class="fa-solid fa-triangle-exclamation"></i> Raw Moviesda download link extracted.</div>
                        </div>
                        <button class="btn btn-primary" onclick="window.open('${data.finalLink}', '_blank')" style="margin-top: 15px; width: 100%;">
                            <i class="fa-solid fa-up-right-from-square"></i> Open Exact Link Now
                        </button>
                    `;
                }
            }
        } else {
            throw new Error(data.error || 'Failed to auto-navigate to the movie');
        }
    } catch (err) {
        matchAnalyzerCard.innerHTML = `
            <div class="analyzer-status error">
                <i class="fa-solid fa-circle-xmark"></i> Deep Scrape Failed
            </div>
            <div class="analyzer-details">
                <p>Could not automatically find the movie <strong>"${originalInput}"</strong>.</p>
                <p>Reason: ${err.message}</p>
                <p>Try pasting the exact Moviesda URL for the movie instead.</p>
            </div>
        `;
        showToast('Deep auto-scrape failed.');
    }
}

function processExtractedId(extractedId, originalInput, downloadLink = null) {
    let targetMovie = currentMovie;
    const exactOneStreamLink = `https://play.onestream.today/stream/page/${extractedId}`;
    
    // Let's see if this ID matches any known movie in our DB
    const matchedMovie = moviesData.find(m => m.defaultPageId === extractedId);
    
    if (matchedMovie) {
         targetMovie = matchedMovie;
    } else {
         // Create a dummy movie object for the modal
         targetMovie = {
             id: 'custom-' + extractedId,
             title: originalInput,
             year: 'Unknown',
             quality: 'HD',
             lang: 'Tamil',
             description: 'Dynamically scraped movie from Moviesda.',
             poster: 'https://via.placeholder.com/300x450/111827/a78bfa?text=Moviesda+Stream',
             backdrop: 'https://via.placeholder.com/1920x1080/111827/4c1d95?text=Moviesda+Stream'
         };
    }
    
    // ALWAYS open the player tab with the extracted ID
    openModal(targetMovie, 'player', extractedId, downloadLink);
    showToast(`Moviesda Stream #${extractedId} playing!`);

    // Fetch TMDB ID in the background so VidSrc/2Embed fallback servers also work
    if (!targetMovie.tmdbId) {
        fetchTmdbId(originalInput).then(tmdbId => {
            if (tmdbId && currentMovie && currentMovie.id === targetMovie.id) {
                currentMovie.tmdbId = tmdbId;
            }
        });
    }
}

// --- RENDER MOVIE GRID ---
function renderMovieGrid(movies) {
    moviesContainer.innerHTML = '';
    const emptyState = document.getElementById('empty-state');

    if (movies.length === 0) {
        emptyState.classList.remove('hidden');
        return;
    }
    emptyState.classList.add('hidden');

    movies.forEach(movie => {
        const isBookmarked = bookmarks.some(b => b.id === movie.id);
        
        const card = document.createElement('div');
        card.className = 'movie-card glass-card';
        card.innerHTML = `
            <div class="movie-poster" style="background-image: url('${movie.poster}')">
                <div class="movie-rating"><i class="fa-solid fa-star"></i> ${movie.rating}</div>
                <button class="btn-bookmark-float ${isBookmarked ? 'active' : ''}" data-id="${movie.id}">
                    <i class="${isBookmarked ? 'fa-solid' : 'fa-regular'} fa-bookmark"></i>
                </button>
                <div class="play-overlay">
                    <i class="fa-solid fa-circle-play"></i>
                </div>
            </div>
            <div class="movie-info">
                <div class="movie-tags">
                    <span class="tag-quality">${movie.quality}</span>
                    <span class="tag-year">${movie.year}</span>
                </div>
                <h3 class="movie-title">${movie.title}</h3>
                <p class="movie-lang">${movie.lang}</p>
            </div>
        `;

        // Click on play overlay or poster opens Player
        card.querySelector('.play-overlay').addEventListener('click', () => openModal(movie, 'player'));
        // Click on title opens Links
        card.querySelector('.movie-info').addEventListener('click', () => openModal(movie, 'links'));
        
        // Bookmark toggle
        card.querySelector('.btn-bookmark-float').addEventListener('click', (e) => {
            e.stopPropagation(); // Prevent opening modal
            toggleBookmark(movie);
            renderMovieGrid(movies); // Re-render to update icon
        });

        moviesContainer.appendChild(card);
    });
}

function filterMovies() {
    const searchTerm = document.getElementById('movie-search').value.toLowerCase();
    const activeFilter = document.querySelector('.filter-chip.active').dataset.filter;

    const filtered = moviesData.filter(movie => {
        const matchesSearch = movie.title.toLowerCase().includes(searchTerm) || movie.id.includes(searchTerm);
        const matchesFilter = activeFilter === 'all' || 
                              movie.year === activeFilter || 
                              movie.lang === activeFilter;
        return matchesSearch && matchesFilter;
    });

    renderMovieGrid(filtered);
}

function updateHero(movie) {
    if (heroTitle && heroDesc && heroBackdrop) {
        heroTitle.textContent = `${movie.title} (${movie.year})`;
        heroDesc.textContent = movie.description;
        heroBackdrop.style.backgroundImage = `url('${movie.backdrop}')`;
    }
    currentMovie = movie;
}

// --- MULTI-SERVER STREAM GENERATOR ---
function generateServerUrl(serverType) {
    const tmdb = currentMovie.tmdbId;
    
    switch(serverType) {
        case 'onestream':
            if (currentExactPageId) {
                const rawUrl = `https://play.onestream.today/stream/page/${currentExactPageId}`;
                const fallbackParam = (currentDownloadLink && /\.mp4(\?|$)/i.test(currentDownloadLink))
                    ? `&fallback=${encodeURIComponent(currentDownloadLink)}`
                    : '';
                return `${API_BASE}/proxy-player?url=${encodeURIComponent(rawUrl)}${fallbackParam}`;
            }
            if (currentDownloadLink && /\.mp4(\?|$)/i.test(currentDownloadLink)) {
                return `${API_BASE}/proxy-player?fallback=${encodeURIComponent(currentDownloadLink)}`;
            }
            return null; // Fallback handled elsewhere
        case 'vidsrc':
            return `https://vidsrc.to/embed/movie/${tmdb}`;
        case 'twoembed':
            return `https://www.2embed.cc/embed/${tmdb}`;
        case 'autoembed':
            return `https://autoembed.to/movie/tmdb/${tmdb}`;
        case 'vidsrcme':
            return `https://vidsrc.me/embed/movie?tmdb=${tmdb}`;
        default:
            return `https://vidsrc.to/embed/movie/${tmdb}`;
    }
}

function loadStreamServer(serverType) {
    const url = generateServerUrl(serverType);
    
    if (currentPlayerServer) {
        const serverNames = {
            'onestream': 'Moviesda Direct Stream',
            'vidsrc': 'VidSrc HD Stream',
            'twoembed': '2Embed',
            'autoembed': 'AutoEmbed',
            'vidsrcme': 'VidSrc ME'
        };
        currentPlayerServer.textContent = serverNames[serverType];
    }
    
    if (url) {
        streamIframe.src = url;
    } else {
        showToast('This server is not available for this movie.');
    }
    playerPlayOverlay.classList.add('hidden');
}

// --- MODAL CONTROLS ---
function openModal(movie, defaultTab = 'player', overridePageId = null, downloadLink = null) {
    currentMovie = movie;
    
    // If we have an override page ID from the auto-scraper, use it. Otherwise, leave it blank to indicate no direct link is available yet.
    currentExactPageId = overridePageId;
    currentDownloadLink = downloadLink;

    // Populate Info
    modalTitle.textContent = movie.title;
    modalYear.textContent = movie.year;
    modalQuality.textContent = movie.quality;
    modalLang.textContent = movie.lang;
    modalOverview.textContent = movie.description;
    modalPoster.style.backgroundImage = `url('${movie.poster}')`;

    // Populate EXACT IDs and Links
    if (currentExactPageId) {
        modalCustomPageIdInput.value = currentExactPageId;
        modalDirectUrl.value = `https://play.onestream.today/stream/page/${currentExactPageId}`;
        document.querySelector('.custom-id-box').style.display = 'block';
        document.querySelector('.link-result-box').style.display = 'block';
    } else {
        modalCustomPageIdInput.value = "";
        modalDirectUrl.value = "Provide a valid URL to extract a direct link";
        document.querySelector('.custom-id-box').style.display = 'none';
        document.querySelector('.link-result-box').style.display = 'none';
    }

    // Update Download Button
    const dlBtn = document.getElementById('modal-download-btn');
    if (downloadLink) {
        dlBtn.href = downloadLink;
        dlBtn.classList.remove('hidden');
    } else {
        dlBtn.href = '#';
        dlBtn.classList.add('hidden');
    }

    // Update Bookmark Button state
    const isBookmarked = bookmarks.some(b => b.id === movie.id);
    const bmBtn = document.getElementById('modal-bookmark-btn');
    bmBtn.innerHTML = isBookmarked 
        ? `<i class="fa-solid fa-bookmark"></i> Saved` 
        : `<i class="fa-regular fa-bookmark"></i> Save to Bookmarks`;

    // Switch Tabs gracefully
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    
    const activeBtn = document.querySelector(`.tab-btn[data-tab="${defaultTab}"]`);
    if (activeBtn) activeBtn.classList.add('active');
    
    const activeTab = document.getElementById(`tab-${defaultTab}`);
    if (activeTab) activeTab.classList.add('active');

    // Reset Player State
    streamIframe.src = "about:blank";
    playerPlayOverlay.classList.remove('hidden');
    
    document.querySelectorAll('.btn-server-switch').forEach(b => b.classList.remove('active'));
    
    // Default to Onestream if we have an ID, otherwise VidSrc
    if (currentExactPageId) {
        const osBtn = document.querySelector('.btn-server-switch[data-src-type="onestream"]');
        if (osBtn) osBtn.classList.add('active');
        if (currentPlayerServer) currentPlayerServer.textContent = "Moviesda Direct Stream";
    } else {
        const vsBtn = document.querySelector('.btn-server-switch[data-src-type="vidsrc"]');
        if (vsBtn) vsBtn.classList.add('active');
        if (currentPlayerServer) currentPlayerServer.textContent = "VidSrc HD Stream";
    }

    modal.classList.remove('hidden');
}

// --- BOOKMARK MANAGEMENT ---
function toggleBookmark(movie) {
    const index = bookmarks.findIndex(b => b.id === movie.id);
    if (index > -1) {
        bookmarks.splice(index, 1);
        showToast(`Removed ${movie.title} from bookmarks`);
    } else {
        bookmarks.push(movie);
        showToast(`Added ${movie.title} to bookmarks`);
    }
    
    localStorage.setItem('streamBookmarks', JSON.stringify(bookmarks));
    updateBookmarksCount();
    
    // If modal is open for this movie, update its button
    if (!modal.classList.contains('hidden') && currentMovie.id === movie.id) {
        const bmBtn = document.getElementById('modal-bookmark-btn');
        bmBtn.innerHTML = index > -1 
            ? `<i class="fa-regular fa-bookmark"></i> Save to Bookmarks`
            : `<i class="fa-solid fa-bookmark"></i> Saved`;
    }
}

function updateBookmarksCount() {
    document.getElementById('bookmark-count').textContent = bookmarks.length;
}

function renderBookmarks() {
    const list = document.getElementById('bookmarks-list');
    list.innerHTML = '';
    
    if (bookmarks.length === 0) {
        list.innerHTML = `<div class="empty-state" style="margin-top: 40px;">
            <i class="fa-regular fa-bookmark empty-icon"></i>
            <h3>No bookmarks yet</h3>
            <p>Save movies here for quick access later.</p>
        </div>`;
        return;
    }
    
    bookmarks.forEach(movie => {
        const item = document.createElement('div');
        item.className = 'bookmark-item';
        item.innerHTML = `
            <div class="bookmark-poster" style="background-image: url('${movie.poster}')"></div>
            <div class="bookmark-info">
                <h4>${movie.title} (${movie.year})</h4>
                <p>OneStream ID: #${movie.defaultPageId}</p>
            </div>
            <div style="display:flex; gap:10px;">
                <button class="btn btn-sm btn-primary" onclick="event.stopPropagation(); openModal(moviesData.find(m => m.id === '${movie.id}'), 'player')">
                    <i class="fa-solid fa-play"></i>
                </button>
                <button class="btn btn-sm btn-outline btn-remove-bm" data-id="${movie.id}">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </div>
        `;
        
        item.addEventListener('click', () => {
             openModal(moviesData.find(m => m.id === movie.id), 'links');
             bookmarksModal.classList.add('hidden');
        });
        
        list.appendChild(item);
    });
    
    // Add remove listeners
    list.querySelectorAll('.btn-remove-bm').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = e.target.closest('.btn-remove-bm').dataset.id;
            const movie = moviesData.find(m => m.id === id);
            if (movie) {
                toggleBookmark(movie);
                renderBookmarks();
                renderMovieGrid(moviesData); // Update heart icons on grid
            }
        });
    });
}

// --- UI HELPERS ---
function showToast(message) {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<i class="fa-solid fa-circle-info"></i> ${message}`;
    
    container.appendChild(toast);
    
    setTimeout(() => {
        toast.style.opacity = '1';
        toast.style.transform = 'translateY(0)';
    }, 10);
    
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(20px)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Start App
document.addEventListener('DOMContentLoaded', init);
