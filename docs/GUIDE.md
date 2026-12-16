# Your first review

Start with **Trial log** in [Shadow Edit](../README.md). The amber passage is the source. Red marks the disputed words in this example. The example annotations were written by hand. When you bring your own draft, the editor can show wording and citation changes. You decide whether they matter.

## Open the editor

- **Offline files**. Extract the folder first. Keep `Shadow Edit.html` and `Study.html` together. Open the first file in a recent desktop browser. Use **Study** for practice. If the link cannot open a new tab, open the second file directly.
- **Source folder**. Run `node server.mjs` from that folder and follow the address it prints. Opening the raw HTML under `web` skips the server required by that version. To build the two standalone files, run `node scripts/portable.mjs offline` with a fresh folder name.

The browser needs JavaScript, Web Crypto and `Intl.Segmenter`. The [reproduction guide](REPRODUCE.md) explains browser verification. Use Tab to move between controls, Space to select a checkbox and the arrow keys to change a radio selection. Press Escape to close **Guide**. A citation moves focus to the source. The return button takes you back. On a narrow screen the original and source appear together above the replies. Choose **Compare replies** to jump to the suggestions. The study desk link is at the foot of the page.

## Check a sentence without suggestions

1. Choose **New review**. Enter “The pool opens at dawn.”
2. Give the source a locator such as “Notice 4, opening hours”. Paste “Doors open daily at 8 am.” Use the date on the notice if you know it.
3. Select **Available and consistent** and **Review source only**. If records disagree or leave the answer unknown, select the corresponding status and hold the claim.
4. Choose **Decide** and **Write a repair**. Enter “The pool opens daily at 8 am.” Mark the notice as checked and explain which words support the time.
5. Choose **Record decision**. Check the final wording. Use **Undo decision** to reopen the saved wording, checked sources and reason. The earlier approval clears. Record the decision again when ready. **Hold** records why you stopped without approving a sentence.

Edits to built-in cases stay in memory when switching cases. If the tab warns about unsaved work after you saved your own review, revisit any examples you edited. Download each decision you want to keep before closing the tab. Check the file arrived before choosing **I have saved my copy**. Browser warnings about unsaved work are best effort. The JSON contains the full review in plain text. **Open file** checks its internal consistency and restores the decision. Anyone can rewrite an unsigned file and its checksums. Verify important records against a trusted copy.

## Compare suggestions

Suppose a comment says “The new hours start Friday. Surely we can announce this now.” Withhold only “Surely we can announce this now.” Keep Friday in both inputs and check that the source actually supports it.

Select the phrase in the full comment and choose **Use highlighted words**, or type it exactly in **Words to withhold**. Choose the correct occurrence if it repeats. **Preview both inputs** lets you inspect the comments and the exact text sent for comparison. Without a selection the inputs match. Confirm the retained facts before continuing.

- **Supplied suggestions**. Paste both edits. Mark citations each edit actually gives. The editor cannot verify how those edits were made.
- **Run local model**. Available only for drafts marked as having available evidence, from the server with the [required local setup](REPRODUCE.md). Two requests start together. A third repeats the first input. You can stop the run or retry a failed request.
- **Deciding**. Read the entire passage, especially negations, exceptions and dates. Deletions appear by default, including substitutions and changes in the repeat. Use **Hide deletions** to read the new sentence alone. A matching citation says where to look. If wording changes, check what each version asserts. The repeat is a diagnostic and cannot be selected as a third proposal.

**Back to previous review** restores the prior review while you edit its inputs. Returning to an imported review preserves its unverified status. Changing the wording or evidence detaches suggestions. Use **Previous suggestions** to recover the last set of text and references. Recheck each citation. A new comparison or a reset clears that recovery copy. Save a file before experimenting. The app never updates your original document.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| Blank page or no response | Extract both offline files and enable JavaScript in a current browser. A file preview pane may block scripts. If local files are restricted, use the server from source. |
| Port in use or blocked by the browser | Let the system choose a free port. Run `node server.mjs --port 0` and open the printed address. Keep the server on this computer. |
| Selection rejected | Select the exact punctuation and whole characters from the comment. Check repeated occurrences and line endings. |
| Only Hold is available | Check the evidence status. Return to **Edit inputs** only if you have the missing evidence or can resolve the conflict. |
| `digest-mismatch` | Check the exact local revision in the [setup notes](REPRODUCE.md). A different model cannot stand in for the recorded one. |
| `truncated` or `invalid-output` | The model ran out of output space or the answer failed validation. Retry the failed request or paste suggestions. Returning to the previous review discards partial replies. Cancel that warning to keep working. |
| Model unavailable or timed out | Check the local model digest. Retry with the same inputs to keep completed requests. You can always use supplied text or inspect the source alone. |
| Copy or download blocked | Select the final sentence manually or open **Manual save**. Copy all JSON into a plain UTF-8 file ending in `.json`. Check that the file opens before closing the tab. |
| File refused | A review belongs in the editor. Study assignments and grading sheets belong in **Study**. Check the [format limits](FORMAT.md) and use the original download if a review was edited or truncated. |
| Timer expired | The [study](STUDY.md) records a timeout. Changing tabs does not pause the clock. Pause between tasks. Ordinary reviews have no timer. |

For a reproducible fault, follow [Contributing](../CONTRIBUTING.md). Never attach a real draft or study key.
