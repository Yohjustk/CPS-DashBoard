# AGENTS.md

## What this is
CPS Lab dashboard design assets plus a browser mockup for the sketch. The mockup currently shows the data-item titles and shell only; all graphs are hidden because graph display formats are decided in a later phase. There is no git repo.

## Design assets (source of truth order)
- `CPSLab_Dashboard_Sketch_01.ai` — primary sketch (2 artboards). Edit this one.
- `PNG/5アートボード 2@2x.png` — @2x export (3841×2161) of an artboard; derived, not editable source. Regenerate exports from the `.ai`, don't edit the PNG.
- `CPSLab_Dashboard_Sketch_01のコピー.ai` — 1-artboard copy the mockup is based on; stale backup otherwise. Don't make it primary without confirming with the user.
- `SVG/5アセット 1.svg` — logo artwork added for the mockup; copied to `mockup/src/assets/logo.svg`.

Filenames contain Japanese text; pass literal paths with proper quoting, and avoid rewriting them through non-UTF-8 consoles.

## Canvas / design spec (verified)
- Artboard size: 1920×1080 px (`xmpTPg:MaxPageSize` in the `.ai`); font in the `.ai`: Kozuka Gothic Pr6N (`KozGoPr6N-Regular`).
- Mockup layout at 1920×1080: 304 px sidebar (outlined SVG brand lockup + Data Board, terminal log feed, Scan frame with UTC date/RELOAD/time row, Schedule date + JST/UTC clocks + month calendar table), main 3×3 panel grid with `日本語 | English` headers, 1 px row dividers, a 30×5 px white accent bar at each panel's bottom-left, and three 2 px graph-area points at the top-right and both bottom corners (20 px inset). Panels are intentionally empty of charts and numeric readouts for now; keep any future chart data inside the rectangle marked by those three points.
- `.ai` files are PDF-1.6/Illustrator; programmatic edits are lossy. Use Illustrator or generate a new SVG/HTML mockup rather than patching the binary.
- If asked to turn this into a production dashboard, ask where it should live. Use the PNG plus `mockup/src/styles/global.css` as the visual reference.

## Browser mockup (`mockup/`)
Vite 8 + React 19 + TypeScript + Three.js via @react-three/fiber 9. Dummy data only. Run commands inside `mockup/`:
- `npm run dev` — http://127.0.0.1:5183
- `npm run build` — `tsc --noEmit && vite build`
- `npm run typecheck` — `tsc --noEmit`
- `npm run preview` — http://127.0.0.1:4183

## Mockup architecture and gotchas
- `src/model/temperature.ts` owns the deterministic seeded `TemperatureModel` (`getTemperatureModel(seed, periodic)`). `src/model/metrics.ts` formats per-panel readouts. The nine data items in registry order are 気温/Temperature, 湿度/Humidity, CO2/Concentration, PM2.5/Particulates, 気圧/Pressure, 在室人数/Occupancy, ゴミ箱状況/Trash status, 電気点灯有無/Lighting, 事務員在室状況/Staff presence.
- `src/viz/registry.tsx` is the panel table: index, placeholder form name, titles, seed, periodic flag, component, and `readMetric`. `PLACEHOLDER_CHARTS_VISIBLE = false` there hides chart canvases, footer readouts, and the `01 / Surface field` form labels in `Panel.tsx`; flip it to true to bring the placeholder charts back. The placeholder components are SurfaceField, ColumnField, ThermalSphere, IsothermStrata, RidgelineField, VoxelVolume, PolarCrown, ThermalPointCloud, and ConvectionRibbons.
- Every scene wraps `src/viz/SceneShell.tsx` (R3F Canvas, OrbitControls drag-to-orbit, optional lights/fog). R3F `useFrame` must live in a child component rendered under `<SceneShell>`. Calling it in a viz component that returns `<SceneShell>` throws "Hooks can only be used within the Canvas component"; each viz file uses an animator subcomponent for this.
- `<line>` resolves to the SVG element in this setup. Use `<lineSegments>`, `<lineLoop>`, `<points>`, or `<primitive>` for WebGL lines.
- Layout, typography, and responsive breakpoints live in `src/styles/global.css`. The logo is the outlined SVG from `src/assets/logo.svg`; other text falls back to Noto Sans JP and Bahnschrift because Kozuka Gothic Pr6N is not installed. `src/assets/scan-frame.jpg` is cropped from the design PNG. The `.viz` area must stay flat black; do not add a glow/gradient background.
- `LogFeed` streams 9 dummy terminal lines (JST timestamps, INFO/WARN/OK) every 1.3 s; it stops under `prefers-reduced-motion`. `SchedulePanel` renders the current JST month as a `<table>` with MON–SUN headers, today highlighted.
- Verify in a real browser (Playwright Chromium handles the nine WebGL contexts). R3F logs a harmless THREE.Clock deprecation warning; check for real console errors instead.
- Interactions: RELOAD refreshes the UTC scan timestamp with a flash, clocks tick live in JST/UTC, and `prefers-reduced-motion` stops log streaming and animation. When charts are enabled, drag a panel to orbit and auto-rotation pauses 4.2 s after release.
