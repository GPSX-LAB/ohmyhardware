# <img src="./docs/assets/logo-spider.svg" width="36" height="36" align="absmiddle" alt="ProtoAlign Logo" /> ProtoAlign

[中文](./README.zh-CN.md) · [Architecture](#architecture) · [Concept Loop](#synchronized-concept-loop) · [Quick Start](#quick-start) · [Core Modules](#core-modules--engines) · [Layout](#repository-layout)

![ProtoAlign — Exploded Hardware Product Definition & Concept Alignment](./docs/assets/protoalign-banner.png)

<p align="center">
  <a href="https://react.dev"><img alt="React 19" src="https://img.shields.io/badge/React-19-374151?style=for-the-badge&logo=react&logoColor=white&labelColor=111827"></a>
  <a href="https://threejs.org"><img alt="Three.js" src="https://img.shields.io/badge/Three.js-0.187-374151?style=for-the-badge&logo=threedotjs&logoColor=white&labelColor=111827"></a>
  <a href="https://roughjs.com"><img alt="Rough.js" src="https://img.shields.io/badge/Rough.js-4.6-374151?style=for-the-badge&labelColor=111827"></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Strict-374151?style=for-the-badge&logo=typescript&logoColor=white&labelColor=111827"></a>
  <a href="./LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-374151?style=for-the-badge&labelColor=111827"></a>
  <a href="https://gpsx.io"><img alt="GPSX LAB" src="https://img.shields.io/badge/GPSX%20LAB-gpsx.io-2563eb?style=for-the-badge&labelColor=111827"></a>
</p>

**ProtoAlign** (`v0.1.0`) is a hardware product definition and concept alignment workbench powered by a single `ProductSpec` JSON source of truth—synchronizing 3D mechanical enclosures, hand-drawn drafting sketches, PCB spatial clearance checks, on-device screen UX, and offline HTML specification exports.

- **Single `ProductSpec` Source of Truth**: Parametric dimensions, keepout zones, standard parts, and UX state machines live in one typed model (`src/types/spec.ts`).
- **Deterministic Geometry & Clearance Gates**: `specKernel.ts` and `geometryMetrics.ts` validate stack-up height budgets, mounting holes, and interference before views update.
- **Bounded ReAct Design Chat**: AI proposals emit typed `SpecPatch` diffs constrained by the geometry kernel—never raw unvalidated edits.
- **Offline Single-File HTML+3D Spec Book**: Export an interactive offline concept alignment report (`htmlReportExporter.ts`) with an embedded Three.js viewer.

---

## Architecture

![ProtoAlign Architecture — Single ProductSpec JSON Source of Truth](./docs/assets/protoalign-architecture.svg)

---

## Synchronized Concept Loop

![ProtoAlign Concept Alignment Loop — SpecPatch to Offline HTML Spec](./docs/assets/protoalign-sync-flow.svg)

---

## Quick Start

### Prerequisites

- Node.js 20+ (or Bun)
- Optional: `GEMINI_API_KEY` (or custom OpenAI/Anthropic-compatible endpoint) for built-in AI design chat

### Setup, Run & Verify

```bash
npm install
cp .env.example .env
# Optional: edit .env and set GEMINI_API_KEY for AI design chat routes
npm run dev
```

Run type-checking, production build, and all **8** unit test suites (`src/utils/*.test.ts`):

```bash
npm run lint
npx tsx --test src/utils/*.test.ts
npm run build
```

---

## Core Modules & Engines

| Module | Key Files | Responsibility |
| :--- | :--- | :--- |
| **3D Enclosure Viewport** | `Viewport3D.tsx`, `hardware3DBuilder.ts`, `standardParts3D.ts` | Three.js (`0.187`) parametric housing, explosion slider, X-ray transparency, and camera presets |
| **Engineering Sketch** | `SketchCanvas.tsx`, `sketchProjection.ts`, `faceSheetSvg.ts` | Rough.js (`4.6`) true-to-dimension concept drawings, I/O callouts, and face-sheet SVG projections |
| **PCB Spatial & Clearance** | `PcbSpatialCanvas.tsx`, `specKernel.ts`, `geometryMetrics.ts` | Component keepout zones, mounting hole alignment, Z-stackup height budgets, and interference checks |
| **Standard Parts Library** | `StandardPartsModal.tsx`, `standardPartsLibrary.ts` | Parametric 3D and mechanical footprints for connectors, tactile switches, displays, and fasteners |
| **Screen UX Simulator** | `UxSimulator.tsx`, `uxStateMachine.ts` | Interactive display state machine bound to physical buttons and status LEDs |
| **Bounded ReAct & WebMCP** | `VibePanel.tsx`, `aiService.ts`, `webMcp.ts`, `specPatch.ts` | Geometry-kernel-assisted iteration via Gemini or custom endpoints with typed `SpecPatch` diffs |
| **Standalone Spec Export** | `htmlReportExporter.ts`, `standalone3dBundle.ts`, `reportViewerEntry.ts` | Self-contained offline HTML concept alignment book with embedded interactive 3D viewer |

---

## Repository Layout

```text
protoalign/
├── server.ts                  # Express + Vite dev/prod server (default port 3000)
├── src/
│   ├── components/            # 3D, Sketch, PCB Spatial, UX Simulator & Inspector panels
│   ├── data/presets.ts        # Hardware concept presets
│   ├── services/              # AI design service, local bridge & WebMCP integration
│   ├── standalone/            # Standalone offline 3D report viewer entry
│   ├── types/spec.ts          # Single ProductSpec JSON schema
│   └── utils/                 # Geometry kernel, Rough.js/3D builders, HTML exporter & 8 *.test.ts suites
└── docs/assets/               # Banner PNG and bilingual architecture/flow SVGs
```

## License

[MIT License](./LICENSE) — Copyright (c) 2026 [GPSX LAB LLC](https://gpsx.io).
