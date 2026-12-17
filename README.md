# Daily App Lab

Small, free browser apps from [Draft & Co](https://draftandco.space/). No account is required to use the apps. New projects focus on recurring frustrations in three-star app-store reviews.

[Open the live Lab](https://daily-app-factory.netlify.app/daily-apps/)

## Run locally

From this repo, run:

```sh
python -m http.server 4173 --bind 127.0.0.1 --directory public
```

On Windows, `py` also works. Then open [localhost:4173/daily-apps/](http://localhost:4173/daily-apps/). Serve over localhost rather than opening HTML files directly so the catalog and offline features can work. Open an app online or use **Save all offline** before disconnecting.

## App source

- [Scoreleaf](public/daily-apps/2026-12-16-scoreleaf/): Changing one wrong note shouldn’t mean replaying the whole melody.
- [Contact Strip](public/daily-apps/2026-12-15-contact-strip/): A square photo grid can cut the edges off portraits and landscapes.
- [Roomline](public/daily-apps/2026-12-14-roomline/): A layout can look right on paper and still leave too little room for a door to open.
- [Bendboard](public/daily-apps/2026-12-13-bendboard/): Moving a box in a flowchart shouldn’t leave the arrows behind.
- [PulseClick Metronome](public/daily-apps/2026-12-12-pulseclick-metronome/): If the accent is hard to hear, it’s easy to lose the first beat of a bar.
- [Paperkeep](public/daily-apps/2026-12-11-paperkeep/): Copying a note into a separate to-do list means keeping two versions up to date.
- [Inkwisp Sketchpad](public/daily-apps/2026-12-10-inkwisp-sketchpad/): One stray stroke or accidental clear can undo a lot of drawing.
- [Roundloom](public/daily-apps/2026-12-09-roundloom/): A missed screen update can throw off the timing of an entire workout.
- [Stillgrain Mixer](public/daily-apps/2026-12-08-stillgrain-mixer/): A sudden cutoff can break the quiet just as you’re falling asleep.

This is a snapshot of released browser files, not the private production build pipeline. It doesn't require an API key, and it doesn't include the private repository's history. Included font licensing is in [font-license.txt](public/daily-apps/assets/font-license.txt).
