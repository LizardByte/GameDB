/**
 * @jest-environment jsdom
 */

import {
    describe,
    test,
    expect,
    jest,
    beforeEach,
    afterEach,
} from '@jest/globals';

globalThis.GAMEDB_CONFIG = { base_path: '/GameDB' };
globalThis.rankingSorter = () => () => 0;

// item_loader.js reads platforms_container at module load time via getElementById
// so we need the element in the DOM before require()
document.body.innerHTML = `
    <div id="platforms-container"></div>
    <div id="search-container"></div>
    <input id="search_term" value="" />
`;

const {
    splitString,
    fetchGameData,
    createGameCard,
    renderSearchResults,
    createPlatformBanner,
    createPlatformCardBody,
    getPlatformVersion,
    addVersionMetadataToFooter,
    addReleaseDatesToFooter,
    addMetadataItemToFooter,
    processPlatformsData,
    createPlatformCardElement,
    fetchJson,
    initializePlatformCards,
} = require('../gh-pages-template/assets/js/item_loader.js');

describe('item_loader.js', () => {
    beforeEach(() => {
        // Reset just the dynamic containers, not the full body (platforms-container needed at load time)
        const sc = document.getElementById('search-container');
        if (sc) sc.innerHTML = '';
        const st = document.getElementById('search_term');
        if (st) st.value = '';
        const pc = document.getElementById('platforms-container');
        if (pc) pc.innerHTML = '';
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    describe('splitString', () => {
        test('returns string as-is when short', () => {
            expect(splitString('hello')).toEqual(['hello']);
        });

        test('returns [undefined] for undefined', () => {
            expect(splitString(undefined)).toEqual([undefined]);
        });

        test('splits at word boundary when longer than 200 chars', () => {
            const long = 'word '.repeat(50); // 250 chars
            const result = splitString(long);
            expect(result).toHaveLength(2);
            expect(result[0].length).toBeLessThanOrEqual(200);
            expect(result[1]).toBe(long);
        });
    });

    describe('fetchGameData', () => {
        test('fetches and returns game data on success', async () => {
            globalThis.fetch = jest.fn().mockResolvedValue({
                ok: true,
                json: () => Promise.resolve({ name: 'Halo' }),
            });
            const result = await fetchGameData(1, 'Halo');
            expect(result).toEqual({ id: 1, game: { name: 'Halo' } });
        });

        test('returns fallback with gameName when response is not ok', async () => {
            globalThis.fetch = jest.fn().mockResolvedValue({ ok: false });
            const result = await fetchGameData(2, 'Fallback Game');
            expect(result).toEqual({ id: 2, game: { name: 'Fallback Game' } });
        });

        test('returns fallback with gameName when fetch rejects', async () => {
            globalThis.fetch = jest.fn().mockRejectedValue(new Error('Network error'));
            const result = await fetchGameData(3, 'Error Game');
            expect(result).toEqual({ id: 3, game: { name: 'Error Game' } });
        });
    });

    describe('fetchJson', () => {
        test('fetches JSON with no-store cache behavior', async () => {
            globalThis.fetch = jest.fn().mockResolvedValue({
                json: () => Promise.resolve({ ok: true }),
            });
            await expect(fetchJson('/data.json')).resolves.toEqual({ ok: true });
            expect(globalThis.fetch).toHaveBeenCalledWith('/data.json', { cache: 'no-store' });
        });
    });

    describe('createGameCard', () => {
        test('renders card with cover image', () => {
            const col = createGameCard(1, {
                name: 'Test Game',
                cover: { url: '//images.igdb.com/igdb/image/upload/t_thumb/cover.jpg' },
            });
            expect(col.querySelector('img')).not.toBeNull();
            expect(col.querySelector('img').src).toContain('t_cover_big_2x');
        });

        test('renders placeholder when no cover', () => {
            const col = createGameCard(2, { name: 'No Cover' });
            expect(col.querySelector('img')).toBeNull();
            expect(col.querySelector('.material-symbols-outlined')).not.toBeNull();
        });

        test('renders platforms with release years when allPlatforms provided', () => {
            const allPlatforms = { '1': { name: 'PC' }, '2': { name: 'PS5' }, '3': { name: 'Xbox' }, '4': { name: 'Switch' } };
            const col = createGameCard(3, {
                name: 'Multi Platform',
                platforms: [1, 2, 3, 4],
                release_dates: [
                    { platform: 1, y: 2020 },
                    { platform: 2, y: 2021 },
                    { platform: 1, y: 2019 }, // earlier year replaces
                    { platform: 2, y: 2022 }, // later year does NOT replace (covers false branch of rd.y < platformYears)
                ],
            }, allPlatforms);
            // Should show first 3 platforms + "+1 more"
            const badges = col.querySelectorAll('.badge');
            expect(badges).toHaveLength(4); // 3 platforms + "+1 more"
            expect(col.textContent).toContain('+1 more');
        });

        test('renders platforms without release year when no release dates', () => {
            const allPlatforms = { '1': { name: 'PC' } };
            const col = createGameCard(4, {
                name: 'PC Game',
                platforms: [1],
            }, allPlatforms);
            expect(col.textContent).toContain('PC');
        });

        test('uses platform ID as name when platform not in allPlatforms', () => {
            const col = createGameCard(5, {
                name: 'Unknown Platform Game',
                platforms: [999],
            }, {});
            expect(col.textContent).toContain('999');
        });
    });

    describe('renderSearchResults', () => {
        test('appends game cards to row', () => {
            const row = document.createElement('div');
            renderSearchResults(
                [{ id: 1, game: { name: 'Game A' } }, { id: 2, game: { name: 'Game B' } }],
                row,
                null,
            );
            expect(row.children).toHaveLength(2);
        });
    });

    describe('createPlatformBanner', () => {
        test('creates banner with screenscraper image', () => {
            const banner = createPlatformBanner({ screenscraper_id: 123, screenscraper_region: 'us', id: 1 }, '/test');
            expect(banner.src).toContain('screenscraper.fr');
            expect(banner.src).toContain('123');
            expect(banner.className).toBe('platform-logo');
        });

        test('requests a transparent IGDB logo and names the link', () => {
            const banner = createPlatformBanner({
                name: 'Xbox Series X|S',
                screenscraper_id: null,
                screenscraper_region: null,
                platform_logo: { url: '//images.igdb.com/igdb/image/upload/t_thumb/logo.jpg' },
                id: 1,
            }, '/test');
            expect(banner.src).toBe('https://images.igdb.com/igdb/image/upload/t_720p/logo.webp');
            expect(banner.alt).toBe('Xbox Series X|S');
            expect(banner.loading).toBe('lazy');
        });

        test('creates placeholder when no images', () => {
            const banner = createPlatformBanner({ screenscraper_id: null, screenscraper_region: null, id: 1 }, '/test');
            expect(banner.src).toContain('no-logo.png');
            expect(banner.className).toBe('platform-logo');
        });
    });

    describe('createPlatformCardBody', () => {
        test('creates card body with title and link', () => {
            const body = createPlatformCardBody({ id: 1, name: 'PS5', url: 'https://igdb.com' }, '/test');
            expect(body.textContent).toContain('PS5');
            expect(body.textContent).toContain('View on IGDB');
            expect(body.querySelector('a').href).toContain('id=1');
        });

        test('includes game count (plural)', () => {
            const body = createPlatformCardBody({ id: 1, name: 'PS5', url: '', game_count: 42 }, '/test');
            expect(body.textContent).toContain('42 games');
        });

        test('includes game count (singular)', () => {
            const body = createPlatformCardBody({ id: 1, name: 'PS5', url: '', game_count: 1 }, '/test');
            expect(body.textContent).toContain('1 game');
            expect(body.textContent).not.toContain('1 games');
        });
    });

    describe('getPlatformVersion', () => {
        test('returns null when no versions', () => {
            expect(getPlatformVersion({ versions: [] })).toBeNull();
            expect(getPlatformVersion({ category: 1 })).toBeNull();
        });

        test('returns last version for OS (category 4)', () => {
            const p = { category: 4, versions: [{ name: 'v1' }, { name: 'v3' }] };
            expect(getPlatformVersion(p).name).toBe('v3');
        });

        test('returns first version for Console (category 1)', () => {
            const p = { category: 1, versions: [{ name: 'Original' }, { name: 'Slim' }] };
            expect(getPlatformVersion(p).name).toBe('Original');
        });
    });

    describe('addVersionMetadataToFooter', () => {
        const regionMap = { north_america: { code: '🇺🇸', size: 'fs-2' } };
        const iconMap = {
            cpu: 'memory',
            platform_version_release_dates: null,
            summary: null,
        };

        test('adds cpu metadata item', () => {
            const para = document.createElement('p');
            const footer = document.createElement('div');
            addVersionMetadataToFooter({ cpu: 'Intel 486' }, para, footer, {}, regionMap, iconMap);
            expect(footer.textContent).toContain('Intel 486');
        });

        test('sets summary on card_paragraph when platform has no summary', () => {
            const para = document.createElement('p');
            const footer = document.createElement('div');
            addVersionMetadataToFooter({ summary: 'Version summary' }, para, footer, {}, regionMap, iconMap);
            expect(para.textContent).toContain('Version summary');
        });

        test('skips summary when platform already has summary', () => {
            const para = document.createElement('p');
            const footer = document.createElement('div');
            addVersionMetadataToFooter(
                { summary: 'Version summary' },
                para, footer,
                { summary: 'Platform summary' }, // platform has its own summary
                regionMap, iconMap,
            );
            expect(para.textContent).toBe('');
        });

        test('adds release dates to footer', () => {
            const para = document.createElement('p');
            const footer = document.createElement('div');
            addVersionMetadataToFooter(
                { platform_version_release_dates: [{ release_region: { region: 'north_america' }, human: 'Nov 2001' }] },
                para, footer, {}, regionMap, iconMap,
            );
            expect(footer.textContent).toContain('Nov 2001');
        });

        test('skips keys not present in version', () => {
            const para = document.createElement('p');
            const footer = document.createElement('div');
            addVersionMetadataToFooter({}, para, footer, {}, regionMap, iconMap);
            expect(footer.children).toHaveLength(0);
        });

        test('skips metadata key when it has null icon and is not a special key', () => {
            const para = document.createElement('p');
            const footer = document.createElement('div');
            // 'media' key has a value but null icon in the map passed
            const customIconMap = { media: null, platform_version_release_dates: null, summary: null };
            addVersionMetadataToFooter({ media: 'Blu-ray' }, para, footer, {}, regionMap, customIconMap);
            // Should not add to footer since icon is null and not a special key
            expect(footer.children).toHaveLength(0);
        });
    });

    describe('addReleaseDatesToFooter', () => {
        test('adds release dates with regions', () => {
            const footer = document.createElement('div');
            addReleaseDatesToFooter(
                [
                    { release_region: { region: 'north_america' }, human: 'Nov 15, 2013' },
                    { release_region: { region: 'unknown_region' }, y: 2014 },
                    { release_region: null, human: null, y: 2015 },
                ],
                footer,
                { north_america: { code: '🇺🇸', size: 'fs-2' } },
            );
            expect(footer.textContent).toContain('Nov 15, 2013');
            expect(footer.textContent).toContain('2015');
        });

        test('renders empty string when release date has no human or y', () => {
            const footer = document.createElement('div');
            addReleaseDatesToFooter(
                [{ release_region: null, human: null, y: null }],
                footer,
                {},
            );
            // Should render the div without crashing
            expect(footer.querySelector('div')).not.toBeNull();
        });
    });

    describe('addMetadataItemToFooter', () => {
        test('adds metadata item with icon', () => {
            const footer = document.createElement('div');
            addMetadataItemToFooter('cpu', 'Intel Core i7', footer, 'memory');
            expect(footer.textContent).toContain('Intel Core i7');
            expect(footer.querySelector('.material-symbols-outlined').textContent).toBe('memory');
        });
    });

    describe('processPlatformsData', () => {
        test('maps screenscraper IDs from xref', () => {
            const result = processPlatformsData(
                { ps5: { id: 167, name: 'PS5' }, xbox: { id: 169, name: 'Xbox' } },
                { ps5: { ids: { igdb: 167, screenscraper: 1000 }, variables: { screenscraper: { region: 'us' } } } },
            );
            expect(result[0].screenscraper_id).toBe(1000);
            expect(result[0].screenscraper_region).toBe('us');
            expect(result[1].screenscraper_id).toBeNull();
        });
    });

    describe('createPlatformCardElement', () => {
        const regionMap = { north_america: { code: '🇺🇸', size: 'fs-2' } };
        const iconMap = { cpu: 'memory', platform_version_release_dates: null, summary: null };

        test('creates full card with version metadata', () => {
            const platform = {
                id: 1,
                name: 'PS5',
                url: 'https://igdb.com',
                summary: 'A great console.',
                category: 1,
                screenscraper_id: null,
                screenscraper_region: null,
                versions: [{ name: 'Launch', cpu: 'AMD Zen 2' }],
            };
            const col = createPlatformCardElement(platform, regionMap, iconMap, '/test');
            expect(col.textContent).toContain('PS5');
            expect(col.textContent).toContain('AMD Zen 2');
        });

        test('creates card without version when no versions', () => {
            const platform = {
                id: 2, name: 'Switch', url: '', summary: 'Nintendo Switch.',
                screenscraper_id: 555, screenscraper_region: 'us',
                platform_logo: { url: '//images.igdb.com/t_thumb/sw.jpg' },
            };
            const col = createPlatformCardElement(platform, regionMap, iconMap, '/test');
            expect(col.textContent).toContain('Switch');
        });
    });

    describe('initializePlatformCards', () => {
        test('loads cross-reference before rendering platform cards', async () => {
            globalThis.fetch = jest.fn(url => Promise.resolve({
                json: () => Promise.resolve(
                    url.includes('cross-reference')
                        ? { pc: { ids: { igdb: 1, screenscraper: 123 }, variables: { screenscraper: { region: 'us' } } } }
                        : { '1': { id: 1, name: 'PC', url: 'https://igdb.com', summary: 'Personal computer.' } },
                ),
            }));

            await initializePlatformCards();

            expect(globalThis.fetch).toHaveBeenNthCalledWith(
                1,
                'http://localhost/GameDB/platforms/cross-reference.json',
                { cache: 'no-store' },
            );
            expect(globalThis.fetch).toHaveBeenNthCalledWith(
                2,
                'http://localhost/GameDB/platforms/all.json',
                { cache: 'no-store' },
            );
            expect(document.getElementById('platforms-container').textContent).toContain('PC');
        });
    });

    describe('run_search', () => {
        const input = document.getElementById('search_term');
        const container = document.getElementById('search-container');
        const flushPromises = () => new Promise(resolve => setTimeout(resolve, 0));
        const response = data => ({ ok: true, json: async () => data });
        const pagedTitles = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [i + 1, `Game ${i + 1}`]));
        let run_search;
        let clearSearch;
        let worker;

        beforeEach(() => {
            // Connect the actual worker and page handlers, with a fresh index for each test.
            jest.isolateModules(() => {
                require('../gh-pages-template/assets/js/search-worker.js');
                ({ run_search, clearSearch } = require('../gh-pages-template/assets/js/item_loader.js'));
            });
            worker = { postMessage: data => globalThis.onmessage({ data }), terminate: jest.fn() };
            globalThis.Worker = jest.fn().mockImplementation(() => worker);
            jest.spyOn(globalThis, 'postMessage').mockImplementation(data => worker.onmessage({ data }));
            globalThis.fetch = jest.fn();
        });

        afterEach(() => {
            globalThis.onmessage = null;
            delete globalThis.Worker;
        });

        function serveTitles(titles) {
            globalThis.fetch.mockImplementation(async url => {
                if (url === '../../game-titles.json') return response(titles);
                if (url.endsWith('/platforms/all.json')) return response({});
                return { ok: false };
            });
        }

        async function search(term) {
            input.value = term;
            run_search();
            await flushPromises();
        }

        test.each([
            ['Light 2', '102584', 'Dying Light 2: Stay Human'],
            ['Us the Moon', '20326', 'Deliver Us the Moon'],
            ['LiGhT—2', '102584', 'Dying Light 2: Stay Human'],
            ['ght2:STAY', '102584', 'Dying Light 2: Stay Human'],
            ['ゼルダ', '17', 'ゲーム：ゼルダの伝説'],
        ])('finds %s outside the query prefix bucket', async (term, id, title) => {
            serveTitles({ [id]: title });
            await search(term);
            expect(globalThis.Worker).toHaveBeenCalledWith('/GameDB/assets/js/search-worker.js');
            expect(container.querySelector('.card-title').textContent).toBe(title);
            expect(container.querySelector('a').href).toContain(`/GameDB/browse/games/?id=${id}`);
            expect(globalThis.fetch).toHaveBeenCalledTimes(3);
            expect(globalThis.fetch).toHaveBeenLastCalledWith(`http://localhost/GameDB/games/${id}.json`);
        });

        test('empty, punctuation-only and short searches do not fetch the index', async () => {
            await search('   ');
            expect(container.textContent).toBe('');
            await search('!!!');
            expect(container.textContent).toContain('at least two');
            await search('a.');
            expect(container.textContent).toContain('at least two');
            await search('𐐀');
            expect(container.textContent).toContain('at least two');
            expect(globalThis.fetch).not.toHaveBeenCalled();
        });

        test('loads the index once and ranks exact and prefix matches before substrings', async () => {
            serveTitles({ 1: 'Super Halo', 2: 'Halo 2', 3: 'HALO' });
            input.value = 'halo';
            run_search();
            expect(container.textContent).toContain('Searching');
            await flushPromises();
            const names = Array.from(container.querySelectorAll('.card-title'), el => el.textContent);
            expect(names).toEqual(['HALO', 'Halo 2', 'Super Halo']);
            expect(container.querySelector('button')).toBeNull();
            await search('missing');
            expect(container.textContent).toContain('No games found');
            expect(container.querySelector('.text-danger')).toBeNull();
            expect(globalThis.fetch).toHaveBeenCalledTimes(5);
            expect(globalThis.Worker).toHaveBeenCalledTimes(1);
        });

        test('only requests details for the visible page and supports returning to page one', async () => {
            serveTitles(pagedTitles);
            await search('game');
            expect(container.textContent).toContain('Page 1 of 2');
            expect(container.querySelectorAll('a')).toHaveLength(24);
            expect(globalThis.fetch).toHaveBeenCalledTimes(26);
            expect(globalThis.fetch).not.toHaveBeenCalledWith(expect.stringContaining('/games/25.json'));
            const [previous, next] = container.querySelectorAll('button');
            expect(previous.disabled).toBe(true);
            next.click();
            await flushPromises();
            expect(container.textContent).toContain('Page 2 of 2');
            expect(container.querySelectorAll('a')).toHaveLength(1);
            expect(container.querySelector('.card-title').textContent).toBe('Game 25');
            expect(container.querySelectorAll('button')[1].disabled).toBe(true);
            expect(globalThis.fetch).toHaveBeenCalledTimes(28);
            container.querySelector('button').click();
            await flushPromises();
            expect(container.textContent).toContain('Page 1 of 2');
        });

        test('keeps focus in the results when moving forward and back', async () => {
            serveTitles(pagedTitles);
            input.focus();
            await search('game');
            expect(document.activeElement).toBe(input);

            for (const label of ['Next', 'Previous']) {
                const button = Array.from(container.querySelectorAll('button')).find(el => el.textContent === label);
                button.focus();
                expect(document.activeElement).toBe(button);
                button.click();
                expect(document.activeElement).toBe(container);
                await flushPromises();
                expect(document.activeElement).toBe(container);
                expect(container.tabIndex).toBe(-1);
            }
        });

        test('allows the HTTP cache to serve platform data across pages and searches', async () => {
            serveTitles(pagedTitles);
            await search('game');
            container.querySelector('button:enabled').click();
            await flushPromises();
            await search('game 25');

            const cacheModes = globalThis.fetch.mock.calls
                .filter(([url]) => url.endsWith('/platforms/all.json'))
                .map(([, options]) => options?.cache ?? 'default');
            expect(cacheModes).toEqual(['default', 'default', 'default']);
        });

        test('only the latest query uses the shared in-flight index', async () => {
            serveTitles({ 1: 'Halo', 2: 'Mario' });
            input.value = 'halo';
            run_search();
            await search('mario');
            expect(container.textContent).toContain('Mario');
            expect(container.textContent).not.toContain('Halo');
            expect(globalThis.fetch).toHaveBeenCalledTimes(3);
        });

        test.each([0, 1, 2])('ignores results cleared during fetch %i', async stage => {
            const pending = Promise.withResolvers();
            const requests = [response({ 1: 'Halo' }), response({}), response({ name: 'Halo' })];
            const deferred = requests[stage];
            requests[stage] = pending.promise;
            globalThis.fetch.mockImplementation(async () => requests.shift());
            await search('halo');
            clearSearch();
            pending.resolve(deferred);
            await flushPromises();
            expect(container.textContent).toBe('');
            expect(globalThis.fetch).toHaveBeenCalledTimes(stage + 1);
        });

        test('retries after missing, offline and unreadable indexes', async () => {
            globalThis.fetch.mockResolvedValueOnce({ ok: false })
                .mockRejectedValueOnce(new Error('Offline'))
                .mockResolvedValueOnce({ ok: true, json: async () => { throw new Error('Invalid JSON'); } })
                .mockResolvedValueOnce(response({}));
            for (let i = 0; i < 3; i++) {
                await search('halo');
                expect(container.querySelector('.text-danger').textContent).toContain('try again');
            }
            await search('halo');
            expect(container.textContent).toContain('No games found');
        });

        test('recovers from worker startup failures and keeps a cleared search empty', async () => {
            globalThis.Worker.mockImplementationOnce(() => { throw new Error('Unavailable'); });
            await search('halo');
            expect(container.querySelector('.text-danger').textContent).toContain('Unable to start');
            worker.postMessage = jest.fn();
            await search('halo');
            worker.onerror();
            expect(worker.terminate).toHaveBeenCalled();
            expect(container.textContent).toContain('Unable to start');
            await search('halo');
            clearSearch();
            worker.onerror();
            expect(container.textContent).toBe('');
        });

        test.each(['network', 'json'])('renders game data after platform %s failure', async failure => {
            globalThis.fetch.mockResolvedValueOnce(response({ 10: 'Mario' }));
            if (failure === 'network') globalThis.fetch.mockRejectedValueOnce(new Error('Offline'));
            else globalThis.fetch.mockResolvedValueOnce({ json: async () => { throw new Error('Invalid JSON'); } });
            globalThis.fetch.mockResolvedValueOnce(response({ name: 'Mario', platforms: [6] }));
            await search('mario');
            expect(container.querySelector('a').textContent).toContain('Mario');
            expect(container.querySelector('.text-danger')).toBeNull();
            expect(globalThis.fetch).toHaveBeenCalledTimes(3);
        });

        test.each([true, false])('shows rendering errors with platform fetch success=%s', async available => {
            globalThis.fetch.mockResolvedValueOnce(response({ 1: 'Halo' }));
            if (available) globalThis.fetch.mockResolvedValueOnce(response({}));
            else globalThis.fetch.mockRejectedValueOnce(new Error('Offline'));
            globalThis.fetch.mockResolvedValueOnce(response({ name: 'Halo' }));
            const createElement = document.createElement.bind(document);
            jest.spyOn(document, 'createElement').mockImplementation(tagName => {
                if (tagName === 'a') throw new Error('Rendering failed');
                return createElement(tagName);
            });
            await search('halo');
            expect(container.querySelector('.text-danger').textContent).toBe('Search failed: Rendering failed');
            expect(globalThis.fetch).toHaveBeenCalledTimes(3);
        });
    });
});
