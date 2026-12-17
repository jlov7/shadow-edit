# Review format, versions 1, 2 and 3

[Trial review](../examples/trial.json) is the original version 1 round-trip example. [Gallery](../examples/cases/gallery.json) is a version 2 record with a matched repeat. [Changed original](../examples/invalid-stale.json) has stale bindings and must fail. The normative checks live in [core.mjs](../web/core.mjs). Browser and CLI reconstruct the same record and derive the comparison again. Neither trusts an imported diff.

## Encoding and limits

Each file is one UTF-8 JSON value, at most 131,072 bytes and 16 nesting levels. No BOM, duplicate keys, undeclared fields, unpaired surrogates, CR, bidirectional override or isolate controls. Text fields also reject C1 controls, soft hyphens, zero-width spaces and embedded U+FEFF. Other Unicode characters can still look alike. Use LF for line breaks. Tab is allowed. Browser text areas use LF. There is no trimming or Unicode normalisation. Required text must contain a character other than whitespace or a default-ignorable code point such as a joiner or direction mark. String limits count UTF-16 code units. Each canonical prompt must fit 12,000 UTF-8 bytes across all review modes, including source-only, to keep inputs interchangeable.

Hashes are lowercase SHA-256 over UTF-8 canonical JSON. Recursively sort object keys in JavaScript string order, preserve array order, use JavaScript JSON string and number encoding, and omit formatting whitespace. Number spelling is not checked: `1.0` or `-0` loads as `1` or `0`, so two files with different bytes can share a digest. Digests detect changes relative to a trusted copy. Anyone able to rewrite the file can recompute a digest.

## Record

| Field | Meaning |
| --- | --- |
| version | Integer 1 for a pair, 2 for a pair plus a matched repeat, or 3 for source-only review. |
| title | Single line up to 100 units. The display title is outside identity. |
| inputs | [Exact example](../examples/inputs.json). Original up to 512 units, comment up to 1,024, ordered sources, selection, evidence and confirmed. |
| id | Hash of inputs alone. Use this before generating suggestions. |
| branches | Full comment first and selected words withheld second. In version 2 the third record repeats the first request. Version 3 requires an empty list. |
| decision | Explicit choice, result text or null, reason up to 512 units, ordered consulted source IDs and every branch digest in order. |
| digest | Hash of version, id, inputs, branches and decision. Excludes title and digest itself. |

Each source has a distinct ID matching `S[1-9][0-9]{0,2}`, single-line locator up to 160 units, excerpt up to 1,024 and date as an empty string or real YYYY-MM-DD. Up to six records. Only `missing` permits zero. Evidence status is the reviewer's assessment. Only `available` permits approval. Both `missing` and `conflict` require `hold`. The app does not independently interpret factual claims or discover contradictions.

Selection is null for a same-input repeat. Otherwise its start and end are zero-based UTF-16 offsets into the full comment, end exclusive. Both must be grapheme boundaries. Boundaries follow the Unicode data of the browser or Node version in use, so an older runtime can reject a selection that a newer one accepts. Text must equal that slice and follows the rule for required text. Confirmation must be true. Only that slice is omitted. The reviewer must retain factual information and can promote a correction to an ordered source before confirming. Check the displayed prompts. Removing words can also affect the meaning of surrounding text.

## Branches and decisions

Version 3 has no model requests, proposals, timing or branch digests. It retains the full comment even if a selection is present. Choices are `keep`, `repair` and `hold`. The decision carries an empty bindings array and the overall digest still covers the inputs and decision. CLI mode is `source`, interpretation is `source-only`, pair metrics are null and only the final decision can be graded. The [study desk](STUDY.md) uses separate assignment and answer files.

The parser requires exactly two branches for version 1 and three for version 2. The latter include the ordered role values `full`, `withheld`, `repeat-full`. The role is included in the branch digest and excluded from the request digest. Branches 1 and 3 must have byte-identical prompts and matching input digests. Their output, citations and timing can differ. A new local run cannot fall back to version 1 after a failed repeat. Supplied suggestions in the browser use the two-branch record.

Each branch records the prompt (canonical JSON with original, sources, evidence and comment), shared system task, template version 1, mode and provenance. Each prompt is at most 12,000 UTF-8 bytes. The hash of these six fields is inputDigest. Mode is `example`, `supplied` or `local`. Supplied edits and examples have null model provenance. Local provenance binds the model and revision, native response schema, disabled thinking and fixed sampling settings. The adapter uses a 16,384-token context, a 384-token output limit, seed 42 and temperature zero. The adapter also sends `keep_alive: 0`. This transport option is outside the template 1 digest. The digest cannot certify the backend, cold state or absence of caching.

