# Project Olivaw, the website

The page of [Project Olivaw](https://github.com/Project-Olivaw), a one-person workshop for open source robots. It will live at
<https://polivaw.grisu.co>.

The idea of the design: **what exists is in colour, what does not is still a drawing.** The robots on the page are their real CAD.
When a part comes off the printer, one line in one file changes and the part gets its colour, on every page.

## Run it

```sh
pnpm install
pnpm dev        # http://localhost:4321
pnpm build      # into dist/
pnpm preview    # the built site, compressed like on a host: http://127.0.0.1:4400
pnpm verify     # types, tests, build, links, privacy and speed. Must be green before anything goes out
```

Node 22.18 or newer, and pnpm. `pnpm verify` needs Google Chrome, and `ffmpeg` for one of its tests.

## Add something

| I want to | Then |
| --- | --- |
| add a project | One folder with one file: [docs/adding-a-project.md](docs/adding-a-project.md) |
| add a video | Drop it into the project's `footage` folder and run `pnpm footage`: [docs/adding-footage.md](docs/adding-footage.md) |
| say that a part is printed | Add its name to `model.real` in the project's `project.yaml`, then `pnpm stills <project>` |
| change a text of the site | `src/i18n/en.ts` and `src/i18n/es.ts`. A text that is missing in one of them stops the build |

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/content/projects/` | One folder for each project: its text, model, pictures and clips |
| `src/showcases/` | The live pieces. Each has `Piece.astro` (what is there without a script) and `live.ts` (what makes it move) |
| `src/lib/stage/` | The 3D engine: WebGL2, no library, 17 kB. It draws lines or colours, prints a robot from the bed up and takes it apart |
| `src/lib/robots/` | The mechanics: P.O.T.R.O.'s linkage, E.S.T.E.L.'s equations and its two controllers |
| `src/lib/minds/`, `src/lib/mapper/` | Our Rust code as WebAssembly: the owl's mind and eyes, and the lidar mapping. Sources in `tools/` |
| `src/components/`, `src/pages/`, `src/styles/` | The parts of the pages, the pages, the colours and the motion |
| `tools/` | What makes the models, the pictures, the fonts and the WebAssembly. The site is built without them |
| `scripts/` | `footage`, `licences` and `verify` |

## How it stays fast

A page loads less than 3 kB of script. A live piece fetches its own code when somebody comes near it, runs only while it is on the
screen and sleeps when nothing changes. Models are unpacked in a worker. Most of the motion is CSS that follows the scroll. The
limits are in `scripts/verify.ts` and are measured on the built site.

Without JavaScript, without a graphics card, or when somebody asks for less motion, the drawings are still there and every word can
be read.

## Licence

The code is under [Apache 2.0](LICENSE). The robots, their drawings and models belong to their own repositories and have their
licences; the ones the site shows are listed on each project's page. The Olivaw name and logo are for giving credit, not for the
brand of your own product. The typefaces Saira and Source Sans 3 are under the SIL Open Font License 1.1.
