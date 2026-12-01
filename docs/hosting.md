# Hosting and eventual unattended publishing

No host is configured or deployed by slice 1. Source remains in the existing private repository. The public site is approved in principle; deployment is deferred.

## Options

| Host | Private source and public site | Automation fit |
| --- | --- | --- |
| Cloudflare Pages | Supports private GitHub repos; connect only this repository | Automatic builds from the chosen production branch. Configure preview deployment behavior deliberately; disable previews until intended. Supports generated `_headers`. Recommended default for this static site. |
| GitHub Pages | Private-repo Pages requires an eligible paid GitHub plan; the published site can be public | A future Actions workflow can upload only the generated directory and deploy it. Confirm plan eligibility first. `_headers` is not honored by Pages; the HTML still has CSP and referrer metadata. |

Official references checked for this slice:
- https://developers.cloudflare.com/pages/get-started/git-integration/
- https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/
- https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site

The leading hyphen in the source repository name is preserved. A custom domain or host-selected site name can be independent of the source name. Both root URLs and subpaths are supported by `--base-url`.

## Future publishing path

1. A dedicated producer uses approved public music sources and writes only schema-conforming issue JSON. Do not use private chats or personal listening histories as publishing input. Keep the Wednesday automation unchanged until a separate change is requested.
2. Producer validates before committing to the private source repository. Reuse a stable slug for retries so one dispatch is not duplicated. A new issue must not accidentally overwrite another issue; producer must enforce immutable issue identity and deliberate corrections.
3. A clean build runs tests, schema/application validation, then `npm run build -- --base-url <canonical-public-url>`. Any failure prevents deployment and leaves the last good site live. Use an output directory that does not already exist.
4. Deploy only that generated directory, never the repository root, fixtures, private handoff files or source archive. Configure publishing permissions only for the chosen host and repository.
5. Serialize deploys, skip unchanged content, record commit/build identity outside public HTML, retain the previous good deploy for rollback, and notify only on meaningful success/failure or needed intervention. Keep dates explicit and stable; do not stamp builds with the current time.

This can run without per-issue manual approval once a public-only producer, hosting setup and automated checks are in place. Foundation CI is not yet a publishing pipeline. Do not enable host analytics, tracking injections or third-party embeds during setup. Host access logs are a separate provider feature; evaluate retention settings at hosting setup.

## Before enabling deployment

Choose the host/canonical URL, implement and test the public-only producer and failed-build gate, confirm preview exposure settings, and exercise a rollback using synthetic content. These are implementation steps for the next slice, not changes performed here.
