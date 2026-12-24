<div align="center">
  <img
    src="https://raw.githubusercontent.com/LizardByte/.github/refs/heads/master/branding/logos/logo.svg"
    alt="LizardByte icon"
    width="256"
  />
  <h1 align="center">GameDB</h1>
  <h4 align="center">Video game database based on IGDB.</h4>
</div>

<div align="center">
  <a href="https://github.com/LizardByte/GameDB/actions/workflows/ci-tests.yml?query=branch%3Amaster"><img src="https://img.shields.io/github/actions/workflow/status/lizardbyte/gamedb/ci-tests.yml.svg?branch=master&label=CI&logo=github&style=for-the-badge" alt="CI"></a>
  <a href="https://github.com/LizardByte/GameDB/actions/workflows/update-db.yml?query=branch%3Amaster"><img src="https://img.shields.io/github/actions/workflow/status/lizardbyte/gamedb/update-db.yml.svg?branch=master&label=update%20db&logo=github&style=for-the-badge" alt="Update DB"></a>
  <a href="https://codecov.io/gh/LizardByte/GameDB"><img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fapp.lizardbyte.dev%2Fdashboard%2Fshields%2Fcodecov%2FGameDB.json&style=for-the-badge&logo=codecov" alt="Codecov"></a>
  <a href="https://sonarcloud.io/project/overview?id=LizardByte_GameDB"><img src="https://img.shields.io/sonar/quality_gate/LizardByte_GameDB?server=https%3A%2F%2Fsonarcloud.io&style=for-the-badge&logo=sonarqubecloud&label=sonarcloud" alt="SonarCloud"></a>
</div>

---

<div align="center">
  <a href="https://app.lizardbyte.dev/GameDB/characters/all.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapp.lizardbyte.dev%2FGameDB%2Fstats.json&query=%24.characters&label=characters&style=for-the-badge&color=blue" alt="Characters"></a>
  <a href="https://app.lizardbyte.dev/GameDB/collections/all.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapp.lizardbyte.dev%2FGameDB%2Fstats.json&query=%24.collections&label=collections&style=for-the-badge&color=blue" alt="Collections"></a>
  <a href="https://app.lizardbyte.dev/GameDB/franchises/all.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapp.lizardbyte.dev%2FGameDB%2Fstats.json&query=%24.franchises&label=franchises&style=for-the-badge&color=blue" alt="Franchises"></a>
  <a href="https://app.lizardbyte.dev/GameDB/games"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapp.lizardbyte.dev%2FGameDB%2Fstats.json&query=%24.games&label=games&style=for-the-badge&color=blue" alt="Games"></a>
  <a href="https://app.lizardbyte.dev/GameDB/platforms/all.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapp.lizardbyte.dev%2FGameDB%2Fstats.json&query=%24.platforms&label=platforms&style=for-the-badge&color=blue" alt="Platforms"></a>
  <a href="https://app.lizardbyte.dev/GameDB/videos"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fapp.lizardbyte.dev%2FGameDB%2Fstats.json&query=%24.videos&label=videos&style=for-the-badge&color=blue" alt="Videos"></a>
</div>

## Overview

