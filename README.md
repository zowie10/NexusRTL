<div align="center">

<br />

<img src="frontend/src/assets/LOGO3.png" alt="NexusRTL" width="380" />

<br /><br />

<h3>Model First. Verify Early. Ship Clean Silicon.</h3>

<p>
  <strong>以四维结构化 Hardware IR 为核心的 AI 芯片前端设计工作台</strong><br />
  <sub>自然语言规格 &nbsp;·&nbsp; 四维强类型 IR 建模 &nbsp;·&nbsp; 零 Token 静态门控 &nbsp;·&nbsp; Verilog / SystemVerilog 仿真验证闭环</sub>
</p>

<br />

<p>
  <a href="https://github.com/zowie10/NexusRTL/stargazers"><img src="https://img.shields.io/github/stars/zowie10/NexusRTL?style=flat-square&logo=github&labelColor=0f172a&color=2563eb" alt="GitHub Stars" /></a>
  <a href="#license"><img src="https://img.shields.io/badge/License-MIT-0f172a?style=flat-square&labelColor=1e293b" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Python-3.10+-0f172a?style=flat-square&logo=python&logoColor=white&labelColor=1e293b" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/React-19-0f172a?style=flat-square&logo=react&logoColor=38bdf8&labelColor=1e293b" alt="React 19" />
  <img src="https://img.shields.io/badge/HDL-Verilog--2001%20%7C%20SystemVerilog-0f172a?style=flat-square&labelColor=1e293b" alt="Verilog & SystemVerilog" />
  <img src="https://img.shields.io/badge/Sim-Icarus%20%7C%20Questa-0f172a?style=flat-square&labelColor=1e293b" alt="Simulation" />
</p>

<p>
  <a href="#overview">设计理念</a> &nbsp;·&nbsp;
  <a href="#capabilities">核心能力</a> &nbsp;·&nbsp;
  <a href="#hardware-ir">四维 IR 规范</a> &nbsp;·&nbsp;
  <a href="#architecture">系统架构</a> &nbsp;·&nbsp;
  <a href="#quick-start">快速开始</a> &nbsp;·&nbsp;
  <a href="#security">安全与隐私</a> &nbsp;·&nbsp;
  <a href="#contributing">参与贡献</a>
</p>

<br />

<img src="docs/assets/workspace-preview.png" alt="NexusRTL Studio Workspace" width="100%" />

<p>
  <sub>NexusRTL Studio — 面向数字 IC 前端工程的静谧、高信噪比设计空间</sub>
</p>

</div>

<br />

---

<a id="overview"></a>

## 设计理念

直接通过大语言模型从自然语言生成 Verilog / SystemVerilog，在工程落地中存在三类结构性风险：

- **不可控的硬件幻觉**：隐式锁存器、虚构端口名、复位极性缺失、算术位宽静默截断。
- **验证滞后与高返工成本**：语法可编译但存在孤立状态环、握手单边缺失或跨时钟域同步遗漏，往往到仿真甚至综合阶段才暴露。
- **黑盒迭代困难**：工程师无法对单个接口或状态转移做精确微调，只能反复重写 Prompt 重新生成。

**NexusRTL 将现代编译器的中间表示（IR）范式引入 AI 芯片前端工程：**

> 不从自然语言直接跳跃到代码，而是先提取强类型、可审计、可双向编辑的四维 **`Hardware IR`**；在 IR 层由本地规则引擎完成零 Token 确定性静态门控与自愈，确认无致命缺陷后再生成可综合 RTL 与自检 Testbench。

```mermaid
flowchart LR
    A["Natural Language Spec<br/>自然语言 / TXT 规格"] --> B["Two-Phase Modeling<br/>四维 Hardware IR 建模"]
    B --> C{"StaticChecker<br/>本地规则静态门控"}
    C -- "Fatal / Warning" --> D["交互式澄清 · AI 自愈<br/>/ 可视化精准微调"]
    D --> C
    C -- "0 Fatal" --> E["SSE 流式代码生成<br/>Verilog-2001 / SV"]
    E --> F["自检 Testbench<br/>编译仿真与 X/Z 波形"]
```

---

<a id="capabilities"></a>

## 核心能力

