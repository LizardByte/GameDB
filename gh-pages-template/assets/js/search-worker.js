// Keep the full title list and normalization work off the UI thread.
const pageSize = 24;
let indexPromise;
let latestRequest;

/** Use identical Unicode and punctuation handling for titles and search terms. */
function normalizeTitle(title) {
    return title.normalize("NFKC").toLowerCase().replaceAll(/[^\p{L}\p{N}\p{M}]/gu, "");
}

async function loadIndex() {
    const response = await fetch("../../game-titles.json");
    if (!response.ok) throw new Error("Could not load game titles.");
    const titles = await response.json();
    return Object.keys(titles).map(id => ({ id, name: titles[id], key: normalizeTitle(titles[id]) }));
}

/** Rank in one pass and send only one page across the worker boundary. */
function findPage(titles, query, page) {
    const exact = [];
    const prefixes = [];
    const other = [];
    for (const game of titles) {
        if (game.key === query) exact.push(game);
        else if (game.key.startsWith(query)) prefixes.push(game);
        else if (game.key.includes(query)) other.push(game);
    }
    const matches = exact.concat(prefixes, other);
    const start = page * pageSize;
    return {
        total: matches.length,
        pages: Math.ceil(matches.length / pageSize),
        games: matches.slice(start, start + pageSize),
    };
}

globalThis.onmessage = async ({ data: { requestId, term, page } }) => {
    latestRequest = requestId;
    const query = normalizeTitle(term);
    if (Array.from(query.replaceAll(/\p{M}/gu, "")).length < 2) {
        globalThis.postMessage({ requestId, message: "Enter at least two letters or numbers." });
        return;
    }

    try {
        indexPromise ??= loadIndex();
        const titles = await indexPromise;
        if (latestRequest !== requestId) return;
        globalThis.postMessage({ requestId, ...findPage(titles, query, page) });
    } catch {
        indexPromise = undefined;
        globalThis.postMessage({ requestId, error: "Unable to load game titles. Please try again." });
    }
};
