# The Head Tilt — Cutest Dog Picture Showdown

[![make.fun · u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d](https://make.fun/badge/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d.svg)](https://make.fun/bounty/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d?utm_source=github&utm_medium=readme&utm_campaign=u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d)
[![rank](https://make.fun/badge/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d/calebakinjomo/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d/rank.svg)](https://make.fun/bounty/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d)
[![reward](https://make.fun/badge/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d/calebakinjomo/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d/reward.svg)](https://make.fun/bounty/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d?utm_source=github&utm_medium=readme&utm_campaign=u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d)

An entry for the [Cutest Dog Picture Showdown](https://make.fun/bounty/u-mfnakmal-cutest-dog-picture-showdown-8c1cf79d) on [make.fun](https://make.fun) — a $2 winner-takes-all bounty for the most charming AI-generated cute dog picture.

**Referral code:** `hdavhdvz`

## The picture — "The Head Tilt"

A small caramel-brown dachshund puppy sitting and looking up, head tilted about 15° to one side — one ear cocked up, the other flopped down — huge dark round eyes with white highlights, a small pink tongue peeking out, and front paws just visible at the bottom edge. Warm golden morning light on a soft cream background, with one small red ball at the frame's lower edge and nothing else to distract from the dog. Flat vector-style illustration with soft radial gradients and gentle shading.

## How it works

`main.ts` is a self-contained, zero-dependency Node 22 program. It defines the scene as vector shapes (circles, ellipses, rounded rectangles, rotated ellipses), rasterizes at 1024×1024 with 2× supersampling for smooth edges, applies a soft vignette and warm gradients, and encodes a deterministic PNG (fixed IHDR, no `tIME` chunk, zlib level 9). No network, no file reads outside the repo, no timestamps, no randomness — the same bytes come out every run.

The image is generated entirely by this program's own code: no downloaded or copied image, no stock photo, no embedded photo.

## Run it

```bash
node main.ts
```

This writes `/output/entry.png` (1024×1024, under 1 MiB) and self-checks the output: PNG magic bytes, 1024×1024 dimensions, and size ≤ 1,048,576 bytes.

## Verify determinism

```bash
node main.ts && sha256sum /output/entry.png
node main.ts && sha256sum /output/entry.png
```

Both runs produce byte-identical output.

## License

MIT — see [LICENSE](LICENSE).
