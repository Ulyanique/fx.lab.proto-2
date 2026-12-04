# FXLAB — Procedural Effects Graph

A browser-based node editor for procedural visual effects. Graphs compile to GLSL at runtime and render
with Three.js: raymarched volumetrics (fire, smoke, shockwaves) plus stateless GPU particle systems,
finished with a bloom / grading / tonemapping post chain. Everything runs locally in one page — no
backend, no build-time shader assets.

Built with **React 19 + Vite 7 + TypeScript + Tailwind 4**, [`@xyflow/react`](https://xyflow.com) for the
node editor and **three.js** for rendering.

## Quick start

```bash
npm install
npm run dev        # dev server with HMR
npm run build      # typecheck + production build (single self-contained HTML file)
npm run typecheck  # tsc --noEmit only
npm run lint       # eslint (flat config)
npm test           # vitest unit tests (engine utilities)
npm run preview    # serve the production build
```

## Using the app

- **Left pane** — 3D viewport with the timeline (play/pause, scrub, duration, loop, playback speed)
  and the live HUD (fps, resolution, volume/particle counts, shader compile errors).
- **Right pane** — the node graph. `SHIFT+A`, double-click or right-click the pane to add nodes,
  drag from ports to connect, `DEL` removes, `CTRL+D` duplicates, `CTRL+Z` / `CTRL+SHIFT+Z` undo /
  redo (with a step dropdown for jumping to any point in history), `F` / *fit* fits the view,
  *layout* auto-arranges the graph.
- **Top bar** — new / open / save / export JSON, render quality, library panel, layout controls.
- **rec** (viewport overlay) — captures the canvas to a WebM clip. For graphs with a duration it
  rewinds to 0 and records exactly one loop; for endless graphs it records until clicked again.
  Resolution follows the current render quality setting.
- **share** — puts the whole graph into the URL hash (`#fx=…`, gzip + base64url) and copies the
  link. Opening such a link loads the graph directly; you can also drag & drop a `.fx.json` file —
  or a share link — anywhere onto the window to open it.
- Saved graphs and the current graph autosave to `localStorage` (`fxlab.current`, `fxlab.saved`).
- `Export` downloads the graph as `*.fx.json`; `open` / the JSON panel accept it back.

### Presets

Eight ready-made effects are in the library: Fireball Explosion, Campfire, Smoke Column, Dust Impact,
Muzzle Flash, Grinder Sparks, Plasma Orb and Starter Cloud.

### URL parameters

| Param     | Effect                                                        |
| --------- | ------------------------------------------------------------- |
| `?fx=id`  | load a preset (`explosion`, `campfire`, `smoke`, …)           |
| `?t=2.5`  | seek to 2.5 s and pause                                       |
| `?q=0.8`  | render quality (0.4 – 1)                                      |
| `?dir=row`| stack viewport and graph horizontally                         |
| `?split=0.6` | initial split ratio                                        |
| `?lib=0`  | hide the library panel                                        |

## Graph → GLSL pipeline

`src/engine` compiles a graph into three kinds of programs:

1. **Volumes** (`volume.ts`) — an output node samples `density`, `heat`, `emission` and `albedo`
   from any field graph and raymarches a boxed volume, with heat mapped through a blackbody ramp,
   shadow light-marching and a cheap LOD variant for the shadow rays.
2. **Particles** (`particles.ts`) — emitters are *stateless*: a particle's whole trajectory is
   integrated from `u_time` at spawn time in the vertex shader (N fixed steps), which makes
   scrubbing/seeking perfectly deterministic and needs no GPU sim buffers. Modifiers (gravity,
   drag, turbulence, wind, vortex, attractor, field force, ground collision) contribute
   accel/damp/post snippets to that integration.
3. **Sink parameters** — `env` (sky dome, sun, ground textures, fog), `post` (exposure, tonemap,
   bloom, grain, vignette, aberration), `light` (enveloped point lights) and `shake` are plain
   uniform updates, no recompile.

Two details keep editing smooth:

- **Uniform packing** (`SlotTable` in `compile.ts`): every float/color/ramp value is packed into
  `vec4` uniform slots, so dragging sliders only re-uploads a `Float32Array` — shaders recompile
  only when the *structure* changes (nodes, edges, int/enum/bool params), gated by `structureSig`.
- **Rebuilds are debounced** and shader compilation is pre-warmed with `renderer.compileAsync`.

## Node library

| Category  | Nodes                                                                                     |
| --------- | ----------------------------------------------------------------------------------------- |
| Input     | time, position, float, vector, color, split, combine                                       |
| Math      | math (19 ops), vector math, mix, remap, smoothstep, ease, envelope, flicker                |
| Noise     | fbm noise (billow/ridged), cellular, curl noise                                                            |
| Shape     | sphere, box, torus, cylinder, capsule, taper, plane, SDF combine, SDF→density              |
| Space     | transform, domain warp, advect, twist                                                      |
| Color     | color ramp, blackbody                                                                      |
| Pyro      | fireball, flame, smoke plume, shockwave                                                    |
| Particles | emitter + gravity, drag, turbulence, wind, vortex, attractor, field force, ground, render  |
| Output    | volume, light flash, camera shake, environment, post/camera                                |

## Effect JSON format

```jsonc
{
  "format": "fxlab",
  "version": 1,
  "name": "Campfire",
  "duration": 6,          // seconds, 0 = endless
  "loop": true,
  "camera": { "pos": [7, 3.6, 10], "target": [0, 2.4, 0], "fov": 34 },
  "nodes": [ { "id": "flame1", "type": "flame", "x": 0, "y": 0, "params": { "height": 2.2 } } ],
  "edges": [ { "from": "flame1.heat", "to": "volume1.heat" } ]  // "node.port" refs
}
```

Imported JSON is validated by `normalizeGraph`: unknown nodes/params are dropped, defaults are
filled in, incompatible/cyclic edges removed.

## Hotkeys

| Key                | Action                                    |
| ------------------ | ----------------------------------------- |
| `Space`            | play / pause                              |
| `R`                | restart                                   |
| `Tab`              | show / hide graph editor                  |
| `SHIFT+A` / dbl-click | add node (in graph pane)               |
| `CTRL/CMD+D`       | duplicate selection                       |
| `CTRL/CMD+Z`       | undo (graph pane)                         |
| `CTRL/CMD+SHIFT+Z` / `CTRL+Y` | redo (graph pane)              |
| `F`                | fit view                                  |
| `DEL` / `BACKSPACE`| delete selection                          |

## Repository notes

- `vite-plugin-singlefile` inlines JS/CSS into one `dist/index.html` — the production build is a
  single portable file (~1.1 MB).
- TypeScript is strict; `npm run build` fails on type errors (see `typecheck` script).
- ESLint uses a flat config (`eslint.config.js`) with `typescript-eslint` and `react-hooks`; the
  strict react-hooks rules (immutability, set-state-in-effect) are enabled.
- Unit tests (vitest) cover the pure engine utilities — graph normalization, structure signatures,
  uniform slot packing — plus GLSL compile smoke tests: every preset graph and every generator node
  is run through `compileVolume` / `compileParticles` and checked for valid, junk-free output
  (no WebGL required). Golden file snapshots (`src/engine/__snapshots__/`) pin the exact GLSL each
  preset compiles to, so unintended shader changes fail CI; regenerate with `npx vitest -u`.
  Run with `npm test` or `npm run test:watch`.
- A ready-to-use GitHub Actions workflow lives at `.github/workflows-updates/ci.yml` — copy it to
  `.github/workflows/ci.yml` to run typecheck → lint → tests → build on every PR (kept out of the
  live workflows directory because the automation token used here can't push workflow files).
- The engine targets WebGL2 via three.js; a single `FxEngine` instance is kept per canvas in
  `src/engine/engine.ts` and survives React StrictMode remounts.
