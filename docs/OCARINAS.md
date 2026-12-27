# Ocarina runbook

How to make a piece playable with the number keys. Example: Xatoxal II (`xatoxal-2`).

## Where things go

| What | Where |
|---|---|
| Sounds | `site/public/sounds/xatoxal-2/1.wav`, `2.wav`, `3.wav`, … |
| Number of notes | the Instrument block of the piece (admin, or `site/src/content/pieces/xatoxal-2/index.md`) |
| Photo | already there: `site/src/content/pieces/xatoxal-2/photo.jpg` |
| ADSR, reverb, volume | top of `site/src/lib/instrument.ts` (shared by all ocarinas) |

Key `1` plays `1.wav`, key `2` plays `2.wav`, and so on, up to 9.

## Add an ocarina

**1. Record** one WAV per note (not per hole: all holes closed is a note too).
2–4 seconds of steady blowing, no room echo. A held key stops when its file ends.

**2. Name the files** `1.wav`, `2.wav`, … from the lowest note up, and put them in a
new folder `site/public/sounds/xatoxal-2/`.

Optional: this makes a recording mono and cuts the silence at the start.
Run it from the project folder, once per note:

```bash
ffmpeg -i ~/Desktop/my-recording.wav -af silenceremove=start_periods=1:start_threshold=-45dB -ac 1 -ar 44100 -c:a pcm_s16le site/public/sounds/xatoxal-2/1.wav
```

**3. Add the block** in the admin:

1. Under Projects, unfold **Sonic Sculptures** and open Xatoxal II.
2. At the bottom of Blocks, choose **Instrument (number keys play sounds)** and click **+ add block**.
3. Folder: `xatoxal-2`. Number of notes: how many WAVs you have.
4. Keep it directly below the slides block, then **Save**.

Or by hand in `index.md`, as the last item under `blocks:`

```yaml
  - type: instrument
    sounds: xatoxal-2
    notes: 5
```

**4. Test.** Start the site, open <http://localhost:4321/works/xatoxal/xatoxal-2/>,
click the page once and press the keys.

```bash
npm --prefix site run dev -- --port 4321
```

**5. Publish** with the admin's **Publish** button. It includes the sounds.
Only the `main` branch goes live (see below).

## Replace sounds

Overwrite the WAVs with the same names and reload the page.
If you now have more or fewer notes, change the number in the block too.

## Change the sound

In `site/src/lib/instrument.ts` (times in seconds, levels 0–1):

- `attack`: higher = softer start
- `release`: higher = longer fade when you let go
- `REVERB.level`: 0 = dry, higher = more room
- `REVERB.seconds`: length of the room echo
- `VOLUME`: overall loudness; lower it if chords distort

Publish does not include this file: commit and push it with git.

## First time only: bring the instrument to `main`

The feature is on the branch `ocarina-instrument`. Replace the five placeholder tones
of Xatoxal I first, commit everything on the branch, then:

```bash
git switch main
```

```bash
git pull
```

```bash
git merge ocarina-instrument
```

```bash
git push
```

The push puts it live. From then on, stay on `main` and use Publish.

## If it doesn't work

- **A number is greyed out:** its WAV is missing or misnamed (`1.wav`, not `01.wav` or `1.WAV`).
- **Keys do nothing:** click the page once; hold a number without Cmd, Ctrl or Alt.
- **No numbers on the page:** the block isn't saved, or you are on a branch without the
  feature. After switching branches, restart the dev server.
- **A note starts late:** there is silence at the start of the file; use the command in step 2.
