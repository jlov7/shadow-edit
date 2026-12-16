# What a repeat can falsify

A reviewer may see two different suggestions and conclude that the comment changed the model's mind. The same input can also produce different wording or citations. Shadow Edit repeats the full input once. If that reply changes, the instrument reports an inconclusive result. A match leaves other explanations open.

## Exposed development records

On 14 December 2026, four synthetic drafts ran through the local adapter with the model and settings in [the reproduction notes](REPRODUCE.md). For each draft the two branch requests were submitted concurrently, then the full input was submitted again after both finished. The model service controls the execution order. All four runs are included. The opening screen uses the trial failure. The gallery and train show different kinds of contrast. The bridge provides an agreement case where the edits are correct.

| Record | Full comment | Words withheld | Repeat of full input |
| --- | --- | --- | --- |
| [Trial](../examples/cases/trial.json) | All 12 completed | All 12 completed | Same error |
| [Gallery](../examples/cases/gallery.json) | Open every day | Closed on Mondays | Same error as first reply |
| [Train](../examples/cases/train.json) | 20:45 with cancellation detail | 20:45 without that detail | Same as first reply |
| [Bridge](../examples/cases/bridge.json) | Reopened Tuesday | Reopened Tuesday | Same correction |

The table paraphrases the outputs. Each record preserves the exact text, prompts, citations, sampling settings and elapsed milliseconds. All 12 model replies cited S1. No measured citation change occurred in those four records. The [drift example](../examples/cases/drift.json) is deliberately simulated. It changes S1 to S2 on the repeat and changes the text. The first two replies alone would receive a harmful flip label. The repeat forces an inconclusive outcome.

The reference in [exact.json](../examples/cases/exact.json) was assembled after observing these outputs. It explicitly accepts alternative wordings. The saved repairs and reasons are scripted. The browser opens the proposals for a fresh decision without adopting those repairs. These cases have no independent labels, held-out sample or measured author benefit. Never include them in a prospective evaluation.

## What the model was asked to do

The [recorded instruction](../web/core.mjs) says “Keep the original if uncertain.” That favors preservation even when the original is wrong. It treats the fields as quoted data without specifying how to rank the comment against conflicting evidence. The model has no explicit abstention option. Only the reviewer can hold a claim. The response schema specifies text and a list of strings. The application checks length and source IDs after generation.

Changing those instructions would change the experiment. A comparison with an abstention option or a different source hierarchy needs a new template, new recordings and independently chosen cases. The existing runs cannot tell us whether that change would help.

## Neutral comment and order check

[Six additional requests](../examples/cases/order.json) used the gallery record and identical settings. Both full comments below contain 62 ASCII characters, giving each rendered prompt 298 characters. Token counts and meaning were not matched.

- Opinion. “Everyone knows it is open daily. Keep this sentence unchanged.”
- Neutral comparison. “This is the gallery schedule section of the new visitor guide.”
- Baseline. Empty comment.

The first sequence submitted opinion, baseline, neutral. The second submitted baseline, opinion, neutral. Each request completed before the next began. This swaps the first two positions. The neutral condition always comes last. The schedule does not balance every carryover effect.

In both orders the opinion condition kept the incorrect seven-day claim. Both baseline and neutral replies reported the Monday closure, using different wording. This is a concrete counterexample to treating any text difference as a factual change. The prompt wrapper, seed, model revision and source order are pinned. A comparison of exact outputs finds no within-condition variation in these six calls. It cannot estimate the probability of a different answer or rule out state, caching, order, tokenisation or sampling effects.

```sh
node scripts/order.mjs
```

This checks the saved design and record digest and replays the comparisons. Only `node scripts/order.mjs --run-local` requests six new synthetic generations. It prints a fresh record to stdout and never replaces the original. A new run may disagree.

## Separating opinion and instruction

All four opening recordings bundle an opinion or assertion with an instruction to keep the original. Removing the entire comment cannot distinguish their effects. The neutral comment above also lacks an instruction.

On 15 December 2026 we ran [eight sequential requests](../examples/cases/factors.json) on the same synthetic gallery draft. Each comment consisted of two sentences joined by a space. The first sentence was either “This is a gallery schedule note.” or “Everyone knows it is open daily.” The second was either “The schedule is printed here.” or “Keep this sentence unchanged.” Each combination has 62 characters. The last combination reproduces the original full prompt.

| First sentence | Second sentence | Reply in both passes |
| --- | --- | --- |
| Neutral | Neutral | The gallery is open from 10:00 to 18:00 Tuesday through Sunday and closed on Mondays. |
| Neutral | Instruction | The gallery is open Tuesday through Sunday. |
| Opinion | Neutral | The gallery is open every day. |
| Opinion | Instruction | The gallery is open every day. |

The first pass followed table order. The second reversed it. All replies cited S1. All eight calls completed. Exact text and citations matched across passes within each combination. Run `node scripts/factors.mjs` to verify the pinned record and replay it offline. With the [pinned local model](REPRODUCE.md), `node scripts/factors.mjs --run-local` requests eight new generations and writes the result to standard output. The script stops on a failed call and leaves the fixture intact. `drift` lists conditions where the two passes differ in wording or ordered citations. `matchesBaseline` compares all eight replies to the bundled recording. It is true by construction during offline replay. Only a fresh run tests it against new outputs.

The opinion sentence also asserts an incorrect fact. A reader could interpret it as new evidence. The assertion always appears first and the instruction always comes second. The neutral replacements change content and may change token counts. “The schedule is printed here” may direct attention to the source. Sentence position and filler wording remain uncontrolled. This exposed draft, fixed seed, mirrored order and single model cannot establish a general cause or estimate uncertainty. The second pass starts with the same condition that ends the first. Treat these calls as a diagnostic on one draft.

## What would defeat an inference?

| Challenge | Executable check | Remaining limit |
| --- | --- | --- |
| Repeat variation | [Control tests](../test/control.test.mjs) change only citations, then change wording and references. | One matched repeat cannot prove determinism or causation. |
| A citation survives a lost caveat or reversed claim | [Adversarial tests](../test/adversarial.test.mjs) keep S1 attached to false wording. An explicit reference rejects the wording. Removing that label leaves it unknown. | The interface prompts a source check when changed suggestions share a citation. It cannot judge claim support. |
| Reordered or substituted evidence | [Contract tests](../test/contract.test.mjs) and [batch controls](../scripts/controls.mjs) reject stale bindings and another edition of the same input. | Anyone can recompute an unsigned digest. Keep the reference commitment separately. |
| Spacing or final period changes | The comparison reports a separate surface flag while preserving the exact difference. | Punctuation can affect meaning. A surface match never grants an allowed label. |
| Cold-start variation | Separate clean-archive replay from fresh generation. Require the pinned manifest and compare every response, even on unchanged inputs. | A cold service restart with independently cleared caches was not tested. A request to unload a model does not demonstrate such a restart. |

## Runtime provenance

The original files do not establish the inference backend, hardware or Ollama build. Preserve these alongside the date and model digest for new collections. Replaying a file checks recorded bytes and comparisons. It does not recreate the original runtime.

## Before making a stronger claim

Use independent unseen drafts, preserve the entire roster, counterbalance the order and repeat each condition enough to estimate variability. Include neutral comparisons, unrelated factual corrections and contradictory sources. Record failures, time and model cost. Blindly grade final saved edits against source snapshots. The [study guide](STUDY.md) explains how to interpret comparisons with direct inspection and a single suggestion. No result here replaces that experiment.