<table>
  <tr>
    <td width="50%" valign="top">
      <h4>01 &nbsp; 四维结构化 Hardware IR 工作台</h4>
      <p>将自然语言需求解构为 <strong>Interface · Timing &amp; FSM · Control &amp; Data Flow · Constraints</strong> 四维 Pydantic v2 强类型契约。支持右侧实时双向编辑、定位高亮，以及一键导出 <strong>2× 高清规格长图（PNG）</strong> 与结构化 <strong><code>.ir.json</code></strong>。</p>
    </td>
    <td width="50%" valign="top">
      <h4>02 &nbsp; 零 Token 本地静态检查与自愈门控</h4>
      <p>内置纯 Python 规则引擎 <code>StaticChecker</code>，在生成第一行 RTL 前拦截 10+ 类硬件缺陷（含单字符信号变量闭环、BFS 孤立环不可达检测、CDC 与握手完整性、符号与位宽冲突）。支持 AI 一键修复、快照撤销与逐条/全量复制缺陷报告。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h4>03 &nbsp; 双标准 RTL 生成与自检仿真闭环</h4>
      <p>支持 SSE 流式输出 <strong>Verilog-2001</strong> 与 <strong>SystemVerilog</strong>，并按所选标准严格隔离编译参数（<code>-g2005</code> / <code>-g2012</code>、<code>vlog</code> / <code>vlog -sv</code>）。配套自检 Testbench 驱动 <strong>Icarus Verilog / Questa</strong> 仿真，VCD 波形原生保留并醒目标注 <code>X</code> 不定态与 <code>Z</code> 高阻态。</p>
    </td>
    <td width="50%" valign="top">
      <h4>04 &nbsp; 工程级项目树与单终端一键启停</h4>
      <p>内置本地项目目录管理（规范化归档 <code>src / ir / tb</code>）、历史版本与回收站恢复、内置 AI 硬件助手及文档门户。Windows 提供单终端动画启动器 <code>打开.bat</code>，支持首次缺失依赖一键安装与关闭窗口自动回收全部子进程。</p>
    </td>
  </tr>
</table>

---

<a id="hardware-ir"></a>

## 四维 Hardware IR 与静态门控

### 四维 IR 契约

| 维度 | 核心建模要素 | 工程示例 |
| :--- | :--- | :--- |
| **① Interface** | 信号名、位宽、方向、`signed`、`registered`、CDC 域与同步机制 | `tx_data: input, [7:0], unsigned, cdc=false` |
| **② Timing & FSM** | 时钟与边沿、初始状态、流水线级数、状态输出与显式/默认转移 | `IDLE → START (tx_valid && tx_ready)` |
| **③ Control & Data Flow** | 端口触发源、内部寄存器更新表达式（规范 RHS 硬件表达式） | `acc <= acc + din @ posedge clk` |
| **④ Constraints** | 复位行为与初值、溢出策略、时钟频率、算术类型与异常备选逻辑 | `reset: async_active_low, overflow: saturate` |

### Pre-RTL 静态门控矩阵

| 门控级别 | 拦截缺陷类别 | 引擎行为 |
| :--- | :--- | :--- |
| **Fatal（强阻断）** | 输出端口悬空、变量闭环破裂（含单字母信号）、FSM 缺状态定义、复位遗漏、核心数据流缺失 | 锁定「生成 RTL」入口，定位关联字段并提供修复建议 |
| **Warning（工程提示）** | BFS 状态不可达（含 `S1 ↔ S2` 孤立环）、跨时钟域缺同步策略、Valid/Ready 单边握手、位宽截断风险、符号/复位未指定 | 支持交互式澄清、AI 自动修复或由工程师显式确认忽略 |

---

<a id="architecture"></a>

## 系统架构

<div align="center">
  <img src="frontend/public/%E6%9E%B6%E6%9E%84%E5%9B%BE.png" alt="NexusRTL Architecture" width="100%" />
</div>

<br />

### 技术栈

| 层级 | 核心技术 |
| :--- | :--- |
| **Frontend** | React 19 · Vite 8 · Tailwind CSS · Lucide Icons · Canvas 2D 规格长图导出 |
| **Backend** | FastAPI · Pydantic v2 · Uvicorn · 多协议 BYOK LLM 适配层（Chat Completions / Messages / Responses） |
| **Verification** | `StaticChecker` 本地规则引擎 · Icarus Verilog (`iverilog` / `vvp`) · Questa/ModelSim · VCD `X`/`Z` 波形渲染 |
| **Packaging** | 单终端统一启动器 (`打开.bat` + `scripts/launch.py`) · Multi-stage Docker · Render Blueprint |

### 工程范式对比

| 能力维度 | **NexusRTL** | 直接 Prompt 生成 | 传统 HLS 工具 |
| :--- | :---: | :---: | :---: |
| 四维结构化 Hardware IR | ✓ | — | ◐ (C/C++ IR) |
| Pre-RTL 零 Token 静态门控 | ✓ | — | ◐ (综合阶段) |
| 双向可视编辑与字段级微调 | ✓ | — | — |
| 缺陷追问澄清、AI 自愈与撤销 | ✓ | — | — |
| 双标准隔离仿真与 `X`/`Z` 波形 | ✓ | — | ◐ (需外部集成) |
| 规格长图（PNG）与 `.ir.json` 归档 | ✓ | — | ◐ (文本报告) |
| 纯 BYOK 隐私与本地自托管 | ✓ | ✓ | — (商业授权) |

