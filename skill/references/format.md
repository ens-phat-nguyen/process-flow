# The data file

One JSON object. Write the texts in the person's language. Leave out every field you have no fact for.

```json
{
  "version": 1,
  "lang": "vi",
  "title": "Mượn thiết bị họp",
  "summary": "Từ lúc cần mượn đến lúc trả lại",
  "roles": [
    { "id": "nv", "name": "Nhân viên" },
    { "id": "hc", "name": "Hành chính" }
  ],
  "starts": [{ "id": "can", "name": "Cần mượn máy chiếu" }],
  "steps": [
    { "id": "xin", "name": "Gửi đề nghị mượn", "role": "nv", "inputs": ["Ngày và giờ cần dùng"], "tools": ["Email"] },
    { "id": "giao", "name": "Giao thiết bị", "role": "hc", "outputs": ["Phiếu mượn"], "needsPerson": true },
    { "id": "tra", "name": "Trả thiết bị", "role": "nv", "timeLimit": "Trong ngày" }
  ],
  "decisions": [
    {
      "id": "con",
      "name": "Còn thiết bị không?",
      "decider": "hc",
      "outcomes": [
        { "label": "Còn", "to": "giao" },
        { "label": "Hết", "to": "het" }
      ]
    }
  ],
  "ends": [
    { "id": "xong", "name": "Đã trả đủ" },
    { "id": "het", "name": "Hẹn dịp khác" }
  ],
  "connections": [
    { "from": "can", "to": "xin" },
    { "from": "xin", "to": "con" },
    { "from": "giao", "to": "tra" },
    { "from": "tra", "to": "xong" }
  ]
}
```

## Fields

