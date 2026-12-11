# <img src="./docs/assets/logo-spider.svg" width="44" height="44" align="absmiddle" alt="OhMyHardware Logo" /> OhMyHardware

[English](./README.md) · [项目是什么](#项目是什么) · [有什么用](#有什么用) · [能实现什么](#能实现什么) · [目前实现了什么](#目前实现了什么) · [快速开始](#快速开始) · [工具链生态](#gpsx-lab-开源硬件工具链)

![OhMyHardware 开画 CAD 和 PCB 前的浏览器硬件原型预演工具](./docs/assets/ohmyhardware-banner-zh.svg)

<p align="center">
  <a href="https://react.dev"><img alt="React 19" src="https://img.shields.io/badge/React-19-374151?style=for-the-badge&logo=react&logoColor=white&labelColor=111827"></a>
  <a href="https://threejs.org"><img alt="Three.js" src="https://img.shields.io/badge/Three.js-0.187-374151?style=for-the-badge&logo=threedotjs&logoColor=white&labelColor=111827"></a>
  <a href="https://roughjs.com"><img alt="Rough.js" src="https://img.shields.io/badge/Rough.js-4.6-374151?style=for-the-badge&labelColor=111827"></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Strict-374151?style=for-the-badge&logo=typescript&logoColor=white&labelColor=111827"></a>
  <a href="./LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-374151?style=for-the-badge&labelColor=111827"></a>
  <a href="https://gpsx.io"><img alt="GPSX LAB" src="https://img.shields.io/badge/GPSX%20LAB-gpsx.io-2563eb?style=for-the-badge&labelColor=111827"></a>
</p>

## 项目是什么

**OhMyHardware**（`v0.1.0`）是开画 CAD 和 PCB 前的浏览器硬件原型预演工具，用来验证外壳尺寸、接口开孔、内部堆叠与屏幕交互。所有视图都读取同一份 `ProductSpec` JSON 数据（`src/types/spec.ts`）。

---

## 有什么用

做一款硬件产品初期，规格往往分散在 PPT、结构草图和电子尺寸表里。只要电池加厚 1 mm 或 USB-C 接口挪动 2 mm，其余文件就容易漏改。等开模画 CAD 或打样时才发现外壳装不下或天线区被挡住，返工成本很高。

OhMyHardware 把外壳尺寸、接口开孔、内部堆叠高度和屏幕状态放在同一份模型里。改一处参数，所有视图同步更新并立刻算出空间冲突。

---

## 能实现什么

- **四个视图同步联动**：改一次外壳尺寸或内部器件，3D 外壳、手绘工程草图、PCB 空间检查与设备屏幕预览一起更新。
- **提前拦住结构干涉**：`specKernel.ts` 和 `geometryMetrics.ts` 在刷新视图前检查 Z 轴堆叠高度、天线净空区、器件重叠和安装孔越界。
- **模拟按键、灯效与屏幕**：在 `UxSimulator.tsx` 中把实体按键、指示灯和设备界面状态机直接绑定起来点击测试。
- **导出离线 HTML 规格书**：通过 `htmlReportExporter.ts` 导出一份单文件 HTML，内置可旋转的 3D 查看器，不联网也能发给团队或工厂评审。
- **本地解析与可选 AI 改图**：支持离线自然语言指令修改尺寸；也可接入 Gemini 或兼容 OpenAI/Anthropic 的接口，让 AI 生成受几何校验约束的 `SpecPatch` 修改建议。

---

## 目前实现了什么

核心能力均可在本地离线运行：

- **8 个测试套件 31/31 通过**：已运行 `npx tsx --test src/utils/*.test.ts` 验证，覆盖 Z 轴高度溢出检查、净空区碰撞检测、草图投影、标准件库数据、多窗口布局、离线指令改图与离线 HTML 导出。
- **内置硬件模板与标准件库**：自带可直接编辑的设备预设（如 `src/data/presets.ts` 中的 `PocketWeather E-Ink`），以及接口、按键、屏幕、紧固件参数库。
- **单文件离线 HTML+3D 导出**：已验证可生成零外部 CDN 依赖的离线 HTML 报告，内置真实 Three.js 场景（`htmlReportExporter.test.ts`）。
- **本地开发与预览服务**：基于 Express + Vite 运行在本地（默认端口 `3000`）。

---

## 系统架构

![OhMyHardware 系统架构：单一 ProductSpec JSON 模型](./docs/assets/ohmyhardware-architecture-zh.svg)

---

## 修改与同步流程

![OhMyHardware 修改与同步流程](./docs/assets/ohmyhardware-sync-flow-zh.svg)

---

## 快速开始

### 运行环境

- Node.js 20+（或 Bun）
- 可选：`GEMINI_API_KEY`（或自定义 OpenAI/Anthropic 兼容接口），用于开启 AI 助手对话

### 启动与测试

```bash
npm install
cp .env.example .env
# 可选：在 .env 中填入 GEMINI_API_KEY
npm run dev
```

运行类型检查、8 个测试套件与生产构建：

```bash
npm run lint
npx tsx --test src/utils/*.test.ts
npm run build
```

---

## 核心模块

| 模块 | 核心文件 | 负责内容 |
| :--- | :--- | :--- |
| **3D 外壳视图** | `Viewport3D.tsx`, `hardware3DBuilder.ts`, `standardParts3D.ts` | Three.js（`0.187`）参数化外壳、爆炸滑块、X 射线透视与标准视角切换 |
| **工程草图** | `SketchCanvas.tsx`, `sketchProjection.ts`, `faceSheetSvg.ts` | Rough.js（`4.6`）等比例三视图、I/O 接口标注与 Face Sheet SVG |
| **PCB 空间检查** | `PcbSpatialCanvas.tsx`, `specKernel.ts`, `geometryMetrics.ts` | 器件禁布区（Keepout）、安装孔边界、Z 轴堆叠预算与碰撞标记 |
| **标准件库** | `StandardPartsModal.tsx`, `standardPartsLibrary.ts` | 连接器、微动按键、显示屏与紧固件的参数化 3D 与机械尺寸 |
| **屏幕 UX 模拟器** | `UxSimulator.tsx`, `uxStateMachine.ts` | 绑定实体按键与指示灯状态的交互式设备屏幕状态机 |
| **AI 补丁与 WebMCP** | `VibePanel.tsx`, `aiService.ts`, `webMcp.ts`, `specPatch.ts` | 离线自然语言改图解析与 Gemini/自定义接口 `SpecPatch` 方案对比 |
| **离线 HTML 导出** | `htmlReportExporter.ts`, `standalone3dBundle.ts`, `reportViewerEntry.ts` | 导出内嵌 Three.js 3D 查看器的单文件离线 HTML 规格书 |

---

## 目录结构

```text
ohmyhardware/
├── server.ts                  # Express + Vite 开发与生产服务（默认端口 3000）
├── src/
│   ├── components/            # 3D、草图、PCB 空间、UX 模拟器与参数检查器面板
│   ├── data/presets.ts        # 硬件概念预设模板
│   ├── services/              # AI 设计对话、本地桥接与 WebMCP 接入
│   ├── standalone/            # 离线 HTML 报告内置 3D 查看器入口
│   ├── types/spec.ts          # 单一 ProductSpec JSON 模型定义
│   └── utils/                 # 几何内核、构建器、HTML 导出器与 8 个 *.test.ts 单测
└── docs/assets/               # 蜘蛛 Logo、Banner 与中英流程图 SVG
```

## GPSX LAB 开源硬件工具链

| 项目 | 定位 | 解决什么问题 | 协议 |
| :--- | :--- | :--- | :---: |
| **OhMyHardware** *（本仓库）* | 硬件前期方案对齐 | 改一次 `ProductSpec` JSON，同步更新 3D 外壳、工程草图、PCB 空间检查与屏幕预览，并导出单文件离线 HTML 规格书。 | `MIT` |
| **[TraceForge](https://github.com/GPSX-LAB/traceforge)** | KiCad 10 PCB 自动布线器 | 直接读写 KiCad 10 完成自动布线，不依赖 Java 或 DSN/SES 中转，安全暂存规则并用 `kicad-cli` DRC 逐项核对。 | `MIT` |
| **[Open PCB Routing Benchmarks](https://github.com/GPSX-LAB/open-pcb-routing-benchmarks)** | 14 板中立布线评测 | 用 14 块真实开源 KiCad 板（2/4/6 层）和 KiCad 10 官方 DRC 给各类布线器公平打分，含 `99 mm` 金丝雀防作弊检查与 `S1`/`S2` 任务。 | `MIT` |

## 开源许可

[MIT License](./LICENSE)（Copyright (c) 2026 [GPSX LAB LLC](https://gpsx.io)）。
