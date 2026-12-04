# FXLAB

A browser-based, node-driven particle effects playground. React + TypeScript UI,
Zustand graph state, a CPU particle solver, and Three.js/WebGL 2 rendering with
bloom, tone mapping and film post-processing. No backend or external assets required.

## Run locally

Requires **Node.js 22.12+** and npm. A browser with WebGL 2 is required for the 3D
preview; editing and JSON export remain available when WebGL initialization fails.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`). The development
server binds to `0.0.0.0`; local hosts and Arena's `*.e2b.app` preview hosts are
allowed. Do not expose the dev server directly to the public internet.

```sh
npm test             # engine, import validation and layout regression tests
npm run typecheck    # strict TypeScript checks
npm run build        # typecheck + production build in dist/
npm run preview      # serve the production build locally
```

A ready-to-enable GitHub Actions template is provided at
`docs/ci/github-actions.yml.example`. Copy it to `.github/workflows/ci.yml`
with an account/integration that has workflow write permission to run tests and
production builds on pushes and pull requests. It is not active in this PR: the
connected GitHub App cannot create workflow files.

## Using the editor

- Choose a built-in preset to start. **Space** toggles playback; **RESTART** resets
  the simulation. **FRAME** resets the camera; **ORBIT** toggles camera rotation.
- Orbit/zoom the preview with the mouse. Scroll in the node editor to zoom;
  drag the background to pan and drag node headers to move nodes.
- Right-click or **Shift+A** to add a node. Drag between matching socket colors to
  connect nodes. Double-click a wire to remove it. Cyclic connections are rejected.
- Double-click a header or use its chevron to expand/collapse a node. Edit numeric
  values directly; connected scalar inputs are read-only until disconnected.
- In a color ramp, select a stop, change its color/position, double-click the bar
  to add a stop, or use **−** to remove one (minimum two stops).
- **Shift+click** headers for multiple selection; **Delete/Backspace** removes
  selected nodes (the keyboard shortcut protects Output). **Ctrl/Cmd+D** duplicates;
  **Ctrl/Cmd+Z** undoes; **Ctrl/Cmd+Shift+Z** or **Ctrl/Cmd+Y** redoes. **F/Home** fits.
- **SAVE** stores a named preset in this browser. **EXPORT/IMPORT** downloads/loads
  `.fx.json`; **JSON** edits the graph directly. Invalid envelopes/versions are
  rejected; malformed known parameters and links are repaired or dropped.

The current graph is autosaved to localStorage after 400 ms. The named library is
also local-only, not cloud storage. Export important work: browser data can be
cleared, unavailable, or exceed quota. Imports normalize data but are not a resource
sandbox for arbitrarily large or expensive graphs.

## Project map

- `src/App.tsx` — toolbar, file exchange, JSON editor, resizable workspace.
- `src/store.ts` — graph mutations, history, local persistence, named library.
- `src/ui/` — node canvas, socket/row geometry, parameter controls, viewport bridge.
- `src/engine/defs.ts` — node definitions, defaults, import and connection checks.
- `src/engine/evaluator.ts` — frame-memoized scalar graph evaluation.
- `src/engine/sim.ts`, `noise.ts` — seeded particle simulation and noise.
- `src/engine/stage.ts`, `shaders.ts` — GPU uploads, materials, lighting and passes.
- `src/engine/presets.ts` — built-in effects.

See [the project review](docs/PROJECT_REVIEW.md) for findings, changes and prioritized
follow-up work.
