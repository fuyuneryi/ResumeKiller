<div align="center">

# ResumeKiller

简洁、高效的简历编辑器与针对性优化工作台  
*A clean, fast resume editor with targeted JD matching & refactoring*

[![License: CC BY-NC 4.0](https://img.shields.io/badge/License-CC_BY--NC_4.0-lightgrey.svg)](https://creativecommons.org/licenses/by-nc/4.0/)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-blue.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue.svg)](https://www.typescriptlang.org/)
[![Usage: Non-Commercial](https://img.shields.io/badge/Usage-Non--Commercial_Only-red.svg)](#-声明与许可--license--disclaimer)

<br />

[中文](#-中文说明) | [English](#-english)

</div>

---

# 🇨🇳 中文说明

## 简介

ResumeKiller 是一个支持直接编辑与结合岗位 JD 针对性优化的开源简历工具。无需繁琐排版，在浏览器中即可完成简历修改、模块拖拽排序、AI 段落润色与 A4 导出。

> **⚠️ 特别提醒**：本项目为**非商用项目**，仅供个人学习与求职使用，**严禁任何形式的商业用途与二次打包收费**。详见 [声明与许可](#-声明与许可--license--disclaimer)。

---

## 主要功能

- **两种使用模式**：
  - **简历修改**：无需岗位 JD，支持上传简历文件（PDF / Word / TXT）、表单录入、空白起步或粘贴纯文本快速解析，直接编辑排版。
  - **岗位匹配**：输入目标岗位 JD 与现有简历，分析技能与经历匹配度，分模块重构内容。
- **A4 实时排版与拖拽调序**：
  - 右侧 A4 实时预览，支持鼠标拖拽模块手柄自由上下调序，拖拽时支持滚轮与边缘平滑滚动。
  - 内置 Awesome-CV、现代简约、极客单栏等排版风格。
  - 支持直接打印/保存为纯净 A4 PDF，以及一键导出 Word (.docx) 文件。
- **段落 AI 润色与交互调整**：
  - 支持对项目、技能或工作经历单独微调，支持多轮对话与单步「撤回本次」。
  - 过滤内部方法论标签，输出自然客观的简历表达。
- **隐私与本地存储**：
  - 采用自带 Key 模式（BYOK），支持 DeepSeek、OpenAI、Qwen、Kimi 等兼容接口。
  - API Key 仅保存在浏览器本地 LocalStorage，服务端不落盘不留存。

---

## 快速上手

### 1. 运行环境
- Node.js >= 18.0.0
- pnpm >= 8.0.0（或 npm）

### 2. 安装与启动
```bash
# 进入项目目录
cd ResumeKiller

# 安装依赖
pnpm install

# 启动前后端服务
pnpm dev
```

启动完成后打开浏览器访问：
- 前端页面：`http://localhost:3000`
- 后端接口：`http://localhost:3001`

### 3. 配置模型
点击右上角「模型配置」，填写你的 Base URL（需以 `http://` 或 `https://` 开头）和 API Key，选择或在线拉取可用模型，测试连通后保存即可。

---

<br />

# 🌐 English

## Overview

ResumeKiller is an open-source resume editor that helps candidates edit resumes directly or optimize them against specific Job Descriptions (JD). It provides real-time A4 preview, drag-and-drop section reordering, AI-assisted polishing, and clean export to PDF and Word.

> **⚠️ Notice**: This project is licensed for **Non-Commercial Use Only**. Any commercial use, reselling, or repackaging as paid services is strictly prohibited. See [License & Disclaimer](#-声明与许可--license--disclaimer).

---

## Features

- **Dual Modes**:
  - **Direct Editor**: Edit directly without a target JD. Supports uploading PDF/Word/TXT, guided forms, blank start, or smart text parsing.
  - **JD Match & Refactor**: Compare your resume with a target JD, inspect gaps, and refactor section by section.
- **A4 Canvas & Drag-and-Drop**:
  - Real-time A4 preview with smooth pointer drag-and-drop section reordering.
  - Multiple built-in typography themes (Awesome-CV, Modern Minimal, Geek Mono, etc.).
  - Export to clean A4 PDF (print-friendly) and formatted Word (.docx).
- **AI Section Polishing**:
  - Per-block AI refinement with rollback support and conversational tuning.
  - Generates natural professional text without methodology tags.
- **Privacy First (BYOK)**:
  - Bring Your Own Key: Supports DeepSeek, OpenAI, and compatible endpoints.
  - API keys are stored only in your browser's localStorage.

---

## Getting Started

### 1. Prerequisites
- Node.js >= 18.0.0
- pnpm >= 8.0.0

### 2. Install & Run
```bash
cd ResumeKiller
pnpm install
pnpm dev
```
Open your browser at `http://localhost:3000`.

### 3. Model Configuration
Click the "模型配置" (Settings) button in the top navigation, enter your Base URL and API Key, test the connection, and save.

---

<br />

# ⚖️ 声明与许可 / License & Disclaimer

### 1. 非商用许可 (Non-Commercial License)
本项目采用 **[CC BY-NC 4.0 (知识共享 署名-非商业性使用 4.0 国际许可协议)](https://creativecommons.org/licenses/by-nc/4.0/)**。  
- 您可以自由阅读、学习、修改及个人使用本项目的代码。
- **严禁任何形式的商业用途**，包括但不限于：
  - 将本项目或其衍生版本作为付费产品/服务提供给他人；
  - 在商业咨询、收费简历代改等业务中捆绑使用；
  - 将编译产物二次打包上架或进行商业分发。

### 2. 免责声明 (Disclaimer)
- AI 生成的修改建议仅供参考，使用者须自行核实简历内容的真实性与准确性。
- 因使用本项目产生的任何招聘结果或纠纷，作者团队不承担相关责任。
