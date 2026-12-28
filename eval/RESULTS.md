# Results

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
