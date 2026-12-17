<div align="center">

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-light.png" />
  <img src="docs/assets/logo-light.png" alt="NexusRTL Studio" width="320" />
</picture>

<br /><br />

<p>
  <strong>English</strong> &nbsp;|&nbsp; <a href="README_zh.md">简体中文</a>
</p>

<br />

<h2>See the silicon before a single line of RTL is written.</h2>

<p>
  <sub>A structured <strong>4D Hardware IR</strong> compiler, deterministic static gate &amp; simulation studio for LLM-assisted digital IC design.</sub>
</p>

<br />

<p>
  <a href="https://github.com/zowie10/NexusRTL/stargazers"><img src="https://img.shields.io/github/stars/zowie10/NexusRTL?style=flat-square&logo=github&labelColor=1d1d1f&color=0071e3" alt="GitHub Stars" /></a>
  <img src="https://img.shields.io/badge/Release-v2.6.0-b59154?style=flat-square&labelColor=1d1d1f" alt="Release v2.6.0" />
  <a href="#license"><img src="https://img.shields.io/badge/License-MIT-0071e3?style=flat-square&labelColor=1d1d1f" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Python-3.10+-1d1d1f?style=flat-square&logo=python&logoColor=white&labelColor=3a3a3c" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/React-19-1d1d1f?style=flat-square&logo=react&logoColor=61dafb&labelColor=3a3a3c" alt="React 19" />
  <img src="https://img.shields.io/badge/HDL-Verilog--2001%20%7C%20SV--2017-1d1d1f?style=flat-square&labelColor=3a3a3c" alt="Verilog & SystemVerilog" />
  <img src="https://img.shields.io/badge/Tests-145%20Passing-188038?style=flat-square&labelColor=1d1d1f" alt="145 Tests Passing" />
</p>

<p>
  <a href="#why-nexusrtl">Overview</a> &nbsp;·&nbsp;
  <a href="#studio-gallery">Gallery</a> &nbsp;·&nbsp;
  <a href="#hardware-ir">Hardware IR</a> &nbsp;·&nbsp;
  <a href="#static-verification">Static Gate</a> &nbsp;·&nbsp;
  <a href="#quickstart">Quickstart</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#security-model">Security</a> &nbsp;·&nbsp;
  <a href="#acknowledgements">Credits</a>
</p>

<br />

<img src="docs/assets/workspace-ir-live.png" alt="NexusRTL Studio — Live 4D Hardware IR & Diagnostic Matrix" width="100%" />

<p>
  <sub>Inline high-density static diagnostic matrix paired with live 4D Hardware IR inspection, surgical undo/redo, and RTL synthesis.</sub>
</p>

</div>

<br />

---

## Why NexusRTL

Direct natural-language-to-RTL generation often produces code that compiles syntactically while hiding structural hardware defects: missing reset behavior, unreachable FSM cycles, implicit latches, undeclared internal registers, or silent arithmetic truncation.

**NexusRTL brings compiler-grade Intermediate Representation (IR) to AI-assisted chip design.** Instead of emitting raw HDL from a prompt, NexusRTL compiles natural-language specifications into a typed, editable **Four-Dimensional Hardware IR**, enforces deterministic zero-token local verification before synthesis, and gates RTL emission until every fatal structural defect is resolved.

<br />

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/pipeline-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/pipeline-light.svg" />
    <img src="docs/assets/pipeline-light.svg" alt="NexusRTL Compilation and Verification Pipeline" width="100%" />
  </picture>
</div>

<br />

---

## Studio Gallery

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/hero-landing.png" alt="NexusRTL Studio Landing" width="100%" />
      <br />
      <strong>NexusRTL Studio Portal</strong><br />
      <sub>Interactive 3nm silicon wafer lithography canvas, one-click clone bar, and release notes.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/workspace-home.png" alt="NexusRTL Workspace Home" width="100%" />
      <br />
      <strong>Clean Engineering Workspace</strong><br />
      <sub>Project explorer, multi-LLM switcher, 3 crafted surfaces (Pure Solid / Precision Silicon / Liquid Glass).</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/workspace-ir-live.png" alt="4D Hardware IR & Static Check Gate" width="100%" />
      <br />
      <strong>4D Hardware IR &amp; Pre-RTL Gate</strong><br />
      <sub>Live bidirectional IR inspector, inline 2-row check matrix, and field-level surgical undo/redo.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/ai-assistant-panel.png" alt="Dedicated AI Hardware Assistant" width="100%" />
      <br />
      <strong>Context-Aware Hardware Assistant</strong><br />
      <sub>Side-pane expert Q&amp;A with one-click defect quoting, architectural trade-offs, and specification advice.</sub>
    </td>
  </tr>
</table>

<br />

### Key Capabilities

