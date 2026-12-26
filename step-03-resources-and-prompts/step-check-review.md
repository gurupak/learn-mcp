# Check of step-03-resources-and-prompts before commit

Checked on 2026-12-26 with the work-checker skill. Pass and fail come from the code's report, [`step-check.md`](step-check.md) (no AI in it, saved unedited). The leads in part 2 are Claude's reading: check each quote yourself before you act on it.

**Where it ran:** your project thread, with `--run`, without `--live` (Claude's machine can't reach workers.dev).

## 1. What the code found

2 exception(s):

- [ ] **"no `Practice:` line: step 22's scorer reads it (not graded)"**. Likely because the answers are on separate lines (`1 - B`) after `Practice:`; the scorer wants them on the same line: `Practice: 1 B, 2 A, …` (`NOTES.md`, the line after `## Practice`).
- [ ] **"cloudflare.config.ts still sets nodejs_compat"**. Likely a false alarm caused by a comment Claude wrote: "No nodejs_compat flag: Node.js compatibility" (`cloudflare.config.ts`, line 7). No flag is set; rewording the comment (for example "No Node.js compatibility flag") clears it.

## 2. Claude's review: leads to check yourself

- [ ] **Fork synced.** Evidence found: merge commit "Merge branch 'panaversity:main' into main" in git log.
- [ ] **All code in the step folder.** Evidence found: `src/index.ts`, `src/notes.ts`, `test/server.test.ts`; 3 files not committed yet.
- [ ] **No secrets.** Evidence found: the code's secrets check says yes.
- [ ] **Deployed, /mcp works.** Can't tell from the files: your `cf deploy` output named https://learn-mcp-step-03.gurumcpapp.workers.dev and your Claude/ChatGPT screenshots used it.
- [ ] **Works in Claude.** Evidence found: `claude.png` shows "Used Guru MCP Step 03" and the summarize_notes prompt running.
- [ ] **ChatGPT, or NOTES.md records how it shows resources and prompts.** Evidence found: `chatgpt.png` and NOTES.md: "The OpneAI click the + button show the MCP 03…". Check: does it say whether ChatGPT attached a note or ran the prompt, or only called tools?
- [ ] **Screenshots show a note attached as a resource and a prompt run.** Evidence missing: neither screenshot shows a `note://` note attached; the prompt run is shown in `claude.png`.
- [ ] **NOTES.md starts with the live URL.** Evidence found: "Live server: https://learn-mcp-step-03.gurumcpapp.workers.dev/mcp".
- [ ] **Reflection.** Evidence found, but thin: "will study resources more". Check: name what was hard and one concrete next thing.
- [ ] **Tagged step-03-done.** Evidence missing: not tagged yet.
- [ ] **Form updated.** Can't tell from the files.

Other leads:

- [ ] **"Tool, resource or prompt?" doesn't cover each feature.** Quote: "The prompt should be changed to skill…" (`NOTES.md`). Check: the README asks for each of the 4 tools, the note://{id} resource and the prompt.
- [ ] **"What I built" says new tools.** Quote: "Add new tools in the mcp" (`NOTES.md`). Check: this step added a resource template and a prompt, not tools.
- [ ] **Practice question 6 has no answer.** The numbered list goes from 5 to 7.
- [ ] **Leftover template text.** Quote: "Route: FDE Hackathon   (keep one)" (`NOTES.md`, line 4).

## 3. Not checked

The live `/mcp` URL (not reachable from Claude's machine), ChatGPT behaviour beyond the screenshot, the submission form.

## 4. Your decisions

- [ ] Whether to keep the numbered practice lines and add the one-line `Practice:` form, or use the one-line form only.
- [ ] Whether to keep `summarize_notes` as a prompt or note it as a future skill (step 10), in `NOTES.md`.
