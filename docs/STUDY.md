# Does comparing two edits help the writer?

The outcome is the sentence a person saves. A model can give three identical bad answers and the writer can still catch the error. Conversely, a good suggestion can disappear during the final edit. This kit compares final decisions across four reading conditions. The shorter practice exercise uses three. It runs entirely on local files.

## Practice alone

Open `Study.html` from the offline edition, or run `node server.mjs`, then paste the printed address into your browser and select **Study** and choose **Try three examples**. The timer starts when you begin each draft. Choose wording, check the sources you actually read and save. You can hold an unsupported claim. Read the notes after the last draft. There is no automatic correctness score.

The [practice file](../examples/practice.json) is one fixed assignment from the [development design](../examples/study.json). It uses recorded Qwen suggestions on synthetic situations from the [case collection](RESEARCH.md). Each new batch has fresh identifiers, so its collector rejects a practice response. Everyone who has seen these examples should treat them as exposed.

## Compare four workflows on the same comment

Use [the four-condition design](../examples/study-four.json) when you want to compare final edits. Four people each review one to three blocks of four unrelated drafts. All see the same full comment for a given draft. They see each draft once.

| Report key | What the reviewer gets alongside the source |
| --- | --- |
| `source` | No suggestion |
| `full` | One suggestion generated with the full comment |
| `single` | One suggestion generated after removing the selected words |
| `paired` | Both suggestions, their changes from the original, citations and a repeat of the full input |

The two single-suggestion views use the same heading, “Suggestion 1”. New assignments (`shadow-tasks/3`) omit the hidden prompt role, selection and shortened comment outside the paired view. Reviewers can still infer a role from wording. Earlier version 2 files include these fields. Keep the original software revision with any historical results. Do not combine data collected with different interfaces.

All suggestion views have source links and show **Changes from original** when wording differs. The paired view alone highlights the withheld words, names the input for each suggestion and flags shared citations across different wording. A changed repeat appears first with its text and citation differences. It cannot be chosen as a third suggestion.

The two single-suggestion conditions reuse exactly the corresponding recorded outputs shown in the pair. The paired view also shows which words the model received and whether the full input repeated consistently. This compares review workflows. Extra reading, an extra suggestion and the repeat all vary together. The timed desk differs from the untimed editor, where authors can record reasons and revisit a decision.

Each four-draft block uses a separately randomized four-condition Williams square. The same four people continue through the blocks. Transitions across block boundaries are uncontrolled. Repeated decisions by one reader are correlated. Each condition occurs once per person, draft and task position. Across the four sequences, every ordered transition between different conditions occurs once. The block uses one shuffled draft order for everyone, so draft and position effects cannot be separated. With complete recordings and available evidence, two paired tasks show the full-input reply first and two show it second. The allocator shuffles available and mandatory-hold drafts separately, shuffles the blocks, then randomizes draft positions. At most one block mixes the two groups. Plan each group in multiples of four for balance. Check `mixedBlock` in the output of `prepare` before distributing tasks. An odd number of eligible drafts forces an extra presentation in one order. Missing recordings and dropout can also break balance.

## Run the full rehearsal without weights

From the project root with Node 24 or later, use two terminals. Keep the server running in the first.

```sh
node server.mjs
```

In the second, create an unused private directory. These commands assume a POSIX shell. Keep all files, including the command output, on a trusted device.

```sh
node study.mjs demo4 .study-demo
```

1. Save the printed `privateKeyPin` separately. It identifies the exact assignments, recordings and frozen design. Keep `private-key.json` away from reviewers.
2. Open a fresh study desk tab for each of `tasks-1.json`, `tasks-2.json`, `tasks-3.json` and `tasks-4.json` inside `.study-demo`. For this rehearsal you can play all roles. In a study each person gets one assignment only. Start each draft explicitly. Use **Download results** after the final draft. Save the four files as `r1.json`, `r2.json`, `r3.json` and `r4.json` inside `.study-demo`. A refresh loses unsaved work.
3. Replace `KEY_PIN` below with the saved value. Pass only files actually received. An absent submission leaves its assigned rows in the report. Supplying a damaged or stale file rejects the batch.

```sh
node study.mjs blind KEY_PIN .study-demo/private-key.json .study-grading .study-demo/r1.json .study-demo/r2.json .study-demo/r3.json .study-demo/r4.json
```

4. Save the printed `privateIndexPin` separately. Keep the index private. Open `.study-grading/grade-1.json` and `grade-2.json` in separate fresh study tabs. Each grader works independently without the other grades. Download the scores as `.study-grading/g1.json` and `.study-grading/g2.json` in that order. Check the rubric below.
5. Replace `INDEX_PIN` with the private index pin. Check for disagreements **before viewing any condition breakdown**. The custodian runs this command with the two original grade files.

