<div align="center">

<br />

<img src="frontend/src/assets/LOGO3.png" alt="NexusRTL Copilot" width="440" />

<br />

<h3>From Natural Language to Verifiable Silicon — Structured Hardware IR Copilot</h3>

<p>
  <strong>以四维结构化硬件中间表示（Hardware IR）为核心的 AI 芯片前端设计平台</strong><br />
  <sub>自然语言规格 · 四维可视化 IR 建模 · 零 Token 静态检查门控 · SystemVerilog & 自检 Testbench 仿真闭环</sub>
</p>

<br />

<p>
  <a href="https://github.com/zowie10/NexusRTL/stargazers"><img src="https://img.shields.io/github/stars/zowie10/NexusRTL?style=flat-square&logo=github&color=18181b" alt="GitHub Stars" /></a>
  <a href="#-开源协议"><img src="https://img.shields.io/badge/License-MIT-007AFF?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Python-3.12+-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.12+" />
  <img src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/HDL-Verilog%20%7C%20SystemVerilog-059669?style=flat-square" alt="Verilog / SystemVerilog" />
  <img src="https://img.shields.io/badge/Simulator-Icarus%20Verilog-b48d49?style=flat-square" alt="Icarus Verilog" />
  <img src="https://img.shields.io/badge/Deploy-Docker%20%7C%20Render-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker & Render" />
</p>

<p>
  <a href="#-为什么选择-nexusrtl">核心理念</a> &nbsp;·&nbsp;
  <a href="#-核心能力">核心能力</a> &nbsp;·&nbsp;
  <a href="#-系统架构">系统架构</a> &nbsp;·&nbsp;
  <a href="#-快速开始">快速开始</a> &nbsp;·&nbsp;
  <a href="#-云端一键部署">云端部署</a> &nbsp;·&nbsp;
  <a href="#-安全与隐私设计">安全隐私</a> &nbsp;·&nbsp;
  <a href="#-参与贡献">参与贡献</a>
</p>

<br />

<img src="frontend/public/%E4%BA%A7%E5%93%81%E6%A6%82%E5%BF%B5.jpg" alt="NexusRTL Concept" width="760" />

</div>

<br />

---

## 🧭 为什么选择 NexusRTL

直接让大语言模型从自然语言裸写 Verilog / SystemVerilog，在芯片前端工程实践中面临三个根本性瓶颈：

1. **不可控的硬件幻觉** — 模型容易凭空虚构端口信号、遗漏异步复位、产生隐式锁存器（Latch）或位宽截断。
2. **验证滞后与返工成本高** — 代码表面语法通过，却存在状态机不可达、跨时钟域（CDC）缺失或握手死锁，往往直到仿真/综合阶段才暴露。
3. **黑盒不可迭代** — 工程师无法针对局部时序或接口精准微调，只能反复改写 Prompt 盲目抽卡。

**NexusRTL 将现代编译器的 IR 工程范式引入 AI 芯片前端设计：**

> **不直接从 Prompt 跳跃到 RTL，而是先构建强类型、可编辑的四维 `Hardware IR`，在 IR 层执行确定性静态检查与自愈门控，确认无误后再生成可综合 RTL 与自检 Testbench。**

```mermaid
flowchart LR
    A["Natural Language Spec<br/>自然语言 / TXT 需求"] --> B["Phase 1 & 2<br/>四维 Hardware IR 建模"]
    B --> C{"StaticChecker<br/>本地规则静态门控"}
    C -- "Fatal / Warning" --> D["AI 追问澄清 & 一键自愈<br/>/ 右侧表格精准微调"]
    D --> C
    C -- "Verified (0 Fatal)" --> E["SSE 流式生成<br/>Verilog / SystemVerilog"]
    E --> F["自检 Testbench<br/>Icarus Verilog 仿真与波形"]
```

---

## ✨ 核心能力

