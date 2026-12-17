<div align="center">

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-light.png" />
  <img src="docs/assets/logo-light.png" alt="NexusRTL Studio" width="320" />
</picture>

<br /><br />

<p>
  <a href="README.md">English</a> &nbsp;|&nbsp; <strong>简体中文</strong>
</p>

<br />

<h2>先于代码，看见硅片的秩序。</h2>

<p>
  <sub>从一句自然语言，到可验证的数字硅片 &nbsp;·&nbsp; 以四维 <strong>Hardware IR</strong> 为核心的 AI 芯片前端设计工作台</sub>
</p>

<br />

<p>
  <a href="https://github.com/zowie10/NexusRTL/stargazers"><img src="https://img.shields.io/github/stars/zowie10/NexusRTL?style=flat-square&logo=github&labelColor=1d1d1f&color=0071e3" alt="GitHub Stars" /></a>
  <img src="https://img.shields.io/badge/Release-v2.6.0-b59154?style=flat-square&labelColor=1d1d1f" alt="v2.6.0" />
  <a href="#license"><img src="https://img.shields.io/badge/License-MIT-0071e3?style=flat-square&labelColor=1d1d1f" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Python-3.10+-1d1d1f?style=flat-square&logo=python&logoColor=white&labelColor=3a3a3c" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/React-19-1d1d1f?style=flat-square&logo=react&logoColor=61dafb&labelColor=3a3a3c" alt="React 19" />
  <img src="https://img.shields.io/badge/HDL-Verilog--2001%20%7C%20SV--2017-1d1d1f?style=flat-square&labelColor=3a3a3c" alt="Verilog & SystemVerilog" />
  <img src="https://img.shields.io/badge/Tests-145%20Passing-188038?style=flat-square&labelColor=1d1d1f" alt="145 Passing" />
</p>

<p>
  <a href="#philosophy">设计哲学</a> &nbsp;·&nbsp;
  <a href="#gallery">界面预览</a> &nbsp;·&nbsp;
  <a href="#highlights">核心特性</a> &nbsp;·&nbsp;
  <a href="#hardware-ir">四维 IR</a> &nbsp;·&nbsp;
  <a href="#static-gate">静态门控</a> &nbsp;·&nbsp;
  <a href="#quickstart">快速开始</a> &nbsp;·&nbsp;
  <a href="#architecture">系统架构</a> &nbsp;·&nbsp;
  <a href="#credits">开源致谢</a>
</p>

<br />

<img src="docs/assets/workspace-ir-live.png" alt="NexusRTL Studio 实时四维 Hardware IR 与静态检查工作区" width="100%" />

<p>
  <sub>安静、克制、高信噪比 —— 为数字 IC 前端工程师打造的沉浸式建模、静态门控与仿真闭环空间</sub>
</p>

</div>

<br />

---

<a id="philosophy"></a>

## 设计哲学

> **把不确定留给想象，把确定性交给硬件。**

让大语言模型从自然语言直接“裸写” Verilog 或 SystemVerilog，就像跳过图纸直接浇筑大楼：代码或许能通过语法编译，却常在深处埋下虚构端口、复位缺失、孤立状态环、隐式锁存器或静默位宽截断。

真正的工程之美，不是让 AI 更快地写出代码，而是让每一行代码在诞生之前，就先经过清晰的结构推演。

**NexusRTL 将现代编译器的中间表示（IR）范式带入芯片前端设计**——先将自然语言收敛为强类型、可视、可编辑的**四维 `Hardware IR`**，在零 Token 的本地静态门控下消除结构隐患，再流式生成可综合 RTL 与自检 Testbench，走完从灵感、建模到仿真的完整闭环。

<br />

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/pipeline-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/pipeline-light.svg" />
    <img src="docs/assets/pipeline-light.svg" alt="NexusRTL 编译与验证流水线" width="100%" />
  </picture>
</div>

<br />

---

<a id="gallery"></a>

## 界面预览

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/hero-landing.png" alt="NexusRTL Studio 门户首页" width="100%" />
      <br />
      <strong>NexusRTL Studio 门户首页</strong><br />
      <sub>3nm 晶圆光刻交互画布、一键克隆命令栏、滚动堆叠特性卡片与版本更新日志。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/workspace-home.png" alt="NexusRTL 极简工作区" width="100%" />
      <br />
      <strong>极简芯片工程工作区</strong><br />
      <sub>多项目管理、多模型切换，支持「基础工程 / 精密硅晶 / 液态玻璃」三大质感与昼夜主题。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/workspace-ir-live.png" alt="四维 IR 与高密度静态检查矩阵" width="100%" />
      <br />
      <strong>四维 Hardware IR 与静态门控</strong><br />
      <sub>两行式高密度诊断矩阵、右侧四维 IR 双向可视化编辑、单条精准撤回与无损重做。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/ai-assistant-panel.png" alt="侧边栏硬件设计 AI 助手" width="100%" />
      <br />
      <strong>上下文感知硬件 AI 助手</strong><br />
      <sub>支持直接引用单条静态检查警告发起深度追问、架构权衡与修复建议评估。</sub>
    </td>
  </tr>
