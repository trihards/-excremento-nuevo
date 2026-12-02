# Excremento Nuevo

A deterministic static music dispatch, published at https://trihards.github.io/-excremento-nuevo/. The homepage shows the latest issue in full; older issues and RSS remain available. GitHub Actions collects public music links and publishes weekly without an AI service, API key, or an open chat. The repository is public.

## Run

Node.js 22+ and Python 3 (standard libraries only). No package installation is needed.

```sh
npm test
npm run validate
npm run build -- --base-url https://example.org/
```

The URL above is a placeholder. Supply the eventual canonical public URL, including a trailing slash and any hosting subpath. `dist/` must not already exist: each build writes a fresh staged directory and promotes it only after successful validation and rendering. Use `--out` with a fresh path for subsequent builds. Invalid input exits nonzero, without printing private values.

A synthetic local preview:

```sh
npm run build -- --input tests/fixtures --out preview-output --base-url https://example.org/
python3 -m http.server 8000 --bind 127.0.0.1 --directory preview-output
```

Open `http://127.0.0.1:8000/`. The fixture is entirely invented and never included by the default production build. Keep preview-output untracked or choose an output outside the checkout.

## Content contract

Only `content/issues/*.json` is read by default, without recursion. It contains public-source dispatches and automatically collected weekly crate notes. `schemas/issue.schema.json` defines the issue contract. `tests/fixtures/synthetic-issue.json` is a complete example.

Each issue has schema version 1, a unique stable lowercase slug, a real ISO date, title, introduction, `audience: public`, `provenance: public-sources`, and 1–30 music entries. Each entry contains artist, title, description and a canonical HTTPS source URL. All other fields are rejected. Plain text is escaped; HTML and Markdown are never interpreted. Dates are editorial publication dates at midnight UTC; placing an issue in this folder includes it immediately, even if its date is in the future. This is not a scheduling queue.

The validator reads the schema itself and implements only the small vocabulary that it uses. Unknown keywords/types/formats fail closed. It is not a general JSON Schema implementation. The custom `public-https` format, privacy heuristics, duplicate checks, and real-calendar validation are additional application rules. External schema validators must implement that custom format or also run `npm run validate`.

## Output and determinism

- Index, one stable page per issue, RSS 2.0, local CSS, robots.txt, .nojekyll and optional host security headers.
- Newest issue date first; ties sorted by slug. Entry order preserves editorial order.
- Feed timestamps derive only from issue dates; empty feeds omit build dates.
- Identical inputs and base URL produce identical UTF-8 bytes regardless of input file order, clock, timezone or locale.
- No dependency downloads, runtime fetches, JavaScript, analytics, cookies, external fonts, images or embeds.
- Only generated files enter the output. Source, handoff JSON, fixtures, git metadata and chat data are never copied.
- Builds refuse an existing output, overlapping source/output paths, symbolic-link input files, non-JSON issue-directory entries and oversized issue files.

## Privacy boundary

Use only public music reporting and public release links. Do not put personal contact details, account identifiers, private conversations, listening histories or secrets in issue content. The markers `public` and `public-sources` declare the producer's contract; they are not proof of provenance.

The application rejects common email/phone/SSN/token patterns and private-chat links. URLs reject credentials, query strings, fragments, non-HTTPS schemes, IP addresses, local/internal host spellings, private code/chat hosts, unsafe encoding and ambiguous spelling. URLs are validated without fetching them. DNS, redirect destinations and whether an arbitrary remote page is actually public are not verified. Conservative checks may reject legitimate text or links; choose clean canonical public links instead of weakening checks silently.

Pattern checks cannot detect every personal name, address, opaque identifier, secret, or private anecdote. Automated publication must keep private sources out of the producer's inputs and enforce approved public sources upstream. Public artist/release names are intended editorial content. Tests use synthetic fixtures. The producer imports no chat transcript or private account data. HTML escaping and URL validation are defense in depth, not anonymization.

## Automatic weekly publishing

The public site and RSS are hosted on GitHub Pages, using Actions as the Pages source. `.github/workflows/pages.yml` runs every Wednesday at 17:17 UTC (09:17 Pacific standard time / 10:17 daylight time), on main updates, and through Actions → Build and publish Pages → Run workflow. GitHub may delay scheduled runs.

The producer reads the public RSS feed at `https://aquariumdrunkard.com/feed/`, with `https://daily.bandcamp.com/feed` as an approved fallback if the primary feed is unavailable or empty. Bandcamp currently returns an HTML response to some GitHub runners, so it is not the primary source. It gathers up to five recent, previously unlinked music stories. Only headlines, canonical source links and source publication dates are imported. Article bodies, images, embeds, authors, comments and account data are not imported. Each entry explicitly credits its source and does not claim to be original criticism or personal listening recommendations. Manually written dispatches can still be added alongside these roundups.

Each Wednesday starts one edition. A successful edition is immutable: later runs in that week skip it. With no eligible links, no empty issue is created. On total feed/network failure, the refresh fails and commits nothing. Scheduled failures leave the existing live site available; pushes can still publish already-validated manual content. Validation failures prevent deployment. See the Actions run for diagnostics and rerun after the source recovers. GitHub workflow-failure notifications can be enabled in the repository owner's GitHub notification settings; the website does not send messages.

The main-only refresh job runs tests, fetches a bounded feed, validates and builds before committing only new issue JSON. It has `contents: write`; pull requests skip that job and retain read-only permissions. The build uses the exact saved commit, and only the deployment job has Pages/OIDC publishing permissions. The same workflow builds and deploys because commits made with GitHub's built-in token do not trigger another push workflow. No personal access token or AI secret is needed. No force-push is used; concurrent main changes cause a safe push failure.

`npm run roundup` performs the same collection locally, once per edition. It requires internet access. `npm test` is offline. Remote XML is size-limited, rejects redirects and DTD/entity declarations, and allows publication links only on the two configured public source hosts and article paths. Invalid entries are skipped; all final content passes the existing schema, URL and privacy checks.

Existing handoff files are retained byte-for-byte and regression-tested. The original Wednesday ChatGPT task is separate and unchanged; the website no longer depends on it. Its notifications may continue until it is paused in ChatGPT.

Actions are pinned to reviewed commit IDs. Only generated output is deployed; do not publish the repository root. GitHub can disable scheduled workflows after 60 days of repository inactivity, so check Actions if the archive stops advancing. Successful weekly content commits keep the repository active.

See [docs/hosting.md](docs/hosting.md) for hosting details.
