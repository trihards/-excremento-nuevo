# Excremento Nuevo

Slice 1: a deterministic, dependency-free static music dispatch generator. The repository is public. A GitHub Pages workflow is prepared to publish the generated site after successful checks on main. Scheduled editorial automation is unchanged.

## Run

Node.js 22+; tests also use Python 3's standard XML parser. No package installation is needed.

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

Only `content/issues/*.json` is read by default, without recursion. It is intentionally empty until real public-source editorial content exists. `schemas/issue.schema.json` defines the issue contract. `tests/fixtures/synthetic-issue.json` is a complete example.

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

Pattern checks cannot detect every personal name, address, opaque identifier, secret, or private anecdote. Automated publication must keep private sources out of the producer's inputs and enforce approved public sources upstream. Public artist/release names are intended editorial content. Slice 1 uses synthetic fixtures only and imports no chat transcript. HTML escaping and URL validation are defense in depth, not anonymization.

## Automation and hosting

`.github/workflows/foundation-ci.yml` runs read-only foundation checks. `.github/workflows/pages.yml` tests, validates, builds and packages only `dist/` on pull requests. It deploys only from `main` after the build succeeds; pull requests never publish. After this workflow is merged, each push to `main` publishes automatically, and manual dispatch from `main` can republish. GitHub Pages must use GitHub Actions as its source. The canonical URL is configured as `SITE_URL` in that workflow.

Actions are pinned to reviewed commit IDs. Only the deploy job receives Pages publishing permissions, and no personal access token is required. There is no cron or content producer in this slice. Existing handoff test files are retained byte-for-byte and regression-tested. The Wednesday automation is untouched.

See [docs/hosting.md](docs/hosting.md) for hosting options and the future unattended publishing path. Do not publish the repository root: only the freshly built output directory is a public artifact.
