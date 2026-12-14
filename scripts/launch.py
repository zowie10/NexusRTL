"""NexusRTL Copilot — Single-Terminal Unified Launcher with Silicon Boot Animation."""

from __future__ import annotations

import argparse
import ctypes
import ctypes.wintypes as wintypes
import importlib
import os
import queue
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from collections import deque
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
BACKEND_PORT = int(os.getenv("PORT", "8080"))
FRONTEND_PORT = 5173
BACKEND_URL = f"http://127.0.0.1:{BACKEND_PORT}"
FRONTEND_URL = f"http://localhost:{FRONTEND_PORT}"
FRONTEND_PROBE_URL = f"http://127.0.0.1:{FRONTEND_PORT}"


# ── ANSI & Windows Console Setup ─────────────────────────────────────────────

def _enable_vt_mode() -> bool:
    if os.name != "nt":
        return sys.stdout.isatty()
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    if not sys.stdout.isatty():
        return False
    try:
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.GetStdHandle(-11)  # STD_OUTPUT_HANDLE
        mode = wintypes.DWORD()
        if kernel32.GetConsoleMode(handle, ctypes.byref(mode)):
            # ENABLE_VIRTUAL_TERMINAL_PROCESSING = 0x0004
            kernel32.SetConsoleMode(handle, mode.value | 0x0004)
            return True
    except Exception:
        return False
    return False


USE_ANSI = _enable_vt_mode()


def c(code: str, text: str) -> str:
    return f"\033[{code}m{text}\033[0m" if USE_ANSI else text


def rgb(r: int, g: int, b: int, text: str, bold: bool = False) -> str:
    if not USE_ANSI:
        return text
    prefix = "1;" if bold else ""
    return f"\033[{prefix}38;2;{r};{g};{b}m{text}\033[0m"


DIM = lambda s: rgb(110, 128, 152, s)
MUTED = lambda s: rgb(148, 163, 184, s)
CYAN = lambda s: rgb(56, 189, 248, s)
CYAN_BOLD = lambda s: rgb(34, 211, 238, s, bold=True)
GOLD = lambda s: rgb(251, 191, 36, s, bold=True)
GREEN = lambda s: rgb(52, 211, 153, s, bold=True)
VIOLET = lambda s: rgb(167, 139, 250, s, bold=True)
RED = lambda s: rgb(248, 113, 113, s, bold=True)
WHITE = lambda s: rgb(241, 245, 249, s, bold=True)


# ── Windows Job Object (guarantees child tree cleanup on window close) ───────

class _IO_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("ReadOperationCount", ctypes.c_uint64),
        ("WriteOperationCount", ctypes.c_uint64),
        ("OtherOperationCount", ctypes.c_uint64),
        ("ReadTransferCount", ctypes.c_uint64),
        ("WriteTransferCount", ctypes.c_uint64),
        ("OtherTransferCount", ctypes.c_uint64),
    ]


class _JOBOBJECT_BASIC_LIMIT_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("PerProcessUserTimeLimit", ctypes.c_int64),
        ("PerJobUserTimeLimit", ctypes.c_int64),
        ("LimitFlags", wintypes.DWORD),
        ("MinimumWorkingSetSize", ctypes.c_size_t),
        ("MaximumWorkingSetSize", ctypes.c_size_t),
        ("ActiveProcessLimit", wintypes.DWORD),
        ("Affinity", ctypes.c_size_t),
        ("PriorityClass", wintypes.DWORD),
        ("SchedulingClass", wintypes.DWORD),
    ]


class _JOBOBJECT_EXTENDED_LIMIT_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("BasicLimitInformation", _JOBOBJECT_BASIC_LIMIT_INFORMATION),
        ("IoInfo", _IO_COUNTERS),
        ("ProcessMemoryLimit", ctypes.c_size_t),
        ("JobMemoryLimit", ctypes.c_size_t),
        ("PeakProcessMemoryUsed", ctypes.c_size_t),
        ("PeakJobMemoryUsed", ctypes.c_size_t),
    ]


