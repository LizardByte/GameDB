/**
 * game_detail.js
 * Renders a single game detail page.
 * Depends on item_detail.js being loaded first.
 */

/**
 * Set up game banner/artworks in page header
 */
function setupGameBanner(data) {
    const track = document.querySelector("[data-jackal-cover] [data-carousel-track]");
    if (!track) return;

    const images = (data.artworks || []).filter(art => art.url).map((art, index) => {
        const image = document.createElement("img");
        image.src = igdbImageUrl(art.url, "t_screenshot_huge_2x");
        image.alt = `${data.name} artwork ${index + 1}`;
        image.loading = index === 0 ? "eager" : "lazy";
        return image;
    });
    track.replaceChildren(...images);
}

/**
 * Render game cover image or placeholder
 */
function renderGameCover(data) {
    const coverEl = document.getElementById("game-cover");
    const coverPlaceholder = document.getElementById("game-cover-placeholder");
    if (data.cover?.url) {
        coverEl.src = igdbImageUrl(data.cover.url, "t_cover_big_2x");
        coverEl.alt = data.name || "";
        coverEl.style.display = "";
    } else {
        coverPlaceholder.style.display = null;
        coverPlaceholder.style.removeProperty("display");
    }
}

/**
 * Render game badges (genres, themes, modes, perspectives)
 */
function renderGameBadges(data) {
    const badgesEl = document.getElementById("game-badges");

    const addBadgeGroup = (items, cls) => {
        if (items && items.length > 0) {
            items.forEach(item => badgesEl.appendChild(makeBadge(item.name, cls)));
        }
    };

    addBadgeGroup(data.genres, "bg-primary");
    addBadgeGroup(data.themes, "bg-info text-dark");
    addBadgeGroup(data.game_modes, "bg-success");
    addBadgeGroup(data.player_perspectives, "bg-warning text-dark");
}

/**
 * Render ratings (user and critic)
 */
function renderGameRatings(data, metaDl) {
    if (data.rating !== undefined && data.rating !== null) {
        addDlRow(metaDl, "User Rating", `${Math.round(data.rating)} / 100`);
    }
    if (data.aggregated_rating !== undefined && data.aggregated_rating !== null) {
        addDlRow(metaDl, "Critic Rating", `${Math.round(data.aggregated_rating)} / 100`);
    }

    // Age ratings
    if (data.age_ratings && data.age_ratings.length > 0) {
        const ratingsEl = document.createDocumentFragment();
        data.age_ratings.forEach(r => {
            if (r.rating_category && r.organization) {
                const badge = makeBadge(`${r.organization.name}: ${r.rating_category.rating}`, "bg-dark");
                ratingsEl.appendChild(badge);
            }
        });
        if (ratingsEl.childElementCount > 0) {
            addDlRow(metaDl, "Age Ratings", ratingsEl);
        }
    }
}

/**
 * Render platforms (async)
 */
function renderGamePlatforms(data, metaDl) {
    if (data.platforms && data.platforms.length > 0) {
        const platformsEl = document.createDocumentFragment();
        const platformUrl = `${base_url}/platforms/all.json`;
        fetch(platformUrl)
            .then(r => r.json())
            .then(allPlatforms => {
                data.platforms.forEach(platformId => {
                    const p = allPlatforms[String(platformId)];
                    const name = p ? p.name : `Platform #${platformId}`;
                    const a = document.createElement("a");
                    a.href = `${base_path}/browse/platforms/?id=${platformId}`;
                    a.className = "text-decoration-none me-1";
                    a.appendChild(makeBadge(name, "bg-secondary"));
                    platformsEl.appendChild(a);
                });
                addDlRow(metaDl, "Platforms", platformsEl);
            })
            .catch(() => {
                const el = document.createDocumentFragment();
                data.platforms.forEach(pid => {
                    const a = document.createElement("a");
                    a.href = `${base_path}/browse/platforms/?id=${pid}`;
                    a.className = "text-decoration-none me-1";
                    a.appendChild(makeBadge(`#${pid}`, "bg-secondary"));
                    el.appendChild(a);
                });
                addDlRow(metaDl, "Platforms", el);
            });
    }
}

/**
 * Render release dates
 */
function renderReleaseDates(data, metaDl) {
    if (data.release_dates && data.release_dates.length > 0) {
        const releasesEl = document.createDocumentFragment();
        data.release_dates.forEach(rd => {
            if (rd.date || rd.y) {
                const div = document.createElement("div");
                const regionName = rd.release_region?.region || null;
                const flag = regionName ? getRegionFlag(regionName) : "";
                div.textContent = `${flag} ${rd.human || rd.y || ""}`.trim();
                releasesEl.appendChild(div);
            }
        });
        if (releasesEl.childElementCount > 0) {
            addDlRow(metaDl, "Release Dates", releasesEl);
        }
    }
}

/**
 * Render developers and publishers
 */
