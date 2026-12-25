# Canvas JSON contract reference

The seed written by the model and the result exported by the user use the same structure. Understanding this one file is enough.

## Top-level structure

```json
{
  "_note": "a hint added automatically at export time; just ignore it when reading",
  "version": 2,
  "canvasId": "c7k2m1",
  "meta": {
    "title": "Order hub",
    "device": "desktop",
    "lang": "en",
    "cols": 24,
    "majorCols": 12,
    "rowHeight": 32,
    "gap": 6,
    "userNotes": "things not yet decided at the whole-page level, written by the user"
  },
  "screens": [ /* see below */ ]
}
```

- `device` can be `desktop` (24 fine / 12 major columns), `tablet` (16 / 8), `android` (8 / 4), or `ios` (8 / 4). Every two fine columns form one major column.
- Schema v2 uses fine-column coordinates. A v1 seed or draft is migrated on import by doubling every horizontal `x` and `w`; `y` and `h` are unchanged. Legacy `device: "mobile"` maps to `"android"`. Never double coordinates that are already in a v2 export.
- `lang` (`en` or `zh`) picks the canvas UI language and nothing else. Resolution order is `?lang=` → `meta.lang` → browser language → English. Set it to the language you are talking to the user in, so the tool matches. It never touches the user's data: block labels and notes are stored verbatim and are never translated.
- **`device` really belongs to each individual screen (see below); `meta.device` is only the fallback value**, and it is also a copy of the first screen, kept for the sake of old readers that only look at `meta`. To determine what device a given screen is, **always look at `screens[].device`**, never at `meta.device`. Only fall back to `meta.device` when old data has no `screens[].device`.
- `userNotes` and each block's `note` are **constraints the user wrote down explicitly**. They are the highest-density information in this contract; having read them you must act on them, and they may not be treated as mere suggestions.
- `canvasId` is used only on the browser side to distinguish localStorage drafts; it has nothing to do with your implementation.

## screen

```json
{
  "id": "s1",
  "name": "Order list",
  "device": "desktop",
  "cols": 24,
  "majorCols": 12,
  "note": "operations looks at this page first thing every morning",
  "blocks": [ /* see below */ ]
}
```

The order of `screens` is the navigation order. `name` is the screen name the user gave it, and using it directly as the route/page name is usually correct.

**`device` is per-screen, and this is not an optional detail.** In one and the same system, the field-execution page being a phone and the management dashboard being desktop is one of the most common shapes. Therefore:

- Each screen's coordinates are governed by **its own fine-grid `cols`**. Android and iPhone screens have 8 fine columns, so `x + w <= 8`.
- Do not assume all screens are the same width, and do not use the first screen's column count to read the second screen's coordinates.
- One screen being mobile does not mean the whole system is mobile — most likely it is just that one role using a phone.
- `cols` and `majorCols` are derived from `device`; they are included so the reader never has to infer the unit from the device name.

## block

```json
{
  "id": "b1",
  "type": "table",
  "label": "Order table",
  "note": "defaults to time descending, supports filtering by status",
  "x": 2, "y": 2, "w": 10, "h": 8
}
```

The coordinate unit is a **fine grid cell**, not a pixel and not a major column:

- `x` starts at 0, the left edge; `x + w <= cols`
- `y` starts at 0, top to bottom, with no upper bound
- `w` / `h` are how many cells it spans
- One major column contains two fine columns. Even `x` and `w` values align to major-column edges; an odd value deliberately expresses a half-major-column position.

There are three legal reading strategies for converting this into a layout; pick one according to your tech stack:

1. **Fine grid with major guides**: give desktop a 24-track grid, tablet 16, and phones 8, then map `x`/`w` directly (`grid-column: x+1 / span w`). Draw a stronger guide every two tracks. If the product uses a strict 12-column CSS grid, align components to even coordinates unless a half-step is an intentional exception.
2. **Flex/Stack**: blocks on the same row (overlapping `y` ranges) are sorted by `x` and laid out horizontally, with `w` determining the flex ratio; different rows stack vertically.
3. **Layered positioning**: smaller `y` is higher up, smaller `x` is further left. Suited to overlays the user deliberately stacked on the canvas (for example a `modal` sitting on top of content).

The order of the `blocks` array is the z-order: **blocks later in the array are drawn on top**. A user may deliberately stack a `modal` over a `table` to mean "the drawer that pops open when you click this row".

## block type catalog

`type` determines what this block looks like in the wireframe, and strongly hints at what it should be implemented as. Read it according to the intent the user was expressing with it; do not copy it over mechanically.

### Structure

| type | Name | Default w×h | What it should be implemented as |
|---|---|---|---|
| `navbar` | Top navigation | 24×2 | Top bar: brand, global navigation, environment switcher, user menu |
| `sidebar` | Sidebar | 4×10 | Left navigation: grouped resource list, often with counts |
| `tabs` | Tabs | 20×1 | Switching between views at the same level |
| `section` | Content section | 20×6 | A region not yet broken down further; **you must read the note to know what goes inside**; if the note is empty it means the user has not figured it out either, so ask |
| `footer` | Footer | 24×3 | Footer, status bar, version info |

### Content

| type | Name | Default w×h | What it should be implemented as |
|---|---|---|---|
| `heading` | Heading | 12×1 | Page title / section title |
| `text` | Text block | 12×3 | Explanatory text, body copy |
| `image` | Image/graphic | 8×6 | Images, illustrations, avatar groups, product image slots |
| `card` | Card | 6×5 | Reusable card unit |
| `list` | List | 6×8 | Item list (not a table) |
| `kpi` | Metric card | 6×3 | A single key metric plus its trend |
| `chart` | Chart | 12×7 | Line/bar/area chart |
| `table` | Data table | 24×8 | Data table, usually with sorting, filtering, and pagination |
| `log` | Log stream | 12×7 | Real-time logs, event streams, code |
| `map` | Map | 12×9 | Maps, topology diagrams, canvas-style spatial views |

### Interaction

| type | Name | Default w×h | What it should be implemented as |
|---|---|---|---|
| `form` | Form section | 8×8 | A group of inputs plus submit |
| `button` | Button | 4×1 | Primary action button |
| `modal` | Modal/drawer | 10×6 | Overlay: dialog, drawer, detail panel |
| `empty` | Empty state | 12×6 | Placeholder and guidance when there is no data |

When a user picks a type, it usually means they want the **semantics** of that thing, not just its shape. The difference between `table` and `list`, and the position of a `modal`, must both be read semantically.

## Rules for writing a seed

- One `screen` = one real page. Do not split one screen into two just to pad the count.
- **Pick the right device for each screen.** Roles that are out in the field — inspectors, couriers, sales — get phone screens; roles that manage, configure, and watch dashboards get desktop. Pick wrong and the user will feel it is off at first glance.
- **A phone screen has only 8 fine columns (4 major)**; it holds far less than you think. Use odd fine-column values only for deliberate half-step alignment. Do not force the desktop formula (sidebar + wide table) into it — a field screen is usually "one big list + one big button".
- Blocks get the **area that their real content volume should occupy**. A `table` is given 8 rows of height not because it looks nice but because the user needs to read data there.
- `note` is the only asynchronous communication channel between you and the user. Put the things you are unsure about but that are not worth interrupting the user for into the note; the user will simply change or delete them.
- Give a first version using the most common reading, and let the user change it. **Do not** fill the seed with a pile of `section` placeholders — that turns the canvas back into a blank one.
- 4–9 blocks per screen is a comfortable density. Fewer than 3 means you were lazy; more than 12 means you are making decisions on the user's behalf.
