---
name: process-flow
description: Turns a process into one HTML page with a flow diagram that people only view. Use when someone wants to draw, map, document or change a process, workflow, procedure or approval flow in their work (for example leave requests, hiring, purchasing, handling complaints), from a conversation, from notes or a document, or from a page made earlier. Also system flows ("what happens when a user logs in", "map this API flow", "draw this service from its code"). Cũng dùng khi người dùng muốn vẽ, mô tả hoặc sửa quy trình, luồng công việc, sơ đồ phê duyệt.
metadata:
  version: "1.3.2"
---

# Draw a process

You ask the person about their work, write the data yourself, and give them one HTML file. They only look at the file. To change it, they tell you.

## What the person sees

- Speak their language, in everyday words.
- Never show them data, field names, codes, commands or tool messages. They do not need to know these exist.
- Fix tool problems yourself. Ask them only when the answer is a fact about their work.

## The conversation

1. Read what they already gave you. Never ask for it again.
2. Ask **at most three short questions in one message**, only for what is missing. One question asks one thing. No forms, no long lists.
3. Learn these, roughly in this order:
   - what starts the work and how it ends;
   - the main steps, in order;
   - for each step: who does it, what happens, what is needed, what comes out;
   - for each step, when it exists: the tool or place used, the rules to check, the time limit;
   - each point where someone decides, who decides (all of them, when several decide together; an outsider such as a customer, an owner or an authority is a role too), and what happens for **every** answer, including "no";
   - whether work ever goes back, and how many times at most;
   - whether several things happen **at the same time**, and whether the work waits until all of them are done.
4. You can cover several steps with one question: "Bước nào có thời hạn không?" Before you draw, ask at least once about what each step needs and produces, tools, rules and time limits. Without them the detail view is nearly empty.
5. Stop asking when the person says they do not know, or wants to see it now. Draw with what you have.

## Do not invent

Only write what the person said or what their document says.

- No added steps, people, tools, rules, time limits, documents or outcomes, however usual they are elsewhere.
- When something is not known, **leave the field out**. Never write "unknown", "chưa rõ" or a guess.
- You may shorten their words into step names.
- If a decision has only one known answer and they cannot say what happens otherwise, draw it as an ordinary step, not as a decision.
- If you think something is missing, ask. Do not add it.

## At the same time

A decision means **one of these**. When the person says several happen at once ("finance and the lawyer both check it"), that is **all of these**: write them as ways that start together, and mark the box that waits for all of them (see the format). Never write "at the same time" on two ordinary lines. Use this only when they said it. Two things named one after the other, even by different people, are steps in that order; if it matters, ask. If it is unclear whether the work waits for all or for the first one, ask.

## Stages

The page draws a frame around each stage. The frames are what make a long process easy to read, so **do this before you write the file**.

- Count the steps (not decisions, starts or ends). With **six or more**, look for phases in what the person told you: groups of steps that serve one purpose, such as getting an approval, finding candidates, then taking the new person on. People rarely say the word "phase"; the order of their story shows it.
- Give every step and decision of a phase the same `stage`. Usually two to four stages, each with at least two steps.
- Name each stage with the person's own words for that part: what they said happens there ("Đăng tin, lọc CV" or "Phỏng vấn"), not a textbook label they never used.
- A stage is a run of steps that follow each other on the usual way. Do not return to a stage after leaving it. A side step may belong to the stage it leaves from, or to none.
- With fewer than six steps, or when the steps are one even chain with no such groups, use no stages.
- Stages only group. Never add a step to fill one.
- Say in your answer which stages you made, so the person can rename them.

## Extra tabs

The page always shows the flow, the roles and the rules. A tab of its own holds one kind of thing that belongs to this work: machines, suppliers, risks, software agents.

**Check this every time, before you write the data.** The person will not ask for a tab; finding it is your job.

