# Hosting and publishing

The live site is https://trihards.github.io/-excremento-nuevo/ and its feed is https://trihards.github.io/-excremento-nuevo/rss.xml.

GitHub Pages uses GitHub Actions, not the repository root. The workflow validates and builds the static output, then deploys that artifact. The public repository and public Pages site use no paid AI service, external database or publishing credential beyond GitHub's built-in token. GitHub service limits and outages still apply.

Weekly collection and deployment run together every Wednesday at 17:17 UTC. They also run on main updates and manual dispatch, with one immutable automatic edition per week. See the README for source rules and failure recovery. The original ChatGPT task remains independent.

If hosting changes later, any static host can serve the generated output. Cloudflare Pages or Netlify are alternatives, but not needed for the current setup. Set the canonical base URL when building and deploy only the output directory. `_headers` provides additional response headers on hosts that support it; GitHub Pages uses the HTML meta policy and does not interpret that file.