- **Four-Dimensional Hardware IR (`Pydantic v2`)** — Compiles every design into `interface_def`, `timing_fsm`, `control_data_flow`, and `constraints` with explicit provenance (`source_type`), bidirectional visual editing, `.ir.json` export, and unclipped 2× high-DPI specification PNG export.
- **Zero-Token Deterministic Static Gate (`StaticChecker`)** — Validates IR locally prior to RTL generation, covering word-boundary single-character signal closure, BFS FSM reachability (including isolated cycles), CDC synchronization, `valid/ready` handshake symmetry, signedness, and bit-width overflow risks.
- **Surgical Per-Item Undo, Linked Rollback & Redo** — Every AI or manual repair records a field-level revision snapshot; rolling back an earlier fix automatically detects coupled downstream modifications and supports lossless one-click Redo.
- **Dual-Standard RTL & Zoomable VCD Logic Analyzer** — Streams synthesizable **Verilog-2001** or **SystemVerilog-2017**, enforces standard-isolated simulation (`iverilog -g2005` / `-g2012`, `vlog` / `vlog -sv`), generates self-checking testbenches, and renders full-cycle VCD waveforms with explicit `X` / `Z` states and `Hex / Dec / Bin` bus radix.
- **Three Crafted Workspace Surfaces & Local-First BYOK** — Switch seamlessly between **Pure Solid Engineering** (default, zero blur latency), **Precision Silicon** (machined ceramic & wafer dot-grid), and **Liquid Glass** in Light or Dark mode. API keys stay strictly in browser `localStorage`.

---

## Hardware IR

Every design passes through a strongly typed schema defined in [`backend/models.py`](backend/models.py):

| Dimension | Schema Key | Purpose |
| :--- | :--- | :--- |
| **Interface** | `interface_def` | Port names, bit widths (`0` = unspecified), directions, `signed`, `registered`, CDC flags & sync mechanisms |
| **Timing & FSM** | `timing_fsm` | Clock & edge, reset signal, initial state, pipeline stages, state outputs, explicit and default transitions |
| **Control & Data Flow** | `control_data_flow` | Output port `trigger_sources` and internal register `data_path_logic` using normalized RHS hardware expressions |
| **Constraints** | `constraints` | `reset_behavior`, `reset_value`, `overflow_handling`, `clock_frequency_mhz`, `arithmetic_type`, exception policies |

<details>
<summary>Inspect a minimal Hardware IR example</summary>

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
      { "name": "acc", "expression": "(acc + din > 16'hFFFF) ? 16'hFFFF : (acc + din)", "description": "16-bit saturating accumulator" }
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

---

## Static Verification

[`backend/static_checker.py`](backend/static_checker.py) executes locally with zero LLM calls before any RTL synthesis request is accepted by `/api/generate-rtl`:

| Severity | Checks Enforced | Gate Behavior |
| :--- | :--- | :--- |
| **Fatal** | Dangling output ports, variable closure violations (including single-letter signals `a`, `x`, `q`), missing FSM states for transitions, empty data flow, missing module/interface definitions | Blocks RTL generation (`HTTP 422`) until resolved |
| **Warning** | BFS unreachable FSM states & isolated cycles (`S1 ↔ S2`), unspecified reset or bit width, missing CDC sync mechanism, incomplete `valid/ready` handshakes, operand signedness ambiguity, arithmetic width truncation, overflow/notes conflicts | Surfaces compact diagnostic matrix with preset pills, multi-select defaults, custom instructions, and surgical undo/redo |

### Paradigm Comparison

| Capability | **NexusRTL** | Direct Prompting | Traditional HLS |
| :--- | :---: | :---: | :---: |
| Structured 4D Hardware IR | ✓ | — | ◐ (C/C++) |
| Pre-RTL zero-token static gate | ✓ | — | ◐ (synthesis) |
| Visual field-level IR editing | ✓ | — | — |
| Per-item surgical undo, linked rollback & redo | ✓ | — | — |
| Standard-isolated simulation (`-g2005` / `-g2012`) & `X`/`Z` wave | ✓ | — | ◐ (external) |
| Spec deliverables (`.ir.json` & 2× PNG) | ✓ | — | ◐ (reports) |
| BYOK privacy & local-first self-hosting | ✓ | ✓ | — (licensed) |

---

## Quickstart

> [!NOTE]
> NexusRTL uses a **BYOK (Bring Your Own Key)** model. No backend API key configuration is required—click **Config API** in the top-right navigation bar to enter your provider key, or launch **Demo Mode** directly.

### Windows (Single-Terminal Launcher)

Requires **Python 3.10+** and **Node.js 18+ LTS** (optional: **Icarus Verilog** for local simulation).

```bash
git clone https://github.com/zowie10/NexusRTL.git
```

Double-click **`打开.bat`** in the repository root:
- Detects missing Python / Node dependencies on first run and offers one-key auto-install.
- Manages both FastAPI (`:8080`) and Vite (`:5173`) inside a single terminal with unified logs and automatic browser launch.
- Cleanly terminates all child processes on `Ctrl+C` or window close via Windows Job Objects.

### Docker Compose (Cross-Platform, Simulator Included)

Pre-bundled with Python 3.12, compiled frontend assets, and `iverilog` / `vvp`:

```bash
git clone https://github.com/zowie10/NexusRTL.git
cd NexusRTL
docker compose up -d --build
```

Open **`http://localhost:8080`**.

<details>
<summary>Run from source (macOS / Linux / manual development)</summary>

