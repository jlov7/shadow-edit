# Security and privacy

Use this preview on a trusted single-user machine. Keep review files and command output private. The app uses no accounts, telemetry, remote assets, document integrations, background database or automatic file writes. Browser state, clipboard history, download folders, backups, browser extensions, input methods and local inference logs are outside its control.

The standalone HTML files embed only the app and synthetic examples. A content security policy blocks network connections. Keep both files from the same trusted build. Anyone who can replace a file can change both the code and its embedded hashes.

The server binds only IPv4 loopback. It serves a fixed list of assets with a restrictive content security policy and no-store headers. It checks the host and browser origin. The model route requires a same-origin JSON POST with an explicit header and a bounded content length. It rebuilds the selected prompt and never accepts a target URL. The server does not log drafts. It gives errors opaque IDs. These checks do not authenticate other local programs. Keep the server off shared hosts, proxies and tunnels.

Source-only decisions, ordinary supplied edits and imports run in the browser. Local generation sends both versions through the local server and repeats the full input. The adapter uses direct loopback sockets and refuses redirects. The browser requests only fixed synthetic case assets on startup or when switching examples. Inspect the configuration of the existing inference service before using private material. Only the specified local model is accepted. The adapter checks the installed digest before and after each call. This relies on a trustworthy local service and does not prevent a malicious service or a transient model swap. No model receives tools. Each proposal is untrusted even if it conforms to the response schema.

The UI inserts text as text. No review can supply a script, a rendered link, an executable command or a model endpoint. Do not follow instructions inside imported evidence. Reopening a valid review does not verify its origin. Check against the original records. A file containing both a forged decision and recomputed digests needs an independently held reference to expose the substitution.

The [study desk](docs/STUDY.md) reads assignments locally. The timer is explicit. Reviewer downloads contain final text or a hold, source IDs, task IDs, elapsed and visible time and change counts. Grader downloads contain judgments and identifiers. Together with the private key and index these files can link decisions to conditions. Keep the whole study private. The CLI writes plaintext files in fresh directories and requests owner-only permissions. Browser download permissions depend on local settings. Ignore rules are a convenience and cannot prevent disclosure.

There is no participant authentication or concealed test environment. Reviewers can inspect upcoming drafts and alter their own answers. File hashes require a separately retained trusted pin. Blinding removes explicit metadata but wording can reveal a condition. Avoid claims about reviewer independence or active time based on these files alone.

**Stop using the preview** if evidence disappears, an earlier approval survives a material edit, or private content leaves the expected boundary. Preserve only a synthetic reproducer for debugging. Stop the process with Ctrl+C and return to direct source inspection.

## Reporting a vulnerability

Use the repository’s private vulnerability reporting option if available. If unavailable, keep sensitive details private until a confidential channel is available. Do not put private records, live logs or exploit details in a public issue. Include the revision, browser or Node version, affected entry point and a minimal synthetic example.
