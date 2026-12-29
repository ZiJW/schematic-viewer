# Generated net labels in schematic search

[Upstream baseline](https://github.com/tscircuit/schematic-viewer/commit/a51b42d3a141ddfcb50f14115212503b6d5c36a2) · [Patch](https://github.com/ZiJW/schematic-viewer/commit/3c65fe56810c3af7c37d3978d941e5be2df80ec7)

The files here support review of the linked change. The reproduction uses the project's own fixtures and local test data. This evidence branch is separate from the proposed source changes. OpenAI Codex implemented and tested the patch and prepared this comparison.

| Before | After |
|---|---|
| ![Before](evidence/baseline-mobile-AC_L_SWITCHED.png) | ![After](evidence/schematic-viewer-mobile-AC_L_SWITCHED.png) |

All three search rows for `AC_L_SWITCHED` originally showed only the network name. After the patch they distinguish K1.pin7, K1.pin8 and J2.pin1. In the Wi-Fi switch and AM3352 examples, 10 of 230 labels gained a pin and 220 were unchanged. All 64 scope cases passed. In 32 of them a blank description is the expected behavior.

## Reproduce locally

Use a new directory with a copy of this `evidence/` folder. Create the two adjacent checkouts and install the same project dependencies for both. Commands below use a POSIX shell, Bun 1.4.2 and Node.js 22. The browser test uses Playwright Core 1.66.1 with a locally installed Chrome. It serves the project fixture from memory and aborts other browser requests.

```sh
git clone https://github.com/tscircuit/schematic-viewer.git baseline
git -C baseline switch --detach a51b42d3a141ddfcb50f14115212503b6d5c36a2
git clone https://github.com/ZiJW/schematic-viewer.git schematic-viewer
git -C schematic-viewer switch --detach 3c65fe56810c3af7c37d3978d941e5be2df80ec7
(cd schematic-viewer && bun install --frozen-lockfile --ignore-scripts)
ln -s ../schematic-viewer/node_modules baseline/node_modules
(cd evidence && bun install --frozen-lockfile --ignore-scripts)
bun evidence/equivalence.ts
bun evidence/scope-matrix.ts
node evidence/build-ui.mjs
node evidence/check-browser.mjs
```

Set `CHROME_PATH` if Chrome is outside the default macOS location. All eight image comparisons passed on macOS with Chrome 159.0.8154.113. Fonts, rendering and browser versions can change pixels. Set `PIXEL_CHECK=0` to run the text, clipping and navigation assertions alone on a different system.

The test selects the three results in both viewports. Desktop selection centered the target. In touch emulation the target was highlighted but did not recenter on either version. See [the measured positions](evidence/browser-confirmed.json) for the comparison. The patch changes the descriptions only.