```bash
# Backend (http://127.0.0.1:8080)
cd backend
pip install -r requirements.txt
python main.py

# Frontend (http://localhost:5173)
cd frontend
npm ci
npm run dev
```

</details>

<details>
<summary>Deploy to Render (Blueprint)</summary>

This repository ships with [`Dockerfile`](Dockerfile) and [`render.yaml`](render.yaml) configured for dynamic `PORT` binding and pre-installed `iverilog`.

1. Open [Render Dashboard](https://dashboard.render.com/) and select **New + → Blueprint**.
2. Connect your `NexusRTL` repository using the default `render.yaml` path.
3. Click **Apply** to build and deploy.

</details>

---

## Architecture

<div align="center">
  <img src="docs/assets/architecture.png" alt="NexusRTL System Architecture" width="100%" />
</div>

<br />

```text
NexusRTL/
├── backend/
│   ├── main.py              # FastAPI server, two-phase NL→IR pipeline, SSE RTL streaming, full VCD parser
│   ├── models.py            # Pydantic v2 four-dimensional HardwareIR models & aligned JSON schema
│   ├── static_checker.py    # Zero-token static rule engine (variable closure, BFS FSM, CDC, width, reset)
│   ├── simulation.py        # Sandboxed Icarus Verilog / Questa runner with standard isolation
│   ├── prompts.py           # Phase 1/2 IR extraction, auto-fix, RTL & testbench system prompts
│   ├── llm_client.py        # Multi-protocol BYOK LLM adapter (Chat Completions / Messages / Responses)
│   ├── storage.py           # Loopback-guarded local project archiving (src / ir / tb)
│   └── tests/               # 66 backend unit tests
├── frontend/
│   ├── src/                 # React 19 + Vite 8 studio UI, 4D IR editor, DiagnosticMatrix, Logic Analyzer
│   └── tests/               # 79 frontend unit tests
├── docs/assets/             # Studio previews, architecture diagram, and adaptive light/dark SVGs
├── scripts/
│   └── launch.py            # Single-terminal unified launcher with dependency auto-install
├── 打开.bat                  # Windows entry launcher
├── Dockerfile               # Multi-stage production image (Node 22 + Python 3.12 + iverilog)
└── docker-compose.yml       # Single-command container deployment
```

---

## Security Model

- **Zero Server-Side Key Persistence** — User API keys reside exclusively in browser `localStorage` and are forwarded per request; the backend maintains no user database or prompt log storage.
- **Loopback-Only Storage Boundary** — Local filesystem endpoints (`/api/storage/*`) enforce strict loopback verification (`127.0.0.1` / `localhost`) and reject external origins with `HTTP 403`.
- **Sandboxed Simulation Guardrails** — RTL and testbench inputs are statically screened prior to compilation to block host-interacting system tasks (`$system`, `$fopen`, `$fwrite`, `$sdf_annotate`, `$readmem*`, `$writemem*`, `DPI-C`), and every run executes in an isolated temporary directory with strict timeouts.

---

## Development

```bash
# Backend test suite (66 tests)
PYTHONPATH=backend:backend/tests python -m unittest discover -s backend/tests -p "test_*.py" -v

# Frontend test suite (79 tests) & production build
npm --prefix frontend test
npm --prefix frontend run build
```

> [!TIP]
> On Windows PowerShell, set `$env:PYTHONPATH = "backend;backend\tests"` before invoking `python -m unittest`.

---

## Acknowledgements

NexusRTL stands on the shoulders of outstanding open-source tools and UI craft communities. We gratefully acknowledge and credit:

- **[LeiBox](https://leibox.pantoria.cn)** — Optional Liquid Glass UI components, Hold-to-Burn launch transition (original design reference: `@kshvbgde`), Blue Fluted Glass refraction background (original design reference: `sasha birukoff`), Doodle Crew Footer, and Theme Turn sweep motion primitives.
- **[Inspira UI](https://inspira-ui.com)** — Interaction inspiration for the Sticky Scroll Card Stack (`CardStack`) and 3D Perspective Flip Card (`FlipCard`) showcase components.
- **Open-Source Ecosystem** — [React](https://react.dev/), [Vite](https://vite.dev/), [Tailwind CSS](https://tailwindcss.com/), [Lucide Icons](https://lucide.dev/), [FastAPI](https://fastapi.tiangolo.com/), [Pydantic v2](https://docs.pydantic.dev/), and [Icarus Verilog](https://steveicarus.github.io/iverilog/).

> If any third-party visual or motion reference requires additional license notice or removal, please open an issue and we will address it promptly.

---

## License

Released under the **MIT License**. Copyright © 2025–2026 **NexusRTL** ([@zowie10](https://github.com/zowie10)).

<div align="center">
  <br />
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/logo-light.png" />
    <img src="docs/assets/logo-light.png" alt="NexusRTL" width="128" />
  </picture>
  <br /><br />
  <p><strong>Leave ambiguity to imagination. Deliver determinism to silicon.</strong></p>
  <sub>WeChat Official Account: <strong>NexusRTL</strong></sub>
</div>
