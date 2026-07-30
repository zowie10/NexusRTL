<div align="center">

<img src="产品封面.png" width="550">

# NexusRTL

### 自然语言 → 可综合 Verilog RTL

一个基于 LLM Agent 的硬件敏捷设计平台

[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Python 3.10+](https://img.shields.io/badge/python-3.10+-blue)](https://python.org)
[![React 19](https://img.shields.io/badge/react-19-61dafb)](https://react.dev)
[![FastAPI](https://img.shields.io/badge/fastapi-0.115-009688)](https://fastapi.tiangolo.com)

</div>

---

<div align="center">

### 说你想设计的，得到能跑的代码

*输入硬件需求 → AI 理解意图 → 结构化建模 → 自动检查修复 → 生成 Verilog → 仿真验证*

</div>

<br>

<div align="center">
  <img src="主界面.png" width="90%">
</div>

---

## 亮点

<div align="center">

| | | |
|---|---|---|
| 🧠 **LLM 意图理解** | 🔍 **14 条规则检查** | 🔧 **一键自动修复** |
| 简短需求也认，缺参数自动标注 ⚠️ | 悬空、复位、CDC 一网打尽 | 选方案点采纳，IR 即时更新 |
| 🎨 **双模主题** | 💬 **AI 硬件助手** | ⚡ **仿真 + 波形** |
| 白天/夜间自由切换，极光背景 | 侧边栏对话，代码高亮复制 | 生成TB → 编译运行 → 出波形图 |

</div>

<div align="center">
  <img src="白天夜间模式自由切换.png" width="90%">
</div>

---

## 工作流

<div align="center">

```
  输入需求          IR 结构化         静态检查          AI 修复          RTL 生成          仿真验证
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│ 写个计数器  │ ─▶ │ 提取信号    │ ─▶ │ 14条规则   │ ─▶ │ 自动修复   │ ─▶ │ 生成代码   │ ─▶ │ 跑仿真    │
│ 带使能信号  │    │ 推理状态    │    │ 实时拦截   │    │ 橙色标记   │    │ SSE流式   │    │ 出波形图  │
└──────────┘    └──────────┘    └──────────┘    └──────────┘    └──────────┘    └──────────┘
```

</div>

<div align="center">
  <img src="运行图.png" width="90%">
</div>

---

## 预览

<div align="center">

**API 配置**

<img src="API配置.png" width="85%">

*支持 DeepSeek / OpenAI / 硅基流动 / 阿里百炼 / 智谱 / Moonshot 等，填 Key 自动拉模型列表*

<br>

**AI 对话助手**

<img src="界面自带AI助手.png" width="85%">

*侧边滑出面板，多轮对话不丢失，代码高亮一键复制*

</div>

---

## 快速开始

<div align="center">

### Docker

</div>

```bash
git clone https://github.com/zowie10/NexusRTL.git
cd NexusRTL
docker compose up
```

<div align="center">

打开 `http://localhost:8080`

</div>

<br>

<div align="center">

### 手动

</div>

```bash
# 后端
cd backend && pip install -r requirements.txt && python main.py

# 前端（新终端）
cd frontend && npm install && npm run dev
```

<div align="center">

打开 `http://localhost:5173` · Windows 可直接双击 `start.bat`

</div>

---

## 技术栈

<div align="center">

| 后端 | 前端 | AI | 仿真 | 部署 |
|---|---|---|---|---|
| FastAPI | React 19 | OpenAI SDK | Icarus/Qesta | Docker |
| Pydantic v2 | Vite | System Prompt | Verilator | docker-compose |
| matplotlib | Tailwind CSS | JSON Mode | VCD → 波形图 | |

</div>

---

<div align="center">

MIT · [@zowie10](https://github.com/zowie10)

---

<br>

> *让每一行 RTL 代码，都始于一句简单的描述。*

> *AI4EDA 不是替代硬件工程师，而是让每一个有想法的人，都能跨越 RTL 的门槛。*

> *星辰大海，从一行 Verilog 开始。*

**NexusRTL · 让硬件设计更简单**

<img src="docs/LOGO3.jpg" width="300">

</div>