</table>

<br />

---

<a id="highlights"></a>

## 核心特性

<table>
  <tr>
    <td width="50%" valign="top">
      <h4>四维 Hardware IR，让设计跃然纸上</h4>
      <p>将自然语言拆解为 <strong>接口定义 · 时序与状态机 · 控制与数据流 · 边界约束</strong> 四维强类型契约（Pydantic v2）。支持可视化双向编辑、定位联动高亮，一键导出 <strong>2× 高清规格长图（PNG）</strong> 与结构化 <strong><code>.ir.json</code></strong>。</p>
    </td>
    <td width="50%" valign="top">
      <h4>零 Token 静态门控与外科手术级回溯</h4>
      <p>纯本地规则引擎 <code>StaticChecker</code> 在写码前完成确定性审查：覆盖单字符变量闭环、BFS 孤立环不可达、CDC 同步、握手对称与位宽冲突。支持批量自愈、<strong>单条精准撤回、关联字段自动联撤与一键重做（Redo）</strong>。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>双标准隔离编译与可缩放 VCD 逻辑分析仪</h4>
      <p>支持 SSE 流式输出 <strong>Verilog-2001</strong> 与 <strong>SystemVerilog-2017</strong>，编译严格按标准隔离（<code>-g2005</code> / <code>-g2012</code>、<code>vlog</code> / <code>vlog -sv</code>）。内置可缩放逻辑分析仪波形图，原生保留并标注 <code>X</code> 不定态与 <code>Z</code> 高阻态。</p>
    </td>
    <td width="50%" valign="top">
      <h4>三大工程质感主题，本地优先零留存</h4>
      <p>默认采用零模糊低延迟的<strong>「基础工程」</strong>实底，可随时切换<strong>「精密硅晶」</strong>硬件仪表风或<strong>「液态玻璃」</strong>质感；支持 BYOK 多协议密钥本地零留存、<code>src / ir / tb</code> 本地归档与 Windows 单终端一键启动器。</p>
    </td>
  </tr>
</table>

<br />

---

<a id="hardware-ir"></a>

## 四维 Hardware IR

> **四个维度，勾勒一块芯片的骨架。**

每一份硬件规格在进入代码生成之前，都会被编译为定义在 [`backend/models.py`](backend/models.py) 中的四维契约：

| 维度 | 契约字段 | 核心建模内容 |
| :--- | :--- | :--- |
| **接口层** | `interface_def` | 端口名、位宽（`0` 表示待定）、方向、`signed`、`registered`、跨时钟域标记与同步机制 |
| **时序层** | `timing_fsm` | 时钟与边沿、复位信号、初始状态、流水线级数、状态输出与显式/默认转移边 |
| **数据流层** | `control_data_flow` | 端口触发源 `trigger_sources` 与内部寄存器 `data_path_logic`（统一规范 RHS 硬件表达式） |
| **约束层** | `constraints` | 复位极性与初值、溢出策略（回绕/饱和/进位/异常）、时钟频率、算术类型与边界策略 |

<details>
<summary>展开查看一份完整的四维 Hardware IR 示例</summary>

```json
{
  "module_name": "saturating_acc",
  "interface_def": [
    { "name": "clk",  "width": 1,  "direction": "input",  "source_type": "explicit" },
    { "name": "rst_n","width": 1,  "direction": "input",  "source_type": "explicit" },
    { "name": "din",  "width": 8,  "direction": "input",  "signed": false },
    { "name": "dout", "width": 16, "direction": "output", "signed": false, "registered": true }
  ],
  "timing_fsm": {
    "clock_name": "clk",
    "clock_edge": "posedge",
    "reset_name": "rst_n",
    "pipeline_stages": 0,
    "fsm_states": [],
    "fsm_transitions": []
  },
  "control_data_flow": {
    "trigger_sources": [
      { "signal_name": "dout", "trigger_condition": "posedge clk", "source_signals": ["acc"], "logic_description": "acc" }
    ],
    "data_path_logic": [
      { "name": "acc", "expression": "(acc + din > 16'hFFFF) ? 16'hFFFF : (acc + din)", "description": "16 位饱和累加器" }
    ]
  },
  "constraints": {
    "reset_behavior": "async_active_low",
    "reset_value": "16'd0",
    "overflow_handling": "saturate",
    "arithmetic_type": "unsigned"
  }
}
```

