# AI assistance and evidence

Jason Lovell directed this project. Codex assisted with design, implementation, synthetic examples, tests, documentation and review. Gemini 4 Neon also reviewed development snapshots. The reviews identified issues with how the tool described imported records, handled missing observations and displayed deletions. Automated review cannot establish how well the interface works for writers.

The [recorded examples](RESEARCH.md) contain outputs from a local Qwen 3.5 4B model on synthetic drafts. Reference wording and saved decisions were prepared during development. The [drift case](../examples/cases/drift.json) is scripted. Neither the reference answers nor the rehearsal assignments are independent test data.

The distribution includes no model weights. You can inspect the records, run the controls and review your own sentence without any model. See the [reproduction guide](REPRODUCE.md) for the optional local inference settings.