def _create_kill_on_close_job():
    if os.name != "nt":
        return None
    try:
        kernel32 = ctypes.windll.kernel32
        kernel32.CreateJobObjectW.restype = wintypes.HANDLE
        job = kernel32.CreateJobObjectW(None, None)
        if not job:
            return None
        info = _JOBOBJECT_EXTENDED_LIMIT_INFORMATION()
        info.BasicLimitInformation.LimitFlags = 0x2000  # JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        ok = kernel32.SetInformationJobObject(
            job,
            9,  # JobObjectExtendedLimitInformation
            ctypes.byref(info),
            ctypes.sizeof(info),
        )
        if not ok:
            kernel32.CloseHandle(job)
            return None
        return job
    except Exception:
        return None


def _assign_to_job(job_handle, proc: subprocess.Popen) -> None:
    if not job_handle or os.name != "nt":
        return
    try:
        kernel32 = ctypes.windll.kernel32
        # PROCESS_SET_QUOTA | PROCESS_TERMINATE = 0x0101
        handle = kernel32.OpenProcess(0x0101, False, proc.pid)
        if handle:
            kernel32.AssignProcessToJobObject(job_handle, handle)
            kernel32.CloseHandle(handle)
    except Exception:
        pass


def _kill_process_tree(proc: subprocess.Popen | None) -> None:
    if proc is None:
        return
    if proc.poll() is not None:
        return
    if os.name == "nt":
        try:
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=5,
            )
            return
        except Exception:
            pass
    try:
        proc.terminate()
        proc.wait(timeout=3)
    except Exception:
        try:
            proc.kill()
        except Exception:
            pass


# ── Silicon Chip ASCII Art & Boot Animation ──────────────────────────────────

CHIP_LINES = [
    "     ╻   ╻   ╻     ",
    "   ┌─┴───┴───┴─┐   ",
    " ╶─┤  ┌─────┐  ├─╴ ",
    " ╶─┤  │ ◈◈◈ │  ├─╴ ",
    " ╶─┤  └─────┘  ├─╴ ",
    "   └─┬───┬───┬─┘   ",
    "     ╹   ╹   ╹     ",
]

WORDMARK_LINES = [
    "███╗   ██╗███████╗██╗  ██╗██╗   ██╗███████╗██████╗ ████████╗██╗     ",
    "████╗  ██║██╔════╝╚██╗██╔╝██║   ██║██╔════╝██╔══██╗╚══██╔══╝██║     ",
    "██╔██╗ ██║█████╗   ╚███╔╝ ██║   ██║███████╗██████╔╝   ██║   ██║     ",
    "██║╚██╗██║██╔══╝   ██╔██╗ ██║   ██║╚════██║██╔══██╗   ██║   ██║     ",
    "██║ ╚████║███████╗██╔╝ ██╗╚██████╔╝███████║██║  ██║   ██║   ███████╗",
    "╚═╝  ╚═══╝╚══════╝╚═╝  ╚═╝ ╚═════╝ ╚══════╝╚═╝  ╚═╝   ╚═╝   ╚══════╝",
    "4D HARDWARE IR  ·  STATIC GATE  ·  SV / VERILOG VERIFICATION STUDIO ",
]


