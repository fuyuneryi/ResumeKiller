# ResumeKiller（靶向简历狙击器）开发者与 AI 协同约束规范 (Agent.md)

> **版本**：v1.1.0 (前后端物理解耦架构版)  
> **适用对象**：所有参与本项目开发、维护、重构的 AI Agent 与全栈工程师  
> **核心原则**：**严格对齐产品 PRD 与 Prompt 规范，坚守极简业务闭环，严禁业务发散与架构漂移。**

---

## 1. 项目定位与业务铁律 (Anti-Drift Guardrails)

### 1.1 核心使命
一款面向求职者的**纯粹生产力工具**——针对目标岗位 JD，深度逆向拆解并靶向体检候选人简历，指出 3 个致命硬伤，并通过结构化原子 Block 重构成一份高匹配度、采用 STAR 表达法、排版精美的高分简历。

### 1.2 绝对禁止项（严防功能漂移）
- ❌ **严禁引入任何“全真模拟面试”功能**：不开发多轮面试状态机、不引入面试表现雷达图、不开发面试官人设。
- ❌ **严禁引入任何语音功能（STT/TTS）**：不做语音输入管道、不做语音朗读，纯文本交互，消除三方语音依赖与延迟。
- ❌ **严禁引入复杂不可控的多轮会话流**：核心交互必须基于 PRD 规定的单次精准任务（体检诊断、Block 重构、单 Block 局部微调）。
- ❌ **严禁服务端持久化保存用户 API Key**：贯彻 BYOK（Bring Your Own Key）原则，用户的 API Key 仅保存在浏览器 LocalStorage，服务端仅内存透传调用。
- ❌ **严禁未经允许自动执行 Git 提交操作**：所有代码变更交由开发者确认，除非用户显式要求，否则不自动运行 `git commit` / `git push`。

---

## 2. 技术栈与架构标准 (前后端清晰物理解耦)

### 2.1 技术选型
* **前端 (frontend)**：React 18 + Vite + TypeScript + Tailwind CSS + Lucide-React
* **后端 (backend)**：Node.js + Express + TypeScript + `@libsql/client` (SQLite 本地文件存储)
* **LLM 客户端**：官方 `openai` SDK（统一适配 DeepSeek、阿里百炼千问、Kimi、OpenAI 等标准兼容接口）
* **工程架构**：Monorepo（根目录 `pnpm-workspace.yaml`，根目录提供 `pnpm dev` 一键双开）

### 2.2 目录骨架约定
```
ResumeKiller/
├── Agent.md                           # AI 协同开发防漂移规范
├── package.json                       # 根目录聚合管理 (支持 pnpm dev 一键双开)
├── pnpm-workspace.yaml                # Monorepo 工作区定义
├── backend/                           # 独立后端服务 (Node.js + Express + SQLite, 端口 3001)
│   ├── src/
│   │   ├── db/                        # SQLite 存储层 (resume_sessions 表)
│   │   ├── routes/                    # API 路由 (system, resume, sessions)
│   │   ├── services/                  # LLM 核心与 Prompt 模版
│   │   ├── types/                     # 后端类型定义
│   │   └── server.ts                  # Express 入口
│   ├── package.json
│   └── tsconfig.json
└── frontend/                          # 独立前端应用 (React + Vite + TailwindCSS, 端口 3000)
    ├── src/
    │   ├── components/                # UI 业务组件 (Header, DiffViewer, Modals)
    │   ├── views/                     # 三大闭环步骤 (Step 1, Step 2, Step 3)
    │   ├── lib/                       # 工具函数 (脱敏、API Client、预设 Demo、Docx 导出)
    │   ├── types/                     # 前端类型契约
    │   ├── App.tsx                    # 前端核心状态与视图编排
    │   └── main.tsx                   # 入口
    ├── index.html
    ├── package.json
    ├── vite.config.ts
    └── tailwind.config.js
```

---

## 3. 数据契约与存储规范

