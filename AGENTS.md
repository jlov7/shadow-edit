# Agent instructions

Shadow Edit has no runtime dependencies. Use Node.js 24 or later.

- Verify with `node scripts/verify.mjs`. For interface changes add `--browser`, or set `PLAYWRIGHT_MODULE` to an installed Playwright package.
- Check the release file set with `node scripts/check-release.mjs --tracked`. A new tracked file must also be listed in [scripts/check-release.mjs](scripts/check-release.mjs).
- The browser and CLI share [web/core.mjs](web/core.mjs). Follow [CONTRIBUTING.md](CONTRIBUTING.md).
