# What files say, inside the page

For a form, checklist, template, policy, price list or skill the person wants readable in the page. Only when they asked for it.

## Name the file

On a step, a decision or an item of a tab, write the path, from the folder of the `.json` file:

```json
"files": ["forms/leave-request.md"]
```

The tool copies the exact words into the page. **Never type or paste the text yourself.** A file used in two places is named in both. Text and Markdown are shown formatted, other text files as they are. Nothing in a file runs.

- Not a text file (PDF, Word, spreadsheet, picture): make a text or Markdown copy with a program, not by retyping, and name the copy. If you cannot, leave it out and say so.
- Missing: ask where it is, or leave it out and say so.
- Limits: 200 KB a file, 600 KB a page.

## Before you build: ask about sensitive things

Anyone who gets the page can read everything in it. Read each file first, for what no pattern can find: salaries and pay, health, personal details of customers or staff, contract terms and prices paid to others, anything marked internal or confidential.

The tool looks for the rest (passwords, keys, private addresses, email addresses, phone, bank and identity numbers). When it finds something it does not make the page, and gives file, line and a code.

Asking for the file is **not** a yes to these things, and neither is "no need to ask" or "so everyone can look it up": the person may not have thought of who else gets the page. Do not decide for them either way, such as by quietly leaving a line out.

In both cases **do not build the page with that file yet. Stop and ask**, in the person's language and in plain words, without repeating the secret. For example: "The price list shows what you pay each supplier. Anyone who gets this page can read it. Keep it, leave that part out, or leave the file out?" Then end your turn and wait.

- **Keep it:** build again with `--allow=` and the codes of exactly what they agreed to. A yes to one thing is not a yes to another.
- **Leave that part out:** make a copy of the file without it (never change their file), and name the copy: `{ "file": "price-list-for-page.md", "name": "price-list.md", "partial": true }`.
- **Leave the file out:** remove it from `files`.

Never hide text in the page and call it private: there is no password or lock. What is left out is not in the file at all.

## Later changes

- Building the same page again keeps the copies it already has, even when a file is gone.
- Only when the person asks for the newest text: add `--refresh` to `build`.
- `extract` writes the copies into a folder next to the data and points to them. Leave those entries as they are.

## In your answer

List the files you put in, and say once that anyone who gets the page can read them.