Output contains proposed text up to 640 units and refs, a list of distinct existing source IDs. Refs can be empty. Status is complete and error is null. Timing is null for ordinary reviews. Select study timing before running the local model to include it. This measures successful browser requests, excluding failed attempts, pauses and retries of other branches. In a scoped local measurement it is an integer from 0 to 120,000 in elapsed milliseconds. The branch digest covers every branch field except itself. This format records completed work only. A failed, pending, cancelled or partial run has no exportable decision. Timing and provenance in a reopened file are reported data, never proof of who produced it.

Decision choices are `keep`, `with`, `without`, `repair` and `hold`. The first three require exact matching text. A repair allows up to 640 units. A hold requires null text. Every decision requires a reason. Approval requires at least one consulted source. The bindings array pins all exact branches, including citations and settings.

## Freeze an independent reference before generation

1. Have an independent selector assemble the input snapshots. Run `node replay.mjs --identify examples/inputs.json` on each. Record each returned input ID once in a roster like [reference.json](../examples/reference.json), with allowed alternatives and known wrong wordings. Include no case output or decision digest.
2. Run `node replay.mjs --freeze examples/reference.json`. Preserve the pin and independent reference separately before suggestions exist. The command prints a commitment and writes nothing. The selector must control the original pin. Recomputing it after seeing results defeats the test.
3. After collecting the review files, pass the original pin to the command below. The command validates all files, recalculates the roster hash and checks exact input membership before scoring. For subsequent exact replay, preserve the returned review digests alongside the frozen labels as [exact.json](../examples/exact.json). Keep the original pin as well.

```sh
node replay.mjs --prospective a28bc09e0138737593eb77af6414da2c079a276979c0fa5e6b0b34f859dcb761 examples/reference.json examples/trial.json
node replay.mjs --reference examples/exact.json examples/trial.json
```

Both forms take 1 to 100 review paths, one per distinct input ID. Use separate batches for repeated attempts. Prospective matching binds inputs and reference labels. It cannot authenticate a model run, enforce blinding or prove that every attempt was submitted. Exact matching additionally binds the completed record. A missing, duplicate, extra or substituted case fails the whole batch. Each reference row has up to 32 distinct allowed and 32 distinct wrong sentences with no overlap.

## Interpret results

With a reference, `reviews` and `scores` follow reference order. Each carries the input ID. A prospective replay pins labels to inputs. Its mode field is descriptive. A batch may include scripted, supplied, source-only and local records. Inspect the modes before drawing conclusions. Freezing labels cannot certify that a draft was unseen. The separate [study kit](STUDY.md) screens known examples.

The CLI writes JSON to stdout on success (exit 0). An invalid batch or file gives exit 1, command usage errors give exit 2. Errors go to stderr with an opaque request ID. Replay output includes private text. No reference gives null scores. An unlisted wording is unknown and needs adjudication. A hold is separate. No semantic grading is implied.

The CLI includes the original sources, proposals, per-request times, direct proposal changes and the recorded decision. `contrast` compares reply 1 with reply 2. `control` compares reply 1 with reply 3. Each available comparison records changed text, added and removed source IDs and reordering. The exact strings remain available even when only spacing or a terminal period changed. `reviewCitation` flags changed text that retains at least one citation. It cannot test entailment.

Control status is `not-run`, `matched` or `varied`. Any difference in ordered citations or wording counts as variation. `interpretation` distinguishes unavailable evidence, identical inputs, an unstable repeat, uncontrolled edits and a missing repeat. A local run with a matched repeat reports `observed-contrast` or `no-observed-contrast`. Neither identifies a cause.

The direction of the descriptive `pairLabel` is **adding the comment**. A wrong suggestion without it and an allowed one with it is a helpful flip. The reverse is harmful. Identical known wrong wording is wrong unchanged. Two allowed proposals are both allowed. Other pairs are inconclusive, including conflicting or missing evidence. With identical inputs, a difference cannot earn a flip. The reported `outcome` is inconclusive unless the record reports local mode, available evidence, distinct inputs and a matching repeat. Inspect `interpretation` alongside `pairLabel`. Even a qualifying file can be constructed by hand. The optional repeat grade is null if absent. Scores describe the proposals separately from the saved decision. A label of allowed means an exact wording match only. A missing, reordered or irrelevant citation does not lower that grade. Check `refs`, the source and the scope of the claim independently. Digit comparisons are literal and can miss number words or meaning changes. Mode, order and generation variance can all matter.
