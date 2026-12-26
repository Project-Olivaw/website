# Adding footage

1. Put the video into the project's `footage` folder. Its name becomes the clip's name, so choose it well:

   ```
   src/content/projects/potro/footage/first-steps.mov
   ```

2. Run

   ```sh
   pnpm footage
   ```

   This writes the folder `first-steps/` beside it: two sizes (1080 and 720 lines) in two formats (AV1 and H.264), a poster and
   `clip.yaml`. It needs `ffmpeg` with `libsvtav1` and `libx264` (`brew install ffmpeg`).

3. Open `clip.yaml` and read the title and the description (`alt`). If the project's page already had an empty place for this clip,
   its text is there as a start. The build stops while they are empty. Check the day (`filmed`) too: a video that was edited or sent
   by a messenger has often lost it.

4. If the page did not have a place for it yet, add one to `project.yaml`:

   ```yaml
   show: { footage: first-steps }
   ```

Nothing else changes: the "Not filmed yet" picture is replaced by the clip.

## Choices

```sh
pnpm footage potro              # only this project
pnpm footage --poster=4.2       # take the still picture at 4.2 seconds
pnpm footage --sound            # keep the sound
pnpm footage --simulated        # it shows a simulation: the page says so
pnpm footage --again            # make it again, for example with another poster
```

## What it protects

- **Places.** A phone writes the coordinates of your home into every video. The clean copies are made without any of that, and then
  searched for it. If one still has a place in it, nothing is kept and the script says why.
- **The original.** Git ignores it (see `.gitignore`), because it does have the place in it. Keep it somewhere else, or delete it.
- **HDR.** iPhones film in HDR, which looks grey in many browsers. On a Mac the script converts it to normal colours first.

Clips play without sound while they are on the screen, and stop when they leave it. For people who ask for less motion, or who save
data, they wait for a press.

## Filming for the site

Landscape, 15 to 25 seconds, a quiet background, the camera on something that does not move. One action for each clip, with a second
of stillness before and after it. The clip repeats, so it is good when the end looks like the beginning.
