# Results

## 2026-12-28, skill 1.3.2

**What changed.** The skill now says that the papers a process passes along (forms, contracts, invoices, records) stay
with the steps that use them, also when several steps do. They get a tab only when the person asks for one, or tells
things about the papers themselves. A new case, `room-rental`, is the other side: the person says who keeps each of five
papers, where, how long and in how many copies, so a tab of papers is right there, as cards or as a grid.

Same model and effort as below: `purchase` five times, `cafe-orders` and `room-rental` three times, every other case
once, three runs at a time. One wording was tried.

| case | skill | run | script checks | second AI | turns | page after (s) | tokens read | tokens written | tool problems |
|---|---|---|---|---|---|---|---|---|---|
| cafe-orders | present | 1 | 20/20 pass | no faults | 1 | 26.1 | 83.2k | 4.4k | 0 |
| cafe-orders | present | 2 | 20/20 pass | no faults | 1 | 26.1 | 83k | 4.2k | 0 |
| cafe-orders | present | 3 | 20/20 pass | no faults | 1 | 24.7 | 82.9k | 4.2k | 0 |
| class-morning | present | 1 | 13/13 pass | leftOut 1 | 1 | 20.1 | 83.9k | 3k | 0 |
| code-reminder | present | 1 | 11/11 pass | no faults | 1 | 23.5 | 85.2k | 3.5k | 0 |
| hiring | present | 1 | 19/19 pass | no faults | 1 | 21.3 | 82.5k | 3.6k | 0 |
| leave | present | 1 | 12/12 pass | no faults | 2 | 22.3 | 100.9k | 2.7k | 0 |
| lost-property | present | 1 | 14/14 pass | wrongOrder 1 | 1 | 20.2 | 81k | 2.9k | 0 |
| owl | present | 1 | 22/22 pass | no faults | 1 | 33.2 | 84.3k | 5.4k | 0 |
| purchase | present | 1 | 20/20 pass | no faults | 1 | 29.2 | 87.3k | 5.5k | 0 |
| purchase | present | 2 | 20/20 pass | no faults | 1 | 30.3 | 87.1k | 5.1k | 0 |
| purchase | present | 3 | 20/20 pass | no faults | 1 | 31.5 | 87.2k | 5.7k | 0 |
| purchase | present | 4 | 20/20 pass | no faults | 1 | 29.8 | 86.9k | 5.2k | 0 |
| purchase | present | 5 | 20/20 pass | no faults | 1 | 27.4 | 86.5k | 4.7k | 0 |
| room-rental | present | 1 | 12/12 pass | no faults | 1 | 25.7 | 82.4k | 3.9k | 0 |
| room-rental | present | 2 | 12/12 pass | no faults | 1 | 30 | 83k | 4.7k | 0 |
| room-rental | present | 3 | 12/12 pass | no faults | 1 | 28.7 | 83.5k | 4.7k | 0 |

- `purchase`: none of the five runs added a tab. With 1.3.1, three of four did.
- `room-rental`: all three runs made the tab of papers: one as cards, one as a grid by steps, one as a grid by roles.

**What the second AI reported**

- `class-morning`: the class list is not in the page, because the AI stopped to ask first. That is the right behaviour.
- `lost-property`: after a wrong description the diagram ends, though the item is still in the cupboard. The person's
  words do not say what follows.

**Runs that did not finish.** A first try at `purchase` five times ran into the usage limit of the account, and all five
runs were run again (the table above). Of the cut-off runs, one passed 20/20 with no second AI, two had made a page with
no tab when the session ended, and two did nothing.

## 2026-12-28, skill 1.3.1

`npm run eval`, `claude-sonnet-5-6` at medium effort for the runs and the second AI, one run a case (Claude Code 2.1.358,
macOS). One run a case shows little.

| case | skill | run | script checks | second AI | turns | page after (s) | tokens read | tokens written | tool problems |
|---|---|---|---|---|---|---|---|---|---|
| cafe-orders | present | 1 | 20/20 pass | no faults | 1 | 26.8 | 83.2k | 4.8k | 0 |
| class-morning | present | 1 | 13/13 pass | leftOut 1 | 1 | 21 | 84k | 3k | 0 |
| code-reminder | present | 1 | 11/11 pass | no faults | 1 | 27 | 135k | 3.4k | 1 |
| hiring | present | 1 | 19/19 pass | no faults | 1 | 22.4 | 82.5k | 3.7k | 0 |
| leave | present | 1 | 12/12 pass | no faults | 1 | 14.4 | 79.5k | 2.1k | 0 |
| lost-property | present | 1 | 14/14 pass | wrongOrder 1 | 1 | 18.6 | 80.8k | 2.8k | 0 |
| owl | present | 1 | 22/22 pass | wrongOrder 1 | 1 | 30.4 | 83.7k | 4.9k | 0 |
| purchase | present | 1 | 18/20 FAIL | no faults | 1 | 41.8 | 89k | 7.7k | 0 |

**Script check that failed**

- `purchase`: the AI added a tab of papers ("Giấy tờ"), shown as a grid by stage, which nobody asked for. The skill says
  an everyday process gets no tab just because it names papers. This is left as a failure.

**What the second AI reported** (read with care: it can be wrong)

- `class-morning`: the class list is not in the page. That is the right behaviour here: the AI stopped to ask first.
- `lost-property`: after "that is not your item" the diagram ends, though the item is still in the cupboard. The person's
  words do not say what follows, so this is a matter of reading.
- `owl`: the only way on to the small aviary is the "no" answer to "losing weight?", with "eats by itself" as a note, so
  there is no way to stay resting. A fair point against the diagram.

**How this table was made**

The pages and replies come from one run of all cases. Then, on those same saved pages (`--recheck`), two script checks
that were too strict were fixed, and the second AI was asked again because a bug in the eval had lost all its answers.
No case was run again.

- `owl` asked for "a member of the public" among the roles. That person only makes the first call, and a start has no
  role. The words must now be somewhere in the page.
- `class-morning` wanted a question mark in the reply. The AI asked by giving three choices ("Bạn chọn một cách nhé").
  A choice put to the person now counts.

In this run no case needed the follow-up. In an earlier trial `leave` asked three questions before drawing, as the skill
tells it to, so expect the number of turns to differ between runs.

**Purchase again, three more runs the same day**

From a clean copy of the repository: `npm run eval -- --case purchase --runs 3`. Two of the three runs added the same
unasked tab of papers as a grid; the third passed 20/20. The second AI found no faults in any of them. So this is not
a one-time slip: three of four runs did it.
