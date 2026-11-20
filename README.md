<div align="center">

# 🎯 ResumeKiller (靶向简历狙击器)

**专为求职者打造的下一代开源智能简历重塑与定制工作台**  
*Next-Generation Open-Source AI-Powered Resume Refactoring & Customization Workbench*

[![License: CC BY-NC 4.0](https://img.shields.io/badge/License-CC_BY--NC_4.0-lightgrey.svg)](https://creativecommons.org/licenses/by-nc/4.0/)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-blue.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5.x-purple.svg)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.x-38B2AC.svg)](https://tailwindcss.com/)
[![Non-Commercial](https://img.shields.io/badge/Usage-Strictly_Non--Commercial-red.svg)](#-声明与许可-license--disclaimer)

<br />

**[简体中文](#-中文说明) | [English](#-english-documentation)**

</div>

---

<br />

# 🇨🇳 中文说明

## 📖 项目简介

**ResumeKiller** 是一款致力于解决求职者简历“与目标岗位脱节”、“表达泛泛空洞缺乏度量”、“排版繁琐不规范”等痛点的纯粹效率工具。

项目深度整合了大语言模型的结构化提取能力与行业实战知识库，支持**靶向岗位匹配诊断**与**独立简历精修工作台**双核驱动，为求职者提供从“诊断痛点 -> 原子块重构 -> 交互式微调 -> 画布拖拽排版 -> A4 PDF/Word 一键定稿”的全流程体验。

> [!IMPORTANT]
> **⚠️ 严正声明：本项目完全遵循「非商用 (Strictly Non-Commercial)」原则，任何个人、团队或企业严禁将本项目源码、打包产物或衍生版本用于任何商业盈利活动（包括但不限于付费简历代改、二次分发收费、集成至商业 SaaS 等）。详见 [非商用与免责声明](#-声明与许可-license--disclaimer)。**

---

## ✨ 核心特性

### 1. 双模式自由切换
* 🎯 **模式一：岗位匹配深度诊断与重构 (JD-driven Refactoring)**
  * **结构化诊断**：根据目标岗位 JD 深度拆解，给出精准匹配度评分，直击 HR 初筛第一印象，并指出 3 项致命硬伤与 2 项业务隐性痛点。
  * **原子级重构 (Block Architecture)**：将简历按模块拆解为独立原子 Block（个人简介、核心技能、项目经历、工作背景等），支持按段落对比重塑与即时采纳。
* 📝 **模式二：独立简历修改工作台 (Direct Resume Editor)**
  * **零 JD 依赖自由编辑**：无需绑定岗位，随时开启简历精修。
  * **4 种开箱启动方式**：
    1. 上传已有简历文件（支持 PDF / Word / TXT 自动文本解析）；
    2. 表单向导录入（针对初学者快速搭建标准骨架）；
    3. 空白模板（从零开始自由搭建）；
    4. 粘贴原文智能一键结构化解析。
  * **定稿与跨模式互通**：支持定稿保存至本地会话历史，并支持一键跨模式导入岗位匹配流。

### 2. 🖱️ A4 实时画布与拖拽自由排版
* **自由拖拽调序**：基于 Pointer Events 打造的高灵敏度拖拽手柄与落点引导线（`放到此处`），拖动即可实时重排模块顺序。
* **双通道流畅滚动**：支持在按住模块拖拽时使用鼠标滚轮滚动，并内置基于 `requestAnimationFrame` 的视口边缘智能平滑自适应滚动。
* **多款精美设计模板**：内置 Awesome-CV、现代简约、极客终端（Mono）、经典单栏等多款现代化排版模板。
* **无损导出**：
  * **标准 A4 PDF**：采用独立的 `@media print` 样式隔离，自动移除所有交互按钮与引导线，实现 100% 像素级纯净打印。
  * **规范 Word (.docx)**：一键导出标准格式排版的 docx 文档，方便跨平台流转。

### 3. 🛡️ AI 语义严控护栏 (Anti-Hallucination Guardrails)
* **消除方法论标签机械外露**：系统内部采用严苛的 `outputSanitizer` 代码级正则后置清洗护栏，彻底拦截并抹除 `S / T / A / R`、`【背景】/【任务】/【行动】/【结果】` 等机械外露标记，生成地道自然的专业履历表达。
* **多轮对话撤回与回滚**：支持单轮与多轮微调精准「撤回本次」，自动回滚对话上下文，保持快捷优化建议按钮常驻。

### 4. 🔒 隐私第一与 BYOK (Bring Your Own Key)
* **零服务端 Key 留存**：采用 BYOK 设计，用户的 API Key 仅保存在浏览器客户端 `localStorage` 中，后端仅负责代理调用，绝不记录、不持久化、不收集任何敏感密钥。
* **兼容主流 LLM**：完美支持 DeepSeek、OpenAI、阿里百炼千问、月之暗面 Kimi、智谱 GLM 等所有兼容 OpenAI 格式的模型接口。

---

## 🛠️ 技术架构

本项目采用 Monorepo 架构进行管理：

```text
ResumeKiller/
├── backend/                       # 独立后端服务 (Node.js + Express + TypeScript, 端口 3001)
│   ├── src/
│   │   ├── db/                    # SQLite 本地轻量化存储层 (better-sqlite3)
│   │   ├── knowledge/             # 行业场景与技术规范知识库 (AI产品/增长/技术等)
│   │   ├── routes/                # 业务 API 路由 (resume, system, sessions)
│   │   ├── services/              # LLM 调度适配器、Prompt 模板、outputSanitizer 清洗护栏
│   │   └── server.ts              # 后端启动入口
│   └── package.json
├── frontend/                      # 独立前端应用 (React 18 + Vite + TypeScript, 端口 3000)
│   ├── src/
│   │   ├── components/            # UI 组件 (Header, ResumePreviewCard, SettingsModal 等)
│   │   ├── views/                 # 核心视图 (Step1-3 匹配向导、DirectResumeEditor 独立工作台)
│   │   ├── lib/                   # 模板引擎、docx 导出、简历智能解析器、API Client
│   │   └── App.tsx                # 全局状态调度与模式编排
│   └── package.json
├── package.json                   # 根目录聚合管理 (支持 pnpm dev 一键双开)
└── pnpm-workspace.yaml            # Monorepo 工作区定义
```

---

## 🚀 快速上手

### 1. 环境准备
确保您的运行环境中已安装：
* [Node.js](https://nodejs.org/) `>= 18.0.0`
* [pnpm](https://pnpm.io/) `>= 8.0.0` (推荐: `npm install -g pnpm`)

### 2. 安装依赖
克隆本项目到本地后，在根目录执行依赖安装：
```bash
cd ResumeKiller
pnpm install
```

### 3. 本地启动
根目录已配置 `concurrently`，一行命令即可同时启动前端与后端：
```bash
pnpm dev
```
启动成功后：
* 前端工作台界面：`http://localhost:3000`
* 后端服务接口：`http://localhost:3001`

### 4. 配置模型 (BYOK)
1. 打开浏览器访问 `http://localhost:3000`；
2. 点击右上角 **「设置」** 图标打开模型配置弹窗；
3. 选择或自定义模型服务商（推荐使用 `DeepSeek`、`OpenAI` 或兼容接口）；
4. 填入您的 `Base URL`、`API Key` 与 `Model Name`（如 `deepseek-chat` 或 `gpt-4o`）；
5. 点击 **「测试连通性」**，验证通过后点击 **「保存」** 即可开启全部功能。

---

<br />

# 🌐 English Documentation

## 📖 Overview

**ResumeKiller** is an AI-augmented, distraction-free resume refactoring workbench tailored for job seekers. It eliminates the gap between candidacies and targeted Job Descriptions (JD), elevates bullet points with quantified business impacts, and offers pixel-perfect A4 typography.

Powered by a decoupled dual-engine architecture, it delivers both **Targeted JD Diagnostics & Refactoring** and a **Standalone Direct Resume Editor** to help candidates craft top-tier resumes with effortless confidence.

> [!IMPORTANT]
> **⚠️ NON-COMMERCIAL USE NOTICE: This project is strictly licensed for educational, research, and personal job-hunting purposes only. Commercial exploitation, repackaging as paid services, or integrating into commercial SaaS platforms is strictly prohibited.**

---

## ✨ Features

- 🎯 **JD-Driven Precision Diagnostics**: Reverse-engineers target job descriptions to compute compatibility scores, diagnose critical flaws, and identify latent organizational requirements.
- 📝 **Direct Resume Editor**: A standalone workbench without mandatory JD requirements. Supports 4 startup modes: file upload (PDF/Word/TXT parsing), step-by-step form wizard, clean canvas template, and one-click smart text extraction.
- 🖱️ **Interactive A4 Canvas & Drag-and-Drop Reordering**: High-precision Pointer Events drag-and-drop module reordering with visual drop indicators (`Drop here`), wheel-scroll-during-drag, and `rAF`-driven smooth viewport auto-scrolling.
- 🛡️ **Methodology Label Sanitizer**: Code-level regex guardrails (`outputSanitizer`) that cleanly wipe out mechanical `S / T / A / R` or `[Situation] / [Task] / [Action] / [Result]` methodology tags, yielding genuine and natural professional statements.
- 🖨️ **Pristine Export**: Native `@media print` CSS layer that isolates UI interactive widgets for zero-artifact A4 PDF printing, alongside clean `.docx` Word export.
- 🔒 **BYOK (Bring Your Own Key) & Privacy Guard**: Zero server-side API Key persistence. All credentials reside solely inside the client's local storage and are dispatched in-memory only.

---

## 🚀 Quick Start (English)

### 1. Requirements
* [Node.js](https://nodejs.org/) `>= 18.0.0`
* [pnpm](https://pnpm.io/) `>= 8.0.0`

### 2. Installation
```bash
git clone https://github.com/fuyuneryi/ResumeKiller.git
cd ResumeKiller
pnpm install
```

### 3. Run Development Server
```bash
pnpm dev
```
- Frontend client: `http://localhost:3000`
- Backend API server: `http://localhost:3001`

### 4. Configure Your LLM Provider
Click the **Settings** gear icon in the top navigation bar, enter your OpenAI-compatible `Base URL`, `API Key`, and `Model Name` (e.g., DeepSeek, GPT-4o), test the connection, and save.

---

<br />

# ⚖️ 声明与许可 (License & Disclaimer)

### 1. 非商业用途协议 (Strictly Non-Commercial Use)
本项目遵循 **[Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/)** 许可协议：
* **您有权**：自由共享、复制、分发本项目，以及基于本项目进行修改、重写或拓展。
* **限制条件**：
  * **署名 (Attribution)**：必须保留原作者版权信息与项目来源链接。
  * **非商业性使用 (Non-Commercial)**：**严禁将本项目及其任何衍生版本用于任何形式的直接或间接商业目的**（包括但不限于将系统封装为收费软件或服务、在求职咨询中向学员捆绑收费、付费简历模版销售等）。

### 2. 免责声明 (Disclaimer)
* 本项目生成的任何简历内容、诊断评分与改写建议均由人工智能大语言模型计算推演得出，**仅供求职者个人学习、参考与求职自查**。
* 求职者应对自身履历与提交材料的真实性、客观性负全部法律责任，作者团队不对因使用本项目产生的任何直接或间接面试、求职或法律争议承担责任。

---

<div align="center">

Made with ❤️ for every passionate job seeker.  
欢迎提交 Issue 与 Pull Request 共同完善！

</div>