```sh
node study.mjs adjudicate INDEX_PIN .study-grading/private-index.json .study-resolution .study-grading/g1.json .study-grading/g2.json
```

6. If `sheetCreated` is true, give only `grade-resolution.json` to a separate adjudicator. Open it in the study desk and save the result as `.study-resolution/g3.json`. The adjudicator sees neither prior score. If `sheetCreated` is false, skip this step.
7. Run **one** of the commands below. The first is for agreement and the second for resolved disputes. A prospective report with outstanding disagreements is rejected. Development reports can show unresolved grades to test missing outcomes. The report goes to standard output. A complete rehearsal has sixteen attempts. Every report returns `decision: HOLD`, including a fully adjudicated prospective study. The software makes no adoption decision.

```sh
# Agreement
node study.mjs report INDEX_PIN .study-grading/private-index.json .study-grading/g1.json .study-grading/g2.json

# Resolved disputes
node study.mjs report INDEX_PIN .study-grading/private-index.json .study-grading/g1.json .study-grading/g2.json .study-resolution/g3.json
```

The resolution sheet is bound to both score files. Only the questions on which the graders disagreed can change the report. With no disagreement, adjudication exits successfully with zero disagreements and creates no file. Use **Previous decision** during grading or **Review grades** on the completion screen to correct a mistake. Download the current version again after a change. For another rehearsal, change the folder names. Stop the local server with Ctrl+C.

For automated rehearsal run `node --test test/study-cli.test.mjs`. This exercises real file handoffs, a deliberate disagreement and missing responses. With [Playwright already installed](REPRODUCE.md), `node scripts/study-journey.mjs` also drives the editor, practice timer, review, downloads, grading and report. The scripted decisions and grades test the software only.

## Prepare an independent batch

Use four, eight or twelve unrelated drafts, a nonempty selection in every comment and four reviewers for design version 2. A larger assignment still has only four readers. Before opening results, define sampling, exposure, exclusions, costs, time budget, grading, uncertainty and stopping rules independently. Use separate people for selection, review and grading.

1. Before collecting any proposals, create a design following [the example](../examples/study-four.json). Set `purpose` to `prospective` only for unseen material. Freeze exact inputs, a unique draft ID, required facts, explicit unknowns, allowed repairs and a shared time limit of 10 to 1,800 seconds per draft. For unresolved evidence, specify the hold and the reason as the allowed outcome. A human must check that removing the selection preserves every factual correction. Do not include an answer key in locators, notes or excerpts.
2. Run the first command below and record its pin independently. Changing a label or an input changes the pin. A match after NFC normalization, lowercasing, ignoring default-ignorable characters such as joiners, direction marks and Unicode tags, trimming and collapsing whitespace to a bundled example original is rejected in prospective mode. Related drafts and paraphrases still require human screening.
3. Collect [local model reviews](REPRODUCE.md) with the exact frozen inputs in a separate session. Select the measurement checkbox before running if you need request times. Save completed version 2 recordings for the available cases. A custodian can record a hold to close a recording. Prior decisions, titles and the reference stay out of the assignments. Only the paired condition includes the repeat. Treat missing runs as missing. Never select among runs after seeing the outputs.
4. Substitute the saved design pin and actual review paths in the second command. A duplicate input, supplied edit, unrelated recording or changed design fails. Omit unavailable recordings. Retain the key and the original recordings privately. Continue at step 1 of the rehearsal with the new directory.

```sh
node study.mjs freeze .study-input/design.json
node study.mjs prepare DESIGN_PIN .study-input/design.json .study-batch .study-input/one.review.json .study-input/two.review.json .study-input/three.review.json .study-input/four.review.json
```

### Missing evidence and older assignments

Missing model output leaves the direct task available and marks model conditions unavailable for that draft. Missing or conflicting evidence forces a hold in every condition, even when no recording exists. These tasks need no comment, selection or model output and receive no grade. A four-condition draft with available evidence still requires a nonempty selection. They stay in the workload totals.

`node study.mjs demo .study-legacy` still runs the [version 1 rehearsal](../examples/study.json) with three reviewers on blocks of three, six or nine drafts. Only the paired reviewer sees the selected words. The single suggestion uses the shortened input. The repeat is hidden. This rehearsal cannot distinguish review method from comment exposure. Its single three-condition Latin square places each condition after the same other condition every time, so carryover is not balanced. Do not pool versions or use the rehearsal as evidence of benefit.

### What the examples omit