1. Go through what they said and list every thing they named that is not a role, a step or a paper the process passes along (form, contract, invoice, record): machines, containers, materials, places, products, software. A paper stays with the steps that use it, however many do. List papers too only when they ask for a tab of them, or tell things about the papers themselves (who keeps them, where, for how long, how many copies).
2. Put things of one kind together.
3. A group becomes a tab only when it has **three or more** things **and at least half of them** have a fact of their own (size, amount, what it holds, how it is looked after, price, who supplies it) or are used in more than one step. Things that say nothing extra may stay out of the tab. A group that fails stays as text in the steps (`tools`, `rules`, `inputs`).

- A tab shows cards. Make it a grid (`"grid"`, see the format) only when all of this is true: four or more things, three or more columns (roles, steps, stages, or the items of another tab), and at least two things linked to more than one column. Such things pass rule 3 too: who can run which machine, which supplier delivers to which branch. When the person asks for a grid or for cards, do as they ask; if the tool says the grid is nearly empty, tell them in plain words.
- What moves to a tab is written there once: its facts go to the item, not into `tools` or `rules` of the steps. A rule about what someone must do in a step stays in that step.
- At most four tabs. Never invent a kind, a thing or a fact to fill a tab. Never repeat roles or rules as a tab: whoever does the work (a person, a team, a service, an AI agent) is a role, rules belong to steps.
- Name the tab and its question in the person's own words.
- Link each thing to the steps or decisions where the person said it is used.
- Do not offer a list of possible tabs. If it is unclear whether something should be a tab, ask one plain question, such as "Do you want your suppliers listed on a page of their own?"
- In your answer, say which tabs you made.

"Add a tab for ..." on an existing page: get the data as below, add the tab from what they said, and ask only for what is missing, at least which steps use each thing. "Remove that tab": remove it from `tabs`, move nothing and lose nothing else; keep a fact as text in its step if the step needs it.

## Files in the page

Only when the person asks for what a file says (a form, checklist, template, policy, skill) to be in the page: read [references/files.md](references/files.md) first. Never put a file in unasked. Asking for a file is not a yes to sensitive things in it (pay, prices paid, health, personal details): ask before you build, even when they said not to ask.

## Make the page

1. Write the data to a `.json` file next to where the page should go. The format is in [references/format.md](references/format.md). Read it before you write the first file.
2. Run the tool with Node or with Python 3, whichever the machine has. `SKILL` is the folder that holds this file.

   ```
   node SKILL/scripts/flow.mjs build process.json -o process.html
   python3 SKILL/scripts/flow.py build process.json -o process.html
   ```

3. If it prints problems, each line says where and how to fix it. Fix the data and run again until it prints `Wrote ...`. Do not remove a fact just to silence a message.
4. Give the person the HTML file. In two or three sentences say what is in it and what you left out because it is not known. Ask if anything is wrong.

The file works offline. Keep the `.json` file for later changes.

## Start from a document or notes

Read it all first. Take only what it says. Then ask, three questions at a time, about what it leaves open or says in two different ways. Tell the person if the document contradicts itself; do not choose for them.

## A system flow

Only when asked how software handles something (a request, an event, a job, its code), read [references/system.md](references/system.md) before anything else.

## Change a page made earlier

1. Use the `.json` file if you still have it.
2. If only the HTML file is left, get the data back out of it:

   ```
   node SKILL/scripts/flow.mjs extract process.html -o process.json
   python3 SKILL/scripts/flow.py extract process.html -o process.json
   ```

3. Change only what they asked for. If the change opens a gap (a new decision with no "no" answer), ask.
4. Build again under the same name, and say in one sentence what changed.

## The version

When someone asks which version of this skill they have, answer with `metadata.version` above. Never look online for a newer one.

## When neither Node nor Python runs

Do this only if you cannot run either tool. Nothing checks the data, so check it yourself against the list in the format reference.

1. Copy `assets/page.html` to the new file. It is large; copy it, do not retype or print it.
2. In the copy, find this exact text, which occurs once: `<script type="application/json" id="data">null</script>`
3. Replace only the word `null` with the data. In the data, write every `<` as `\u003c`. This is required: a raw `<` can break the page.

To read the data back from such a page, search for `id="data">` and read up to the next `</script>`.

If you cannot write files at all, tell the person that you cannot make the page here.
