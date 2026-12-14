<div align="center">

<br />

<img src="frontend/src/assets/LOGO3.png" alt="NexusRTL" width="320" />

<br /><br />

<p>
  <a href="README.md">English</a> &nbsp;|&nbsp; <strong>简体中文</strong>
</p>

<br />

<h2>先于代码，看见硅片的秩序。</h2>

<p>
  <sub>从一句自然语言，到可验证的数字硅片 &nbsp;·&nbsp; 以四维 <code>Hardware IR</code> 为核心的 AI 芯片前端设计工作台</sub>
</p>

<br />

<p>
  <a href="https://github.com/zowie10/NexusRTL/stargazers"><img src="https://img.shields.io/github/stars/zowie10/NexusRTL?style=flat-square&logo=github&labelColor=1d1d1f&color=0071e3" alt="GitHub Stars" /></a>
  <a href="#license"><img src="https://img.shields.io/badge/License-MIT-0071e3?style=flat-square&labelColor=1d1d1f" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Python-3.10+-1d1d1f?style=flat-square&logo=python&logoColor=white&labelColor=3a3a3c" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/React-19-1d1d1f?style=flat-square&logo=react&logoColor=61dafb&labelColor=3a3a3c" alt="React 19" />
  <img src="https://img.shields.io/badge/HDL-Verilog--2001%20%7C%20SV--2012-1d1d1f?style=flat-square&labelColor=3a3a3c" alt="Verilog & SystemVerilog" />
  <img src="https://img.shields.io/badge/Tests-134%20Passing-188038?style=flat-square&labelColor=1d1d1f" alt="134 Passing" />
</p>

<p>
  <a href="#philosophy">设计哲学</a> &nbsp;·&nbsp;
  <a href="#highlights">核心特性</a> &nbsp;·&nbsp;
  <a href="#hardware-ir">四维 IR</a> &nbsp;·&nbsp;
  <a href="#static-gate">静态门控</a> &nbsp;·&nbsp;
  <a href="#quickstart">快速开始</a> &nbsp;·&nbsp;
  <a href="#architecture">系统架构</a> &nbsp;·&nbsp;
  <a href="#security">安全隐私</a>
</p>

<br />

<img src="docs/assets/workspace-preview.png" alt="NexusRTL Studio 界面预览" width="100%" />

<p>
  <sub>安静、克制、高信噪比 —— 为数字 IC 前端工程师打造的沉浸式设计空间</sub>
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

<a id="highlights"></a>

## 核心特性

<table>
  <tr>
    <td width="50%" valign="top">
      <h4>四维 Hardware IR，让设计跃然纸上</h4>
      <p>将自然语言拆解为 <strong>接口定义 · 时序与状态机 · 控制与数据流 · 边界约束</strong> 四维强类型契约（Pydantic v2）。支持可视化双向编辑、定位联动高亮，一键导出 <strong>2× 高清规格长图（PNG）</strong> 与结构化 <strong><code>.ir.json</code></strong>。</p>
    </td>
    <td width="50%" valign="top">
      <h4>零 Token 静态门控，把缺陷留在代码之外</h4>
      <p>纯本地规则引擎 <code>StaticChecker</code> 在生成第一行 RTL 前执行确定性审查：覆盖单字符变量闭环、BFS 孤立环不可达检测、跨时钟域同步、Valid/Ready 握手、符号与位宽冲突。支持交互式澄清、AI 自愈与快照撤销。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>双标准隔离编译，看见真实的 X 与 Z</h4>
      <p>支持 SSE 流式输出 <strong>Verilog-2001</strong> 与 <strong>SystemVerilog</strong>，编译仿真严格按标准隔离（<code>-g2005</code> / <code>-g2012</code>、<code>vlog</code> / <code>vlog -sv</code>）。内置 Icarus Verilog / Questa 自检闭环，波形图原生保留并醒目标注 <code>X</code> 不定态与 <code>Z</code> 高阻态。</p>
    </td>
    <td width="50%" valign="top">
      <h4>本地工程优先，一切轻盈如初</h4>
      <p>完整支持多项目文件树管理与 <code>src / ir / tb</code> 规范归档、BYOK 多协议模型适配、内置硬件助手与三栏文档中心。Windows 配备单终端动画启动器 <code>打开.bat</code>，首次缺依赖一键安装，关闭窗口零进程残留。</p>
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
| **Warning（工程提示）** | BFS 状态不可达（可检出 `S1 ↔ S2` 孤立环）、复位或位宽未指定、CDC 缺同步机制、Valid/Ready 单边握手、符号歧义、算术位宽截断、溢出声明冲突 | 发起交互式追问，支持 AI 一键修复、快照回退或由工程师确认忽略 |