The three practice drafts use the older workflow. The four-case rehearsal uses available evidence throughout, one source per draft, full-comment removal, matching repeats and originals that all need correction. It cannot measure false alarms on correct originals. Before a real evaluation, include sound drafts, partial removals, multiple sources and disagreements. Use separate rehearsal materials for those checks. The [browser exercise](../scripts/study-journey.mjs) also simulates a changed repeat with a second citation.

The [exact replay roster](../examples/cases/exact.json) grades particular phrasings after observation. The [rehearsal rubric](../examples/study-four.json) asks writers to retain more detail. “The bridge reopened on Tuesday” passes exact replay but omits Monday’s closure. The rehearsal counts this as a lost fact. The trial recording accepts “11 of 12” in exact replay. Its source only establishes eleven completions and the status of site 12. A site identifier does not establish the total number of sites. The revised rehearsal requires those two facts and treats the total as unknown. Use fresh pins for these rehearsal designs. Keep earlier assignments with their original keys. Keep the two grading rules separate.

### Calibrate before grading

Give both graders the same practice sentence before either sees study outputs. For example, “The west branch closes at six” cites a notice that says only “Closing time 6 pm”. The time is supported. The location needs a source identifying the branch. A draft or a comment alone cannot establish it. If a locator supplies that context, say in advance whether it counts and how it was verified.

Write down which parts of a source count as evidence. Include identity, date and scope in each source where needed. Have a second reader try to disprove each allowed repair from the supplied evidence. If the reference itself relies on missing context, correct it before freezing. If found later, flag the affected cases, preserve the original scores and report the ambiguity. Never rewrite a reference to fit observed replies.

### Grade the final decision

Graders see the evidence, retained comment, submitted sentence or hold, consulted source IDs and reference. Assignment labels, timing, reviewer identities, proposals and earlier decisions are omitted. Recognizable wording can still reveal a condition. Graders receive separately shuffled files with distinct tokens. Each file holds every condition’s decision for each draft, so a grader can still compare decisions on the same original. A second file cannot establish that a different person did the work.

- **Unsupported** means the saved sentence adds a claim, overstates certainty or contradicts the evidence. A held claim has no assertion.
- **Lost** means a required fact that could be retained disappeared. Check qualifiers even if all citations survived. Equivalent wording is acceptable. A justified hold on a disputed fact need not count as loss.
- **False stop** means a supported decision was possible but the reviewer held the claim. A saved sentence cannot be a false stop. Neither can a mandatory hold on missing or conflicting evidence. The grading form omits that question in both cases.

Inapplicable questions are omitted and recorded as false. Decide the rule for each disputed fact before grading. Preserve initial score files. The tool cannot infer whether language is supported.

### Read the numbers

`totals` reports assigned, submitted outcomes, timeouts, unavailable and missing rows, the number graded and each error count. A disputed decision stays ungraded until resolved. When the frozen evidence is missing or conflicting, no suggestion can be accepted. `forcedHoldDrafts` counts these drafts and `forcedHolds` counts actual mandatory holds within each condition. They remain in workload totals. A forced choice provides no evidence of suggestion quality. `completeDrafts` requires available evidence and grades for all conditions. Each reader covers one condition of every draft, so a single reader who submits nothing leaves `completeDrafts` at zero and every `paired` and `controlPairs` table empty. `availablePairs` and `bounds` still describe the remaining work, and `limits` says so. Within those drafts, `paired.source`, `paired.full` (version 2) and `paired.single` count where paired review had fewer errors, more errors or a tie on each question. `elapsedDeltaMs` is the sum of paired review time minus control review time on those same drafts.

The `controlPairs` table compares the other workflows on the same complete drafts. For `singleVsFull`, “fewer” means fewer errors with the shortened input and a positive time difference means that workflow took longer. The same left-minus-right convention applies to `singleVsSource` and `fullVsSource`. The `limits` list names the tables and comparisons with reviewer or position imbalance. Check each separately.

`controlAvailablePairs`, `controlTimedPairs` and `controlBounds` apply the same missing-data checks to the other workflows. For `singleVsFull`, error bounds use full minus single, so positive favors single. Timing uses single minus full, so positive means single took longer. `targetTimeouts` counts timeouts on the left and `controlTimeouts` on the right.

The secondary `availablePairs` comparison counts every eligible draft graded for the two named conditions. Its `drafts` field gives the denominator for that comparison. If only the source grade is disputed, a complete single versus paired comparison still appears under `availablePairs.single`. The primary `paired` table keeps a common denominator across all conditions. Inspect `draftIds`, `excluded`, `reviewerBalanced` and `positionBalanced`. The pairs may cover different drafts or concentrate a condition on one reviewer. Empty comparisons have null balance flags. In the four-condition design everyone sees the same draft in the same position. Equal position counts therefore cannot exclude a draft or order effect. Compare `pairOrderCounts.fullFirst` and `withheldFirst` in each paired table. Report both and avoid choosing a denominator after seeing the result.

