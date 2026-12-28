# System flows

For how a system handles one thing: "what happens when a user logs in", "map this API flow", "draw this service from its code". Everything in SKILL.md still holds: everyday words, ask little, invent nothing.

## One flow

One page is **one request, event or job**, from what starts it to every ending. For two, make two pages or ask which one.

- Put in: the retries (a way back with `loop` and `limit`), time limits (`timeLimit`), what happens on an error, on a timeout and on "no", and the automatic checks (decisions with no `decider`, or with the service that decides).
- Work that runs at the same time: ways that start together, and `waitsForAll` where it waits.
- Whoever acts is a role. Give it `"kind": "service"` (a service or system) or `"kind": "agent"` (an AI or software agent). People and teams need no `kind`. A person who approves, or must reply, is a person.
- Databases, queues and outside systems are things for a tab when they pass the tab test; otherwise name them in `tools`. An outside system that itself does a step is a role.
- Name steps by what happens ("Check the password"), not by function, class or endpoint names.

## From code

- Find where the thing comes in and follow that one path through to every way it can end. Read what it calls; do not read the whole project.
- Draw what happens with the settings as they come. Look up the default of any setting, option or feature flag that guards a part, also inside a job that runs later or on a schedule: that is often where it is switched off. If it is off by default, leave the part out, or say in the step that it happens only when turned on, and tell the person.
- Follow the last step to its real end, including when the message, email or save fails. Draw a retry only where the code tries that one again, with the code's limit: an error caught and only logged on the way never reaches the retry. A failure that is only logged is an ending where nobody is told.
- Keep what a reader wants to know: usually **8 to 20 steps**. Do not draw it function by function: logging, mapping and helpers are not steps.
- Never write passwords, keys, tokens, connection strings or internal addresses into the data.
- Where the code does not show something (what another service does, a setting that is not there, what happens after a queue), or you did not open the code of a part, leave it out and **tell the person** what you could not see. Do not guess.
- Say in `summary` that the page is an overview made from the code, not a complete reference.

## What does not fit

Say so plainly and offer a flow instead: "I can draw what happens for one of these, from start to end. Which one?"

- a map of which systems talk to which, with no order;
- database tables and how they relate;
- class diagrams;
- a long exchange of messages back and forth between two parties.