def _render_banner_frame(sweep_pos: float, core_glow: float, final: bool = False) -> list[str]:
    """Render one frame of the silicon chip + NEXUSRTL wordmark."""
    out: list[str] = []
    # Smooth gradient across wordmark columns: cyan (#22d3ee) -> sky (#38bdf8) -> indigo-blue (#818cf8)
    for row_idx, (chip, word) in enumerate(zip(CHIP_LINES, WORDMARK_LINES)):
        chip_buf = []
        for col_idx, ch in enumerate(chip):
            if ch == " ":
                chip_buf.append(ch)
            elif ch == "◈":
                if final:
                    chip_buf.append(GOLD(ch))
                else:
                    r = int(200 + 55 * core_glow)
                    g = int(150 + 65 * core_glow)
                    b = int(30 + 35 * core_glow)
                    chip_buf.append(rgb(r, g, b, ch, bold=True))
            elif ch in "╻╹╶╴":
                dist = abs((col_idx + row_idx * 1.2) - sweep_pos)
                if not final and dist < 3.5:
                    chip_buf.append(rgb(253, 224, 71, ch, bold=True))
                else:
                    chip_buf.append(rgb(100, 116, 139, ch))
            else:
                dist = abs((col_idx + row_idx * 1.2) - sweep_pos)
                if not final and dist < 3.5:
                    chip_buf.append(rgb(224, 242, 254, ch, bold=True))
                else:
                    chip_buf.append(rgb(56, 189, 248, ch))

        word_buf = []
        if row_idx == 6:
            # Subtitle line
            for col_idx, ch in enumerate(word):
                if ch == " ":
                    word_buf.append(ch)
                elif ch == "·":
                    word_buf.append(GOLD(ch))
                else:
                    dist = abs((col_idx + 20) - sweep_pos)
                    if not final and dist < 5.0:
                        word_buf.append(rgb(226, 232, 240, ch))
                    else:
                        word_buf.append(MUTED(ch))
        else:
            total = max(len(word), 1)
            for col_idx, ch in enumerate(word):
                if ch == " ":
                    word_buf.append(ch)
                    continue
                t = col_idx / total
                base_r = int(34 + (129 - 34) * t)
                base_g = int(211 + (140 - 211) * t)
                base_b = int(238 + (248 - 238) * t)
                dist = abs((col_idx + 18 + row_idx * 1.5) - sweep_pos)
                if not final and dist < 4.5:
                    blend = max(0.0, 1.0 - dist / 4.5)
                    rr = int(base_r + (248 - base_r) * blend)
                    gg = int(base_g + (250 - base_g) * blend)
                    bb = int(base_b + (252 - base_b) * blend)
                    word_buf.append(rgb(rr, gg, bb, ch, bold=True))
                else:
                    word_buf.append(rgb(base_r, base_g, base_b, ch, bold=(ch == "█")))

        out.append("  " + "".join(chip_buf) + "  " + "".join(word_buf))
    return out


def play_boot_animation(animate: bool = True) -> None:
    if USE_ANSI and animate:
        # Clear screen cleanly and hide cursor during sweep
        sys.stdout.write("\033[2J\033[H\033[?25l")
        sys.stdout.flush()
        try:
            frames = 22
            for i in range(frames):
                pos = -4.0 + (100.0 * i / (frames - 1))
                glow = 0.5 + 0.5 * abs(((i % 10) - 5) / 5.0)
                lines = _render_banner_frame(pos, glow, final=False)
                sys.stdout.write("\033[H\n" + "\n".join(lines) + "\n")
                sys.stdout.flush()
                time.sleep(0.032)
            lines = _render_banner_frame(999.0, 1.0, final=True)
            sys.stdout.write("\033[H\n" + "\n".join(lines) + "\n\n")
            sys.stdout.flush()
        finally:
            sys.stdout.write("\033[?25h")
            sys.stdout.flush()
    else:
        lines = _render_banner_frame(999.0, 1.0, final=True)
        print()
        print("\n".join(lines))
        print()


# ── Live Spinner & Status Helpers ────────────────────────────────────────────

SPINNER_FRAMES = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏"


def _print_step_done(idx: int, total: int, label: str, detail: str = "") -> None:
    suffix = f"  {DIM(detail)}" if detail else ""
    line = f"  {GREEN('✔')} {DIM(f'[{idx}/{total}]')} {WHITE(label)}{suffix}"
    if USE_ANSI:
        sys.stdout.write(f"\r\033[2K{line}\n")
    else:
        sys.stdout.write(f"{line}\n")
    sys.stdout.flush()


