# <img src="./docs/assets/logo-spider.svg" width="44" height="44" align="absmiddle" alt="OhMyHardware Logo" /> OhMyHardware

[中文](./README.zh-CN.md) · [What It Is](#what-it-is) · [Why Use It](#why-use-it) · [What It Can Do](#what-it-can-do) · [What Is Working Today](#what-is-working-today) · [Quick Start](#quick-start) · [Ecosystem](#gpsx-lab-hardware-and-eda-ecosystem)

![OhMyHardware Early Hardware Product Alignment Workbench](./docs/assets/ohmyhardware-banner.svg)

<p align="center">
  <a href="https://react.dev"><img alt="React 19" src="https://img.shields.io/badge/React-19-374151?style=for-the-badge&logo=react&logoColor=white&labelColor=111827"></a>
  <a href="https://threejs.org"><img alt="Three.js" src="https://img.shields.io/badge/Three.js-0.187-374151?style=for-the-badge&logo=threedotjs&logoColor=white&labelColor=111827"></a>
  <a href="https://roughjs.com"><img alt="Rough.js" src="https://img.shields.io/badge/Rough.js-4.6-374151?style=for-the-badge&labelColor=111827"></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Strict-374151?style=for-the-badge&logo=typescript&logoColor=white&labelColor=111827"></a>
  <a href="./LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-374151?style=for-the-badge&labelColor=111827"></a>
  <a href="https://gpsx.io"><img alt="GPSX LAB" src="https://img.shields.io/badge/GPSX%20LAB-gpsx.io-2563eb?style=for-the-badge&labelColor=111827"></a>
</p>

## What It Is

**OhMyHardware** (`v0.1.0`) is a browser workbench for aligning hardware product specs before CAD and PCB layout start. Every view reads from one `ProductSpec` JSON file (`src/types/spec.ts`).

---

## Why Use It

Early hardware projects split across slide decks, industrial design sketches, and PCB sizing spreadsheets. When battery thickness changes or a USB-C port shifts by 2 mm, some files never get updated. Teams catch housing collisions or blocked antenna zones only after CAD work has already started.

OhMyHardware puts enclosure geometry, port placement, internal stack-up height, and screen states in one model so one edit updates every view and triggers clearance checks right away.

---

## What It Can Do

- **Keep 4 Views in Sync**: Edit shell dimensions or internal blocks once to update the 3D enclosure, 2D engineering sketches, PCB spatial layout, and device screen preview together.
- **Catch Fit Errors Early**: `specKernel.ts` and `geometryMetrics.ts` flag Z-axis stack-up overflows, keepout zone violations (such as antenna clearance), block overlaps, and out-of-bounds mounting holes before views redraw.
- **Simulate Buttons, LEDs, and Screens**: Bind physical buttons and status LEDs to interactive screen flows in `UxSimulator.tsx`.
- **Export an Offline HTML Spec Book**: Package the spec, face sheets, and an interactive Three.js viewer into one zero-CDN HTML file (`htmlReportExporter.ts`) for suppliers or teammates.
- **Iterate With Optional AI**: Use built-in offline text parsing, or connect Gemini / an OpenAI- or Anthropic-compatible API so AI emits geometry-checked `SpecPatch` edits rather than raw values.

---

## What Is Working Today

All core checks run locally with no network dependency:

- **31/31 Unit Tests Pass Across 8 Suites**: Verified with `npx tsx --test src/utils/*.test.ts` covering Z-stackup clearance, keepout collision detection, sketch projection, standard parts datasheets, viewport layout, offline `SpecPatch` parsing, and standalone HTML export.
- **Built-In Hardware Presets**: Ships ready-to-edit device presets (starting with `PocketWeather E-Ink` in `src/data/presets.ts`) and a standard parts library (connectors, tactile switches, displays, fasteners).
- **Offline HTML+3D Export**: Tested generation of a standalone HTML document with zero external CDN links and an embedded Three.js viewer (`htmlReportExporter.test.ts`).
- **Local Web App (`server.ts`)**: Runs locally on Express + Vite (default port `3000`).

---

## Architecture

![OhMyHardware Architecture: Single ProductSpec JSON](./docs/assets/ohmyhardware-architecture.svg)

---

## Edit and Sync Flow

![OhMyHardware Edit and Sync Flow](./docs/assets/ohmyhardware-sync-flow.svg)

---

## Quick Start

### Prerequisites

- Node.js 20+ (or Bun)
- Optional: `GEMINI_API_KEY` (or a custom OpenAI/Anthropic-compatible endpoint) for AI chat routes

### Run Locally and Verify Tests

```bash
npm install
cp .env.example .env
# Optional: set GEMINI_API_KEY in .env for AI design chat
npm run dev
```

Run TypeScript check, all 8 test suites, and production build:

```bash
npm run lint
npx tsx --test src/utils/*.test.ts
npm run build
```

---

## Core Modules

| Module | Key Files | Responsibility |
| :--- | :--- | :--- |
| **3D Enclosure** | `Viewport3D.tsx`, `hardware3DBuilder.ts`, `standardParts3D.ts` | Three.js (`0.187`) parametric housing, exploded view slider, X-ray mode, and camera presets |
| **Engineering Sketch** | `SketchCanvas.tsx`, `sketchProjection.ts`, `faceSheetSvg.ts` | Rough.js (`4.6`) to-scale concept drawings, I/O callouts, and face-sheet SVGs |
| **PCB Clearance Check** | `PcbSpatialCanvas.tsx`, `specKernel.ts`, `geometryMetrics.ts` | Keepout zones, mounting hole bounds, Z-stackup budgets, and collision flags |
| **Standard Parts** | `StandardPartsModal.tsx`, `standardPartsLibrary.ts` | Parametric 3D and mechanical footprints for connectors, switches, displays, and fasteners |
| **Screen UX Simulator** | `UxSimulator.tsx`, `uxStateMachine.ts` | Display state machine bound to physical buttons and status LEDs |
| **AI Patch and WebMCP** | `VibePanel.tsx`, `aiService.ts`, `webMcp.ts`, `specPatch.ts` | Offline natural-language patch parser plus Gemini/custom API `SpecPatch` branches |
| **Offline HTML Export** | `htmlReportExporter.ts`, `standalone3dBundle.ts`, `reportViewerEntry.ts` | Single-file offline HTML spec book with embedded Three.js viewer |

---

## Repository Layout

```text
ohmyhardware/
├── server.ts                  # Express + Vite dev/prod server (default port 3000)
├── src/
│   ├── components/            # 3D, Sketch, PCB Spatial, UX Simulator & Inspector panels
│   ├── data/presets.ts        # Hardware concept presets
│   ├── services/              # AI design service, local bridge & WebMCP integration
│   ├── standalone/            # Offline 3D report viewer entry
│   ├── types/spec.ts          # Single ProductSpec JSON schema
│   └── utils/                 # Geometry kernel, builders, HTML exporter & 8 *.test.ts suites
└── docs/assets/               # Spider logo, banner, and bilingual workflow SVGs
```

## GPSX LAB Hardware and EDA Ecosystem

| Project | Role | What It Solves | License |
| :--- | :--- | :--- | :---: |
| **OhMyHardware** *(this repository)* | Early Product Spec Alignment | Syncs 3D enclosures, 2D engineering sketches, PCB clearance checks, screen states, and offline HTML spec exports from one `ProductSpec` JSON file. | `MIT` |
| **[TraceForge](https://github.com/GPSX-LAB/traceforge)** | KiCad 10 PCB Auto-Router | Routes KiCad 10 boards without Java or DSN/SES roundtrips, stages rules safely in `/tmp`, cleans silkscreen, and verifies against `kicad-cli` DRC. | `MIT` |
| **[Open PCB Routing Benchmarks](https://github.com/GPSX-LAB/open-pcb-routing-benchmarks)** | 14-Board Fair Benchmark | Grades any PCB router on 14 real open-source KiCad boards (2L/4L/6L) using KiCad 10 official DRC, `99 mm` canary checks, and `S1`/`S2` tasks. | `MIT` |

## License

[MIT License](./LICENSE) (Copyright (c) 2026 [GPSX LAB LLC](https://gpsx.io)).