function renderCompanies(data, metaDl) {
    if (data.involved_companies && data.involved_companies.length > 0) {
        const devs = data.involved_companies.filter(c => c.developer).map(c => c.company?.name).filter(Boolean);
        const pubs = data.involved_companies.filter(c => !c.developer).map(c => c.company?.name).filter(Boolean);
        /* istanbul ignore else */
        if (devs.length > 0) {
            addDlRow(metaDl, "Developer(s)", devs.join(", "));
        }
        if (pubs.length > 0) {
            addDlRow(metaDl, "Publisher(s)", pubs.join(", "));
        }
    }
}

/**
 * Render collections and franchises
 */
function renderCollectionsAndFranchises(data, metaDl) {
    // Collections / series
    if (data.collections && data.collections.length > 0) {
        const el = document.createDocumentFragment();
        data.collections.forEach(c => {
            const a = document.createElement("a");
            a.href = `${base_path}/browse/collections/?id=${c.id || c}`;
            a.className = "text-decoration-none me-1";
            a.appendChild(makeBadge(c.name || `#${c}`, "bg-primary"));
            el.appendChild(a);
        });
        addDlRow(metaDl, "Series", el);
    }

    // Franchises
    if (data.franchises && data.franchises.length > 0) {
        const el = document.createDocumentFragment();
        data.franchises.forEach(f => {
            const a = document.createElement("a");
            a.href = `${base_path}/browse/franchises/?id=${f.id || f}`;
            a.className = "text-decoration-none me-1";
            a.appendChild(makeBadge(f.name || `#${f}`, "bg-info text-dark"));
            el.appendChild(a);
        });
        addDlRow(metaDl, "Franchise(s)", el);
    } else if (data.franchise?.name) {
        const el = document.createDocumentFragment();
        const a = document.createElement("a");
        a.href = `${base_path}/browse/franchises/?id=${data.franchise.id || ""}`;
        a.className = "text-decoration-none me-1";
        a.appendChild(makeBadge(data.franchise.name, "bg-info text-dark"));
        el.appendChild(a);
        addDlRow(metaDl, "Franchise", el);
    }
}

/**
 * Render multiplayer information
 */
function renderMultiplayer(data, metaDl) {
    if (data.multiplayer_modes && data.multiplayer_modes.length > 0) {
        const mm = data.multiplayer_modes[0];
        const parts = [];
        if (mm.offlinecoopmax) parts.push(`Co-op (offline): ${mm.offlinecoopmax} players`);
        if (mm.onlinecoopmax) parts.push(`Co-op (online): ${mm.onlinecoopmax} players`);
        if (mm.offlinemax) parts.push(`Versus (offline): ${mm.offlinemax} players`);
        if (mm.onlinemax) parts.push(`Versus (online): ${mm.onlinemax} players`);
        if (parts.length > 0) {
            addDlRow(metaDl, "Multiplayer", parts.join(" · "));
        }
    }
}

function updateGameMetadata(data) {
    const canonical = document.querySelector('link[rel="canonical"]');
    if (!canonical || !data.id) return;

    const url = new URL(canonical.href);
    url.searchParams.set("id", data.id);
    canonical.href = url.href;
    const setMeta = (key, value) => {
        const selector = `meta[property="og:${key}"], meta[name="twitter:${key}"]`;
        document.querySelectorAll(selector).forEach(meta => { meta.content = value; });
    };
    setMeta("url", url.href);
    setMeta("title", document.title);
    if (data.summary) setMeta("description", data.summary.slice(0, 250));
    if (data.cover?.url) setMeta("image", igdbImageUrl(data.cover.url, "t_cover_big_2x"));
}

function renderGame(data) {
    // Title
    document.title = (data.name || "Game") + " – GameDB";

    updateGameMetadata(data);
    const gameName = data.name || "Unknown Game";
    document.getElementById("game-name").textContent = gameName;

    setupGameBanner(data);
    renderGameCover(data);
    renderGameBadges(data);

    // Metadata dl
    const metaDl = document.getElementById("game-meta");

    renderGameRatings(data, metaDl);
    renderGamePlatforms(data, metaDl);
    renderReleaseDates(data, metaDl);
    renderCompanies(data, metaDl);
    renderCollectionsAndFranchises(data, metaDl);
    renderMultiplayer(data, metaDl);

    // Summary
    if (data.summary) {
        const summarySection = document.getElementById("game-summary-section");
        summarySection.classList.remove("d-none");
        document.getElementById("game-summary").textContent = data.summary;
    }

    // Storyline
    if (data.storyline) {
        const storylineSection = document.getElementById("game-storyline-section");
        storylineSection.classList.remove("d-none");
        document.getElementById("game-storyline").textContent = data.storyline;
    }

    renderScreenshots(data);
    renderVideos(data);
    renderExternalLinks(data);
    renderCharacters(data);

    // IGDB link
    if (data.url) {
        const igdbLink = document.getElementById("game-igdb-link");
        igdbLink.href = data.url;
        igdbLink.classList.remove("d-none");
    }
}