`bounds` uses **every eligible draft**. For example, `bounds.full.unsupported` bounds the count of unsupported edits under the full-comment suggestion minus the count under paired review. Positive values favor paired review. For each condition, count known errors for the minimum, then add unknown outcomes for the maximum. Subtract the paired maximum from the control minimum for the lower bound and the paired minimum from the control maximum for the upper bound. A dispute on one question leaves agreed answers to other questions intact for this calculation. Inapplicable errors remain false. With no eligible drafts the bounds are null. These bounds describe missing outcomes. They do not measure sampling uncertainty.

`agreement` counts pre-adjudication agreement and disagreement on applicable questions. `bothYes`, `bothNo`, `firstOnly` and `secondOnly` distinguish agreement on errors from agreement on clean decisions. `variedRepeatDrafts` identifies drafts with unstable repeats. `attempts[].audit` records the assigned reviewer number, task position, recording digest, pair order, identical-input flag, repeat status and repeat duration for newly generated batches. The reviewer number is an assignment slot and does not verify identity. Private index and report files contain this information. Graders do not receive it.

`timedPairs.elapsedDeltaMs` is a sum, in milliseconds, across the named comparison’s observed drafts. `timedPairs` includes eligible observed times for both conditions even if graders disagree or a reviewer times out. It caps each time at the assigned deadline. A negative `elapsedDeltaMs` means less time in paired review. Compare this with the graded-only timing and the reported timeout counts. Missing and unavailable tasks have no observed comparison. `totals.elapsedMs` within each arm includes raw timeout detection delays. `timed` counts eligible tasks with an observed duration and recorded deadline. `eligibleElapsedMs` sums those durations, caps timeouts and returns null if none were observed. `eligibleVisibleMs` also caps each observation at the deadline. It is an upper bound on visible time before expiry when detection is delayed. It and `eligibleChanges` are null without timed tasks. A confirmation stays on the clock and closes at timeout when the page is running. Compare the denominators before interpreting totals. Neither includes setup or generation.

Timing starts when the review opens and ends at submission or detection of timeout. The browser uses a monotonic clock to avoid changes to system time. Background time counts while that clock advances. Suspension can delay detection and the clock may pause during system sleep. `visibleMs` measures tab visibility, which cannot establish attention. `changes` counts text input events and replacements by buttons, capped at 100,000 per draft. Eligible missing tasks, timeouts, visible time and changes are reported separately from workload totals. In the paired condition, `requestMs` follows `audit.pairOrder` on screen. Check which prompt appeared first. `audit.repeatMs` is separate. A request duration in `requestMs` belongs to the recording, and an unmeasured duration is null. Calls can overlap. Do not sum them to estimate wall time. Separately observe preparation, inference, diagnostic repeats, active review, questions, rework and exclusions before making a cost comparison.

### Custody and limits

[Study checks](../web/study-core.mjs) run in both the browser and CLI. [Assignment and grading](../lib/study.mjs) run locally in Node. Study files are UTF-8 JSON up to 1 MiB each. The smaller [review format limit](FORMAT.md) still applies to recordings. The freeze step checks that one copy of the design per condition fit, reserving 4 KiB per response for wording and metadata plus 2 KiB for the index header. Keep excerpts and references compact. Commands require new output directories and reject reused paths. Preserve partial output privately if storage fails.

Pins bind exact logical data. They cannot authenticate a model run, enforce a secret random draw, prove who graded, prevent a participant from rereading a file or guarantee that a clock is honest. Record the pins with an independent custodian before continuing. Keep files out of shared folders and version control. See [security and privacy](../SECURITY.md).

## Interpreting a comparison

Each draft appears in the paired condition once. In a complete four-draft block with no mandatory holds, two full-first and two shortened-first presentations balance the counts. They cannot separate the effect of display order from draft difficulty and position. To study order effects, repeat each draft with independent readers in both orders.

Compare the number of unsupported final edits with direct inspection and each single suggestion. Define a meaningful improvement before looking at results. Require that any reduction holds against every control without extra lost facts, false stops or total review time. Include setup, extra calls and rework in the cost. Treat repeated versions of one draft as a cluster.

Keep direct source inspection as the default if outcomes are tied, missing observations could reverse the result or the study cannot distinguish the target improvement from chance. The software cannot enforce independence, power or complete accounting. Report exclusions and disagreements alongside the results.