def _print_step_fail(idx: int, total: int, label: str, detail: str = "") -> None:
    suffix = f"  {RED(detail)}" if detail else ""
    line = f"  {RED('✖')} {DIM(f'[{idx}/{total}]')} {WHITE(label)}{suffix}"
    if USE_ANSI:
        sys.stdout.write(f"\r\033[2K{line}\n")
    else:
        sys.stdout.write(f"{line}\n")
    sys.stdout.flush()


def _render_spinner(idx: int, total: int, label: str, tick: int, progress: float = 0.0, detail: str = "") -> None:
    if not USE_ANSI:
        return
    frame = SPINNER_FRAMES[tick % len(SPINNER_FRAMES)]
    bar_width = 16
    filled = int(max(0.0, min(1.0, progress)) * bar_width)
    bar = CYAN("━" * filled) + DIM("─" * (bar_width - filled))
    extra = f"  {MUTED(detail)}" if detail else ""
    sys.stdout.write(f"\r\033[2K  {CYAN_BOLD(frame)} {DIM(f'[{idx}/{total}]')} {WHITE(label)}  {bar}{extra}")
    sys.stdout.flush()


# ── Environment Checks & Port Probes ─────────────────────────────────────────

def _port_in_use(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.3)
        return s.connect_ex(("127.0.0.1", port)) == 0


def _http_ok(url: str, timeout: float = 1.2) -> bool:
    try:
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return 200 <= resp.status < 400
    except Exception:
        return False


def inspect_environment() -> dict:
    """Return structured environment inspection result for check & auto-install."""
    if not (BACKEND_DIR / "main.py").is_file() or not (FRONTEND_DIR / "package.json").is_file():
        return {"fatal": f"项目目录不完整，请将打开.bat保留在 NexusRTL 根目录: {ROOT}"}

    if sys.version_info < (3, 10):
        return {"fatal": f"需要 Python 3.10+，当前版本: {sys.version.split()[0]}"}

    node_bin = shutil.which("node")
    npm_bin = shutil.which("npm.cmd") or shutil.which("npm")
    if not node_bin or not npm_bin:
        return {"fatal": "未检测到 Node.js / npm，请先安装 Node.js LTS 并加入 PATH（https://nodejs.org）。"}

    importlib.invalidate_caches()
    missing_pkgs = []
    pydantic_too_old = False
    for mod in ("fastapi", "uvicorn", "openai", "pydantic", "matplotlib"):
        try:
            m = importlib.import_module(mod)
            if mod == "pydantic" and not hasattr(m, "model_validator"):
                pydantic_too_old = True
        except Exception:
            missing_pkgs.append(mod)

    need_backend = bool(missing_pkgs or pydantic_too_old)
    need_frontend = not (FRONTEND_DIR / "node_modules" / "vite" / "bin" / "vite.js").is_file()

    return {
        "fatal": None,
        "need_backend": need_backend,
        "missing_pkgs": missing_pkgs,
        "pydantic_too_old": pydantic_too_old,
        "need_frontend": need_frontend,
        "npm_bin": npm_bin,
        "summary": f"Python {sys.version.split()[0]} · Node · 依赖完整",
    }


def _format_missing_deps_help(env: dict) -> str:
    lines = []
    if env["need_backend"]:
        reason = "Pydantic 版本过低（需 v2）" if env["pydantic_too_old"] else f"缺少后端依赖 ({', '.join(env['missing_pkgs'])})"
        lines.append(
            f"{reason}。请运行:\n"
            f'    "{sys.executable}" -m pip install -r "{BACKEND_DIR / "requirements.txt"}"'
        )
    if env["need_frontend"]:
        cmd = "ci" if (FRONTEND_DIR / "package-lock.json").is_file() else "install"
        lines.append(
            f"缺少前端依赖 (vite)。请运行:\n"
            f'    npm --prefix "{FRONTEND_DIR}" {cmd}'
        )
    return "\n  ".join(lines)


