# Domino pitch site

Live: https://mideyy7.github.io/domino-pitch/

A single static page. The live demo runs the real `packages/engine` code on the Manchester scenario, bundled into `engine.js`.

## Work on it

- Open `index.html` directly in a browser, or serve this folder (`npx serve demo`).
- All styles and page code are inside `index.html`. There is no framework and no build step for the page itself.
- If `packages/engine` or `packages/scenario/manchester.json` changes, rebuild the bundle from the repo root:

  ```sh
  npm install          # once
  ./demo/build.sh      # rewrites demo/engine.js
  ```

## Files

| File | What it is |
|---|---|
| `index.html` | The whole page: copy, styles, typing and tour animations, and the live demo script |
| `img/` | Screens of the tablet app and dashboard (WebP), rendered from the apps' own CSS with the real engine |
| `engine.js` | Generated bundle of the engine and scenario. Do not edit by hand |
| `entry.ts` | What `build.sh` bundles: exposes `window.Domino` |
| `build.sh` | Rebuilds `engine.js` with esbuild |

## Deploying

The live copy is served by GitHub Pages from the `mideyy7/domino-pitch` repo, because Pages on this repo needs admin rights. To update it, copy `index.html`, `engine.js` and the `img/` folder there and push. If the repo owner enables Pages here (Settings → Pages), this folder can be served directly instead.

Keep the numbers on the page coming from the engine. Don't hard-code them, so the pitch always matches what the app shows.