| Where | Fields |
|---|---|
| top | `version` (1), `lang` (`"vi"` or `"en"`, sets the page's own labels), `title`, `summary`, then the lists below |
| `roles` | `id`, `name`, `about`, `kind` |
| `starts`, `ends` | `id`, `name`, `description`; ends also `waitsForAll` |
| `steps` | `id`, `name`, `role`, `stage`, `description`, `inputs`, `outputs`, `tools`, `rules`, `timeLimit`, `needsPerson`, `mayAsk`, `waitsForAll` |
| `decisions` | `id`, `name`, `decider`, `stage`, `description`, `inputs`, `outputs`, `tools`, `rules`, `timeLimit`, `mayAsk`, `outcomes`, `waitsForAll` |
| `outcomes` | `label`, `to`, `when`, `loop`, `limit` |
| `connections` | `from`, `to`, `label`, `when`, `loop`, `limit` |
| `stages` | `name`, `about`, `lead` (a role id). Optional: only to add these to a stage |

- Types. Most fields are a text in quotes. The exceptions:

| Field | Write | Not |
|---|---|---|
| `limit` | `2`, a whole number above 0 | `"2"`, `"Tối đa 2 lần"`, `"2 times"` |
| `version` | `1` | `"1"` |
| `loop`, `needsPerson`, `waitsForAll` | `true` or `false` | `"true"`, `"có"` |
| `inputs`, `outputs`, `tools`, `rules`, `links` | a list: `["Email"]` | one text: `"Email"` |
| `facts` | `[{ "label": "Giá", "text": "5 triệu" }]` | `{ "Giá": "5 triệu" }` |

- `timeLimit` and `mayAsk` look like a number and a yes/no but are texts: `"2 ngày"`, `"Hỏi kế toán khi chưa rõ mã chi phí"`.
- `id`: short, letters without accents, digits, `-`, `_`. Readers never see ids; never write one inside a visible text.
- `role` and `decider`: the `id` of a role. When several do it or decide **together**, a list: `"decider": ["chu", "ketoan"]`. Every one of them is named; do not put the second person in the description. A stage's `lead` is one id.
- `kind` of a role: leave it out for a person or a team. `"service"` for a service or system, `"agent"` for an AI or software agent. Only a person or team is ever highlighted as deciding or having to act.
- Someone outside the team who does or decides something (a customer, an owner, an authority) is a role too: add them to `roles` and name them.
- `needsPerson: true`: the work stops here until a person acts, such as a signature or a customer's reply. It is highlighted. A decision is highlighted when it has a `decider`; give it one whenever the person said who decides, and leave it out for an automatic check or when it is not known.
- `mayAsk`: a sentence saying whom someone may ask during this step, and when. It shows a small mark.
- `stage`: the same words on each step or decision of one phase. The page draws a frame around them.

## Extra tabs

Optional: leave `tabs` out unless SKILL.md says to add one.

```json
"tabs": [
  {
    "id": "may",
    "name": "Thiết bị",
    "question": "Việc nào dùng máy gì?",
    "icon": "tool",
    "items": [
      {
        "id": "maychieu",
        "name": "Máy chiếu",
        "description": "Dùng ở phòng họp lớn",
        "facts": [{ "label": "Số lượng", "text": "2 cái" }],
        "links": ["xin", "giao", "hc"]
      }
    ]
  }
]
```

| Where | Fields |
|---|---|
| tab | `id`, `name` (30 characters at most), `question` (short, 60 at most), `icon`, `items` (at least one), `grid` |
| item | `id`, `name`, `description`, `facts`, `links`, `files` |
| fact | `label`, `text`: both texts, also for numbers: `"2 cái"` |

- `icon` is one of: `box`, `tool`, `book`, `bolt`, `bot` (software agent), `place`, `shield`, `money`, `warning`, `folder`, `list`, `truck`.
- `links` is a list of texts. Each is the `id` of a step, a decision, a role or an item on **another** tab, or the exact words of a `stage`. Not a start or an end.
- Write each link once, on the item. The page shows it from both sides.
- `grid`: leave it out for cards. To show the tab as a grid, say what the columns are: `"roles"`, `"steps"`, `"stages"`, or the `id` of another tab. The dots come from `links`; write nothing twice. SKILL.md says when.
- `files` (also on steps and decisions): only as in [files.md](files.md).
- Every item needs a link of its own, or another item that links to it.
- Item ids are different from all role and box ids.

## Ways between boxes

- A start or a step leads on through `connections`. A decision leads on only through its own `outcomes`.
- **List the usual way first**: it is drawn as the straight main line.
- A way that goes back to an earlier box needs `"loop": true`. `limit` says how many times at most; use it only if the person gave a number. It is that number alone, and the page writes the words around it ("tối đa 2 lần"), so keep them out of `label` too:

```json
{ "label": "Cần bổ sung", "to": "xin", "loop": true, "limit": 2 }
```
- Ends have no way out.

## At the same time

`connections` and `outcomes` choose **one** way. To start several together (two to four), such as two teams checking the same request, make `to` a list:

```json
{ "from": "gui", "to": ["tc1", "ls1"] }
```

Where the work waits until all of them are done, set `"waitsForAll": true` on that step, decision or end, and lead the last box of each way to it:

```json
{ "id": "ky", "name": "Ký hợp đồng", "role": "kd", "waitsForAll": true }
```

- A box that starts ways together has no other way out. A decision may: `"outcomes": [{ "label": "Ổn", "to": ["a", "b"] }, ...]`.
- A way may hold several steps, decisions, loops back inside it, and more ways that start together. A decision inside a way may lead to an end: that stops everything.
- Every way must be able to reach the box that waits. Ways that never meet again need no `waitsForAll`; give each its own end.
- Two ways never share a box, except the one that waits and an end reached by a decision.

## Without the tool, check this yourself

At least one start, one step or decision, one end. Every `waitsForAll` box is reached by all the ways of one list. All ids different. Every `to`, `from`, `role`, `decider` exists. Every start and step leads somewhere. At most four tabs, none empty, every item linked. Every decision has at least two outcomes, each with `label` and `to`. Every box can be reached from a start and can reach an end. Every way back has `"loop": true`. No comments or trailing commas.
