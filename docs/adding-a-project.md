# Adding a project

A project is one folder in `src/content/projects/`. The folder's name is its address: `src/content/projects/my-robot/` becomes
`/projects/my-robot/`, in English and in Spanish. Nothing else has to be changed: the row of robots, the board, the "next" links
and the site map read the folders.

## 1. The text

Create `src/content/projects/my-robot/project.yaml`. This is the shortest one that works:

```yaml
name: My Robot
group: robots
order: 90
line: { en: "One sentence that says what it is.", es: "Una frase que dice qué es." }
today: { en: "Designed. Nothing has been printed.", es: "Diseñado. No se ha impreso nada." }
checked: 2026-12-31
```

| Field | What it is |
| --- | --- |
| `group` | `robots`, `arms`, `flying`, `objects` or `tools`. Tools get a line in the list and no page of their own |
| `order` | Its place in the lists, small numbers first |
| `today`, `checked` | How far it is, and the day somebody looked. Write only what is true on that day |
| `stages` | The five cells on the board: `designed`, `simulated`, `printed`, `built`, `moves`. Each is `yes`, `part`, `no` or `none` (not needed) |
| `repository`, `licence`, `credit` | The name on GitHub, one of the licences in `src/lib/licences.ts`, and the credit line of its `NOTICE`. `pnpm licences` compares them with the repository |
| `cover` | A picture for a project without a 3D model: `{ file, alt }`. With `top: false` it stays off the top of its own page |
| `story` | The chapters of its page: a title, a text and one thing to `show` |
| `numbers` | A value, what it is, and `from`: `measured`, `counted`, `calculated`, `simulated` or `datasheet` |

Every text is `{ en: ..., es: ... }`, or one text for both languages. Put quotes round a text with a comma or a colon in it.

Everything except a tool gets a page of its own. A tool gets one when it has a `story`.

## 2. Something to see

A chapter can show one of these:

```yaml
story:
  - title: { en: "Turn the crank", es: "Gira la manivela" }
    text: { en: "...", es: "..." }
    show: { showcase: leg }                 # a live piece from src/showcases
  - title: ...
    show: { apart: true }                   # this project's own 3D model, coming apart
  - title: ...
    show: { picture: { file: ./bench.jpg, alt: { en: "What one sees", es: "Lo que se ve" } } }
  - title: ...
    show: { footage: first-steps, wanted: { en: "The first steps, from the side.", es: "..." } }
```

`footage` with a `wanted` text is an empty place that says "Not filmed yet". When the clip arrives it takes that place: see
[adding-footage.md](adding-footage.md).

A photo must not say where it was taken. `pnpm verify` refuses pictures with GPS data. On a Mac: open it in Preview, Tools, Show
Inspector, GPS, Remove Location Info.

## 3. The 3D model (optional)

`model.parts` is a small file with the robot's CAD: every part, its colour, the edges for the drawing and where the part goes when
the robot comes apart.

1. Describe the robot in `tools/models/models.toml`: its repository and STEP file, and, if you like, which parts move together and
   where they go when it comes apart. Without that, every part moves away from the middle.
2. Run `tools/models/build.sh my-robot`. It needs [uv](https://docs.astral.sh/uv/) and the robot's repository beside this one.
3. Add the printed parts to `project.yaml`. They appear in colour, everything else stays a drawing:

   ```yaml
   model: { real: ["leg_*", crank], az: 38, el: 14 }
   ```
4. Run `pnpm stills my-robot`. It draws the pictures that are there before the 3D view has loaded.

When a new part comes off the printer, add its name to `real` and run `pnpm stills my-robot` again. That is the whole update.

## 4. Look at it

```sh
pnpm dev        # http://localhost:4321
pnpm verify     # everything that must be true before it goes out
```

A mistake in the file stops the build with the project, the field and what was expected.

## A new live piece

A piece is a folder in `src/showcases/`:

- `Piece.astro` is what a visitor sees without a script: a picture or an SVG, and the controls.
- `live.ts` exports `start`. It gets its element and returns `frame(dt)`. It is fetched when somebody comes near it, runs only while
  it is on the screen, and sleeps when `frame` does not return `true`.

Add it to `src/showcases/index.ts` and give it a title and a text in `src/i18n/en.ts` and `es.ts`. From then on every project page
can show it by name, and it appears on the page of all showcases.