<table>
  <tr>
    <td width="50%" valign="top">
      <h4>📐 四维结构化 Hardware IR 工作台</h4>
      将自然语言自动拆解为 <strong>接口定义 · 时序与 FSM · 控制数据流 · 边界约束</strong> 四维 Pydantic 强类型模型；支持右侧双向可视编辑、一键导出 <strong>2× 高清完整规格长图（PNG）</strong> 与结构化 <strong><code>.ir.json</code></strong>。
    </td>
    <td width="50%" valign="top">
      <h4>🛡️ 零 Token 本地静态检查与自愈门控</h4>
      内置纯 Python 规则引擎 <code>StaticChecker</code>，在生成第一行 RTL 前拦截 10+ 类硬件缺陷；支持 <strong>AI 追问澄清、一键自动修复、快照撤销、差异高亮</strong>，以及警告报错的 <strong>一键复制全部 / 单条独立复制</strong>。
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>⚡ 可综合 RTL + 自检 Testbench 仿真闭环</h4>
      支持 SSE 流式输出 <strong>Verilog / SystemVerilog</strong> 模块代码与配套自检 Testbench，内置 <strong>Icarus Verilog（<code>iverilog</code> / <code>vvp</code>）</strong> 编译仿真流水线与波形预览，实现从需求到验证的完整闭环。
    </td>
    <td width="50%" valign="top">
      <h4>🗂️ 工程级本地项目树与双模工作区</h4>
      支持文件夹到多对话的树形项目管理、<code>src / ir / tb</code> 规范化目录归档、最近删除恢复、内置 AI 硬件助手与中英双语 / 浅深双主题切换，开箱即用。
    </td>
  </tr>
</table>

---

## 🔬 核心工程机制

### 1. 四维 Hardware IR：人与大模型之间的强类型契约

| 维度 | 核心字段 | 工程示例 |
| :--- | :--- | :--- |
| **① Interface** | 信号名、位宽、方向、符号性、CDC 域 | `tx_data: input, [7:0], unsigned, sys_clk` |
| **② Timing & FSM** | 流水线级数、时钟边沿、初始态、状态转移表 | `IDLE → START (tx_valid && !tx_busy)` |
| **③ Control & Data Flow** | 触发条件、纯语义逻辑表达式、数据通路 | `shift_reg <= {1'b1, tx_data, 1'b0} @ posedge clk` |
| **④ Constraints** | 复位行为、复位初值、溢出策略、异常备选逻辑 | `reset: async_active_low, overflow: saturate` |

### 2. StaticChecker 前置门控规则（零 Token 消耗）

在代码生成之前，本地规则引擎自动扫描以下缺陷类别：

- **🔴 致命阻断（Fatal）**：未驱动输出端口（悬空）、FSM / 寄存器复位遗漏、非法位宽声明、核心数据通路缺失等 — 自动锁定「生成 RTL」按钮直至修复。
- **🟡 工程警告（Warning）**：FSM 状态不可达、跨时钟域（CDC）缺少同步策略、`valid/ready` 握手不完备、算术运算未声明 `signed/unsigned`、溢出策略冲突等 — 支持交互式追问、AI 自愈或显式忽略。
- **🔒 防幻觉与交付校验**：强制变量闭环（FSM 引用变量必须在数据通路定义）、表达式语言中立性及返回完整性校验，拒绝将残缺 IR 传递至下游。

---

## 🏗 系统架构

<div align="center">
  <img src="frontend/public/%E6%9E%B6%E6%9E%84%E5%9B%BE.png" alt="NexusRTL Architecture" width="100%" />
</div>

### 技术栈

| 层级 | 技术选型 |
| :--- | :--- |
| **Frontend** | React 19 · Vite 8 · Tailwind CSS · Lucide Icons · Canvas 2D 高清长图导出引擎 |
| **Backend** | FastAPI · Pydantic v2 · Uvicorn · OpenAI SDK（兼容多协议 BYOK 适配层） |
| **Verification** | Python `StaticChecker` 规则引擎 · Icarus Verilog (`iverilog` / `vvp`) · VCD 波形解析 |
| **Deployment** | Multi-stage Dockerfile (`node:22-slim` + `python:3.12-slim`) · Docker Compose · Render Blueprint |

---

## 📊 方案对比

| 能力维度 | **NexusRTL Copilot** | 直接 Prompt 裸写 | 传统 HLS 工具 |
| :--- | :---: | :---: | :---: |
| 结构化中间表示（IR） | ✅ 四维 Hardware IR | ❌ | ✅（C / C++ → RTL） |
| Pre-RTL 静态缺陷门控 | ✅ 10+ 本地规则（零 Token） | ❌ | ⚠️ 部分综合阶段 |
| 可视化审计与精准微调 | ✅ 双向表格 + 跳转高亮 | ❌ | ❌ |
| 缺陷交互式澄清与自愈 | ✅ AI 自动修复 + 快照撤销 | ❌ | ❌ |
| 规格交付物导出 | ✅ 2× PNG 长图 + `.ir.json` | ❌ | ⚠️ 报告为主 |
| 仿真验证闭环 | ✅ 自动 TB + `iverilog` 仿真 | ⚠️ 需手动编写 | ⚠️ 需外部配置 |
| 隐私与自托管 | ✅ 纯 BYOK · Docker 一键部署 | ✅ | ❌ 商业授权 |