### 3.1 SQLite 数据库主表：`resume_sessions`
| 字段名 | 类型 | 说明 | 约束 |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | UUID (全局唯一) | PRIMARY KEY |
| `target_title` | TEXT | 目标岗位名称 | NOT NULL |
| `jd_content` | TEXT | 目标岗位完整描述 | NOT NULL |
| `raw_resume` | TEXT | 原始简历（脱敏后文本） | NOT NULL |
| `diagnosis_json`| TEXT | 靶向体检诊断结果 (JSON 字符串) | NOT NULL |
| `blocks_json` | TEXT | 结构化重构 Block 数组 (JSON 字符串) | NULLABLE |
| `final_markdown`| TEXT | 最终采纳并调整后的完整 Markdown 简历 | NULLABLE |
| `created_at` | DATETIME | 创建时间 | DEFAULT CURRENT_TIMESTAMP |
| `updated_at` | DATETIME | 更新时间 | DEFAULT CURRENT_TIMESTAMP |

### 3.2 核心业务对象契约 (TypeScript)

```typescript
// 1. 原子 Block 结构 (双栏对齐基石)
export interface ResumeBlock {
  id: string;               // e.g. "block_summary", "block_skills", "block_proj_1"
  type: 'summary' | 'skills' | 'project' | 'education' | 'other';
  title: string;            // e.g. "个人优势", "项目经历 1: 智能知识库"
  original_text: string;    // 原简历对应段落
  refactored_text: string;  // AI 重构后的高分版本 (STAR法则)
  change_rationale: string; // 改写逻辑与对标原因
  status?: 'accepted' | 'rejected' | 'modified'; // 用户交互状态
}

// 2. 靶向体检诊断结果
export interface DiagnosisResult {
  match_score: number;          // 0 - 100
  match_level: string;          // e.g. "具备基础但需攻坚"
  hr_first_impression: string;  // 100字内直击痛点
  critical_flaws: string[];     // 恰好 3 条致命硬伤
  hidden_expectations: string[];// 恰好 2 条业务隐性痛点
}

// 3. 模型供应商配置 (BYOK)
export interface ProviderConfig {
  provider: 'deepseek' | 'qwen' | 'openai' | 'kimi' | 'custom';
  apiKey: string;
  baseUrl?: string;
  modelName?: string;
}
```

---

## 4. Prompt 工程与 LLM 调用军规

1. **统一提示词源头**：所有 System Prompt 与 Few-shot 规则必须与 `AI_Promet_design/prompts.json` 保持 100% 语义一致。
2. **防注入与结构化纯 JSON 输出**：
   - 输入数据一律使用 `<target_jd>...</target_jd>` 和 `<candidate_resume>...</candidate_resume>` 标签隔离，防止 Prompt 注入。
   - 模型输出必须是合法 JSON 字符串，严禁携带额外的 Markdown 标记（服务端具备正则清洗容错）。
3. **事实合理升维，严禁造假**：
   - 在 Prompt 中明确设定事实红线：基于真实背景升级动词、补充量化指标，杜绝凭空捏造候选人没有经历过的公司或学位。

---

## 5. UI 与导出体验关键规范

1. **隐私安全第一**：
   - Step 1 默认开启“隐私脱敏”，手机号替换为 `[电话脱敏]`，邮箱替换为 `[邮箱脱敏]`，微信替换为 `[微信脱敏]`。
2. **双栏 Diff 协同（Human-in-the-loop）**：
   - 左右两栏按 Block ID 严格对称显示。
   - 支持逐 Block `[采纳改写]`、`[还原原稿]`，以及点击 `[微调]` 输入自然语言指令单段重刷。
3. **成果导出护栏**：
   - **PDF 打印**：必须注入 `@media print` 样式，设置 `page-break-inside: avoid`，确保经历段落不被物理页面横切拦腰截断。
   - **Word 导出**：支持一键下载标准 `.docx`。
   - **纯净 Markdown**：一键复制无乱码纯净版，方便直接粘贴到招聘网站。

---

## 6. 开发与协作约定
- **中文交互**：系统提示信息、报错文案、与用户的对话全部使用中文。
- **前后端物理隔离**：前端所有逻辑在 `frontend/`，后端所有逻辑在 `backend/`，通过 HTTP API 通信。
- **严禁未经许可提交 Git**：未获明确指令前不执行 `git commit`。
