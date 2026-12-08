# ProtoAlign

Hardware product definition and concept alignment workbench powered by a single `ProductSpec` JSON source of truth.

ProtoAlign aligns industrial design, mechanical clearances, electronics spatial budgets, and on-device screen UX in one interactive workspace—and exports a self-contained offline HTML specification report.

## Features

- **Single `ProductSpec` Source of Truth**: Live synchronization across 3D enclosure, engineering sketch, PCB spatial layout, inspector controls, and screen UX simulator.
- **3D Enclosure & Exploded View (Three.js)**: Parametric shell preview, layer explosion slider, X-ray mode, and camera presets.
- **Hand-Drawn Engineering Sketch (Rough.js)**: True-to-dimension concept drawings with I/O callouts and face-sheet SVG projections.
- **PCB Spatial & Clearance Check**: Component keepout zones, mounting holes, stack-up height budgets, and interference validation.
- **Standard Parts Library**: Parametric 3D and mechanical footprint support for common connectors, switches, displays, and fasteners.
- **Screen UX Simulator**: Interactive display state machine aligned to physical buttons and indicators.
- **Bounded ReAct Design Chat**: Geometry-kernel-assisted design iteration and conflict branch exploration via Gemini or custom OpenAI/Anthropic-compatible endpoints.
- **Standalone HTML Export**: Offline-capable HTML concept alignment book with embedded interactive 3D viewer.

## Quick Start

### Prerequisites

- Node.js 20+ (or Bun)
- Optional: a `GEMINI_API_KEY` for built-in AI design chat

### Setup & Development

```bash
npm install
cp .env.example .env
# Edit .env and set GEMINI_API_KEY if using built-in Gemini backend routes
npm run dev
```

### Scripts

- `npm run dev` — Start Express + Vite development server (`server.ts`, default port `3000`)
- `npm run build` — Build production frontend bundle into `dist/`
- `npm run lint` — Type-check with `tsc --noEmit`
- `npx tsx --test src/utils/*.test.ts` — Run unit tests

## License

[MIT License](./LICENSE) — Copyright (c) 2026 [GPSX LAB LLC](https://gpsx.io).