---

## 🚀 快速开始

### 方式一：Docker 一键启动（推荐）

内置完整前后端与 `iverilog` 仿真环境，无需手动配置 Python / Node 环境：

```bash
git clone https://github.com/zowie10/NexusRTL.git
cd NexusRTL
docker-compose up -d --build
```

启动后访问 **`http://localhost:8080`**，点击右上角 **「配置 API」** 填入任意兼容 OpenAI / Anthropic 协议的模型 API Key 即可开始设计。

> 停止服务：`docker-compose down`

<details>
<summary><strong>方式二：本地前后端分离开发（Python 3.10+ & Node.js 20+）</strong></summary>

<br />

**1. 启动后端服务（端口 `8080`）**

```bash
git clone https://github.com/zowie10/NexusRTL.git
cd NexusRTL/backend
pip install -r requirements.txt
python main.py
```

**2. 启动前端开发服务器（端口 `5173`）**

```bash
cd NexusRTL/frontend
npm ci
npm run dev
```

浏览器打开 **`http://localhost:5173`** 即可进入开发模式。

**3. 运行前端测试与生产构建**

```bash
cd NexusRTL/frontend
npm test
npm run build
```

</details>

---

## ☁️ 云端一键部署

仓库根目录已内置生产级 [`Dockerfile`](Dockerfile) 与 Render 蓝图配置 [`render.yaml`](render.yaml)（预装 `iverilog` 仿真器并自动适配动态 `PORT` 环境变量）：

1. Fork 本仓库或直接在 [Render Dashboard](https://dashboard.render.com/) 点击 **New + → Blueprint**。
2. 选择你的 `NexusRTL` 仓库，保持 `Blueprint Path` 默认为 `render.yaml`。
3. 点击 **Apply**，Render 将自动执行多阶段构建并发布可公网访问的 HTTPS 服务。

---

## 🔒 安全与隐私设计

- **BYOK 零服务端留存**：用户配置的模型 `API Key` 仅保存在本地浏览器 `localStorage` 中，后端无数据库且不持久化任何用户密钥或对话记录。
- **本机存储隔离**：`/api/storage/*` 文件系统相关接口默认执行严格回环地址校验（仅允许 `localhost / 127.0.0.1`），公网访问自动 `403` 拦截。
- **仿真沙箱过滤**：执行仿真前自动拦截 `$system`、`$fopen`、`$fwrite`、`$readmemh`、`DPI-C` 等高危系统/文件指令，并在临时隔离目录内设置超时保护。

---

## 🖼️ 界面预览

<div align="center">
  <img src="frontend/public/%E9%A2%84%E8%A7%88.png" alt="NexusRTL Workspace Preview" width="100%" />
  <br />
  <sub>更多产品动态与演示视频，欢迎关注微信公众号：<strong>NexusRTL</strong></sub>
</div>

---

## 🤝 参与贡献

欢迎通过 Issue 提交反馈或发起 Pull Request 共同完善硬件规则与仿真体验！

<details>
<summary><strong>扩展指南：如何新增一条 StaticChecker 静态检查规则</strong></summary>

<br />

在 [`backend/static_checker.py`](backend/static_checker.py) 的 `run()` 方法中注册检查项并实现规则逻辑：

```python
def check_custom_rule(self):
    """[Warning] 示例：检查自定义硬件设计约束"""
    for idx, sig in enumerate(self.ir.interface_def):
        if should_warn(sig):
            self.ctx.warn(
                "信号存在潜在时序约束问题",
                "详细缺陷说明与排查建议...",
                related_field=f"if-{idx}",
                suggestions=["推荐修复方案 A", "推荐修复方案 B"],
            )
```

</details>

```bash
# 1. Fork 并创建特性分支
git checkout -b feat/your-feature

# 2. 提交改动并推送
git commit -m "feat: describe your improvement"
git push origin feat/your-feature
```

---

## 📄 开源协议

本项目基于 **MIT License** 开源 · Copyright © 2025–2026 **NexusRTL** · [@zowie10](https://github.com/zowie10)

<div align="center">
  <br />
  <img src="frontend/public/LOGO4.png" alt="NexusRTL Mark" width="160" />
  <br /><br />
  <sub><strong>NexusRTL Copilot</strong> — Model First. Verify Early. Ship Clean Silicon.</sub>
</div>
