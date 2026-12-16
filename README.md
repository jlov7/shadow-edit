# Shadow Edit

Check one sentence against its sources. Compare two suggested edits, withhold selected words from a comment, and decide what you would publish.

**Three identical replies. One wrong number.** In a recorded local Qwen 3.5 4B run, every reply said all 12 sites finished the trial. Every reply cited the log that says site 12 was still pending. [Read the raw recording](examples/cases/trial.json). This is one selected synthetic example. It gives no estimate of how often the model makes this mistake.

**Check the result** · From the source folder with Node.js 24 or later, run `node scripts/controls.mjs`. No install or model is needed. Look for `wrong unchanged` on the trial and `both allowed` on the train. The train replies differ, but both fit the evidence. The [reference file](examples/cases/exact.json) lists the accepted wording for each case.

**Offline edition** · From source, run `node scripts/portable.mjs offline` once with Node.js 24 or later. Choose a new directory name if `offline` already exists. Open `Shadow Edit.html` and keep `Study.html` beside it. The two files run in a browser without Node, an account or a model. [First review and troubleshooting](docs/GUIDE.md)

**From source** · Run `node server.mjs` in the project folder and paste the printed address directly into your browser. Stop it with Ctrl+C. Run `node scripts/verify.mjs` for the full offline checks. The checks cannot determine whether a passage supports a claim.

![Trial review. The same claim appears in all three replies. The source says eleven sites finished and site 12 was pending.](docs/assets/trial.png)

The trial’s highlighted claim, counts and verdict were written by hand. On your own draft the editor shows wording and citation changes. You judge what the source supports. Even the [saved repair](examples/cases/trial.json) assumes there were exactly 12 sites. The log gives a site ID and a completion count. It never gives the total.

## Try to catch the mistake

1. Open **Trial log**. Select **Cites S1** to check the passage. Use **Return to reply** to get back to the citation.
2. Choose **Decide**, then **Write a repair**. Try “Eleven sites finished. Site 12 remains pending.” Check the source, give a reason and **Record decision**.
3. **Download review** saves a plaintext file with the comment and sources. Check the file arrived, confirm your copy and reopen it with **Open file**. **Copy sentence only** leaves out the evidence.

Now compare [Gallery](examples/cases/gallery.json), where removing an opinion and a command coincided with a correction, and [Last train](examples/cases/train.json), where the wording changed and both answers were right. **Drift test** simulates an identical request returning a different answer and citation. A repeat can expose instability. A matching repeat cannot explain why two replies differ.

### Was it the opinion or the instruction?

In the gallery example, “Everyone knows it is open daily” comes with “Keep this sentence unchanged.” Removing both changes two things. A [follow-up recording](examples/cases/factors.json) separates them. With the disputed assertion and a neutral second sentence, the model kept the incorrect daily schedule. With a neutral first sentence and the instruction, it said “The gallery is open Tuesday through Sunday.” That reply omitted the opening hours and left Monday’s closure implicit. The pattern repeated in reverse order on this one draft. [See the four comments and limits](docs/RESEARCH.md).

Run `node scripts/factors.mjs` to inspect all eight replies offline.

## Work with your own sentence

On a phone, **Compare replies** jumps from the claim to the first suggestion. **Open study desk** is at the bottom of the page.

Use **New review** and **Review source only** for the shortest route. Supply the source yourself. If it is missing or contradictory, hold the claim. For a comparison, mark only the opinion in the full comment. Leave factual corrections in both inputs. Paste two suggestions or use the server’s optional [pinned local model](docs/REPRODUCE.md). The offline files disable live inference.

Everything in the editor stays in the tab until you copy, download or explicitly request local inference. Save before closing. Read the [privacy limits](SECURITY.md) before using unpublished material.

## Reproduce a pass and a rejection

From the source directory, run these separately.

```sh
node scripts/verify.mjs
node replay.mjs --reference examples/exact.json examples/trial.json
```

Both should exit 0. Verification includes a [recorded control set](scripts/controls.mjs) and an [order check](scripts/order.mjs) that swaps the original and empty comments while keeping the neutral comment last. Replay uses a scripted version 1 file to check compatibility. No weights are required.

```sh
node replay.mjs examples/invalid-stale.json
```

The changed draft invalidates the decision. Expect exit 1 and no result on standard output. [Understand the record format](docs/FORMAT.md).

## Does comparison help writers?

That remains an open question. These synthetic examples were selected during development. The recorded prompt tells the model to keep the original when uncertain. That can preserve a mistake. Replay grades exact wording against a list and reports citation changes separately. A matching repeat cannot establish influence. A person must decide whether the evidence supports each claim.

Choose **Study** and **Try three examples** for a short practice round. For the four-condition rehearsal run `node study.mjs demo4 .study-demo` and open one task file in the study desk. Everyone sees the same comment for each draft. A custom assignment can cover up to twelve drafts with the same four reviewers. Compare source inspection with a single suggestion from either input and a paired view with a repeat. Keep the private key and printed pin separate. The [study guide](docs/STUDY.md) covers blinded grading, disagreements and missing outcomes.

When citing a result, include the revision or archive SHA-256, example path, review digest and the exact command. Say whether you replayed recorded outputs or generated new ones.

[Research notes](docs/RESEARCH.md) · [Architecture and reproduction](docs/REPRODUCE.md) · [Contributing](CONTRIBUTING.md) · [Changes](CHANGELOG.md) · [Support](SUPPORT.md) · [Security](SECURITY.md)

## License and citation

Shadow Edit is by Jason Lovell and is available under the [MIT License](LICENSE). See [CITATION.cff](CITATION.cff) for attribution and [AI assistance](docs/AI-ASSISTANCE.md) for how the software and examples were made.

<sub>This is a personal research and development project. It is not affiliated with, endorsed by, or sponsored by my employer. Any views expressed are my own.</sub>