---

<a id="quick-start"></a>

## 快速开始

### 方式一：Windows 单终端一键启动（推荐个人使用）

前置条件：**Python 3.10+** 与 **Node.js 18+ LTS**（可选安装 Icarus Verilog 用于本地仿真）。

```bash
git clone https://github.com/zowie10/NexusRTL.git
```

进入项目目录后直接双击 **`打开.bat`**：
- 首次运行若检测到缺少 Python / Node 依赖，按回车即可自动完成安装；
- 单一终端窗口统一托管前后端与合并日志，就绪后自动打开 **`http://localhost:5173`**；
- 按 `Ctrl+C` 或直接关闭窗口即可干净回收全部子进程。

### 方式二：Docker Compose 一键部署（跨平台 / 开箱含仿真器）

内置完整前后端与 `iverilog` 仿真环境，零本机环境依赖：

```bash
git clone https://github.com/zowie10/NexusRTL.git
cd NexusRTL
docker compose up -d --build
```

启动后访问 **`http://localhost:8080`**，点击右上角 **「配置 API」** 填入任意兼容模型 Key（或选择 **「演示模式」** 即刻体验）。

<details>
<summary><strong>方式三：手动前后端分离开发 &amp; 测试命令</strong></summary>

<br />

```bash
# 1. 启动后端 (:8080)
cd backend
pip install -r requirements.txt
python main.py

# 2. 启动前端 (:5173)
cd frontend
npm ci
npm run dev

# 3. 运行测试套件（后端 66 项 / 前端 68 项）
python -m unittest discover -s backend/tests -p "test_*.py" -v
npm --prefix frontend test
```

</details>

<details>
<summary><strong>云端一键部署（Render Blueprint）</strong></summary>

<br />

仓库已内置生产级 [`Dockerfile`](Dockerfile) 与 [`render.yaml`](render.yaml)（预装 `iverilog` 并自动适配动态 `PORT`）：
1. 登录 [Render Dashboard](https://dashboard.render.com/)，点击 **New + → Blueprint**。
2. 关联你的 `NexusRTL` 仓库，保持 `Blueprint Path` 为 `render.yaml`。
3. 点击 **Apply** 完成构建与公网 HTTPS 发布。

</details>

---

<a id="security"></a>

## 安全与隐私

- **BYOK 零服务端留存**：API Key 仅保存在本地浏览器 `localStorage` 中，后端无数据库，不落盘任何用户密钥或设计对话。
- **本机文件系统隔离**：`/api/storage/*` 默认仅允许回环地址（`127.0.0.1` / `localhost`）调用，公网部署自动 `403` 拦截。
- **仿真沙箱安全过滤**：编译前静态拦截 `$system`、`$fopen`、`$fwrite`、`$sdf_annotate`、`$readmem*`/`$writemem*`、`DPI-C` 等宿主机交互指令，全流程在隔离临时目录执行并具备超时熔断。

---

<a id="contributing"></a>

## 参与贡献

欢迎提交 Issue 反馈问题，或通过 Pull Request 补充静态检查规则、仿真器适配与前端体验优化。

<details>
<summary><strong>扩展指南：新增一条 StaticChecker 静态检查规则</strong></summary>

<br />

在 [`backend/static_checker.py`](backend/static_checker.py) 的 `StaticChecker.run()` 中注册并实现方法：

```python
def check_custom_rule(self):
    """[Warning] 示例：检查自定义硬件设计约束"""
    for sig in self.ir.interface_def:
        if should_warn(sig):
            self.ctx.warn(
                "信号存在潜在时序约束问题",
                "详细缺陷说明与排查依据...",
                related_field=f"interface_def[{sig.name}]",
                suggestions=["推荐修复方案 A", "推荐修复方案 B"],
            )
```

</details>

```bash
git checkout -b feat/your-improvement
git commit -m "feat: describe your improvement"
git push origin feat/your-improvement
```

---

<a id="license"></a>

## License

Released under the **MIT License** · Copyright © 2025–2026 **NexusRTL** · [@zowie10](https://github.com/zowie10)

<div align="center">
  <br />
  <img src="frontend/public/LOGO4.png" alt="NexusRTL" width="128" />
  <br /><br />
  <sub>更多产品动态与技术分享，欢迎关注微信公众号：<strong>NexusRTL</strong></sub>
</div>
