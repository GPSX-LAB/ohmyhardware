# <img src="./docs/assets/logo-spider.svg" width="36" height="36" align="absmiddle" alt="ProtoAlign Logo" /> ProtoAlign

[English](./README.md) · [系统架构](#系统架构) · [对齐闭环](#概念对齐闭环) · [快速开始](#快速开始) · [核心模块](#核心模块与引擎) · [目录结构](#目录结构)

![ProtoAlign — 硬件产品定义与概念对齐工作台](./docs/assets/protoalign-banner.png)

<p align="center">
  <a href="https://react.dev"><img alt="React 19" src="https://img.shields.io/badge/React-19-374151?style=for-the-badge&logo=react&logoColor=white&labelColor=111827"></a>
  <a href="https://threejs.org"><img alt="Three.js" src="https://img.shields.io/badge/Three.js-0.187-374151?style=for-the-badge&logo=threedotjs&logoColor=white&labelColor=111827"></a>
  <a href="https://roughjs.com"><img alt="Rough.js" src="https://img.shields.io/badge/Rough.js-4.6-374151?style=for-the-badge&labelColor=111827"></a>
  <a href="https://www.typescriptlang.org"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-Strict-374151?style=for-the-badge&logo=typescript&logoColor=white&labelColor=111827"></a>
  <a href="./LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-374151?style=for-the-badge&labelColor=111827"></a>
  <a href="https://gpsx.io"><img alt="GPSX LAB" src="https://img.shields.io/badge/GPSX%20LAB-gpsx.io-2563eb?style=for-the-badge&labelColor=111827"></a>
</p>

**ProtoAlign**（`v0.1.0`）是一款基于单一 `ProductSpec` JSON 真值源的硬件产品定义与概念对齐工作台，在同一界面内实时联动 **3D 结构外壳**、**手绘工程草图**、**PCB 空间干涉校验**、**设备屏幕 UX 模拟器** 以及 **单文件离线 HTML+3D 规格书导出**。

- **单一 `ProductSpec` 真值源**：外形尺寸、壳体结构、PCB 禁布区、标准件库与屏幕状态机统一沉淀在 `src/types/spec.ts`。
- **确定性几何与间隙门禁**：每次修改先经 `specKernel.ts` 与 `geometryMetrics.ts` 校验 Z 轴堆叠高度、安装孔位与空间干涉，再投影到全部视图。
- **受限 ReAct 设计助手**：AI 仅生成受几何内核约束的类型化 `SpecPatch` 差分补丁，不直接盲改尺寸或像素。
- **离线单文件 HTML+3D 规格书**：通过 `htmlReportExporter.ts` 导出自包含 HTML 报告，内置可交互 Three.js 查看器，无需网络即可评审分享。

---

## 系统架构

![ProtoAlign 架构 — 单一 ProductSpec JSON 真值源](./docs/assets/protoalign-architecture-zh.svg)

---

## 概念对齐闭环

![ProtoAlign 概念对齐闭环 — 从设计修改到离线 HTML 规格书](./docs/assets/protoalign-sync-flow-zh.svg)

---

## 快速开始

### 环境要求

- Node.js 20+（或 Bun）
- 可选：`GEMINI_API_KEY`（或自定义 OpenAI/Anthropic 兼容端点），用于内置 AI 设计对话

### 安装、运行与测试

```bash
npm install
cp .env.example .env
# 可选：编辑 .env 配置 GEMINI_API_KEY
npm run dev
```

运行类型检查、生产构建与全部 **8** 个单元测试套件（`src/utils/*.test.ts`）：

```bash
npm run lint
npx tsx --test src/utils/*.test.ts
npm run build
```

---

## 核心模块与引擎

| 模块 | 核心文件 | 职责说明 |
| :--- | :--- | :--- |
| **3D 外壳与爆炸视图** | `Viewport3D.tsx`, `hardware3DBuilder.ts`, `standardParts3D.ts` | Three.js（`0.187`）参数化外壳、分层爆炸滑块、X 射线透视与标准视角切换 |
| **手绘工程草图** | `SketchCanvas.tsx`, `sketchProjection.ts`, `faceSheetSvg.ts` | Rough.js（`4.6`）等比例概念三视图、I/O 接口标注与 Face Sheet SVG 导出 |
| **PCB 空间与干涉检查** | `PcbSpatialCanvas.tsx`, `specKernel.ts`, `geometryMetrics.ts` | 器件禁布区（Keepout）、安装孔对齐、Z 轴堆叠高度预算与碰撞验证 |
| **标准件库** | `StandardPartsModal.tsx`, `standardPartsLibrary.ts` | 常用连接器、轻触开关、显示屏与紧固件的参数化 3D 与机械封装 |
| **屏幕 UX 模拟器** | `UxSimulator.tsx`, `uxStateMachine.ts` | 绑定实体按键与指示灯状态的交互式设备屏幕状态机 |
| **受限 ReAct 与 WebMCP** | `VibePanel.tsx`, `aiService.ts`, `webMcp.ts`, `specPatch.ts` | 基于几何内核校验的 Gemini / 自定义模型对话迭代与 `SpecPatch` 冲突分支推演 |
| **离线 HTML 规格书** | `htmlReportExporter.ts`, `standalone3dBundle.ts`, `reportViewerEntry.ts` | 导出内嵌 3D 交互查看器的单文件离线概念对齐规格书 |

---

## 目录结构

```text
protoalign/
├── server.ts                  # Express + Vite 开发与生产服务（默认端口 3000）
├── src/
│   ├── components/            # 3D、草图、PCB 空间、UX 模拟器与参数检查器面板
│   ├── data/presets.ts        # 硬件概念预设模板
│   ├── services/              # AI 设计对话、本地桥接与 WebMCP 接入
│   ├── standalone/            # 离线 HTML 报告内置 3D 查看器入口
│   ├── types/spec.ts          # 单一 ProductSpec JSON 模型定义
│   └── utils/                 # 几何内核、Rough.js/3D 构建器、HTML 导出器与 8 个 *.test.ts 单测
└── docs/assets/               # 视觉 Banner 与中英架构/流程图 SVG
```

## 开源许可

[MIT License](./LICENSE) — Copyright (c) 2026 [GPSX LAB LLC](https://gpsx.io).
