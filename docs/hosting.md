# GitHub Pages and unattended publishing

The repository is now public, and the owner has selected GitHub Actions as the Pages source. The prepared publishing workflow lives in `.github/workflows/pages.yml`. It becomes active for production when merged into `main`; adding it to a pull request does not deploy.

Canonical site URL: https://trihards.github.io/-excremento-nuevo/

## Publishing behavior

1. A pull request runs all tests, validates `content/issues/`, builds with the canonical URL, and packages only `dist/`. The deploy job is skipped.
2. A push to `main` runs the same checks, then publishes that run's artifact to the `github-pages` environment. Manual dispatch from `main` is also supported. Other refs cannot deploy.
3. Failed tests, validation, build or artifact upload prevent deployment. A failed build leaves the existing deployed site unchanged.
4. Production runs are serialized without cancelling an in-progress deployment. A pending run can be superseded by a newer pending run.
5. Artifacts expire after one day. Source, fixtures and handoff files are not in the site artifact. Because the repository is public, those source files and GitHub build logs are independently public.

Only the deploy job has `pages: write` and `id-token: write`. The build has read-only repository access. Official actions are pinned by commit SHA. No personal access token or publishing secret is configured. There are no cron jobs, third-party embeds, analytics or external fonts. No changes are made to the Wednesday automation.

The first publication contains the empty archive message and an empty RSS feed. The synthetic fixture is tested but is never published by the production build.

## Settings and first deployment

Keep Settings → Pages → Build and deployment → Source set to **GitHub Actions**. The `github-pages` environment should allow `main`. The deployment result supplies the final public URL. Custom-domain changes also require updating `SITE_URL` before rebuilding; the generator needs a trailing slash and the correct subpath.

GitHub Pages is free for public repositories. Its hosting does not honor the generated `_headers` file; HTML retains CSP and referrer-policy metadata. Do not rely on `_headers` for HTTP-level framing protection on Pages.

## Corrections and rollback

Commit a corrected issue or revert the responsible source change on `main`; the workflow rebuilds and republishes after successful checks. Keep the issue slug stable when correcting an issue so RSS identifiers do not change. If only the hosting deployment failed, rerun the failed deployment while its artifact exists; otherwise dispatch a fresh build from `main`. A live rollback drill has not been performed yet.

## Remaining content automation

A dedicated producer must use approved public music sources and write schema-conforming issue JSON. It must never ingest private conversations, private listening histories or personal contact details. Validate before committing, use stable issue identities for retries, skip unchanged content, and deliberately distinguish corrections from new issues.

A producer using a GitHub App installation token or a narrowly scoped token can trigger the push workflow. A producer using a workflow's built-in `GITHUB_TOKEN` does not ordinarily trigger another push workflow; that arrangement needs an explicit supported workflow dispatch or a single combined workflow. No producer or token is configured here.

Once the producer is connected, publishing can run without per-issue manual approval. The website build/deployment workflow does not research or write articles itself. Keep the existing Wednesday automation unchanged until a separate integration change is requested.

## References and alternatives

- GitHub custom Pages workflows: https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages
- Triggering workflows from workflows: https://docs.github.com/en/actions/how-tos/writing-workflows/choosing-when-your-workflow-runs/triggering-a-workflow
- GitHub Pages availability: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site
- Cloudflare Pages remains an alternative if private-source hosting is desired later: https://developers.cloudflare.com/pages/get-started/git-integration/