</details>

<br />

---

<a id="static-gate"></a>

## 静态门控

> **在第一行 RTL 落下之前，先听见隐忧的回响。**

[`backend/static_checker.py`](backend/static_checker.py) 在本地纯规则运行，不消耗任何模型 Token；所有 `/api/generate-rtl` 请求均须通过该门控：

| 门控级别 | 检查范围 | 系统行为 |
| :--- | :--- | :--- |
| **Fatal（强阻断）** | 输出端口悬空、变量闭环破裂（支持 `x`/`z`/`q` 等单字母信号）、FSM 缺状态定义、核心数据流缺失、模块或接口为空 | 锁定「生成 RTL」入口（`HTTP 422`），定位字段并给出精确修复建议 |
| **Warning（工程提示）** | BFS 状态不可达（可检出 `S1 ↔ S2` 孤立环）、复位或位宽未指定、CDC 缺同步机制、Valid/Ready 单边握手、符号歧义、算术位宽截断、溢出声明冲突 | 高密度诊断矩阵呈现预设决策胶囊、支持单项/多选修复、自定义要求、单条精准撤回与 Redo |

### 范式对照

| 能力维度 | **NexusRTL** | 直接 Prompt 裸写 | 传统 HLS 工具 |
| :--- | :---: | :---: | :---: |
| 四维结构化 Hardware IR | ✓ | — | ◐ (C/C++ IR) |
| Pre-RTL 零 Token 静态门控 | ✓ | — | ◐ (综合阶段) |
| 字段级可视化双向微调 | ✓ | — | — |
| 单条精准撤回、关联联撤与 Redo | ✓ | — | — |
| 双标准隔离仿真与 `X`/`Z` 缩放波形 | ✓ | — | ◐ (外部集成) |
| 规格长图（PNG）与 `.ir.json` 归档 | ✓ | — | ◐ (文本报告) |
| BYOK 隐私与本地自托管 | ✓ | ✓ | — (商业授权) |

<br />

---

<a id="quickstart"></a>

## 快速开始

> [!NOTE]
> NexusRTL 采用 **BYOK（自带密钥）** 架构，服务端不保存任何密钥。打开页面后点击右上角 **「配置 API」** 填入任意兼容模型 Key，或直接进入 **「演示模式」** 体验完整流程。

### Windows 一键启动（单终端托管）

确保已安装 **Python 3.10+** 与 **Node.js 18+ LTS**（如需本地跑仿真，可选安装 **Icarus Verilog**）：

```bash
git clone https://github.com/zowie10/NexusRTL.git
```

直接双击项目根目录的 **`打开.bat`**：
- 首次启动如缺少 Python / Node 依赖，按回车即可自动完成安装；
- 单一终端窗口同步托管后端（`:8080`）与前端（`:5173`），就绪后自动打开 **`http://localhost:5173`**；
- 按 `Ctrl+C` 或直接关闭终端窗口，系统自动回收全部前后端子进程，无残留占用。

### Docker Compose 一键部署（全平台 · 内置仿真器）

内置 Python 3.12、前端构建产物与 `iverilog` / `vvp`，开箱即用：

```bash
git clone https://github.com/zowie10/NexusRTL.git
cd NexusRTL
docker compose up -d --build
```

启动后访问 **`http://localhost:8080`**。

<details>
<summary>手动前后端分离启动（macOS / Linux / 开发者模式）</summary>

```bash
# 后端服务 (http://127.0.0.1:8080)
cd backend
pip install -r requirements.txt
python main.py

# 前端服务 (http://localhost:5173)
cd frontend
npm ci
npm run dev
```

</details>

<details>
<summary>Render 云端一键发布（Blueprint）</summary>

项目根目录已内置生产级 [`Dockerfile`](Dockerfile) 与 [`render.yaml`](render.yaml)（预装 `iverilog` 并自动适配动态 `PORT`）：

