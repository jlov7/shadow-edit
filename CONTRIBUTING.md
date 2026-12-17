# Contributing a failure case

Work locally with a synthetic sentence that is safe to share. Do not include private documents, model logs from real work, credentials or local paths. Keep failed and corrected examples distinguishable.

1. Identify the decision that should change. Write the original, a source excerpt with locator and any comment. State which factual detail must survive.
2. Write a failing test in [test](test/). Use a neighbouring example as a guide. Include an alternative wording that should remain acceptable and a near miss that should fail.
3. Run `node scripts/verify.mjs`. Use `--browser` for interface changes with Playwright installed. Check citation navigation, zoom and recovery as well as the normal path.
4. For a new recording, document the model revision and settings, source order, input changes, failed attempts and the selection process. Clearly separate measured replies from simulated ones. Never replace historical recordings just to turn a test green.
5. If the contract changes, preserve replay of the old fixtures or explicitly reject unsupported versions. Keep private test output in the ignored `.scratch` directory.

The browser and CLI share [web/core.mjs](web/core.mjs). Put validation and comparison rules there so the two paths cannot drift. Keep live inference behind the fixed adapter in [server.mjs](server.mjs).

The [local CI definition](.github/workflows/verify.yml) has read-only repository access and runs the dependency-free gate. A separate job runs the Chromium browser journeys with a pinned Playwright installed outside the checkout. Live model checks stay manual. The workflow checks the event revision and reports a single **Shadow Edit verification** result for both Node versions and the browser job. Inspect changes to verification scripts and workflows independently.

## Review checklist

- Describe the previous behavior, expected decision and evidence that would disprove the fix. Include the failing test name and commands run.
- For a UI change, test both the server and the [standalone files](docs/REPRODUCE.md). Check a narrow phone, tablet and desktop, keyboard focus, enlarged text, reduced motion and failures. Use only synthetic screenshots.
- Update [the release file list](scripts/check-release.mjs) for intentional file changes. Run the archive check from an empty extraction. Keep raw downloads, study keys and test artifacts out of the tree.
- Before distributing a repository, inspect **all history** for author and committer addresses, private links, filenames, messages and deleted content. The archive check covers only the files you give it. Use a fresh export when the development history must stay private.
- For security problems use [private reporting](SECURITY.md). For research claims explain which inputs were exposed and how failures count.