def _auto_install_dependencies(env: dict) -> bool:
    """Install missing backend/frontend dependencies interactively."""
    if env["need_backend"]:
        print(f"\n  {CYAN_BOLD('▸')} {WHITE('正在安装后端 Python 依赖 (backend/requirements.txt)...')}\n")
        res = subprocess.run(
            [sys.executable, "-m", "pip", "install", "-r", str(BACKEND_DIR / "requirements.txt")],
            cwd=str(ROOT),
        )
        if res.returncode != 0:
            print(f"\n  {RED('[ERROR]')} 后端依赖安装失败（如网络较慢可尝试清华源）：")
            print(f'    "{sys.executable}" -m pip install -i https://pypi.tuna.tsinghua.edu.cn/simple -r "{BACKEND_DIR / "requirements.txt"}"\n')
            return False

    if env["need_frontend"]:
        npm_bin = env["npm_bin"]
        subcmd = "ci" if (FRONTEND_DIR / "package-lock.json").is_file() else "install"
        print(f"\n  {CYAN_BOLD('▸')} {WHITE(f'正在安装前端 Node 依赖 (npm {subcmd})...')}\n")
        res = subprocess.run(
            [npm_bin, "--prefix", str(FRONTEND_DIR), subcmd],
            cwd=str(ROOT),
        )
        if res.returncode != 0:
            print(f"\n  {RED('[ERROR]')} 前端依赖安装失败（如网络较慢可尝试国内镜像）：")
            print(f'    npm --prefix "{FRONTEND_DIR}" --registry=https://registry.npmmirror.com {subcmd}\n')
            return False

    return True


def check_environment() -> tuple[bool, str]:
    env = inspect_environment()
    if env["fatal"]:
        return False, env["fatal"]
    if env["need_backend"] or env["need_frontend"]:
        return False, _format_missing_deps_help(env)
    return True, env["summary"]


# ── Unified Subprocess Log Pump ──────────────────────────────────────────────

def _pump_stream(
    tag: str,
    proc: subprocess.Popen,
    out_queue: queue.Queue,
    recent_lines: deque[str],
    stop_event: threading.Event,
) -> None:
    if proc.stdout is None:
        return
    try:
        for raw_line in iter(proc.stdout.readline, ""):
            if not raw_line:
                break
            line = raw_line.rstrip("\r\n")
            if not line.strip():
                continue
            recent_lines.append(line)
            if not stop_event.is_set():
                out_queue.put((tag, line))
    except Exception:
        pass


def _print_dashboard(browser_opened: bool) -> None:
    border = lambda s: rgb(51, 65, 85, s)
    width = 76
    top = "  " + border("╭" + "─" * width + "╮")
    bot = "  " + border("╰" + "─" * width + "╯")

    def row(content: str, visible_len: int) -> str:
        pad = max(0, width - visible_len)
        return "  " + border("│") + content + " " * pad + border("│")

    title_plain = "  ● NEXUSRTL COPILOT READY"
    title_col = f"  {GREEN('●')} {WHITE('NEXUSRTL COPILOT READY')}"

    web_plain = f"  Web Studio   {FRONTEND_URL:<26}  ● ONLINE"
    web_col = f"  {MUTED('Web Studio')}   {CYAN_BOLD(f'{FRONTEND_URL:<26}')}  {GREEN('● ONLINE')}"

    api_plain = f"  API Engine   {BACKEND_URL:<26}  ● ONLINE"
    api_col = f"  {MUTED('API Engine')}   {VIOLET(f'{BACKEND_URL:<26}')}  {GREEN('● ONLINE')}"

    hint_text = "按 Ctrl+C 或直接关闭此终端，即可一键停止前后端服务"
    hint_plain = f"  Controls     {hint_text}"
    # Approximate display width for CJK characters (2 columns each)
    def display_width(s: str) -> int:
        w = 0
        for ch in s:
            w += 2 if ord(ch) > 0x2E80 else 1
        return w

    print()
    print(top)
    print(row(title_col, display_width(title_plain)))
    print(row("", 0))
    print(row(web_col, display_width(web_plain)))
    print(row(api_col, display_width(api_plain)))
    if browser_opened:
        br_plain = f"  Browser      已自动打开 {FRONTEND_URL}"
        br_col = f"  {MUTED('Browser')}      {DIM('已自动打开 ' + FRONTEND_URL)}"
        print(row(br_col, display_width(br_plain)))
    print(row("", 0))
    print(row(f"  {MUTED('Controls')}     {GOLD(hint_text)}", display_width(hint_plain)))
    print(bot)
    print()
    print(f"  {DIM('─── 实时合并日志 ([API] 后端 / [WEB] 前端) ────────────────────────────────────')}")
    print()