/**
 * Render screenshots section
 */
function renderScreenshots(data) {
    if (data.screenshots && data.screenshots.length > 0) {
        const section = document.getElementById("game-screenshots-section");
        section.classList.remove("d-none");
        const container = document.getElementById("game-screenshots");

        data.screenshots.forEach((screenshot, index) => {
            const link = document.createElement("a");
            link.href = igdbImageUrl(screenshot.url, "t_screenshot_huge_2x");
            const img = document.createElement("img");
            img.src = igdbImageUrl(screenshot.url, "t_screenshot_med_2x");
            img.alt = `${data.name} screenshot ${index + 1}`;
            img.loading = "lazy";
            link.appendChild(img);
            container.appendChild(link);
        });
    }
}

/**
 * Render videos section
 */
function renderVideos(data) {
    if (data.videos && data.videos.length > 0) {
        const section = document.getElementById("game-videos-section");
        section.classList.remove("d-none");
        const container = document.getElementById("game-videos");
        data.videos.forEach(video => {
            if (!video.video_id) return;
            const col = document.createElement("div");
            col.className = "col";
            const card = document.createElement("div");
            card.className = "card h-100 border-0 shadow-sm rounded-0";
            col.appendChild(card);
            container.appendChild(col);

            // Embed YouTube video
            const embedContainer = document.createElement("div");
            embedContainer.className = "ratio ratio-16x9 rounded-0";
            const iframe = document.createElement("iframe");
            iframe.src = `https://www.youtube.com/embed/${video.video_id}`;
            iframe.title = video.name || video.title || "Video";
            iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
            iframe.allowFullscreen = true;
            iframe.loading = "lazy";
            embedContainer.appendChild(iframe);
            card.appendChild(embedContainer);

            if (video.name || video.title) {
                const cardBody = document.createElement("div");
                cardBody.className = "card-body p-2";
                const title = document.createElement("p");
                title.className = "card-text small mb-0 fw-semibold";
                title.textContent = video.name || video.title;
                cardBody.appendChild(title);
                card.appendChild(cardBody);
            }
        });
    }
}

/**
 * Render external links section
 */
function renderExternalLinks(data) {
    if (data.external_games && data.external_games.length > 0) {
        const section = document.getElementById("game-external-section");
        section.classList.remove("d-none");
        const container = document.getElementById("game-external");
        data.external_games.forEach(ext => {
            if (!ext.url && !ext.uid) return;
            const sourceName = ext.external_game_source?.name || "External";
            const a = document.createElement("a");
            a.href = ext.url || "#";
            a.target = "_blank";
            a.rel = "noopener";
            a.className = "btn btn-outline-secondary btn-sm";
            a.textContent = sourceName;
            container.appendChild(a);
        });
    }
}

/**
 * Render characters section
 */
function renderCharacters(data) {
    if (data.characters && data.characters.length > 0) {
        const section = document.getElementById("game-characters-section");
        section.classList.remove("d-none");
        const container = document.getElementById("game-characters");

        data.characters.forEach(char => {
            const col = document.createElement("div");
            col.className = "col";
            const card = document.createElement("a");
            card.href = `${base_path}/browse/characters/?id=${char.id || char}`;
            card.className = "card h-100 text-decoration-none border-0 shadow-sm";
            col.appendChild(card);
            container.appendChild(col);

            if (char.mug_shot?.url) {
                const img = document.createElement("img");
                img.className = "card-img-top rounded-top";
                img.src = igdbImageUrl(char.mug_shot.url, "t_cover_small_2x");
                img.alt = char.name || "";
                img.loading = "lazy";
                card.appendChild(img);
            } else {
                const placeholder = document.createElement("div");
                placeholder.className = "card-img-top bg-secondary d-flex align-items-center justify-content-center";
                placeholder.style.height = "120px";
                const icon = document.createElement("span");
                icon.className = "material-symbols-outlined text-white";
                icon.textContent = "person";
                placeholder.appendChild(icon);
                card.appendChild(placeholder);
            }

            if (char.name) {
                const cardBody = document.createElement("div");
                cardBody.className = "card-body p-2";
                const name = document.createElement("p");
                name.className = "card-text small mb-0 text-center";
                name.textContent = char.name;
                cardBody.appendChild(name);
                card.appendChild(cardBody);
            }
        });
    }
}

document.addEventListener("DOMContentLoaded", () => {
    loadItemDetail("games", renderGame);
});

/* istanbul ignore next */
if (typeof module !== "undefined") {
    module.exports = {
        updateGameMetadata,
        setupGameBanner,
        renderGameCover,
        renderGameBadges,
        renderGameRatings,
        renderGamePlatforms,
        renderReleaseDates,
        renderCompanies,
        renderCollectionsAndFranchises,
        renderMultiplayer,
        renderGame,
        renderScreenshots,
        renderVideos,
        renderExternalLinks,
        renderCharacters,
    };
}