### 范式对照

| 能力维度 | **NexusRTL** | 直接 Prompt 裸写 | 传统 HLS 工具 |
| :--- | :---: | :---: | :---: |
| 四维结构化 Hardware IR | ✓ | — | ◐ (C/C++ IR) |
| Pre-RTL 零 Token 静态门控 | ✓ | — | ◐ (综合阶段) |
| 字段级可视化双向微调 | ✓ | — | — |
| 缺陷交互澄清、AI 自愈与撤销 | ✓ | — | — |
| 双标准隔离仿真与 `X`/`Z` 波形 | ✓ | — | ◐ (外部集成) |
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
  <img src="frontend/public/%E6%9E%B6%E6%9E%84%E5%9B%BE.png" alt="NexusRTL 系统架构图" width="100%" />
</div>

<br />

```text
NexusRTL/
├── backend/
│   ├── main.py              # FastAPI 核心服务、两阶段 NL→IR 流水线、SSE 流式生成、VCD X/Z 波形渲染
│   ├── models.py            # Pydantic v2 四维 HardwareIR 模型与同步 JSON Schema
│   ├── static_checker.py    # 零 Token 静态检查引擎（变量闭环、BFS FSM、CDC、位宽与复位一致性）
│   ├── simulation.py        # 隔离沙箱仿真器（Icarus Verilog / Questa，按语言标准区分编译参数）
│   ├── prompts.py           # 两阶段建模、自愈修复、双标准 RTL 与 Testbench 提示词体系
│   ├── llm_client.py        # 多协议 BYOK 适配层（Chat Completions / Messages / Responses）
│   ├── storage.py           # 回环保护的本地工程归档（src / ir / tb）
│   └── tests/               # 66 项后端单元测试
├── frontend/
│   ├── src/                 # React 19 + Vite 8 工作台、双向 IR 编辑器、文档门户、2× PNG 长图引擎
│   └── tests/               # 68 项前端单元测试
├── scripts/
│   └── launch.py            # 单终端统一启动器（芯片动画、依赖自动安装、Job Object 进程回收）
├── 打开.bat                  # Windows 一键入口
├── Dockerfile               # 多阶段生产镜像（Node 22 + Python 3.12 + iverilog）
└── docker-compose.yml       # 容器编排配置
```

<br />

---

<a id="security"></a>

## 安全与隐私

- **密钥零服务端留存**：用户 API Key 仅存储于本机浏览器 `localStorage`，后端无数据库，不落盘任何用户密钥或设计对话。
- **本机存储回环隔离**：`/api/storage/*` 本地文件归档接口默认仅允许回环地址（`127.0.0.1` / `localhost`）访问，外部来源自动 `HTTP 403` 拦截。
- **仿真沙箱静态护栏**：编译前拦截 `$system`、`$fopen`、`$fwrite`、`$sdf_annotate`、`$readmem*`/`$writemem*`、`DPI-C` 等宿主机交互指令，全流程在隔离临时目录内限时执行。

---

## 开发与测试

```bash
# 运行后端全量测试（66 项）
PYTHONPATH=backend:backend/tests python -m unittest discover -s backend/tests -p "test_*.py" -v

# 运行前端测试（68 项）与生产构建
npm --prefix frontend test
npm --prefix frontend run build
```

> [!TIP]
> 在 Windows PowerShell 中运行后端测试，可先执行 `$env:PYTHONPATH = "backend;backend\tests"`。

<details>
<summary>参与贡献：如何扩展一条自定义静态检查规则</summary>

在 [`backend/static_checker.py`](backend/static_checker.py) 的 `StaticChecker.run()` 中注册并实现规则方法：

```python
def check_custom_constraint(self):
    """[Warning] 自定义 Pre-RTL 硬件检查规则示例"""
    for sig in self.ir.interface_def:
        if should_flag(sig):
            self.ctx.warn(
                f"自定义约束提醒: '{sig.name}'",
                "详细缺陷说明与硬件工程依据。",
                related_field=f"interface_def[{sig.name}]",
                suggestions=["推荐修复方案 A", "推荐修复方案 B"],
            )
```

</details>

---

<a id="license"></a>

## 开源协议

本项目基于 **MIT License** 开源 · Copyright © 2025–2026 **NexusRTL**（[@zowie10](https://github.com/zowie10)）

<div align="center">
  <br />
  <img src="frontend/public/LOGO4.png" alt="NexusRTL" width="112" />
  <br /><br />
  <p><strong>以结构驯服幻觉，以验证致敬硅片。</strong></p>
  <sub>更多产品动态与技术分享，欢迎关注微信公众号：<strong>NexusRTL</strong></sub>
</div>
