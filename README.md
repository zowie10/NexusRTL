<div align="center">

<br />

<img src="frontend/src/assets/LOGO3.png" alt="NexusRTL" width="320" />

<br /><br />

<p>
  <strong>English</strong> &nbsp;|&nbsp; <a href="README_zh.md">简体中文</a>
</p>

<br />

<h2>See the silicon before a single line of RTL is written.</h2>

<p>
  <sub>A structured <code>Hardware IR</code> compiler &amp; verification studio for LLM-assisted digital IC design.</sub>
</p>

<br />

<p>
  <a href="https://github.com/zowie10/NexusRTL/stargazers"><img src="https://img.shields.io/github/stars/zowie10/NexusRTL?style=flat-square&logo=github&labelColor=1d1d1f&color=0071e3" alt="GitHub Stars" /></a>
  <a href="#license"><img src="https://img.shields.io/badge/License-MIT-0071e3?style=flat-square&labelColor=1d1d1f" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/Python-3.10+-1d1d1f?style=flat-square&logo=python&logoColor=white&labelColor=3a3a3c" alt="Python 3.10+" />
  <img src="https://img.shields.io/badge/React-19-1d1d1f?style=flat-square&logo=react&logoColor=61dafb&labelColor=3a3a3c" alt="React 19" />
  <img src="https://img.shields.io/badge/HDL-Verilog--2001%20%7C%20SV--2012-1d1d1f?style=flat-square&labelColor=3a3a3c" alt="Verilog & SystemVerilog" />
  <img src="https://img.shields.io/badge/Tests-134%20Passing-188038?style=flat-square&labelColor=1d1d1f" alt="Tests" />
</p>

<p>
  <a href="#why-nexusrtl">Overview</a> &nbsp;·&nbsp;
  <a href="#quickstart">Quickstart</a> &nbsp;·&nbsp;
  <a href="#hardware-ir">Hardware IR</a> &nbsp;·&nbsp;
  <a href="#static-verification">Static Gate</a> &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a> &nbsp;·&nbsp;
  <a href="#security-model">Security</a> &nbsp;·&nbsp;
  <a href="#development">Development</a>
</p>

<br />

<img src="docs/assets/workspace-preview.png" alt="NexusRTL Studio Workspace" width="100%" />

</div>

<br />

## Why NexusRTL

Direct natural-language-to-RTL generation often produces code that compiles syntactically while hiding structural hardware defects: missing reset behavior, unreachable FSM cycles, implicit latches, undeclared internal registers, or silent arithmetic truncation.

NexusRTL applies compiler-style intermediate representation to LLM-assisted hardware design. Instead of emitting HDL directly from a prompt, the system compiles specifications into a typed, editable **Four-Dimensional Hardware IR**, runs deterministic local verification before synthesis, and gates RTL generation until all fatal defects are resolved.

<br />

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/pipeline-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/pipeline-light.svg" />
    <img src="docs/assets/pipeline-light.svg" alt="NexusRTL Compilation and Verification Pipeline" width="100%" />
  </picture>
</div>

<br />

### Key Capabilities

- **Four-Dimensional Hardware IR (`Pydantic v2`)** — Separates every module into `interface_def`, `timing_fsm`, `control_data_flow`, and `constraints` with explicit provenance (`source_type`), bidirectional visual editing, `.ir.json` export, and 2× high-DPI specification PNG export.
- **Zero-Token Deterministic Static Gate (`StaticChecker`)** — Validates IR locally prior to RTL generation, covering single-character signal closure, BFS FSM reachability (including isolated cycles), CDC synchronization, valid/ready handshake symmetry, signedness, and bit-width overflow risks.
- **Interactive Clarification & Self-Healing** — Supports targeted AI repair with field-level diff highlights, snapshot undo, and one-click defect copy (individual or aggregated).
- **Dual-Standard RTL & Sandboxed Simulation** — Streams synthesizable **Verilog-2001** or **SystemVerilog**, enforces language-specific compiler flags (`iverilog -g2005` / `-g2012`, `vlog` / `vlog -sv`), generates self-checking testbenches, and renders VCD waveforms with explicit `X` (unknown) and `Z` (high-impedance) annotations.
- **BYOK & Local-First Workflow** — Compatible with OpenAI Chat Completions, Anthropic Messages, and Responses protocols. Includes a built-in project workspace (`src / ir / tb` archiving), documentation portal, and single-terminal Windows launcher.

---

## Quickstart

> [!NOTE]
> NexusRTL uses a **BYOK (Bring Your Own Key)** model. No backend API key configuration is required—enter your provider key in the top-right **API Settings** drawer, or launch **Demo Mode** directly.

### Windows (Single-Terminal Launcher)

