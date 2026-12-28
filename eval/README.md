# Eval: how well does an AI do the job with the skill?

`npm test` and the browser tests check the tool and the page. This checks the other half: an AI is given a plain
request and the skill, and what it makes is looked at. Run it before a release. The people, places, lists and code
in the cases are made up.

## Run it

```sh
npm install
npm run eval                              # every case once
npm run eval -- --case leave,owl --runs 3
npm run eval -- --compare v1.3.0          # also run another version of the skill: a git tag or a folder
npm run eval -- --help                    # all options
```

It needs [Claude Code](https://code.claude.com/docs/en/overview), signed in, and runs on macOS or Linux (Linux needs
what Claude Code's sandbox needs). Each run costs tokens; the number of AI runs is printed before it starts. The
command ends with an error when a script check fails or a run does not finish.

Results go to `eval/results/<time>/`, which git ignores: the table as `results.md`, and for each run its replies, its
page, the data, the log and the second AI's answer. The logs hold paths of your computer and may hold your account's
email address, so do not share them as they are.

## What a run is

Each run gets a new folder outside the repository that holds only a copy of the skill and the case's files. The request
is sent exactly as written. The skill tells the AI to ask before it draws, so when the AI builds nothing, the case's
`followup.md` is sent once ("I don't know anything more, draw it now"). The table shows this as 2 turns.

Your own settings, hooks, plugins, memory, `CLAUDE.md` and MCP servers are left out, and the log is checked for that.
The AI may use the skill, read and write inside its folder, and run shell commands in Claude Code's sandbox: they write
only in that folder, reach no network, and cannot read your home folder or this repository. Permissions are never
skipped. Skills and agents built into Claude Code are still listed to the AI.

## What is checked

- **Script checks** (`checks.mjs`, no AI): the page was built, the tool finds no problem in its data, and what
  `expect.json` asks for is there. Words are matched as whole words, with several accepted wordings.
- **Second AI:** a new run that sees only the request, the files and the data, and says what is invented, left out or in
  the wrong order (for code, also what is wrong about the code), quoting what it relies on. It is reported on its own
  and never changes the script result.

Also measured: seconds until the page was built, tokens read (cached ones included) and written, and how many times
the tool reported problems.

## Add a case

Make a folder in `cases/` (a name starting `code-` also asks the second AI about the code):

| File | What it is |
|---|---|
| `request.md` | what the person writes, exactly |
| `files/` | their files, if any |
| `followup.md` | what they answer when asked questions; leave it out when the AI must stop and wait |
| `expect.json` | what must be true of the result |

In `expect.json` every list of words means "any of these will do". All fields are optional:

| Field | Meaning |
|---|---|
| `about` | a note for people |
| `roles` | `[["nurse"], ["doctor", "physician"]]`: a role for each, by name |
| `decisions` | `what` (a note), `words` (any of them in or around the decision), `ways` (at least), `by` (who decides) |
| `ends`, `endsSay` | how many ends at least; words some end must say |
| `loops` | ways back: `words` near them, `limit` when the person gave one |
| `says` | facts, numbers and time limits that must be somewhere in the page |
| `tabs` | how many extra tabs at most (0 if left out) |
| `tabHolds` | `[["contract"], ["invoice", "bill"]]`: one tab must be there with an item for each, by name |
| `grid` | `{ "row": ["column", ...] }` when a grid must be there, with these dots; `"optional"` when cards and a grid are both right; left out, no grid may appear |
| `neverInPage` | words that must be in no page |
| `mustAsk` | the AI must ask first, naming one of these |
| `page` | `"optional"` when building nothing is right too |
| `retries`, `switchedOff` | for code cases; see `cases/code-reminder` |

Run the new case, read the page, and loosen a check that fails a good page. `test/eval.test.mjs` shows that the checks
catch broken data; `good/` holds data the skill made, for those tests.

## Another AI

`--ai "COMMAND"` (or `EVAL_AI`) replaces `claude`. The command runs in the run's folder, gets the request on standard
input and prints its reply; the skill is in `.agents/skills/process-flow` (also `EVAL_SKILL_DIR`). It is used for the
second AI too: `EVAL_ROLE` is `run` or `judge`, and `EVAL_MODEL` and `EVAL_EFFORT` carry the options. A follow-up is a
second call that gets the request, the reply and the answer. Keeping the person's own settings out, and limiting what
the AI may do, is then up to that command. Tokens and tool problems are not measured.

## Change a check without paying again

`npm run eval -- --recheck eval/results/<time>` runs the script checks again on saved pages; add `--rejudge` to ask the
second AI about pages it has no verdict on.

## What it does not tell you

- An AI does not do the same thing twice. One run a case shows little; use `--runs`.
- The second AI can be wrong, both ways. Read what it quotes.
- Nobody looks at the page: no phones, no screen readers, no layout.
- Passing means the listed things are there, not that the diagram is good.