def _format_log_line(tag: str, line: str) -> str:
    ts = time.strftime("%H:%M:%S")
    badge = CYAN_BOLD("[API]") if tag == "API" else VIOLET("[WEB]")
    lower = line.lower()
    if "error" in lower or "traceback" in lower or "exception" in lower:
        body = RED(line)
    elif "warning" in lower or "warn" in lower:
        body = GOLD(line)
    else:
        body = MUTED(line)
    return f"  {DIM(ts)} {badge} {body}"


# ── Main Entrypoint ──────────────────────────────────────────────────────────

def main() -> int:
    parser = argparse.ArgumentParser(description="NexusRTL Copilot Single-Terminal Launcher")
    parser.add_argument("--check", action="store_true", help="仅检测运行环境与依赖，不启动服务")
    parser.add_argument("--no-browser", action="store_true", help="启动后不自动打开浏览器")
    parser.add_argument("--no-anim", action="store_true", help="跳过启动扫描动画")
    parser.add_argument("--no-install", action="store_true", help="缺少依赖时不询问自动安装")
    args = parser.parse_args()

    play_boot_animation(animate=(not args.no_anim and USE_ANSI))

    total_steps = 1 if args.check else 4

    # Step 1: Environment check (with interactive first-run auto-install prompt)
    _render_spinner(1, total_steps, "环境与依赖自检", 0, 0.3)
    env = inspect_environment()
    if env["fatal"]:
        _print_step_fail(1, total_steps, "环境与依赖自检失败")
        print(f"\n  {RED('[ERROR]')} {env['fatal']}\n")
        return 1

    if env["need_backend"] or env["need_frontend"]:
        missing_parts = []
        if env["need_backend"]:
            missing_parts.append("后端 Python 依赖" + (f" ({', '.join(env['missing_pkgs'])})" if env["missing_pkgs"] else " (Pydantic v2)"))
        if env["need_frontend"]:
            missing_parts.append("前端 Node 依赖 (frontend/node_modules)")

        can_prompt = (not args.check) and (not args.no_install) and sys.stdin.isatty()
        if not can_prompt:
            _print_step_fail(1, total_steps, "环境与依赖自检失败")
            print(f"\n  {RED('[ERROR]')} {_format_missing_deps_help(env)}\n")
            return 1

        if USE_ANSI:
            sys.stdout.write("\r\033[2K")
        print(f"  {GOLD('!')} {DIM(f'[1/{total_steps}]')} {WHITE('首次运行检测到缺少依赖：')} {MUTED('、'.join(missing_parts))}")
        try:
            answer = input(f"  {CYAN_BOLD('?')} 是否立即自动安装缺少的依赖？{DIM('[Y/n]')} ").strip().lower()
        except (EOFError, KeyboardInterrupt):
            print()
            return 1

        if answer not in ("", "y", "yes"):
            _print_step_fail(1, total_steps, "已跳过自动安装")
            print(f"\n  {GOLD('[TIP]')} 你可以手动运行以下命令完成安装：\n  {_format_missing_deps_help(env)}\n")
            return 1

        if not _auto_install_dependencies(env):
            _print_step_fail(1, total_steps, "依赖自动安装失败")
            return 1

        env = inspect_environment()
        if env["fatal"] or env["need_backend"] or env["need_frontend"]:
            _print_step_fail(1, total_steps, "安装后校验仍未通过")
            msg = env["fatal"] or _format_missing_deps_help(env)
            print(f"\n  {RED('[ERROR]')} {msg}\n")
            return 1

    _print_step_done(1, total_steps, "环境与依赖自检", env["summary"])

    if args.check:
        print(f"\n  {GREEN('[OK]')} Paths, runtimes and dependencies are available.\n")
        return 0

    # Fast port conflict detection
    api_busy = _port_in_use(BACKEND_PORT)
    web_busy = _port_in_use(FRONTEND_PORT)
    if api_busy and web_busy and _http_ok(f"{BACKEND_URL}/api/health") and _http_ok(FRONTEND_PROBE_URL):
        _print_step_done(2, total_steps, "检测到服务已在运行", f"{BACKEND_URL} & {FRONTEND_URL}")
        if not args.no_browser:
            webbrowser.open(FRONTEND_URL)
        print(f"\n  {GOLD('⚡ NexusRTL 已在后台运行，已为你直接打开浏览器：')} {CYAN_BOLD(FRONTEND_URL)}\n")
        return 0
    if api_busy:
        _print_step_fail(2, total_steps, f"端口 {BACKEND_PORT} 已被占用", "请先关闭占用 8080 端口的程序后重试")
        return 1
    if web_busy:
        _print_step_fail(3, total_steps, f"端口 {FRONTEND_PORT} 已被占用", "请先关闭占用 5173 端口的程序后重试")
        return 1

    job_handle = _create_kill_on_close_job()
    backend_proc: subprocess.Popen | None = None
    frontend_proc: subprocess.Popen | None = None
    log_queue: queue.Queue = queue.Queue()
    stop_event = threading.Event()
    api_recent: deque[str] = deque(maxlen=25)
    web_recent: deque[str] = deque(maxlen=25)

    def _cleanup() -> None:
        stop_event.set()
        _kill_process_tree(frontend_proc)
        _kill_process_tree(backend_proc)
        if job_handle and os.name == "nt":
            try:
                ctypes.windll.kernel32.CloseHandle(job_handle)
            except Exception:
                pass

    def _handle_signal(_signum, _frame):
        raise KeyboardInterrupt()

    signal.signal(signal.SIGINT, _handle_signal)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _handle_signal)

    child_env = os.environ.copy()
    child_env["PYTHONUTF8"] = "1"
    child_env["PYTHONIOENCODING"] = "utf-8"
    child_env["PORT"] = str(BACKEND_PORT)

    try:
        # Step 2: Launch Backend inside same terminal (no new window)
        _render_spinner(2, total_steps, "启动后端引擎", 1, 0.5, BACKEND_URL)
        backend_proc = subprocess.Popen(
            [sys.executable, "-u", "main.py"],
            cwd=str(BACKEND_DIR),
            env=child_env,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
        )
        _assign_to_job(job_handle, backend_proc)
        threading.Thread(
            target=_pump_stream,
            args=("API", backend_proc, log_queue, api_recent, stop_event),
            daemon=True,
        ).start()
        _print_step_done(2, total_steps, "后端引擎进程已拉起", f"PID {backend_proc.pid} · {BACKEND_URL}")

        # Step 3: Launch Frontend inside same terminal (no new window)
        _render_spinner(3, total_steps, "启动前端开发服务", 2, 0.7, FRONTEND_URL)
        npm_bin = shutil.which("npm.cmd") or shutil.which("npm") or "npm.cmd"
        frontend_proc = subprocess.Popen(
            [npm_bin, "run", "dev", "--", "--host", "127.0.0.1", "--port", str(FRONTEND_PORT), "--strictPort"],
            cwd=str(FRONTEND_DIR),
            env=child_env,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
        )
        _assign_to_job(job_handle, frontend_proc)
        threading.Thread(
            target=_pump_stream,
            args=("WEB", frontend_proc, log_queue, web_recent, stop_event),
            daemon=True,
        ).start()
        _print_step_done(3, total_steps, "前端界面进程已拉起", f"PID {frontend_proc.pid} · {FRONTEND_URL}")

        # Step 4: Health probe loop with live spinner & crash fast-fail
        deadline = time.monotonic() + 35.0
        api_ready = False
        web_ready = False
        tick = 0
        last_probe = 0.0

        while time.monotonic() < deadline:
            if backend_proc.poll() is not None:
                _print_step_fail(4, total_steps, "后端服务异常退出", f"exit={backend_proc.returncode}")
                if api_recent:
                    print(f"\n  {RED('── 后端最近日志 ──')}")
                    for ln in api_recent:
                        print(f"    {ln}")
                _cleanup()
                return 1
            if frontend_proc.poll() is not None:
                _print_step_fail(4, total_steps, "前端服务异常退出", f"exit={frontend_proc.returncode}")
                if web_recent:
                    print(f"\n  {RED('── 前端最近日志 ──')}")
                    for ln in web_recent:
                        print(f"    {ln}")
                _cleanup()
                return 1

            now = time.monotonic()
            if now - last_probe >= 0.45:
                last_probe = now
                if not api_ready:
                    api_ready = _http_ok(f"{BACKEND_URL}/api/health", timeout=0.8)
                if not web_ready:
                    web_ready = _http_ok(FRONTEND_PROBE_URL, timeout=0.8)
                if api_ready and web_ready:
                    break

            prog = 0.25 + (0.35 if api_ready else 0.0) + (0.35 if web_ready else 0.0)
            status_bits = f"API:{'OK' if api_ready else '...'}  WEB:{'OK' if web_ready else '...'}"
            _render_spinner(4, total_steps, "等待前后端端口就绪", tick, prog, status_bits)
            tick += 1
            time.sleep(0.1)

        if not (api_ready and web_ready):
            _print_step_fail(4, total_steps, "服务启动超时（35s）", f"API={api_ready}, WEB={web_ready}")
            for title, buf in (("后端最近日志", api_recent), ("前端最近日志", web_recent)):
                if buf:
                    print(f"\n  {GOLD(f'── {title} ──')}")
                    for ln in list(buf)[-10:]:
                        print(f"    {ln}")
            _cleanup()
            return 1

        _print_step_done(4, total_steps, "双端服务健康就绪", "All systems nominal")

        browser_opened = False
        if not args.no_browser:
            try:
                webbrowser.open(FRONTEND_URL)
                browser_opened = True
            except Exception:
                pass

        _print_dashboard(browser_opened)

        # Drain startup logs & keep streaming cleanly until Ctrl+C or process exit
        while True:
            try:
                tag, line = log_queue.get(timeout=0.25)
                print(_format_log_line(tag, line), flush=True)
            except queue.Empty:
                if backend_proc.poll() is not None:
                    print(f"\n  {RED('✖ 后端进程意外退出')} (exit={backend_proc.returncode})，正在停止前端...")
                    _cleanup()
                    return 1
                if frontend_proc.poll() is not None:
                    print(f"\n  {RED('✖ 前端进程意外退出')} (exit={frontend_proc.returncode})，正在停止后端...")
                    _cleanup()
                    return 1

    except KeyboardInterrupt:
        print(f"\n\n  {GOLD('⏻')} {WHITE('正在安全停止 NexusRTL 前后端服务...')}", flush=True)
        _cleanup()
        print(f"  {GREEN('✔')} {MUTED('已全部退出，感谢使用 NexusRTL Copilot。')}\n", flush=True)
        return 0
    except Exception as exc:
        print(f"\n  {RED('[ERROR]')} 启动器异常: {exc}\n", flush=True)
        _cleanup()
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
