# Sounds (not committed)

The four Pomodoro sounds are from Pixabay under the Pixabay Content License, which doesn't allow redistributing
the files on their own. They're bundled into the extension package at build time but aren't stored in this repository.

To build from a fresh clone, download these four files from Pixabay and save them here with exactly these names:

| File name | Pixabay author | Pixabay ID |
|---|---|---|
| `universfield-microwave-timer-117077.mp3` | universfield | 117077 |
| `transcendedlifting-race-start-beeps-125125.mp3` | transcendedlifting | 125125 |
| `universfield-alarm-clock-ringing-229175.mp3` | universfield | 229175 |
| `universfield-heart-monitor-beep-153306.mp3` | universfield | 153306 |

Search for the ID on https://pixabay.com/sound-effects/. `pnpm build` stops with "Missing sound file" if one is absent.
See [ASSETS.md](../ASSETS.md) for licence details.
