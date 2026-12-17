# Changes

Review file versions are documented separately in the [format guide](docs/FORMAT.md).

## Unreleased

- Reject required text made only of default-ignorable characters such as direction marks and joiners. Some older files with such fields will now be rejected.
- Ignore all default-ignorable characters when screening prospective drafts against the bundled examples and each other.
- Run the Chromium browser journeys in CI with pinned Playwright 1.66.0.
- Add AGENTS.md with the verify and release-check commands.
- Name the cause in the report limits when no draft has every condition graded, for example after one reader submits nothing.
- Document the version 1 carryover imbalance, runtime-dependent grapheme boundaries and that number spelling is outside the digest.

## 0.7.0

- Show removed words in all replies by default. Warn before discarding partial replies and label hand-written example annotations.
- Correct both development rubrics to treat the trial size as unknown. This changes their design pins. Existing recorded inputs, decisions and replay references are unchanged.
- Separate exact wording grades from controlled outcomes. Keep the recorded prompts and review digests unchanged.
- Keep confirmation on the study clock, cap visible time and report order imbalance, exclusions and missing-data bounds for each comparison.
- Block live editor requests when evidence is missing or conflicting. Validate model responses and portable scripts more strictly. Some older files containing invisible controls will now be rejected.

## 0.6.0

- Show pure deletions and preserve reopened-file provenance, previous decisions and partial model replies during cancellation and retry.
- Mask single-suggestion roles in new version 3 assignments. Compare up to three blocks of four drafts. Prospective reports require resolution of grading disputes.
- Expose balance, exclusions and timing for each comparison. Inspect agreement by question and identify drafts with changed repeats.
- Put the original beside the source in the phone reading order and add a direct jump to the replies.
- Warn before closing a tab with edits to an example. Manual saves can be confirmed even if the browser blocked a download.
- Report the number of observed review times. An unobserved duration no longer appears as an instant review. Reject inconsistent timing and duplicate reviewer positions.
- Run the offline checks on extracted source in both supported Node release lines.

## 0.5

- Compare four review workflows with the same comment, a balanced order and a repeat. Run `node study.mjs demo4 .study-demo`. The previous three-condition rehearsal remains available.
- Inspect the [eight-request diagnostic](docs/RESEARCH.md) separating a disputed assertion from an instruction to preserve it.
- Report eligible bounds separately from complete and pairwise counts. Use `bounds.source.unsupported` in place of `paired.source.unsupported.netFewerBounds`. Review grade agreement, timeouts and draft exclusions. New mandatory holds skip grading.
- Reopen a decision without losing its wording, revisit grades, recover superseded suggestions and confirm a successful download. Show changed repeats before wording details.
- Keep graphemes intact in differences, flag signed and fractional number changes and align replay scores with their input IDs.

## 0.4

- Open the editor and study desk as standalone offline files. Build them from source with `node scripts/portable.mjs offline`.
- Inspect illustrated source passages and keep work when switching examples. Use the guide and return from study citations by keyboard.
- Preserve long submissions for correction, detect citation reordering during replacement and exclude mandatory holds from false-stop questions.
- Let the operating system choose a free loopback port with `node server.mjs --port 0`.

## 0.3

Added source-only decisions and an offline study with counterbalanced assignments, blinded grading, adjudication and bounds for missing results.

## 0.2

Added a matched repeat, recorded local examples and a neutral-comment order check.

## 0.1

Introduced source-linked comparisons, explicit decisions and command-line replay.