1. 打开 [Render Dashboard](https://dashboard.render.com/)，点击 **New + → Blueprint**。
2. 关联你的 `NexusRTL` 仓库，保持 `Blueprint Path` 为 `render.yaml`。
3. 点击 **Apply**，即可完成自动构建并上线公网 HTTPS 服务。

</details>

<br />

---

<a id="architecture"></a>

## 系统架构

<div align="center">
  <img src="docs/assets/architecture.png" alt="NexusRTL 系统架构图" width="100%" />
</div>

<br />

```text
NexusRTL/
├── backend/
│   ├── main.py              # FastAPI 核心服务、两阶段 NL→IR 流水线、SSE 流式生成、VCD 全量解析
│   ├── models.py            # Pydantic v2 四维 HardwareIR 模型与同步 JSON Schema
│   ├── static_checker.py    # 零 Token 静态检查引擎（变量闭环、BFS FSM、CDC、位宽与复位一致性）
│   ├── simulation.py        # 隔离沙箱仿真器（Icarus Verilog / Questa，按语言标准区分编译参数）
│   ├── prompts.py           # 两阶段建模、自愈修复、双标准 RTL 与 Testbench 提示词体系
│   ├── llm_client.py        # 多协议 BYOK 适配层（Chat Completions / Messages / Responses）
│   ├── storage.py           # 回环保护的本地工程归档（src / ir / tb）
│   └── tests/               # 66 项后端单元测试
├── frontend/
│   ├── src/                 # React 19 + Vite 8 工作台、四维 IR 编辑器、诊断矩阵、可缩放波形分析仪
│   └── tests/               # 79 项前端单元测试
├── docs/assets/             # Studio 实景预览、架构图与明暗自适应矢量流水线
├── scripts/
│   └── launch.py            # 单终端统一启动器（依赖自动安装、Job Object 进程回收）
├── 打开.bat                  # Windows 一键入口
├── Dockerfile               # 多阶段生产镜像（Node 22 + Python 3.12 + iverilog）
└── docker-compose.yml       # 容器编排配置
```

<br />

---

<a id="security"></a>

## 安全与隐私边界

- **密钥仅存于本机浏览器**：所有模型 API Key 仅保存在浏览器 `localStorage` 中，随请求直发，后端不设用户数据库、不持久化任何密钥或对话日志。
- **本地存储严格回环校验**：本地工程接口（`/api/storage/*`）强制校验回环来源（`127.0.0.1` / `localhost`），外部非本机访问一律返回 `HTTP 403`。
- **仿真沙箱静态安全拦截**：编译执行前自动拦截 `$system`、`$fopen`、`$fwrite`、`$sdf_annotate`、`$readmem*`、`$writemem*`、`DPI-C` 等宿主机交互语句，所有仿真均在独立临时目录限时运行。

---

## 本地测试

```bash
# 后端单元测试（66 项）
PYTHONPATH=backend:backend/tests python -m unittest discover -s backend/tests -p "test_*.py" -v

# 前端单元测试（79 项）与生产构建
npm --prefix frontend test
npm --prefix frontend run build
```

> [!TIP]
> 在 Windows PowerShell 下运行后端测试时，请先执行 `$env:PYTHONPATH = "backend;backend\tests"`。

---

<a id="credits"></a>

## 开源与视觉组件致谢

NexusRTL 的工程与交互体验得益于以下优秀的开源项目与动效组件库，特此鸣谢并规范署名：

- **[LeiBox](https://leibox.pantoria.cn)** — 可选「液态玻璃」系列 UI 组件、首页长按燃烧转场（原设计参考：`@kshvbgde`）、启动页棱纹折射流动背景（原设计参考：`sasha birukoff`）、手绘涂鸦互动页脚（Doodle Crew Footer）及昼夜光带切换动效。
- **[Inspira UI](https://inspira-ui.com)** — 首页滚动卡片堆叠（`CardStack`）与 3D 透视翻转卡片（`FlipCard`）交互设计灵感参考。
- **核心开源技术栈** — [React](https://react.dev/)、[Vite](https://vite.dev/)、[Tailwind CSS](https://tailwindcss.com/)、[Lucide Icons](https://lucide.dev/)、[FastAPI](https://fastapi.tiangolo.com/)、[Pydantic v2](https://docs.pydantic.dev/) 与 [Icarus Verilog](https://steveicarus.github.io/iverilog/)。

> 如上述第三方视觉或动效引用涉及进一步的署名或授权要求，欢迎提交 Issue，我们将第一时间响应处理。

---

<a id="license"></a>

## 开源协议

本项目基于 **MIT License** 开源。Copyright © 2025–2026 **NexusRTL** ([@zowie10](https://github.com/zowie10))。

<div align="center">
  <br />
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-light.png" />
    <img src="docs/assets/logo-light.png" alt="NexusRTL" width="128" />
  </picture>
  <br /><br />
  <p><strong>把不确定留给想象，把确定性交给硬件。</strong></p>
  <sub>微信公众号：<strong>NexusRTL</strong></sub>
</div>
