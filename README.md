# process-flow

A skill that turns any process into one HTML page with a clickable diagram. You tell your AI how the work goes,
it asks a few questions, and you get a file that opens in a browser and works offline. When your work has other
things worth seeing at a glance, such as equipment, suppliers or risks, the page gets tabs for them.
When it helps, a tab is a grid (who can run which machine), and a form or checklist can sit inside the page.
Anyone who gets the page can read everything in it.

[![A leave request told to an AI, then the diagram it made](site/media/readme-en.webp)](https://ens-phat-nguyen.github.io/process-flow/)

**[See it working](https://ens-phat-nguyen.github.io/process-flow/)** · **[Download the skill (.zip)](https://ens-phat-nguyen.github.io/process-flow/process-flow.zip)**

## Install

| Your AI | What to do |
|---|---|
| Claude app | Turn on "Code execution and file creation" in Settings. Then Plugins, Add, Upload plugin, and pick the zip (older layouts: Customize, Skills, +, Create skill, Upload a skill). Not tested yet. [Help page](https://support.claude.com/en/articles/12512180) |
| Claude Code | Unzip into `~/.claude/skills/`. [Documentation](https://code.claude.com/docs/en/skills) |
| Codex | Unzip into `~/.agents/skills/`. [Documentation](https://learn.chatgpt.com/docs/build-skills) |
| Another AI that reads skills | Unzip into its skills folder. [About the format](https://agentskills.io/) |

Outside the Claude app, the computer needs Node or Python 3. No packages.

## Use

- "Draw our team's leave request process. Ask me whatever is missing."
- "Draw what happens when a user logs in. Use the code in this folder."
- "Here is our procedure document. Turn it into a diagram, use only what it says, and ask me about anything unclear."
- "In this process page, finance pays within 3 days, not 2. Please change it."

The skill charges nothing; your own AI does the work, on your plan. The page it makes sends nothing anywhere, but
what you type to your AI goes to that AI's provider.

## Tiếng Việt

process-flow là một skill biến một quy trình bất kỳ thành một trang HTML có sơ đồ bấm xem được. Bạn kể cho AI
công việc chạy ra sao, AI hỏi vài câu, bạn nhận một tệp mở bằng trình duyệt, không cần mạng. Công việc có thêm thiết bị, nhà
cung cấp hay rủi ro đáng xem riêng thì trang có thêm thẻ cho chúng. Khi có ích, thẻ trình bày dạng bảng ô (ai vận hành được máy nào),
và biểu mẫu hay danh mục kiểm tra có thể nằm ngay trong trang. Ai có trang này đều đọc được mọi thứ trong đó.

Tải [tệp zip](https://ens-phat-nguyen.github.io/process-flow/process-flow.zip), thêm vào AI của bạn theo bảng trên, rồi nói: "Vẽ giúp mình quy trình xin
nghỉ phép của nhóm. Thiếu gì thì hỏi mình." Hướng dẫn từng bước bằng tiếng Việt có trên
[trang giới thiệu](https://ens-phat-nguyen.github.io/process-flow/?lang=vi).

## Develop

| Folder | What is in it |
|---|---|
| `skill/` | The skill: `SKILL.md`, the two tools and the page template |
| `src/` | The diagram page. `layout.ts` places the boxes, `route.ts` draws the side lines, `text.ts` holds its words |
| `test/` | Tests of the tools, of the finished pages and of the landing page |
| `eval/` | Cases that measure what an AI makes with the skill |
| `examples/` | The data of the example processes |
| `site/` | The landing page, served as it is, and the zip it links to |

```sh
npm install
npx playwright install chromium webkit firefox   # once

npm run build          # src/ into skill/assets/page.html, the notices and the zip
npm run site           # examples, pictures, zip and notices of site/
npm run zip:check      # fails when the zip no longer matches skill/
npm run typecheck
npm test               # flow.mjs and flow.py on the same good and bad data
npm run test:browser   # finished pages from disk, offline, in three engines
npm run test:site      # the landing page under /process-flow/; SHOTS=<folder> keeps pictures
npm run serve          # http://localhost:8080/process-flow/
```

Before a release, `npm run eval` checks how well an AI does the job with the skill: see [eval/README.md](eval/README.md).

After changing `src/`, run `npm run build` and then `npm run site`. `skill/scripts/flow.mjs` and `flow.py` are the
same tool twice: change both, then run `npm test`.

**Video.** `demo-en.mp4`, `demo-vi.mp4`, `poster-en.jpg` and `poster-vi.jpg` in `site/media/`. `SHOW_VIDEO` in
`site/config.js` hides the section.

**Publishing.** The "Pages" workflow publishes `site/`. It runs only when started by hand.

## Notices

Third-party software and the typeface are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
The code of this repository and the skill are under the [MIT licence](LICENSE).