Requires **Python 3.10+** and **Node.js 18+ LTS** (optional: **Icarus Verilog** for local simulation).

```bash
git clone https://github.com/zowie10/NexusRTL.git
```

Double-click **`打开.bat`** in the repository root:
- Detects missing Python / Node dependencies on first run and offers one-key auto-install.
- Manages both FastAPI (`:8080`) and Vite (`:5173`) inside a single terminal with merged logs and automatic browser launch.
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

## Hardware IR

Every design passes through a strongly typed schema defined in [`backend/models.py`](backend/models.py).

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

[`backend/static_checker.py`](backend/static_checker.py) executes locally with zero LLM calls before any RTL synthesis request is accepted by `/api/generate-rtl`.

| Severity | Checks Enforced | Gate Behavior |
| :--- | :--- | :--- |
| **Fatal** | Dangling output ports, variable closure violations (including single-letter signals), missing FSM states for transitions, empty data flow, missing module/interface definitions | Blocks RTL generation (`HTTP 422`) until resolved |
| **Warning** | BFS unreachable FSM states & isolated cycles (`S1 ↔ S2`), unspecified reset or bit width, missing CDC sync mechanism, incomplete `valid/ready` handshakes, operand signedness ambiguity, arithmetic width truncation, overflow/notes conflicts | Surfaces structured clarification prompts and one-click AI repair |

### Comparison

| Capability | NexusRTL | Direct Prompting | Traditional HLS |
| :--- | :---: | :---: | :---: |
| Structured Hardware IR | ✓ | — | ◐ (C/C++) |
| Pre-RTL zero-token static gate | ✓ | — | ◐ (synthesis) |
| Visual field-level IR editing | ✓ | — | — |
| Interactive defect repair & undo | ✓ | — | — |
| Standard-isolated simulation (`-g2005` / `-g2012`) & `X`/`Z` wave | ✓ | — | ◐ (external) |
| Spec deliverables (`.ir.json` & 2× PNG) | ✓ | — | ◐ (reports) |
| BYOK privacy & self-hosting | ✓ | ✓ | — (licensed) |

---

## Architecture

<div align="center">
  <img src="frontend/public/%E6%9E%B6%E6%9E%84%E5%9B%BE.png" alt="NexusRTL System Architecture" width="100%" />
</div>

<br />

```text
NexusRTL/
├── backend/
│   ├── main.py              # FastAPI server, two-phase NL→IR pipeline, SSE RTL streaming, VCD X/Z renderer
│   ├── models.py            # Pydantic v2 four-dimensional HardwareIR models & aligned JSON schema
│   ├── static_checker.py    # Zero-token static rule engine (variable closure, BFS FSM, CDC, width, reset)
│   ├── simulation.py        # Sandboxed Icarus Verilog / Questa runner with standard isolation
│   ├── prompts.py           # Phase 1/2 IR extraction, auto-fix, RTL & testbench system prompts
│   ├── llm_client.py        # Multi-protocol BYOK LLM adapter (Chat Completions / Messages / Responses)
│   ├── storage.py           # Loopback-guarded local project archiving (src / ir / tb)
│   └── tests/               # 66 backend unit tests
├── frontend/
│   ├── src/                 # React 19 + Vite 8 studio UI, bidirectional IR editor, docs portal, PNG exporter
│   └── tests/               # 68 frontend unit tests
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

### Running Tests

```bash
# Backend test suite (66 tests)
PYTHONPATH=backend:backend/tests python -m unittest discover -s backend/tests -p "test_*.py" -v

# Frontend test suite (68 tests) & production build
npm --prefix frontend test
npm --prefix frontend run build
```

> [!TIP]
> On Windows PowerShell, set `$env:PYTHONPATH = "backend;backend\tests"` before invoking `python -m unittest`.

### Extending Static Rules

Register a new method in `StaticChecker.run()` inside [`backend/static_checker.py`](backend/static_checker.py):

```python
def check_custom_constraint(self):
    """[Warning] Example custom pre-RTL hardware rule."""
    for sig in self.ir.interface_def:
        if should_flag(sig):
            self.ctx.warn(
                f"Constraint check: '{sig.name}'",
                "Detailed engineering rationale for the flagged signal.",
                related_field=f"interface_def[{sig.name}]",
                suggestions=["Recommended fix A", "Recommended fix B"],
            )
```

---

## License

Released under the **MIT License**. Copyright © 2025–2026 **NexusRTL** ([@zowie10](https://github.com/zowie10)).

<div align="center">
  <br />
  <img src="frontend/public/LOGO4.png" alt="NexusRTL" width="112" />
  <br /><br />
  <p><strong>Leave ambiguity to imagination. Deliver determinism to silicon.</strong></p>
  <sub>WeChat Official Account: <strong>NexusRTL</strong></sub>
</div>