GameDB is a database of games, platforms, characters, collections, franchises, and videos sourced from
[IGDB](https://www.igdb.com) and published as a static JSON API via
[GitHub Pages](https://lizardbyte.github.io/GameDB). Video metadata is enriched with data from the YouTube API.

The data is intended to be consumed by [LizardByte](https://app.lizardbyte.dev) projects such as
[Sunshine](https://github.com/LizardByte/Sunshine).

## Data

The database is updated automatically on a schedule via the [update-db](.github/workflows/update-db.yml) workflow.
Production builds store the generated JSON on the `database` branch. PresetDB reads the PC game records
from that branch. GitHub Actions deploys the site and the same JSON directly to GitHub Pages at
`https://app.lizardbyte.dev/GameDB/`.

| Endpoint          | Description                                           | URL                                                                          |
|-------------------|-------------------------------------------------------|------------------------------------------------------------------------------|
| Game titles       | Original titles keyed by game ID                      | `https://app.lizardbyte.dev/GameDB/game-titles.json`                         |
| Buckets           | Game name search index, split by first two characters | `https://app.lizardbyte.dev/GameDB/buckets/<bucket>.json`                    |
| Localized buckets | Optional regional game title search index             | `https://app.lizardbyte.dev/GameDB/buckets/localized/<region>/<bucket>.json` |
| Store ID index    | Native Steam/GOG IDs to candidate game IDs            | `https://app.lizardbyte.dev/GameDB/store-index/v1/<store>/<shard>.json`      |
| Store index info  | Version, shard algorithm and coverage counts          | `https://app.lizardbyte.dev/GameDB/store-index/v1/manifest.json`             |
| Characters        | Individual character details and all characters       | `https://app.lizardbyte.dev/GameDB/characters/<id>.json`                     |
| Collections       | Individual collection details and all collections     | `https://app.lizardbyte.dev/GameDB/collections/<id>.json`                    |
| Franchises        | Individual franchise details and all franchises       | `https://app.lizardbyte.dev/GameDB/franchises/<id>.json`                     |
| Games             | Individual game details (no aggregate `all.json`)     | `https://app.lizardbyte.dev/GameDB/games/<id>.json`                          |
| Platforms         | Individual platform details and all platforms         | `https://app.lizardbyte.dev/GameDB/platforms/<id>.json`                      |
| Videos            | Individual YouTube video metadata                     | `https://app.lizardbyte.dev/GameDB/videos/<id>.json`                         |
| Stats             | Total item counts per category                        | `https://app.lizardbyte.dev/GameDB/stats.json`                               |

`all.json` files (e.g. `characters/all.json`) contain a summary of every item in that category as a single
dictionary keyed by ID.

The site loads `game-titles.json` once per page in a web worker on the first search with at least two
letters or numbers. It searches anywhere in the original title, ignoring case, spacing and punctuation.
Exact matches appear first, followed by prefixes and other substrings. Only the 24 games on the current
results page need detail requests.

Buckets are used as a lightweight search index for game names. Each bucket file is named after the first two
alphanumeric characters of the game name (lowercased), e.g. `ha.json` for games starting with "Ha" such as
*Halo*. Games whose names contain a space as the second character are put into a bucket named after the first
character. Games whose names do not start with two alphanumeric characters are grouped into `@.json`. Each bucket
contains a dictionary of `{ id: { name } }` entries, keeping individual files small for fast lookups.

### Optional game title and cover localization

Individual game records retain their original `name` and may also contain IGDB's `game_localizations` array.
Each localization has a `name`, an optional `cover.url`, and a `region` with an `identifier`, `name`, and `category`.
Use the localized cover URL when present, falling back to the game's original `cover.url` otherwise. IGDB regions can
represent a locale or a continent, so the identifier should be used as supplied by IGDB rather than assumed to be
a language code. If a game has no localization for the desired region, use its original `name`.

Localized titles are indexed separately under `buckets/localized/<region>/<bucket>.json`. The region path component
is the lowercased `region.identifier`. A localized bucket uses the first two Unicode alphanumeric characters of the
localized title, lowercased, ignoring punctuation and spaces; titles with no alphanumeric characters use `@`.
Bucket entries keep the familiar `{ id: { name } }` shape, with `name` set to the localized title. Only games with
a title for that region appear in its buckets. To search both translated and original titles, search the selected
region's bucket and the original bucket, then deduplicate results by game ID.

The existing game `name`, bucket URLs, and original bucket contents remain available without selecting a region.

### Optional native store ID index

The reverse index uses the same IGDB external game links already returned for game records. It does not
search storefronts or infer IDs by title.

- Read `store-index/v1/manifest.json` first. Version 1 reports `schema_version: 1`,
  `shards_per_store: 256`, and `shard_algorithm: "uid-sha256-first-byte-hex"`. Each entry in `stores`
  identifies its `external_game_source_id` and `uid_count` (number of distinct indexed native IDs).
  Use the index only when the schema and shard algorithm are supported, `partial` is false
  (test-mode builds are partial), and the desired store has a nonzero `uid_count`.
- Store names are `steam` (IGDB external game source 1, unsigned 32-bit app ID) and `gog` (source 5,
  unsigned 64-bit product ID). IDs are positive decimal strings without leading zeroes.
- Each store has 256 two-digit lowercase hexadecimal shards (`00` through `ff`). Hash the
  canonical decimal ID string (ASCII) with SHA-256 and format the first digest byte as two lowercase
  hexadecimal digits. Steam app ID 400 (Portal) belongs to shard `26`. This avoids the even-shard
  skew that a plain modulo rule would cause for Steam app IDs that are multiples of 10.
- Each shard maps native ID strings to **arrays** of game IDs, for example `{"400":[71]}`. A duplicate
  store link can refer to more than one game record; ambiguity is preserved rather than overwritten.
- All shards, including empty objects, are published. A missing key is not evidence of identity
  absence in the storefront; IGDB external link coverage is incomplete. A missing manifest/shard
  or temporarily unavailable service should trigger the caller's normal fallback, not a permanent
  negative cache.
- Recheck the native ID in every selected `games/<id>.json` row and handle conflicting candidates
  explicitly. The index is a candidate locator, not a permission to merge metadata blindly.

Epic is not indexed here because Epic offer IDs cannot be assumed to be the same as a library
client's Legendary artifact or catalog item IDs.

## Development

Code contributors can use the [Developer Setup](docs/developerSetup.md) guide.
