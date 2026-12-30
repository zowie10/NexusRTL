"""
NexusRTL Backend — FastAPI 应用

三步处理流:
  1. NL → IR  (大模型结构化提取)
  2. 静态检查 (本地规则引擎拦截)
  3. IR → RTL (大模型代码生成, 支持 SSE 流式)

BYOK 模式 — 前端每次请求自带 api_url / api_key / model_name
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging
import os
import re
import time
from typing import AsyncGenerator, Optional, Literal

from pydantic import BaseModel as PydanticBaseModel, Field as PydanticField, ValidationError

from fastapi import FastAPI, HTTPException, Request, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from openai import AsyncOpenAI, OpenAI, APIError, APIStatusError, APIConnectionError, APITimeoutError, AuthenticationError

import shutil
from llm_client import make_client, server_llm_info
from redis_store import create_cloud_session_router, default_redis_store

from models import (
    HardwareIR,
    NL2IRRequest,
    NL2IRResponse,
    StaticCheckRequest,
    StaticCheckResponse,
    GenerateRTLRequest,
    GenerateRTLResponse,
    AutoFixRequest,
    AutoFixResponse,
    AnalyzeFixRequest,
    AnalyzeFixResponse,
    ChatMessage,
    Defect,
    NL2IR_PHASE1_SYSTEM,
    AUTO_FIX_SYSTEM,
    ANALYZE_FIX_SYSTEM,
    HARDWARE_IR_JSON_SCHEMA,
)
from static_checker import StaticChecker, has_fatal, is_clean
from prompts import build_rtl_system_prompt, build_direct_rtl_user_prompt

# ── Logging ───────────────────────────────────────────────────
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("nexusrtl")

# ── FastAPI App ───────────────────────────────────────────────
app = FastAPI(
    title="NexusRTL API",
    description="自然语言 → 硬件 IR → 可综合 Verilog RTL",
    version="0.1.0",
)

# ── CORS ──────────────────────────────────────────────────────
_cors_origins = [
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
    "http://localhost:8080",
]
if os.getenv("RENDER_EXTERNAL_URL"):
    _cors_origins.append(os.getenv("RENDER_EXTERNAL_URL").rstrip("/"))
for _extra_origin in os.getenv("CORS_ORIGINS", "").split(","):
    if _extra_origin.strip():
        _cors_origins.append(_extra_origin.strip().rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── 产品试用限额中间件（每人限 1 次完整设计流程，仅针对服务端内置试用 Key 生效） ──
TRIAL_LLM_PATHS = frozenset({
    "/api/check-intent",
    "/api/chat",
    "/api/nl-to-ir",
    "/api/nl-to-ir-split",
    "/api/nl-to-ir-phase2",
    "/api/auto-fix",
    "/api/analyze-fix",
    "/api/generate-rtl",
    "/api/generate-direct-rtl",
    "/api/generate-tb",
    "/api/repair-sim",
    "/api/assistant-chat",
    "/api/generate",
})
TRIAL_ASSISTANT_PATHS = frozenset({"/api/chat", "/api/assistant-chat"})
TRIAL_FLOW_START_PATHS = frozenset({"/api/nl-to-ir", "/api/generate-direct-rtl", "/api/generate"})
TRIAL_MAX_CALLS_PER_FLOW = 16
TRIAL_MAX_ASSISTANT_QUESTIONS = 2
_TRIAL_MEM_STORE: dict[str, dict] = {}


def _trial_client_id(request: Request) -> str:
    xff = (request.headers.get("x-real-ip") or request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
    if xff:
        return xff
    return request.client.host if request.client else "unknown"


def _load_trial_record(client_id: str) -> dict | None:
    if default_redis_store.enabled:
        try:
            r = default_redis_store._get_client()
            raw = r.get(f"nexusrtl:trial:{client_id}") if r else None
            if raw:
                return json.loads(raw)
        except Exception:
            pass
    return _TRIAL_MEM_STORE.get(client_id)


def _save_trial_record(client_id: str, record: dict) -> None:
    _TRIAL_MEM_STORE[client_id] = record
    if default_redis_store.enabled:
        try:
            r = default_redis_store._get_client()
            if r:
                r.set(f"nexusrtl:trial:{client_id}", json.dumps(record, ensure_ascii=False))
        except Exception:
            pass


@app.middleware("http")
async def trial_quota_middleware(request: Request, call_next):
    path = request.url.path
    if request.method == "POST" and path in TRIAL_LLM_PATHS and os.getenv("NEXUSRTL_API_KEY", "").strip():
        body_bytes = await request.body()

        try:
            payload = json.loads(body_bytes.decode("utf-8")) if body_bytes else {}
        except Exception:
            payload = {}

        if isinstance(payload, dict):
            raw_key = str(payload.get("api_key") or "").strip()
            uses_trial = (not raw_key) or (raw_key == "__SERVER_DEFAULT__")
            if uses_trial:
                client_id = _trial_client_id(request)
                session_id = (request.headers.get("x-nexus-session-id") or "").strip() or "default-flow"
                if path in TRIAL_ASSISTANT_PATHS:
                    rec = _load_trial_record(client_id) or {
                        "session_id": session_id,
                        "flow_starts": 0,
                        "calls": 0,
                    }
                    used = int(rec.get("assistant_questions") or 0)
                    if used >= TRIAL_MAX_ASSISTANT_QUESTIONS:
                        assistant_limit_msg = (
                            f"免费试用模式的 AI 助手最多只能提问 {TRIAL_MAX_ASSISTANT_QUESTIONS} 次，"
                            "试用提问额度已用完。请在「设置 → 模型与供应商」添加您自己的 API 供应商后继续使用。"
                        )
                        return JSONResponse(
                            status_code=403,
                            content={
                                "status": "error",
                                "code": "trial_assistant_exhausted",
                                "error_detail": assistant_limit_msg,
                                "message": {"role": "assistant", "content": assistant_limit_msg, "timestamp": time.time()},
                            },
                        )
                    rec["assistant_questions"] = used + 1
                    rec.setdefault("session_id", session_id)
                    rec.setdefault("flow_starts", 0)
                    rec.setdefault("calls", 0)
                    _save_trial_record(client_id, rec)
                    return await call_next(request)
                rec = _load_trial_record(client_id)
                exhausted_msg = "免费试用额度（每人限 1 次完整设计流程）已用完，请在「设置 → 模型与供应商」点击「+ 添加供应商」配置您自己的 API Key 继续使用。"

                if rec is None:
                    rec = {
                        "session_id": session_id,
                        "flow_starts": 1 if path in TRIAL_FLOW_START_PATHS else 0,
                        "calls": 1,
                    }
                    _save_trial_record(client_id, rec)
                else:
                    same_session = (rec.get("session_id") == session_id)
                    starts = int(rec.get("flow_starts") or 0)
                    calls = int(rec.get("calls") or 0)
                    # 不同会话且已开过流程，或同会话再次发起新设计，或超过单流程安全调用上限 → 拒绝
                    if (not same_session and starts >= 1) or (path in TRIAL_FLOW_START_PATHS and starts >= 1) or (calls >= TRIAL_MAX_CALLS_PER_FLOW):
                        return JSONResponse(
                            status_code=403,
                            content={
                                "status": "error",
                                "code": "trial_exhausted",
                                "error_detail": exhausted_msg,
                                "message": {"role": "assistant", "content": exhausted_msg, "timestamp": time.time()},
                            },
                        )
                    rec["calls"] = calls + 1
                    if path in TRIAL_FLOW_START_PATHS:
                        rec["flow_starts"] = starts + 1
                        rec["session_id"] = session_id
                    _save_trial_record(client_id, rec)

    return await call_next(request)

# ── JWT 验证 (可选, 通过环境变量 JWT_SECRET 启用) ────────────
JWT_SECRET = os.getenv("JWT_SECRET", "")
JWT_ALGORITHM = "HS256"

# 如果未设置 JWT_SECRET，默认跳过验证（开发模式）
SKIP_AUTH = not bool(JWT_SECRET)


def _verify_token(token: str) -> bool:
    """验证 JWT Bearer token"""
    if SKIP_AUTH:
        return True
    try:
        from jose import jwt
        jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return True
    except Exception:
        return False


# ── 辅助函数 ──────────────────────────────────────────────────

def _make_client(api_url: str, api_key: str, timeout: float = 60.0, api_protocol: str = 'chat_completions'):
    return make_client(api_url, api_key, timeout, api_protocol)


def _make_async_client(api_url: str, api_key: str, timeout: float = 60.0, api_protocol: str = 'chat_completions'):
    return make_client(api_url, api_key, timeout, api_protocol, asynchronous=True)


class UpstreamBusy(Exception):
    def __init__(self, stage, request_id=None):
        self.stage = stage
        self.request_id = request_id
        super().__init__("模型服务繁忙，暂未生成 IR，可稍后重试或切换服务商。")

    def payload(self):
        return {"status": "error", "code": "upstream_busy", "retryable": True,
                "stage": self.stage, "request_id": self.request_id,
                "message": {"role": "assistant", "content": str(self)}, "error_detail": str(self)}


NL2IR_TOTAL_TIMEOUT = 120.0


async def _timed_completion(client, stage: str, no_retry: bool = False, **kwargs):
    no_retry = no_retry or stage.startswith("nl2ir.")
    started = time.perf_counter()
    outcome = "success"
    try:
        for attempt in range(2):
            try:
                return await client.chat.completions.create(**kwargs)
            except APIError as exc:
                status = getattr(exc, "status_code", None)
                body = getattr(exc, "body", None)
                busy = status in (503, 529) or (status not in (401, 403, 422) and bool(
                    re.search(r"\bbusy\b|service.?busy|server.?busy|overloaded|服务繁忙", str(body), re.I)))
                if not busy:
                    raise
                if attempt or no_retry:
                    raise UpstreamBusy(stage, getattr(exc, "request_id", None)) from None
                retry_after = getattr(getattr(exc, "response", None), "headers", {}).get("retry-after", "0.4")
                try:
                    delay = min(2.0, max(0.1, float(retry_after)))
                except (ValueError, TypeError):
                    delay = 0.4
                await asyncio.sleep(delay)
    except BaseException as exc:
        outcome = type(exc).__name__
        raise
    finally:
        logger.info(
            "LLM stage=%s model=%s elapsed_s=%.3f outcome=%s max_tokens=%s",
            stage, kwargs.get("model"), time.perf_counter() - started,
            outcome, kwargs.get("max_tokens"),
        )


async def _while_connected(request: Request, operation):
    task = asyncio.create_task(operation)
    try:
        while not task.done():
            done, _ = await asyncio.wait({task}, timeout=0.1)
            if done:
                break
            if await request.is_disconnected():
                raise asyncio.CancelledError()
        return await task
    finally:
        if not task.done():
            task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


def _build_nl2ir_user_prompt(message: str, extra: str = "") -> str:
    """构造 NL→IR 的用户提示词（委托 prompts.py 模板）"""
    from prompts import build_nl2ir_user_prompt as _build
    return _build(message, extra, HARDWARE_IR_JSON_SCHEMA)


def _build_rtl_user_prompt(ir: HardwareIR, extra: str = "", rtl_language: str = "verilog") -> str:
    """构造 IR→RTL 的用户提示词（委托 prompts.py 模板）"""
    from prompts import build_rtl_user_prompt as _build
    ir_json = ir.model_dump_json(indent=2, exclude_none=True)
    return _build(ir_json, extra, rtl_language)


def _extract_verilog(text: str) -> str:
    """从 LLM 输出中提取纯 Verilog/SystemVerilog 代码（兼容多种 fence 标签与未闭合代码块）"""
    if not text:
        return ""
    # 1. 优先匹配所有闭合代码块，选择包含 module/endmodule 且最长的有效块
    blocks = re.findall(r"```(?:systemverilog|verilog|sv|v|hdl)?\s*\r?\n(.*?)```", text, re.DOTALL | re.IGNORECASE)
    non_empty = [b.strip() for b in blocks if b and b.strip()]
    if non_empty:
        module_blocks = [b for b in non_empty if re.search(r"\bmodule\b", b)]
        return max(module_blocks or non_empty, key=len)
    # 2. 兼容模型因长度截断导致的未闭合开标签 ```verilog\n...
    unclosed = re.search(r"```(?:systemverilog|verilog|sv|v|hdl)?\s*\r?\n(.+)$", text, re.DOTALL | re.IGNORECASE)
    if unclosed and unclosed.group(1).strip():
        return unclosed.group(1).strip()
    # 3. 兜底：去除残留 fence 后返回原文本
    cleaned = re.sub(r"^```[a-zA-Z0-9_-]*\s*|\s*```$", "", text.strip())
    return cleaned.strip()


def _inject_default_policy_notes(data: dict) -> None:
    """默认策略注入器：检测 IR 缺省的硬件参数，逐条追加 ⚠️ 声明到 notes。

    规则（依据项目默认策略规范）：
    - 时序逻辑（接口含 clk）：补复位方式 / 时钟边沿 / 时钟频率 / 使能极性 / 参数化声明
    - 纯组合逻辑（无 clk）：不补时钟类声明，注明纯组合逻辑
    - 溢出 / 输出逻辑等通用声明：按 constraints 实际值判断是否显式指定过
    """
    iface = data.get("interface_def") or []
    if not isinstance(iface, list):
        return

    # 检测是否有时钟信号
    clk_keywords = ("clk", "clock", "clk_i", "sys_clk", "aclk")
    has_clock = any(
        isinstance(s, dict) and str(s.get("name", "")).lower().startswith(clk_keywords)
        for s in iface
    )
    notes = data.get("notes") or ""
    c = data.get("constraints")
    if not isinstance(c, dict):
        c = {}  # 防御：模型可能输出 constraints 为 list

    # ── 通用声明（时序/组合都适用）──
    # 是否有算术/数据运算（有输出数据信号或数据流逻辑）
    outputs = [s for s in iface if isinstance(s, dict) and s.get("direction") in ("output", "inout")]
    cdf_data = data.get("control_data_flow")
    if not isinstance(cdf_data, dict):
        cdf_data = {}
    has_arith = bool(cdf_data.get("data_path_logic")) or len(outputs) > 0

    # 约束排他：constraints 已显式锁定某参数时，严禁注入冲突的默认 ⚠️ 声明
    overflow_locked = c.get("overflow_handling") not in (None, "wrap")  # saturate/carry_out/trap = 用户显式指定
    signed_locked = (
        str(c.get("arithmetic_type") or "").lower() in ("signed", "unsigned")
        or any(isinstance(s, dict) and s.get("signed") is True for s in iface)
    )

    # 溢出行为：有输出数据信号、未声明、且未被显式锁定 → 默认 wrap（不写 notes，值本身已说明）
    if has_arith and not overflow_locked and c.get("overflow_handling") not in (None, ""):
        pass  # sanitize 已兜底为 wrap，值本身就表达了默认行为

    # 数值符号：有算术运算、未声明、且未被显式锁定
    if has_arith and not signed_locked and not _note_has(notes, ("符号", "有符号", "signed", "unsigned", "操作数符号")):
        _append_note(data, "⚠️ 未指定操作数符号类型")

    # 位宽缺失：接口存在 width=0 的数据信号且未声明（排除 clk/rst/使能等默认 1 位信号）
    _ctrl_names = ("clk", "clock", "clk_i", "sys_clk", "aclk", "rst", "rst_n", "reset", "en", "enable", "en_n", "ce", "valid", "ready")
    missing_width = [
        s.get("name", "") for s in iface
        if isinstance(s, dict) and s.get("width") in (0, None, "")
        and str(s.get("name", "")).lower() not in _ctrl_names
    ]
    if missing_width and not _note_has(notes, ("位宽", "宽度")):
        _append_note(data, f"⚠️ 未指定 {'、'.join(missing_width[:3])} 位宽")

    # 参数化：未声明 → 标记
    if not _note_has(notes, ("parameter", "参数化")):
        _append_note(data, "⚠️ 未指定参数化需求")

    if (data.get('timing_fsm') or {}).get('fsm_states'):
        if not has_clock:
            _append_note(data, '⚠️ FSM 时钟未指定，请明确时钟信号与边沿')
        return
    if not has_clock:
        has_rst = any(
            isinstance(s, dict) and str(s.get("name", "")).lower().startswith(("rst", "reset", "rst_n"))
            for s in iface
        )
        if has_rst:
            _append_note(data, "⚠️ 存在复位信号但未检测到时钟，请确认复位方式")
        logger.info("Sanitize: 纯组合逻辑默认策略注入完成")
        return  # 纯组合逻辑：不注入时钟类声明（复位/边沿/频率/打拍无意义）

    # ── 时序逻辑专属声明 ──
    # 复位方式
    rb = str(c.get("reset_behavior", "") or "")
    if rb and rb not in ("async_active_low", "async_active_high", "sync_active_low", "sync_active_high"):
        pass  # 已在 sanitize 兜底
    if not _note_has(notes, ("复位方式", "复位", "reset")):
        _append_note(data, "⚠️ 未指定复位方式")

    # 时钟边沿
    if not _note_has(notes, ("时钟边沿", "上升沿", "下降沿")):
        _append_note(data, "⚠️ 未指定时钟边沿")

    # 时钟频率
    freq = c.get("clock_frequency_mhz")
    if (freq is None or (isinstance(freq, (int, float)) and freq <= 0)) and not _note_has(notes, ("时钟频率", "MHz", "Hz")):
        _append_note(data, "⚠️ 未指定时钟频率")

    # 使能/控制信号极性
    has_ctrl = any(
        isinstance(s, dict) and str(s.get("name", "")).lower() in ("en", "enable", "en_n", "valid", "wen", "ren", "ce")
        for s in iface
    )
    if has_ctrl and not _note_has(notes, ("极性", "有效电平", "高电平", "低电平有效")):
        _append_note(data, "⚠️ 未指定控制信号极性")

    # 输出逻辑类型
    if outputs and not _note_has(notes, ("输出逻辑", "打拍", "寄存器输出", "registered")):
        _append_note(data, "⚠️ 未指定输出逻辑类型")

    logger.info(f"Sanitize: 默认策略注入完成，notes_len={len(data.get('notes') or '')}")


def _append_note(data: dict, text: str) -> None:
    """向 notes 追加一条声明（用分号分隔）"""
    cur = (data.get("notes") or "").strip()
    if cur:
        data["notes"] = f"{cur}；{text}"
    else:
        data["notes"] = text


def _note_has(notes: str, keywords: tuple) -> bool:
    """notes 是否已包含任一关键词"""
    return any(k in notes for k in keywords)


def _strip_reset_ternary(expr: str) -> str:
    """剥离开头的复位判断三目表达式：(!rst_n) ? A : B 或 rst_n ? A : B → 保留冒号后的部分。

    括号深度感知：正确处理 true 分支内嵌套三目（如 (!rst_n) ? 8'd0 : (en ? a : b)）。
    规则：dataPath 已含复位触发沿（negedge rst_n），复位分支由 RTL 生成器根据 constraints
    自动处理，表达式内严禁重复嵌套复位判断。
    """
    m = re.match(r'^\s*\(?\s*(?:!?\s*rst_n?|!?\s*reset)\s*\)?\s*\?\s*', expr)
    if not m:
        return expr
    rest = expr[m.end():]
    depth = 0
    for i, ch in enumerate(rest):
        if ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        elif ch == ':' and depth == 0:
            return rest[i + 1:].strip()
    return expr  # 未找到冒号，保守保留原样


def _sanitize_ir_data(data: dict) -> dict:
    """后端硬校验：自动修复 IR 中的 C 语言语法污染、虚构信号名、漏报默认策略"""
    import re

    # 防御：interface_def 项必须是 dict，否则过滤
    if "interface_def" in data and isinstance(data["interface_def"], list):
        data["interface_def"] = [x for x in data["interface_def"] if isinstance(x, dict)]

    # 防御：constraints 必须是 dict（模型可能输出 list 或 None）
    if "constraints" in data:
        if isinstance(data["constraints"], list):
            data["constraints"] = data["constraints"][0] if data["constraints"] and isinstance(data["constraints"][0], dict) else {}
            logger.info(f"Sanitize: constraints 为 list，已转为 dict")
        elif data["constraints"] is None:
            data["constraints"] = {}

    # 防御：control_data_flow / timing_fsm 必须是 dict（模型可能输出 [] 或 None）
    if "control_data_flow" in data and not isinstance(data["control_data_flow"], dict):
        data["control_data_flow"] = {} if data["control_data_flow"] is None else {}
        logger.info(f"Sanitize: control_data_flow 非 dict，已重置为 {{}}")
    if "timing_fsm" in data and not isinstance(data["timing_fsm"], dict):
        data["timing_fsm"] = {}
        logger.info(f"Sanitize: timing_fsm 非 dict，已重置为 {{}}")

    # 1. 修复控制流中的敏感列表语法
    _cdf0 = data.get("control_data_flow")
    if not isinstance(_cdf0, dict):
        _cdf0 = {}  # 防御：模型可能输出 control_data_flow 为 [] 或 None
    for cdf in (_cdf0.get("trigger_sources") or []):
        if not isinstance(cdf, dict): continue
        dp = cdf.get("trigger_condition", "")
        if dp:
            dp = re.sub(r'posedge\((.*?)\)', r'posedge \1', dp)
            dp = re.sub(r'negedge\((.*?)\)', r'negedge \1', dp)
            dp = dp.replace("||", "or").replace("&&", "and")
            cdf["trigger_condition"] = dp
        # logic_description 统一清洗为纯表达式（RHS）：
        # 1) 去掉 "assign" 前缀
        # 2) 去掉行首赋值前缀（sum = / sum <= / dout <=），排除 == 比较
        # 3) 剥离开头嵌套的复位判断三目（dataPath 已含 negedge rst_n，复位分支由生成器处理）
        # 4) 去掉句尾分号
        ld = cdf.get("logic_description", "")
        if ld:
            cleaned_ld = re.sub(r'^\s*assign\s+', '', ld)
            # 行首赋值前缀：word = / word <=（排除 ==）
            cleaned_ld = re.sub(r'^[\w\[\]:]+\s*(?:<=|(?<!=)=(?!=))\s*', '', cleaned_ld)
            # 剥离开头嵌套的复位判断三目（括号深度感知，正确处理嵌套三目内的 :）
            cleaned_ld = _strip_reset_ternary(cleaned_ld)
            cleaned_ld = re.sub(r';\s*$', '', cleaned_ld).strip()
            if cleaned_ld != ld:
                cdf["logic_description"] = cleaned_ld
                logger.info(f"Sanitize: logic_description 清洗 '{ld[:40]}' → '{cleaned_ld[:40]}'")

    # 1.5 data_path_logic / trigger_sources 字段归一化（模型常输出逻辑字段名变体）
    _cdf = data.get("control_data_flow")
    if isinstance(_cdf, dict):
        dpl = _cdf.get("data_path_logic")
        if isinstance(dpl, list):
            norm_dpl = []
            for i, item in enumerate(dpl):
                if not isinstance(item, dict):
                    continue
                # name 缺失：取 logic_type / signal_name / 生成 dp_N
                if not item.get("name"):
                    item["name"] = item.get("logic_type") or item.get("signal_name") or f"dp_{i+1}"
                # expression 缺失：取 data_path / logic / hdl
                if not item.get("expression"):
                    item["expression"] = item.get("data_path") or item.get("logic") or item.get("hdl") or ""
                # description 缺失：取 description 或留空
                if not item.get("description"):
                    item["description"] = item.get("desc") or ""
                # 清洗 expression：去 assign/<=/分号，与 trigger_sources 一致
                expr = item.get("expression", "")
                if expr:
                    cleaned = re.sub(r'^\s*assign\s+', '', expr)
                    cleaned = re.sub(r'^[\w\[\]:]+\s*(?:<=|(?<!=)=(?!=))\s*', '', cleaned)
                    cleaned = _strip_reset_ternary(cleaned)
                    cleaned = re.sub(r';\s*$', '', cleaned).strip()
                    if cleaned != expr:
                        item["expression"] = cleaned
                        logger.info(f"Sanitize: dp_expression 清洗 '{expr[:40]}' → '{cleaned[:40]}'")
                # 清理非标准字段
                for k in ("logic_type", "data_path", "logic", "hdl", "desc"):
                    item.pop(k, None)
                norm_dpl.append(item)
            _cdf["data_path_logic"] = norm_dpl
        ts = _cdf.get("trigger_sources")
        if isinstance(ts, list):
            norm_ts = []
            for i, item in enumerate(ts):
                if not isinstance(item, dict):
                    continue
                # signal_name 缺失：取 signal / trigger_source / out_signal
                if not item.get("signal_name"):
                    item["signal_name"] = item.get("signal") or item.get("trigger_source") or item.get("out_signal") or f"sig_{i+1}"
                if not item.get("trigger_condition"):
                    item["trigger_condition"] = item.get("condition") or item.get("trigger") or ""
                if not item.get("logic_description"):
                    item["logic_description"] = item.get("description") or item.get("logic_desc") or ""
                for k in ("signal", "trigger_source", "out_signal", "condition", "trigger", "description", "logic_desc"):
                    item.pop(k, None)
                norm_ts.append(item)
            _cdf["trigger_sources"] = norm_ts

        # 1.6 trigger_sources 兜底：为空但有 data_path_logic 或输出信号 → 自动生成
        #     （flash 等模型常只生成 data_path_logic，导致前端 ③ 表格为空、RTL 生成缺驱动逻辑）
        #     Fail-Fast：没有真实算式（expression）的兜底项**不生成**，拒绝空 logic_description 占位透传
        ts_list = _cdf.get("trigger_sources") or []
        if not ts_list:
            dpl_list = _cdf.get("data_path_logic") or []
            iface_list = data.get("interface_def") or []
            outputs = [s.get("name", "") for s in iface_list if isinstance(s, dict) and s.get("direction") in ("output", "inout")]
            if outputs:
                generated = []
                for out in outputs:
                    # 找匹配的 data_path_logic 项（name 相同 或 expression 含输出名）
                    match = next(
                        (d for d in dpl_list if isinstance(d, dict)
                         and (d.get("name") == out or out in str(d.get("expression", "")))),
                        None,
                    )
                    # 只有 data_path_logic 有真实算式/描述时才生成；没有则跳过（拒绝空占位）
                    if not match:
                        continue
                    desc = match.get("expression") or match.get("description") or ""
                    desc = re.sub(r"^\s*assign\s+", "", desc).strip()
                    desc = desc.rstrip(";").strip()
                    if not desc:
                        continue  # 无真实逻辑内容，不生成空占位
                    generated.append({
                        "signal_name": out,
                        "trigger_condition": "组合逻辑",
                        "source_signals": [],
                        "logic_description": desc,
                    })
                if generated:
                    _cdf["trigger_sources"] = generated
                    logger.info(f"Sanitize: trigger_sources 兜底生成 {len(generated)} 条（含真实算式）")

    # 2. trigger_sources 仅保留接口端口信号；非端口内部寄存器（如 acc/cnt）归入 data_path_logic，不强行篡改端口名
    valid_signals = {s.get("name", "") for s in (data.get("interface_def") or []) if isinstance(s, dict) and s.get("name")}
    if isinstance(data.get("control_data_flow"), dict):
        cdf_dict = data["control_data_flow"]
        raw_ts = cdf_dict.get("trigger_sources") or []
        dpl_list = cdf_dict.get("data_path_logic")
        if not isinstance(dpl_list, list):
            dpl_list = []
            cdf_dict["data_path_logic"] = dpl_list
        existing_dp_names = {d.get("name") for d in dpl_list if isinstance(d, dict) and d.get("name")}
        kept_ts = []
        for ts_item in raw_ts:
            if not isinstance(ts_item, dict):
                continue
            sig = (ts_item.get("signal_name") or "").strip()
            if sig and sig in valid_signals:
                kept_ts.append(ts_item)
            elif sig:
                expr = (ts_item.get("logic_description") or "").strip()
                if sig not in existing_dp_names and expr:
                    dpl_list.append({
                        "name": sig,
                        "expression": expr,
                        "description": ts_item.get("trigger_condition") or "内部寄存器更新逻辑",
                    })
                    existing_dp_names.add(sig)
                logger.info(f"Sanitize: 非端口信号 '{sig}' 已从 trigger_sources 归入 data_path_logic")
        cdf_dict["trigger_sources"] = kept_ts

    # 3. 默认策略注入：检测缺省参数，逐条追加 ⚠️ 声明（时序逻辑才加时钟类声明）
    _inject_default_policy_notes(data)

    # 4. 时钟频率兜底：若为 0 或 null（纯组合逻辑设错），给默认值
    clk_keywords = ("clk", "clock", "clk_i", "sys_clk", "aclk")
    has_clock = any(
        isinstance(s, dict) and str(s.get("name", "")).lower().startswith(clk_keywords)
        for s in data.get("interface_def") or []
    )

    has_fsm = bool((data.get('timing_fsm') or {}).get('fsm_states') or (data.get('timing_fsm') or {}).get('fsm_transitions'))
    if "constraints" in data and isinstance(data["constraints"], dict):
        c = data["constraints"]
        freq = c.get("clock_frequency_mhz")
        if has_fsm:
            c.setdefault('clock_frequency_mhz', None)
            c.setdefault('reset_behavior', 'unspecified')
        elif has_clock:
            # 时序逻辑：无效/缺失 → 默认 50MHz
            if freq is None or (isinstance(freq, (int, float)) and freq <= 0):
                c["clock_frequency_mhz"] = 50.0
                logger.info("Sanitize: 存在时钟信号，自动补全 clock_frequency_mhz = 50.0")
        else:
            # 纯组合逻辑：显式设 0（无时钟），避免 None 触发校验
            if freq is None:
                c["clock_frequency_mhz"] = 0
                logger.info("Sanitize: 纯组合逻辑，clock_frequency_mhz 设为 0")
        # 枚举最终兜底（防 Pydantic 崩溃）
        if has_fsm:
            pass
        elif not has_clock:
            # 纯组合逻辑：无寄存器，overflow/reset 不适用
            if c.get("overflow_handling") not in ("wrap", "saturate", "carry_out", "trap"):
                c["overflow_handling"] = "unspecified"
            c["reset_behavior"] = "unspecified"
            c["reset_value"] = ""
        else:
            if c.get("overflow_handling") not in ("wrap", "saturate", "carry_out", "trap"):
                c["overflow_handling"] = "wrap"
            if c.get("reset_behavior") not in ("async_active_low", "async_active_high", "sync_active_low", "sync_active_high", "unspecified"):
                c["reset_behavior"] = "unspecified"
        # 时序逻辑：reset_value 裸数字 → 推断位宽并格式化
        if has_clock:
            rv = str(c.get("reset_value") or "")
            if re.fullmatch(r'\d+', rv):
                # 推断主数据信号位宽（排除控制类信号）
                width = None
                for s in data.get("interface_def") or []:
                    if not isinstance(s, dict): continue
                    if s.get("direction") not in ("output", "inout"): continue
                    if str(s.get("name", "")).lower() in ("en", "ce"): continue
                    if "valid" in str(s.get("name", "")).lower() or "ready" in str(s.get("name", "")).lower(): continue
                    w = s.get("width")
                    if isinstance(w, int) and w and w > 1:
                        width = max(width or 0, w)
                w = width or 32
                c["reset_value"] = f"{w}'d{int(rv)}"
                logger.info(f"Sanitize: reset_value 裸数字 '{rv}' 格式化为 '{c['reset_value']}'")

    # 6. timing_fsm 字段格式规范化（模型可能输出字符串状态/from-to 字段）
    if "timing_fsm" in data and isinstance(data["timing_fsm"], dict):
        tfsm = data["timing_fsm"]
        # fsm_states: ["RECV"] → [{"name": "RECV", "description": ""}]
        states = tfsm.get("fsm_states") or []
        norm_states = []
        for s in states:
            if isinstance(s, str):
                norm_states.append({"name": s, "description": ""})
            elif isinstance(s, dict):
                norm_states.append(s)
        tfsm["fsm_states"] = norm_states
        # fsm_transitions: {from, to, condition} → {from_state, to_state, condition}
        trans = tfsm.get("fsm_transitions") or []
        norm_trans = []
        for t in trans:
            if not isinstance(t, dict):
                continue
            nt = {}
            if "from_state" in t: nt["from_state"] = t["from_state"]
            elif "from" in t: nt["from_state"] = t["from"]
            if "to_state" in t: nt["to_state"] = t["to_state"]
            elif "to" in t: nt["to_state"] = t["to"]
            if "condition" in t: nt["condition"] = t["condition"]
            if nt.get("from_state") and nt.get("to_state"):
                norm_trans.append(nt)
        tfsm["fsm_transitions"] = norm_trans
        logger.info(f"Sanitize: timing_fsm states={len(norm_states)}, transitions={len(norm_trans)}")

    return data


def _parse_ir_json(raw_json: str) -> HardwareIR:
    """将 LLM 返回的 JSON 字符串解析为 HardwareIR，失败抛出 ValueError"""

    if not raw_json or not raw_json.strip():
        raise ValueError("LLM 返回了空内容。可能是模型不支持 JSON 模式，请尝试更换模型（如 deepseek-flash）或检查 API Key 是否有效。")

    # 预处理：移除 markdown 代码块标记
    cleaned = raw_json.strip()
    cleaned = re.sub(r"^```(?:json)?\s*\n?", "", cleaned)
    cleaned = re.sub(r"\n?\s*```\s*$", "", cleaned)

    # 尝试直接解析
    for attempt in range(2):
        try:
            data = json.loads(cleaned)
            _normalize_ir_fields(data)
            before = len(data.get("interface_def") or []) if isinstance(data.get("interface_def"), list) else -1
            _sanitize_ir_data(data)   # 后端硬校验兜底
            after = len(data.get("interface_def") or []) if isinstance(data.get("interface_def"), list) else -1
            if before != after or before <= 0:
                logger.info(f"IR data: interface_def before={before} after={after}, top_keys={list(data.keys())[:8]}")

            # 校验：interface_def 必须非空，否则视为无效结果，触发重试
            if after <= 0:
                raise ValueError("LLM 返回的 IR 缺少接口信号 (interface_def 为空)，可能被截断")

            return HardwareIR(**data)
        except json.JSONDecodeError as e:
            if attempt == 0:
                # 修复常见 LLM 错误：尾部逗号、缺失逗号
                logger.info(f"JSON parse attempt 1 failed, trying repair: {e}")
                cleaned = _repair_json(cleaned)
            else:
                # 最后尝试：用正则提取最大的 {...} 块
                match = re.search(r"\{[\s\S]*\}", cleaned)
                if match:
                    try:
                        data = json.loads(match.group())
                        _normalize_ir_fields(data)
                        return HardwareIR(**data)
                    except (json.JSONDecodeError, ValueError):
                        pass
                raise ValueError(f"无法解析 LLM 返回的 JSON: {e}\n原始内容前500字: {raw_json[:500]}")
        except ValidationError as e:
            logger.warning(f"IR schema validation failed: {str(e)[:200]}")
            raise ValueError(f"IR 字段类型或结构不符合 schema: {str(e)[:300]}") from e
    raise ValueError(f"JSON 解析失败: {raw_json[:500]}")


def _repair_json(text: str) -> str:
    """修复 LLM 常见的 JSON 格式错误"""
    # 移除对象/数组中最后一个元素后面的逗号 (trailing comma)
    text = re.sub(r",\s*([}\]])", r"\1", text)
    # 修复行末缺失逗号：如果一行以 " 或数字结束，下一行以 " 或 { 开始，中间缺逗号
    text = re.sub(r'"\s*\n\s*"', '",\n"', text)
    return text


def _parse_ir_with_retry(client, model_name: str, messages: list, max_retries: int = 2) -> HardwareIR:
    """
    解析 LLM 输出的 HardwareIR JSON，失败时自动纠错重试。

    机制：解析失败后，把错误信息拼接到 prompt 中，调用 JSON 修复专家模型
    重新生成合法 JSON。重试 max_retries 次仍失败则抛出 ValueError。
    """
    from prompts import JSON_REPAIR_SYSTEM

    last_error = None
    raw = ""
    # 保留原始 messages（含 NL2IR system prompt 和用户需求），供重试时追加
    original_messages = list(messages)
    for attempt in range(max_retries + 1):
        try:
            response = client.chat.completions.create(
                model=model_name,
                messages=messages,
                temperature=0.2,
                max_tokens=8192,
                response_format={"type": "json_object"},
            )
            raw = (response.choices[0].message.content or "").strip()
            if not raw:
                raise ValueError("LLM 返回了空内容（模型生成失败）")
            return _parse_ir_json(raw)
        except (ValueError, ValidationError, KeyError, TypeError, AttributeError) as e:
            last_error = e
            logger.info(f"IR parse attempt {attempt+1} failed: {e}")
            if attempt < max_retries:
                # 重试：保留原始 NL2IR 上下文（让模型知道硬件需求），追加错误反馈
                messages = list(original_messages)
                messages.append({
                    "role": "user",
                    "content": (
                        f"注意：你上一次的输出解析失败，错误信息：{str(e)[:300]}\n"
                        f"你上一次的输出是：{raw[:1000] if raw else '（空）'}\n\n"
                        "请根据**【原始用户需求】**重新输出完整的 HardwareIR JSON，"
                        "必须包含非空的 interface_def（至少 clk、rst_n 及核心信号），不要遗漏任何字段。"
                    ),
                })
    raise ValueError(f"IR 解析连续 {max_retries+1} 次失败: {last_error}")


def _extract_json_block(text: str) -> dict:
    """从 LLM 输出中提取 JSON 对象（支持先分析后 JSON 的 CoT 输出）"""
    candidates = []
    # 优先提取 ```json ... ``` 代码块
    match = re.search(r"```(?:json)?\s*\n([\s\S]*?)```", text)
    if match:
        candidates.append(match.group(1).strip())
    # 否则提取最大的 {...} 块
    match = re.search(r"\{[\s\S]*\}", text)
    if match:
        candidates.append(match.group())

    for cand in candidates:
        try:
            return json.loads(cand)
        except json.JSONDecodeError:
            # 尝试修复常见语法错误后重试
            try:
                return json.loads(_repair_json(cand))
            except json.JSONDecodeError:
                continue
    raise ValueError(f"无法从输出中提取 JSON: {text[:200]}")


async def _nl_to_ir_two_phase(client, model_name: str, user_message: str, total_timeout: float = NL2IR_TOTAL_TIMEOUT) -> HardwareIR:
    try:
        return await asyncio.wait_for(_nl_to_ir_two_phase_impl(client, model_name, user_message), total_timeout)
    except asyncio.TimeoutError:
        raise ValueError("硬件规格提取超过总时间限制，请稍后重试或更换模型。") from None


async def _nl_to_ir_two_phase_impl(client, model_name: str, user_message: str) -> HardwareIR:
    """
    两阶段串行 Agent 提取：
    Phase 1 — 提取 interface_def + constraints（允许 CoT，先分析后 JSON）
    Phase 2 — 以 Phase 1 的端口列表为强约束，推导 timing_fsm + control_data_flow
    """
    from prompts import NL2IR_PHASE1_SYSTEM, NL2IR_PHASE2A_FSM, NL2IR_PHASE2B_DATAPATH, NL2IR_PHASE2_SYSTEM, NL2IR_PHASE2_SYSTEM_LITE

    # ===== Phase 1: 接口 + 约束 =====
    phase1_messages = [
        {"role": "system", "content": NL2IR_PHASE1_SYSTEM},
        {"role": "user", "content": f"请分析以下硬件需求并提取接口与约束：\n\n{user_message}"},
    ]
    phase1_data = None
    # Phase 1 用 90 秒超时：flash 等轻量模型接口提取实测需 25~60 秒，给足时间
    # （Phase 1 是关键步骤且相对简单，超时直接报错会让用户连降级弹窗都看不到）
    fast_client = client.with_options(timeout=90.0, max_retries=0)
    for attempt in range(1):
        try:
            resp = await _timed_completion(fast_client, f"nl2ir.phase1.attempt{attempt + 1}",
                model=model_name, messages=phase1_messages, temperature=0.2, max_tokens=8192,
                response_format={"type": "json_object"},
            )
        except (APITimeoutError, APIConnectionError) as e:
            raise ValueError(
                "模型响应超时（90 秒未返回结果）。当前模型或网络对接口提取响应过慢，"
                "请稍后重试；若频繁超时建议更换更强的模型（如 deepseek-v4-pro）。"
            )
        raw = (resp.choices[0].message.content or "").strip()
        if not raw:
            logger.warning(f"Phase1 attempt {attempt+1} empty")
            continue
        try:
            phase1_data = _extract_json_block(raw)
            break
        except Exception as e:
            logger.warning(f"Phase1 attempt {attempt+1} parse failed: {e}")
    if not phase1_data:
        raise ValueError("Phase 1 提取失败：模型未返回有效接口定义")

    # 规范化 Phase 1 结果
    if "interface_def" not in phase1_data and "interfaceDefs" in phase1_data:
        phase1_data["interface_def"] = phase1_data.pop("interfaceDefs")
    if "constraints" not in phase1_data:
        phase1_data["constraints"] = {}
    iface = phase1_data.get("interface_def") or []
    if not iface:
        raise ValueError("Phase 1 提取失败：接口定义为空")

    # 提取行为摘要（Phase 1 → Phase 2 的语义桥梁）
    bs_raw = phase1_data.get("behavior_summary", {})
    if isinstance(bs_raw, dict) and bs_raw:
        behavior = json.dumps(bs_raw, ensure_ascii=False, indent=2)
    else:
        behavior = str(bs_raw or user_message)
    # constraints 也显式传给 Phase 2
    constraints_json = json.dumps(phase1_data.get("constraints", {}), ensure_ascii=False, indent=1)

    # ===== Phase 2: FSM + 数据流 =====
    iface_json = json.dumps(iface, ensure_ascii=False, indent=1)
    # flash 等轻量模型用精简版（禁 CoT 直接 JSON，降低思考载荷）
    is_lite = 'flash' in model_name.lower()

    # 纯组合逻辑检测：接口无时钟 **且** 需求文本无时序关键词 → 才是纯组合逻辑
    # （需求含"累加/计数/握手/状态机"等即使没明说 clk，也是时序设计，必须走时序分支）
    clk_keywords = ("clk", "clock", "clk_i", "sys_clk", "aclk")
    has_clock = any(
        str(s.get("name", "")).lower().startswith(clk_keywords)
        for s in iface if isinstance(s, dict)
    ) or any(
        str(getattr(s, "name", "")).lower().startswith(clk_keywords)
        for s in iface if hasattr(s, "name")
    )
    timing_hint_keywords = ("累加", "计数", "count", "acc", "握手", "valid", "ready",
                            "状态机", "fsm", "等待", "完成", "寄存器", "reg", "打拍",
                            "使能", "enable", "en", "时序", "流水", "pipeline",
                            "递增", "decrement", "递减", "移位", "shift")
    msg_lower = user_message.lower()
    has_timing_hint = any(k in msg_lower for k in timing_hint_keywords)
    if not has_clock and not has_timing_hint:
        # 纯组合逻辑：FSM 必然为空，但数据流必须推导（如 sum=a+b）
        logger.info(f"Phase2 纯组合逻辑（无时钟）：跳过 FSM，仅推导数据流")
        phase2_data = None
        phase2_raw = ""
        phase2_timeout = False
        from prompts import NL2IR_PHASE2_SYSTEM  # 用完整版（要求 trigger_sources + data_path_logic 都含算式）
        comb_sys = (NL2IR_PHASE2_SYSTEM
                    .replace("__BEHAVIOR_SUMMARY__", behavior)
                    .replace("__CONSTRAINTS_JSON__", constraints_json)
                    .replace("__INTERFACE_JSON__", iface_json))
        comb_messages = [
            {"role": "system", "content": comb_sys},
            {"role": "user", "content": f"该设计为纯组合逻辑（无时钟、无状态机）。请推导 control_data_flow：每个输出信号一条 trigger_source（signal_name 填输出信号名，logic_description 只写纯表达式如 'a + b'，trigger_condition 填 '组合逻辑'）；完整赋值语句放 data_path_logic 的 expression。timing_fsm 置空。\n\n原始需求：{user_message}"},
        ]
        fast_client = client.with_options(timeout=25.0, max_retries=0)
        try:
            resp = await _timed_completion(fast_client, "nl2ir.phase2.combinational",
                model=model_name, messages=comb_messages, temperature=0.2, max_tokens=8000,
                response_format={"type": "json_object"},
            )
            raw = (resp.choices[0].message.content or "").strip()
            phase2_raw = raw
            if raw:
                comb_data = _extract_json_block(raw)
                cdf = comb_data.get("control_data_flow", comb_data)
                if not isinstance(cdf, dict):
                    cdf = {}
                phase2_data = {
                    "timing_fsm": {"pipeline_stages": 0, "fsm_states": [], "fsm_transitions": []},
                    "control_data_flow": cdf,
                }
                logger.info(f"Phase2 组合逻辑数据流推导成功: triggers={len(cdf.get('trigger_sources', []))}, datapath={len(cdf.get('data_path_logic', []))}")
            else:
                logger.warning(f"Phase2 组合逻辑数据流返回空")
        except (APITimeoutError, APIConnectionError) as e:
            # 组合逻辑数据流失败不触发降级弹窗（简单需求，静默空兜底）
            logger.warning(f"Phase2 组合逻辑数据流失败（不弹窗）: {e}")
        if not phase2_data:
            # 兜底：从接口定义自动生成基础 control_data_flow
            outputs = [s for s in iface if s.get("direction") == "output"]
            triggers = []
            datapath = []
            for out in outputs:
                name = out.get("name", "")
                # 找同名 data_path_logic
                dp_item = {"name": name, "expression": f"// TODO: define logic for {name}", "description": f"输出信号 {name} 的驱动逻辑"}
                datapath.append(dp_item)
                triggers.append({"signal_name": name, "trigger_condition": "组合逻辑", "logic_description": f"// TODO: define logic for {name}"})
            phase2_data = {"timing_fsm": {"pipeline_stages": 0, "fsm_states": [], "fsm_transitions": []},
                           "control_data_flow": {"trigger_sources": triggers, "data_path_logic": datapath}}
            logger.info(f"组合逻辑：自动生成兜底 control_data_flow, outputs={len(outputs)}")
    else:
        logger.info(f"Phase2 {'LITE' if is_lite else 'FULL'} for model={model_name}")
        # ===== Phase 2: 一次调用（简单需求直接成功，快）=====
        phase2_sys = (NL2IR_PHASE2_SYSTEM_LITE if is_lite else NL2IR_PHASE2_SYSTEM).replace("__BEHAVIOR_SUMMARY__", behavior).replace("__CONSTRAINTS_JSON__", constraints_json).replace("__INTERFACE_JSON__", iface_json)
        phase2_client = client.with_options(timeout=120.0 if is_lite else 90.0, max_retries=0)
        phase2_data = None
        try:
            resp = await _timed_completion(phase2_client, "nl2ir.phase2",
                model=model_name, temperature=0.2, max_tokens=12000,
                messages=[{"role":"system","content":phase2_sys},{"role":"user","content":user_message}],
                response_format={"type":"json_object"},
            )
            raw = (resp.choices[0].message.content or "").strip()
            if raw:
                phase2_data = _extract_json_block(raw)
                logger.info(f"Phase2 one-shot: keys={list(phase2_data.keys())[:4]}")
        except (APITimeoutError, APIConnectionError, asyncio.TimeoutError, ValueError) as e:
            # 超时/连接失败/JSON 解析失败 → 保持 phase2_data=None，进入下方 Phase 2a+2b 拆分降级；
            # UpstreamBusy（503 服务繁忙）不在捕获之列，必须继续上抛，不再追加请求
            logger.warning("Phase2 one-shot 失败，进入拆分降级: %s", type(e).__name__)
            phase2_data = None

        # ===== 降级：Phase 2a(FSM) + 2b(数据流) 拆分 =====
        if not phase2_data:
            logger.info("Phase2 降级到拆分模式")
            fsm_sys = NL2IR_PHASE2A_FSM.replace("__BEHAVIOR_SUMMARY__", behavior).replace("__INTERFACE_JSON__", iface_json)
            fsm_client = client.with_options(timeout=120.0 if is_lite else 90.0, max_retries=0)
            fsm_data = {}
            try:
                resp = await _timed_completion(fsm_client, "nl2ir.phase2a",
                    model=model_name, temperature=0.2, max_tokens=4000,
                    messages=[{"role":"system","content":fsm_sys},{"role":"user","content":user_message}],
                    response_format={"type":"json_object"},
                )
                raw = (resp.choices[0].message.content or "").strip()
                if raw:
                    fsm_data = _extract_json_block(raw)
                    logger.info(f"Phase2a FSM: states={len(fsm_data.get('fsm_states',[]))}, trans={len(fsm_data.get('fsm_transitions',[]))}")
            except (UpstreamBusy, APIError):
                raise
            except Exception as e:
                logger.warning(f"Phase2a 失败: {e}")

            fsm_json = json.dumps(fsm_data, ensure_ascii=False) if fsm_data else "{}"
            dp_sys = NL2IR_PHASE2B_DATAPATH.replace("__BEHAVIOR_SUMMARY__", behavior).replace("__INTERFACE_JSON__", iface_json).replace("__FSM_JSON__", fsm_json)
            dp_client = client.with_options(timeout=120.0 if is_lite else 90.0, max_retries=0)
            try:
                resp = await _timed_completion(dp_client, "nl2ir.phase2b",
                    model=model_name, temperature=0.2, max_tokens=12000,
                    messages=[{"role":"system","content":dp_sys},{"role":"user","content":user_message}],
                    response_format={"type":"json_object"},
                )
                raw = (resp.choices[0].message.content or "").strip()
                if raw:
                    dp_data = _extract_json_block(raw)
                    phase2_data = {
                        "timing_fsm": fsm_data if fsm_data else {"pipeline_stages": 0, "fsm_states": [], "fsm_transitions": []},
                        "control_data_flow": dp_data if isinstance(dp_data, dict) else {},
                    }
                    logger.info(f"Phase2b datapath: triggers={len(dp_data.get('trigger_sources',[]))}, datapath={len(dp_data.get('data_path_logic',[]))}")
            except (UpstreamBusy, APIError):
                raise
            except Exception as e:
                logger.warning(f"Phase2b 失败: {e}")

        if not phase2_data:
            raise ValueError(
                "数据流推导失败：完整推导及拆分推导未返回有效结果，"
                "请检查 API 连接及阶段耗时日志后重试。"
            )

    # 规范化：空数组转对象（模型可能输出 [] 而非 {}）
    tfsm = phase2_data.get("timing_fsm") or {}
    cdf = phase2_data.get("control_data_flow") or {}
    if isinstance(tfsm, list):
        tfsm = {"fsm_states": [], "fsm_transitions": [], "pipeline_stages": 0}
    if isinstance(cdf, list):
        cdf = {"trigger_sources": [], "data_path_logic": []}
    if not isinstance(tfsm, dict):
        tfsm = {}
    if not isinstance(cdf, dict):
        cdf = {}

    # ===== 合并两阶段结果 =====
    merged = {
        **phase1_data,
        "interface_def": iface,
        "constraints": phase1_data.get("constraints", {}),
        "timing_fsm": {**(phase1_data.get('timing_fsm') or {}), **tfsm},
        "control_data_flow": cdf,
        "behavior_summary": bs_raw if isinstance(bs_raw, dict) else {},
    }

    # ===== 需求关键词 → 约束强制锁定（代码级，不依赖模型自觉）=====
    # 需求文本明确出现的关键词，直接覆盖 constraints 对应字段，防止模型偶发遗漏/倒退
    if not isinstance(merged["constraints"], dict):
        merged["constraints"] = {}
    _msg = user_message.lower()
    if any(k in _msg for k in ("饱和", "saturate", "饱和截断", "clamp", "saturation")):
        merged["constraints"]["overflow_handling"] = "saturate"
    elif any(k in _msg for k in ("回绕", "wrap", "wrap-around")):
        merged["constraints"]["overflow_handling"] = "wrap"
    elif any(k in _msg for k in ("进位", "carry_out", "溢出输出")):
        merged["constraints"]["overflow_handling"] = "carry_out"
    if "有符号" in _msg or re.search(r"\bsigned\b", _msg):
        merged["constraints"]["arithmetic_type"] = "signed"
    elif any(k in _msg for k in ("无符号", "unsigned")):
        merged["constraints"]["arithmetic_type"] = "unsigned"
    # Reset polarity is an independent specification; do not infer active-low from sync/async.

    # ===== 最终交付校验（Fail-Fast）=====
    # 非 partial 成功路径：control_data_flow 无任何有效算式（含 TODO 占位符视为无效）→ 拒绝交付
    def _is_valid_logic_text(text: object) -> bool:
        s = text.strip() if isinstance(text, str) else ""
        if not s:
            return False
        if re.search(r"\bTODO\b", s, re.IGNORECASE):
            return False
        return True

    ts_list = cdf.get("trigger_sources") or []
    dp_list = cdf.get("data_path_logic") or []
    has_valid_ts = any(
        isinstance(t, dict) and _is_valid_logic_text(t.get("logic_description"))
        for t in ts_list
    )
    has_valid_dp = any(
        isinstance(d, dict) and (
            _is_valid_logic_text(d.get("expression"))
            or (not (d.get("expression") or "").strip() and _is_valid_logic_text(d.get("description")))
        )
        for d in dp_list
    )
    # 纯组合逻辑：只有 trigger_sources 也合法（表达式在 logic_description 里）
    if not has_valid_ts and not has_valid_dp:
        # 详细日志：定位到底哪个字段为空
        ts_sample = [(t.get("signal_name"), repr(t.get("logic_description", "")[:40])) for t in (ts_list or [])[:3]]
        dp_sample = [(d.get("name"), repr(d.get("expression", "")[:40]), repr(d.get("description", "")[:40])) for d in (dp_list or [])[:3]]
        logger.warning(
            f"Phase 2 交付校验失败：ts={len(ts_list)} dp={len(dp_list)} "
            f"ts_sample={ts_sample} dp_sample={dp_sample}"
        )
        raise ValueError(
            "数据流推导失败：模型未生成有效的 control_data_flow（trigger_sources / data_path_logic 无有效算式）。"
            "这是返回内容缺失，不能据此判断模型能力；请检查阶段日志后重试。"
        )

    # 统一走 sanitize + normalize（含 id 注入、语法清洗、notes 回填）
    _normalize_ir_fields(merged)
    _sanitize_ir_data(merged)
    return HardwareIR(**merged)


def _normalize_ir_fields(data: dict) -> dict:
    """将前端可能的字段名映射到 HardwareIR 字段，并修复常见类型错误"""
    # 修复 constraints 中的类型问题
    if "constraints" in data and isinstance(data["constraints"], dict):
        c = data["constraints"]
        # reset_value 必须是字符串（None 归一为空串，禁止变成字面量 "None"）
        if "reset_value" in c and not isinstance(c["reset_value"], str):
            c["reset_value"] = "" if c["reset_value"] is None else str(c["reset_value"])
        # 修复 interface_def 中的 width 类型（LLM 可能返回字符串）
    if "interface_def" in data:
        # 防御：过滤掉非 dict 的项（LLM 可能返回字符串数组）
        data["interface_def"] = [item for item in data["interface_def"] if isinstance(item, dict)]
        for item in data["interface_def"]:
            if "width" in item and not isinstance(item["width"], int):
                try:
                    item["width"] = int(item["width"])
                except (ValueError, TypeError):
                    item["width"] = 0
            # signed 自动补全：arithmetic_type=signed 且信号是数据类 → 设 signed=true
            c = data.get("constraints", {}) if isinstance(data.get("constraints"), dict) else {}
            arith = str(c.get("arithmetic_type", "")).lower()
            if arith == "signed":
                for item in data["interface_def"]:
                    name = str(item.get("name", "")).lower()
                    # 跳过时钟/复位/纯控制信号
                    if name in ("clk", "clock", "rst", "rst_n", "reset", "en", "ce"):
                        continue
                    if "valid" in name or "ready" in name or "enable" in name or "interrupt" in name:
                        continue
                    if item.get("signed") is None and item.get("width", 0) > 1:
                        item["signed"] = True
            elif arith == "unsigned":
                for item in data["interface_def"]:
                    name = str(item.get("name", "")).lower()
                    if name in ("clk", "clock", "rst", "rst_n", "reset", "en", "ce"):
                        continue
                    if "valid" in name or "ready" in name or "enable" in name or "interrupt" in name:
                        continue
                    if item.get("signed") is None and item.get("width", 0) > 1:
                        item["signed"] = False

    # 修复 timing_fsm 中的 pipeline_stages 类型
    if "timing_fsm" in data and isinstance(data["timing_fsm"], dict):
        ps = data["timing_fsm"].get("pipeline_stages")
        if ps is not None and not isinstance(ps, int):
            try: data["timing_fsm"]["pipeline_stages"] = int(ps)
            except: data["timing_fsm"]["pipeline_stages"] = 0

    # 前端字段名兼容
    if "interfaceDefs" in data and "interface_def" not in data:
        raw_list = data.pop("interfaceDefs")
        data["interface_def"] = []
        for item in raw_list:
            w = item.get("bitWidth", item.get("width", 1))
            data["interface_def"].append({
                "name": item.get("signalName", item.get("name", "")),
                "width": int(w) if str(w).isdigit() else 0,
                "direction": item.get("direction", "input"),
                "cdc_flag": item.get("cdc", item.get("cdc_flag", False)),
                "cdc_sync_mechanism": item.get("cdcSyncMechanism", item.get("cdc_sync_mechanism")),
                "description": item.get("description", ""),
            })

    # timingFSM -> timing_fsm
    if "timingFSM" in data and "timing_fsm" not in data:
        raw = data.pop("timingFSM")
        fsm_data: dict = {}
        if isinstance(raw, dict):
            fsm_data["pipeline_stages"] = raw.get("pipelineStages", raw.get("pipeline_stages", 0))
            # stateTransition -> fsm_transitions
            if "stateTransition" in raw:
                fsm_data["fsm_transitions"] = raw["stateTransition"]
                if isinstance(fsm_data["fsm_transitions"], list):
                    for t in fsm_data["fsm_transitions"]:
                        if "from_state" not in t and "fromState" in t:
                            t["from_state"] = t.pop("fromState")
                        if "to_state" not in t and "toState" in t:
                            t["to_state"] = t.pop("toState")
            fsm_data.setdefault("fsm_states", raw.get("fsmStates", raw.get("fsm_states", [])))
            fsm_data.setdefault("fsm_transitions", raw.get("fsmTransitions", raw.get("fsm_transitions", [])))
        data["timing_fsm"] = fsm_data

    # controlDataFlow -> control_data_flow
    if "controlDataFlow" in data and "control_data_flow" not in data:
        raw = data.pop("controlDataFlow")
        cd_data: dict = {}
        if isinstance(raw, dict):
            cd_data["trigger_sources"] = raw.get("triggerSources", raw.get("trigger_sources", []))
            if isinstance(cd_data["trigger_sources"], list):
                for ts in cd_data["trigger_sources"]:
                    if "signal_name" not in ts and "signalName" in ts:
                        ts["signal_name"] = ts.pop("signalName")
                    if "trigger_condition" not in ts and "triggerCondition" in ts:
                        ts["trigger_condition"] = ts.pop("triggerCondition")
                    if "source_signals" not in ts and "sourceSignals" in ts:
                        ts["source_signals"] = ts.pop("sourceSignals")
                    if "logic_description" not in ts and "logicDescription" in ts:
                        ts["logic_description"] = ts.pop("logicDescription")
            cd_data["data_path_logic"] = raw.get("dataPathLogic", raw.get("data_path_logic", []))
            if isinstance(cd_data["data_path_logic"], list):
                for dp in cd_data["data_path_logic"]:
                    if "data_path" in dp and "expression" not in dp:
                        dp["expression"] = dp.pop("data_path")
                    # 兼容 logic_expr / logicExpr 两种别名（判断键与弹出键必须一致，避免 KeyError）
                    alias = dp.pop("logic_expr", None)
                    if alias is None:
                        alias = dp.pop("logicExpr", None)
                    else:
                        dp.pop("logicExpr", None)
                    if alias is not None and "expression" not in dp:
                        dp["expression"] = alias
        data["control_data_flow"] = cd_data

    # constraints 扁平化
    if "constraints" in data and isinstance(data["constraints"], dict):
        c = data["constraints"]
        if "resetValue" in c and "reset_value" not in c:
            c["reset_value"] = c.pop("resetValue")
        if "overflowHandling" in c and "overflow_handling" not in c:
            c["overflow_handling"] = c.pop("overflowHandling")
        if "resetBehavior" in c and "reset_behavior" not in c:
            c["reset_behavior"] = c.pop("resetBehavior")
        # overflow_handling 变体归一化（模型常输出非枚举值）
        _overflow_map = {
            "carry_output": "carry_out",
            "carryout": "carry_out",
            "carry": "carry_out",
            "saturating": "saturate",
            "saturation": "saturate",
            "clamp": "saturate",
            "clamped": "saturate",
            "truncate": "wrap",
            "truncation": "wrap",
            "wrap-around": "wrap",
            "wraparound": "wrap",
            "wrap_with_carry_out": "carry_out",
            "wrap_with_carry": "carry_out",
            "wrap_carry": "carry_out",
            "wrapcarry": "carry_out",
            "wrap_and_carry": "carry_out",
            "none": "wrap",
            "无": "wrap",
            "无溢出": "wrap",
            "trap_exception": "trap",
            "exception": "trap",
            "trap_on_overflow": "trap",
        }
        oh = c.get("overflow_handling")
        if oh is not None:
            key = str(oh).strip().lower()
            if key in _overflow_map and str(oh) != _overflow_map[key]:
                c["overflow_handling"] = _overflow_map[key]
                logger.info(f"Sanitize: overflow_handling '{oh}' → '{c['overflow_handling']}'")
        # reset_behavior 无效/缺失值（none/null/无/no_reset）→ 统一归一化为 unspecified，交由 StaticChecker 触发澄清
        rb = c.get("reset_behavior")
        if rb is not None and str(rb).strip().lower() in (
            "", "none", "null", "无", "无复位", "无时钟", "no_reset", "noreset",
            "no_reset_needed", "not_applicable", "n/a", "na", "不适用", "无需复位",
        ):
            c["reset_behavior"] = "unspecified"
            logger.info(f"Sanitize: reset_behavior 无效值 '{rb}' 归一化为 unspecified")

    # notes / exceptionLogic
    if "exceptionLogic" in data and "exception_logic" not in data:
        data["exception_logic"] = data.pop("exceptionLogic")

    return data


# ── 认证依赖 (FastAPI 依赖注入) ───────────────────────────────

async def verify_auth(request: Request):
    """从 Authorization header 提取并验证 token"""
    if SKIP_AUTH:
        return None  # 开发模式跳过
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header")
    token = auth_header.removeprefix("Bearer ").strip()
    if not _verify_token(token):
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return token


# 认证依赖注入
DependsOnAuth = Depends(verify_auth)

from storage import create_storage_router
app.include_router(create_storage_router(verify_auth, SKIP_AUTH))
app.include_router(create_cloud_session_router(verify_auth, default_redis_store))


# ═══════════════════════════════════════════════════════════════
# 路由
# ═══════════════════════════════════════════════════════════════

# ── 健康检查 ──────────────────────────────────────────────────

@app.get("/api/health")
async def health():
    redis_status = default_redis_store.health()
    return {
        "status": "ok" if redis_status.get("status") != "error" else "degraded",
        "service": "NexusRTL",
        "version": "2.6.0",
        "redis": redis_status,
        "iverilog": {"available": bool(shutil.which("iverilog"))},
        "server_llm": server_llm_info(),
    }


def _is_complex_design(user_message: str) -> bool:
    """需求复杂度预判：含时序/状态机/握手等关键词 → 复杂（走两阶段）；否则简单（走单阶段完整版）。

    简单需求（如"16位加法器"、"3-8译码器"）用完整版单阶段 prompt 提取质量高；
    复杂需求（时钟/复位/FSM/握手/流水）用两阶段防超时。
    """
    timing_keywords = [
        "时钟", "clk", "clock", "复位", "rst", "reset",
        "状态机", "fsm", "握手", "valid", "ready",
        "流水", "pipeline", "寄存器", "reg", "打拍",
        "时序", "同步", "异步", "边沿", "posedge", "negedge",
        "计数器", "count", "累加", "acc", "分频", "同步器",
        "中断", "interrupt", "缓存", "fifo", "ram",
        "uart", "串口", "spi", "i2c", "协议", "控制器", "controller",
        "crc", "编码器", "解码器", "加密", "解密", "fifo",
    ]
    msg = user_message.lower()
    return any(k in msg for k in timing_keywords)


async def _nl_to_ir_single_shot(client, model_name: str, user_message: str):
    """单阶段完整版提取：一次请求直接出完整 IR（简单需求用）。

    使用完整版 NL2IR_SYSTEM prompt（含默认策略声明、语法红线）。
    _parse_ir_json 内部已完成 normalize + sanitize + HardwareIR 构造，
    直接返回其结果，不要重复处理（重复调用 sanitize 会在 HardwareIR 对象上崩溃）。
    """
    from prompts import NL2IR_PHASE1_SYSTEM, build_nl2ir_user_prompt

    try:
        resp = await _timed_completion(client, "nl2ir.extract",
            model=model_name,
            messages=[
                {"role": "system", "content": NL2IR_PHASE1_SYSTEM},
                {"role": "user", "content": build_nl2ir_user_prompt(user_message, "")},
            ],
            temperature=0.2,
            max_tokens=8192,
            response_format={"type": "json_object"},
        )
        raw_content = resp.choices[0].message.content or ""
        if not raw_content.strip():
            raise ValueError("LLM 返回了空内容，请更换模型或稍后重试")

        ir = _parse_ir_json(raw_content)
        return ir, None
    except (APITimeoutError, APIConnectionError) as e:
        raise ValueError(f"LLM 调用超时: {e}")
    except ValueError:
        raise
    except Exception as e:
        raise ValueError(f"单阶段提取失败: {e}")


# ── 第一步: NL → IR ───────────────────────────────────────────

@app.post("/api/nl-to-ir", response_model=NL2IRResponse)
async def nl_to_ir(req: NL2IRRequest, request: Request, _auth=DependsOnAuth):
    """
    将自然语言硬件需求提取为结构化的 HardwareIR。

    BYOK 模式 — 由前端提供 LLM API 地址、Key 和模型名。
    """
    logger.info(f"NL→IR: model={req.model_name}, msg_len={len(req.message)}")
    try:
        client = _make_async_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
    except Exception as e:
        logger.warning("Failed to create LLM client: %s", type(e).__name__)
        return NL2IRResponse(
            status="error",
            message=ChatMessage(role="assistant", content=f"无法创建 LLM 客户端: {e}"),
            error_detail=str(e),
        )

    try:
        # 统一走两阶段串行提取（Phase1 接口约束 + Phase2 FSM/数据流）。
        # 单阶段完整版 prompt 过长，flash 等轻量模型易混淆 JSON 嵌套类型（control_data_flow 输出 []），
        # 两阶段对小模型更稳定；高质量规则已移植进 Phase 1/Phase 2 prompt。
        ir = await _while_connected(request, _nl_to_ir_two_phase(client, req.model_name, req.message, total_timeout=NL2IR_TOTAL_TIMEOUT))
        logger.info(f"IR parsed: interface={len(ir.interface_def)}, fsm={len(ir.timing_fsm.fsm_states)}, trig={len(ir.control_data_flow.trigger_sources)}, notes_len={len(ir.notes or '')}")

        # 生成友好的响应消息
        msg_text = (
            f"已成功从您的需求中提取硬件规格：\n"
            f"- 模块名: {ir.module_name}\n"
            f"- 接口信号: {len(ir.interface_def)} 个 "
            f"(输入 {sum(1 for s in ir.interface_def if s.direction.value == 'input')} 个, "
            f"输出 {sum(1 for s in ir.interface_def if s.direction.value == 'output')} 个)\n"
            f"- FSM 状态: {len(ir.timing_fsm.fsm_states)} 个\n"
            f"- 触发源: {len(ir.control_data_flow.trigger_sources)} 个\n"
            f"- 数据通路: {len(ir.control_data_flow.data_path_logic)} 个\n"
            f"\n请检查 IR 是否正确，确认后可进行静态检查。"
        )

        return NL2IRResponse(
            status="success",
            ir=ir,
            message=ChatMessage(role="assistant", content=msg_text),
        )

    except UpstreamBusy as exc:
        return JSONResponse(exc.payload())
    except ValueError as e:
        logger.warning("IR validation failed: %s", type(e).__name__)
        return NL2IRResponse(
            status="error",
            message=ChatMessage(
                role="assistant",
                content=str(e),
            ),
            error_detail=str(e),
        )
    except APIError as exc:
        logger.warning("IR upstream error type=%s status=%s", type(exc).__name__, getattr(exc, "status_code", None))
        return NL2IRResponse(status="error", message=ChatMessage(role="assistant", content="模型服务请求失败，请检查服务配置后重试。"), error_detail="模型服务请求失败，请检查服务配置后重试。")
    finally:
        await client.close()


# ── 拆分模式: Phase 2a FSM + Phase 2b 数据流（超时降级用） ──

@app.post("/api/nl-to-ir-stream")
async def nl_to_ir_stream(req: NL2IRRequest, _auth=DependsOnAuth):
    _make_client = _make_async_client

    """SSE 流式 NL→IR，实时推送各阶段进度"""
    async def event_stream():
        client = None
        try:
            client = _make_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
            yield f"data: {json.dumps({'stage': 'phase1', 'text': '正在提取接口与约束...'}, ensure_ascii=False)}\n\n"

            from prompts import NL2IR_PHASE1_SYSTEM
            # Phase 1
            resp = await _timed_completion(client, "nl2ir.extract",
                model=req.model_name, temperature=0.2, max_tokens=8192,
                messages=[{"role":"system","content":NL2IR_PHASE1_SYSTEM},{"role":"user","content":req.message}],
                response_format={"type":"json_object"},
            )
            raw = (resp.choices[0].message.content or "").strip()
            phase1_data = _extract_json_block(raw)
            iface = phase1_data.get("interface_def") or []
            yield f"data: {json.dumps({'stage': 'phase1_done', 'signals': len(iface)}, ensure_ascii=False)}\n\n"

            iface_json = json.dumps(iface, ensure_ascii=False)
            bs_raw = phase1_data.get("behavior_summary", {})
            behavior = json.dumps(bs_raw, ensure_ascii=False, indent=2) if isinstance(bs_raw, dict) and bs_raw else str(bs_raw or req.message)

            # Phase 2a: FSM
            yield f"data: {json.dumps({'stage': 'phase2a', 'text': '正在推导状态机 (FSM)...'}, ensure_ascii=False)}\n\n"
            from prompts import NL2IR_PHASE2A_FSM, NL2IR_PHASE2B_DATAPATH
            fsm_sys = NL2IR_PHASE2A_FSM.replace("__BEHAVIOR_SUMMARY__", behavior).replace("__INTERFACE_JSON__", iface_json)
            resp2a = await _timed_completion(client, "nl2ir.stream.phase2a",
                model=req.model_name, temperature=0.2, max_tokens=4000,
                messages=[{"role":"system","content":fsm_sys},{"role":"user","content":req.message}],
                response_format={"type":"json_object"},
            )
            fsm_data = _extract_json_block(resp2a.choices[0].message.content or "{}")
            yield f"data: {json.dumps({'stage': 'phase2a_done', 'states': len(fsm_data.get('fsm_states',[])), 'trans': len(fsm_data.get('fsm_transitions',[]))}, ensure_ascii=False)}\n\n"

            # Phase 2b: 数据流
            yield f"data: {json.dumps({'stage': 'phase2b', 'text': '正在推导数据流...'}, ensure_ascii=False)}\n\n"
            fsm_json = json.dumps(fsm_data, ensure_ascii=False)
            dp_sys = NL2IR_PHASE2B_DATAPATH.replace("__BEHAVIOR_SUMMARY__", behavior).replace("__INTERFACE_JSON__", iface_json).replace("__FSM_JSON__", fsm_json)
            resp2b = await _timed_completion(client, "nl2ir.stream.phase2b",
                model=req.model_name, temperature=0.2, max_tokens=8000,
                messages=[{"role":"system","content":dp_sys},{"role":"user","content":req.message}],
                response_format={"type":"json_object"},
            )
            dp_data = _extract_json_block(resp2b.choices[0].message.content or "{}")

            merged = {**phase1_data,
                "interface_def": iface,
                "constraints": phase1_data.get("constraints", {}),
                "timing_fsm": {**(phase1_data.get('timing_fsm') or {}), **fsm_data},
                "control_data_flow": dp_data if isinstance(dp_data, dict) else {},
            }
            _normalize_ir_fields(merged)
            _sanitize_ir_data(merged)
            ir = HardwareIR(**merged)
            yield f"data: {json.dumps({'stage': 'done', 'ir': ir.model_dump(mode='json')}, ensure_ascii=False)}\n\n"

        except Exception as e:
            yield f"data: {json.dumps({**e.payload(), 'text': str(e)} if isinstance(e, UpstreamBusy) else {'stage': 'error', 'text': '模型服务请求失败，请稍后重试。'}, ensure_ascii=False)}\n\n"

        finally:
            if client is not None:
                await client.close()

    return StreamingResponse(event_stream(), media_type="text/event-stream")


class NL2IRSplitRequest(PydanticBaseModel):
    api_url: str
    api_key: str
    api_protocol: Literal["chat_completions", "messages", "responses"] = "chat_completions"
    model_name: str = "deepseek-flash"
    message: str
    interface_def: list = PydanticField(default_factory=list)
    constraints: dict = PydanticField(default_factory=dict)
    module_name: str = 'unnamed_module'
    notes: str = ''
    timing_fsm: dict = PydanticField(default_factory=dict)


@app.post("/api/nl-to-ir-split")
async def nl_to_ir_split(req: NL2IRSplitRequest, _auth=DependsOnAuth):
    """Phase 2 拆分模式：先单独生成 FSM，再单独生成数据流（每个输出信号逐个）"""

    from prompts import NL2IR_SPLIT_FSM_SYSTEM, NL2IR_SPLIT_DATAPATH_SYSTEM
    client = None
    try:
        client = _make_async_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
        # 拆分模式的每个小步骤（FSM/单信号数据流）flash 也要 40~60 秒，给足 90 秒
        fast_client = client.with_options(timeout=90.0, max_retries=0)
        iface_json = json.dumps(req.interface_def, ensure_ascii=False, indent=1)

        # ── Phase 2a: 纯 FSM ──
        fsm_data = {}
        resp = await _timed_completion(fast_client, "nl2ir.split.fsm",
            model=req.model_name, temperature=0.2, max_tokens=6000,
            messages=[
                {"role": "system", "content": NL2IR_SPLIT_FSM_SYSTEM.replace("__INTERFACE_JSON__", iface_json)},
                {"role": "user", "content": f"基于接口定义推导状态机：\n\n原始需求：{req.message}"},
            ],
            response_format={"type": "json_object"},
        )
        raw = (resp.choices[0].message.content or "").strip()
        try:
            fsm_data = _extract_json_block(raw)
            # 规范化状态格式
            if "fsm_states" in fsm_data:
                states = fsm_data["fsm_states"]
                if states and isinstance(states[0], str):
                    fsm_data["fsm_states"] = [{"name": s, "description": ""} for s in states]
        except Exception as e:
            logger.warning(f"Split FSM parse failed: {e}")
            fsm_data = {}

        # ── Phase 2b: 一次调用推导内部寄存器 + 所有输出信号驱动 ──
        # （不按端口逐个：flash 逐个调用每次 40~60s 且看不到全局；
        #   且内部寄存器如 acc/cnt 不在 interface_def 中，只遍历端口永远不会推导到它们）
        fsm_json = json.dumps(fsm_data, ensure_ascii=False) if fsm_data else "{}"
        outputs = [s.get("name", "") for s in req.interface_def if s.get("direction") == "output"]
        datapath_prompt = (
            f"接口定义: {iface_json}\n"
            f"状态机: {fsm_json}\n"
            f"需求: {req.message}\n\n"
            f"请推导：\n"
            f"1. 内部寄存器（如 acc 32-bit 有符号累加器、cnt 8-bit 包计数器等）的更新算式 → data_path_logic\n"
            f"2. 所有输出信号（{', '.join(outputs) if outputs else '全部输出'}）的驱动表达式 → trigger_sources\n"
            f"signal_name 必须严格等于端口名或内部寄存器名，严禁虚构。"
        )
        trigger_sources = []
        data_path_logic = []
        try:
            resp2 = await _timed_completion(fast_client, "nl2ir.split.datapath",
                model=req.model_name, temperature=0.2, max_tokens=8000,
                messages=[
                    {"role": "system", "content": NL2IR_SPLIT_DATAPATH_SYSTEM.replace("__INTERFACE_JSON__", iface_json)},
                    {"role": "user", "content": datapath_prompt},
                ],
                response_format={"type": "json_object"},
            )
            raw2 = (resp2.choices[0].message.content or "").strip()
            d = _extract_json_block(raw2)
            cdf = d.get("control_data_flow", d) if isinstance(d, dict) else {}
            if not isinstance(cdf, dict):
                cdf = {}
            if isinstance(cdf.get("trigger_sources"), list):
                trigger_sources.extend(cdf["trigger_sources"])
            if isinstance(cdf.get("data_path_logic"), list):
                data_path_logic.extend(cdf["data_path_logic"])
            logger.info(f"Split datapath 综合推导: triggers={len(trigger_sources)}, datapath={len(data_path_logic)}")
        except (UpstreamBusy, APIError):
            raise
        except Exception as e:
            logger.warning("Split datapath parse failed: %s", type(e).__name__)

        # ── 合并为完整 IR ──
        merged = {
            "module_name": req.module_name,
            "notes": req.notes,
            "interface_def": req.interface_def,
            "constraints": req.constraints,
            "timing_fsm": {**req.timing_fsm, **fsm_data},
            "control_data_flow": {"trigger_sources": trigger_sources, "data_path_logic": data_path_logic},
        }
        _normalize_ir_fields(merged)
        _sanitize_ir_data(merged)
        ir = HardwareIR(**merged)
        logger.info(f"Split IR parsed: interface={len(ir.interface_def)}, fsm={len(ir.timing_fsm.fsm_states)}, trig={len(ir.control_data_flow.trigger_sources)}")
        return NL2IRResponse(
            status="success",
            ir=ir,
            message=ChatMessage(
                role="assistant",
                content=(
                    f"✅ 拆分模式完成：接口 {len(ir.interface_def)} 个，"
                    f"FSM 状态 {len(ir.timing_fsm.fsm_states)} 个，"
                    f"触发源 {len(ir.control_data_flow.trigger_sources)} 个。\n"
                    f"请检查 IR 是否正确。"
                ),
            ),
        )
    except UpstreamBusy as exc:
        return JSONResponse(exc.payload())
    except (APIError, APIConnectionError, APITimeoutError, AuthenticationError) as e:
        logger.warning("Split upstream error: %s", type(e).__name__)
        return NL2IRResponse(
            status="error",
            message=ChatMessage(role="assistant", content=f"拆分模式 LLM 调用失败: {e}"),
            error_detail="拆分模式失败。若为超时：当前模型（flash 等轻量模型）对复杂需求推导过慢，建议切换到更强模型（如 deepseek-v4-pro）后再试。",
        )


    finally:
        if client is not None:
            await client.close()


# ── 方式 B 继续生成: 保留端口 + 新模型，只跑 Phase 2 ──

class NL2IRPhase2Request(PydanticBaseModel):
    api_url: str
    api_key: str
    api_protocol: Literal["chat_completions", "messages", "responses"] = "chat_completions"
    model_name: str = "deepseek-flash"
    message: str
    interface_def: list = PydanticField(default_factory=list)
    constraints: dict = PydanticField(default_factory=dict)
    module_name: str = 'unnamed_module'
    notes: str = ''
    timing_fsm: dict = PydanticField(default_factory=dict)


@app.post("/api/nl-to-ir-phase2")
async def nl_to_ir_phase2(req: NL2IRPhase2Request, _auth=DependsOnAuth):
    """方式 B：保留 Phase 1 端口，用（更换后的）新模型只跑 Phase 2（FSM + 数据流）"""

    from prompts import NL2IR_PHASE2_SYSTEM, NL2IR_PHASE2_SYSTEM_LITE
    client = None
    try:
        client = _make_async_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
        iface_json = json.dumps(req.interface_def, ensure_ascii=False, indent=1)
        is_lite = 'flash' in req.model_name.lower()
        phase2_sys = (NL2IR_PHASE2_SYSTEM_LITE if is_lite else NL2IR_PHASE2_SYSTEM).replace("__BEHAVIOR_SUMMARY__", req.message).replace("__CONSTRAINTS_JSON__", json.dumps(req.constraints, ensure_ascii=False, indent=1)).replace("__INTERFACE_JSON__", iface_json)
        messages = [
            {"role": "system", "content": phase2_sys},
            {"role": "user", "content": f"请基于上述接口定义，推导时序与数据流逻辑：\n\n原始需求：{req.message}"},
        ]
        resp = await _timed_completion(client, "nl2ir.extract",
            model=req.model_name, messages=messages, temperature=0.2, max_tokens=12000,
            response_format={"type": "json_object"},
        )
        raw = (resp.choices[0].message.content or "").strip()
        phase2_data = _extract_json_block(raw)

        # 规范化：空数组转对象
        tfsm = phase2_data.get("timing_fsm") or {}
        cdf = phase2_data.get("control_data_flow") or {}
        if isinstance(tfsm, list):
            tfsm = {"fsm_states": [], "fsm_transitions": [], "pipeline_stages": 0}
        if isinstance(cdf, list):
            cdf = {"trigger_sources": [], "data_path_logic": []}
        if not isinstance(tfsm, dict): tfsm = {}
        if not isinstance(cdf, dict): cdf = {}

        merged = {
            "module_name": req.module_name,
            "notes": req.notes,
            "interface_def": req.interface_def,
            "constraints": req.constraints,
            "timing_fsm": {**req.timing_fsm, **tfsm},
            "control_data_flow": cdf,
        }
        _normalize_ir_fields(merged)
        _sanitize_ir_data(merged)
        ir = HardwareIR(**merged)
        logger.info(f"Phase2-continue IR parsed: interface={len(ir.interface_def)}, fsm={len(ir.timing_fsm.fsm_states)}, trig={len(ir.control_data_flow.trigger_sources)}")
        return NL2IRResponse(
            status="success",
            ir=ir,
            message=ChatMessage(
                role="assistant",
                content=(
                    f"✅ 基于保留的 {len(ir.interface_def)} 个接口信号，"
                    f"已用新模型完成时序/数据流推导：FSM 状态 {len(ir.timing_fsm.fsm_states)} 个，"
                    f"触发源 {len(ir.control_data_flow.trigger_sources)} 个。\n"
                    f"请检查 IR 是否正确。"
                ),
            ),
        )
    except UpstreamBusy as exc:
        return JSONResponse(exc.payload())
    except (APIError, APIConnectionError, APITimeoutError, AuthenticationError) as e:
        logger.warning("Continue upstream error: %s", type(e).__name__)
        return NL2IRResponse(
            status="error",
            message=ChatMessage(role="assistant", content=f"继续生成失败: {e}"),
            error_detail=str(e),
        )


# ── 意图检查 ──────────────────────────────────────────────

    finally:
        if client is not None:
            await client.close()


def _is_explicit_hardware(message: str) -> bool:
    text = message.lower()
    explicit_hdl = re.search(r"(?:编写|生成|实现|设计|write|generate|implement|design)[\s\S]{0,80}\b(?:verilog|systemverilog|rtl)\b", text)
    module_ports = re.search(r"(?:\bmodule\s+\w+|模块\s*[：:]?\s*\w+)", text) and re.search(r"\b(?:input|output|inout)\b|输入(?:端口|信号)|输出(?:端口|信号)|端口[：:]", text)
    component_request = re.search(r"(?:设计|实现|编写|生成|搭建)[\s\S]{0,40}(?:计数器|寄存器|状态机|脉冲检测器|脉冲检测模块|加法器|乘法器|移位器|时钟分频器|同步器|硬件模块)", text)
    return bool(explicit_hdl or module_ports or component_request)


@app.post("/api/check-intent")
async def check_intent(req: NL2IRRequest, request: Request, _auth=DependsOnAuth):
    from prompts import INTENT_CHECK_SYSTEM
    if _is_explicit_hardware(req.message):
        logger.info("Intent source=local outcome=hardware")
        return {"is_hardware": True, "source": "local"}
    client = _make_async_client(req.api_url, req.api_key, timeout=9.0, api_protocol=req.api_protocol)
    try:
        response = await asyncio.wait_for(_while_connected(request, _timed_completion(client, "intent.check",
            model=req.model_name,
            messages=[
                {"role": "system", "content": INTENT_CHECK_SYSTEM},
                {"role": "user", "content": req.message}
            ],
            max_tokens=200, temperature=0,
        )), timeout=10.0)
        answer = (response.choices[0].message.content or "").strip()
        # 用正则从全文本提取 <result>yes|no</result>，不依赖"最后一行"（容错更强）
        import re
        match = re.search(r'<result>\s*(yes|no)\s*</result>', answer, re.IGNORECASE)
        is_hw = match.group(1).lower() == 'yes' if match else True  # 解析失败默认放行
        logger.info("Intent source=llm outcome=%s", is_hw)
        return {"is_hardware": is_hw, "source": "llm"}
    except (asyncio.TimeoutError, APITimeoutError):
        return {"is_hardware": True, "source": "fallback", "code": "intent_timeout"}
    except UpstreamBusy:
        return {"is_hardware": True, "source": "fallback", "code": "upstream_busy"}
    except APIError as exc:
        auth_error = getattr(exc, "status_code", None) in (401, 403)
        return {"is_hardware": not auth_error, "source": "fallback", "api_error": auth_error,
                "code": "authentication_error" if auth_error else "intent_unavailable"}
    except Exception:
        return {"is_hardware": True, "source": "fallback", "code": "intent_unavailable"}
    finally:
        await client.close()


# ── 第二步: 静态检查 ──────────────────────────────────────────

@app.post("/api/static-check", response_model=StaticCheckResponse)
async def static_check(raw_request: Request, _auth=DependsOnAuth):
    """
    对 HardwareIR 执行本地规则引擎检查，不调用大模型。
    返回结构化的缺陷列表 (fatal + warning)。
    """
    try:
        body = await raw_request.json()
        req = StaticCheckRequest(**body)
    except Exception as e:
        logger.warning(f"StaticCheck request parse error: {e}, body preview: {str(await raw_request.body())[:500]}")
        raise HTTPException(status_code=422, detail=f"Invalid IR data: {e}")
    logger.info(f"StaticCheck: module={req.ir.module_name}")

    checker = StaticChecker(req.ir)
    ctx = checker.run()

    passed = not has_fatal(ctx)
    status = "success" if is_clean(ctx) else ("error" if not passed else "warning")

    # 构造响应消息
    lines: list[str] = []
    if passed and not ctx.warnings:
        lines.append("✅ 静态检查全部通过！可以进入 RTL 生成阶段。")
    elif passed:
        lines.append(f"⚠️ 静态检查有 {len(ctx.warnings)} 个警告（通过但建议关注）：")
        for w in ctx.warnings[:5]:
            lines.append(f"  - [{w.title}] {w.description}")
        lines.append("\n可以选择忽略警告继续，或返回修改 IR。")
    else:
        lines.append(f"❌ 静态检查发现 {len(ctx.fatals)} 个致命缺陷，必须修复后才能继续：")
        for f in ctx.fatals:
            lines.append(f"  - [{f.title}] {f.description}")
            if f.clarification_needed:
                lines.append(f"    建议: {f.clarification_needed}")
        if ctx.warnings:
            lines.append(f"\n此外还有 {len(ctx.warnings)} 个警告。")

    msg_text = "\n".join(lines)

    return StaticCheckResponse(
        status=status,
        defects=ctx.defects,
        fatals=ctx.fatals,
        warnings=ctx.warnings,
        passed=passed,
        message=ChatMessage(role="assistant", content=msg_text),
    )


# ── 自动修复 IR ──────────────────────────────────────────────

@app.post("/api/auto-fix", response_model=AutoFixResponse)
async def auto_fix(req: AutoFixRequest, _auth=DependsOnAuth):
    """
    AI 根据缺陷报告自动修复 HardwareIR。调用 LLM 进行修复。
    """
    logger.info(f"AutoFix: module={req.ir.module_name}, defects={len(req.defects)}")

    try:
        client = _make_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
    except Exception as e:
        return AutoFixResponse(
            status="error",
            message=ChatMessage(role="assistant", content=f"无法创建 LLM 客户端: {e}"),
            error_detail=str(e),
        )

    defect_text = "\n".join(
        f"- [{d.type}] {d.title}: {d.description}"
        + (f"\n  建议: {', '.join(d.suggestions)}" if d.suggestions else "")
        for d in req.defects
    )

    try:
        response = client.chat.completions.create(
            model=req.model_name,
            messages=[
                {"role": "system", "content": AUTO_FIX_SYSTEM},
                {"role": "user", "content": (
                    f"## 当前 HardwareIR\n```json\n{req.ir.model_dump_json(indent=2, exclude_none=True)}\n```\n\n"
                    f"## 缺陷报告\n{defect_text}\n\n"
                    "请输出修复后的完整 HardwareIR JSON："
                )},
            ],
            temperature=0.1,
            max_tokens=4096,
            response_format={"type": "json_object"},
        )
        raw = response.choices[0].message.content or ""
        fixed_ir = _parse_ir_json(raw)

        return AutoFixResponse(
            status="success",
            fixed_ir=fixed_ir,
            message=ChatMessage(role="assistant", content="✅ IR 已自动修复，请检查修改结果。"),
        )
    except ValueError as e:
        return AutoFixResponse(
            status="error",
            message=ChatMessage(role="assistant", content=f"修复后的 JSON 解析失败: {e}"),
            error_detail=str(e),
        )
    except (APIError, APIConnectionError, APITimeoutError, AuthenticationError) as e:
        return AutoFixResponse(
            status="error",
            message=ChatMessage(role="assistant", content=f"LLM API 调用失败: {e}"),
            error_detail=str(e),
        )


# ── 意图检查 ──────────────────────────────────────────────────

@app.post("/api/analyze-fix", response_model=AnalyzeFixResponse)
async def analyze_fix(req: AnalyzeFixRequest, _auth=DependsOnAuth):
    """AI 分析用户自定义的修复方案，给出评估和修改建议"""
    logger.info(f"AnalyzeFix: defect={req.defect.title}")

    try:
        client = _make_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
    except Exception as e:
        return AnalyzeFixResponse(status="error", message=ChatMessage(role="assistant", content=str(e)), error_detail=str(e))

    try:
        response = client.chat.completions.create(
            model=req.model_name,
            messages=[
                {"role": "system", "content": ANALYZE_FIX_SYSTEM},
                {"role": "user", "content": (
                    f"## 当前 IR\n```json\n{req.ir.model_dump_json(indent=2, exclude_none=True)}\n```\n\n"
                    f"## 缺陷\n{req.defect.title}: {req.defect.description}\n\n"
                    f"## 用户方案\n{req.user_solution}\n\n请输出分析 JSON："
                )},
            ],
            temperature=0.2, max_tokens=4096, response_format={"type": "json_object"},
        )
        raw = response.choices[0].message.content or ""
        data = json.loads(raw)

        fixed_ir = None
        if data.get("fixed_ir"):
            try:
                _normalize_ir_fields(data["fixed_ir"])
                fixed_ir = HardwareIR(**data["fixed_ir"])
            except Exception:
                pass

        verdict = data.get("verdict", "unknown")
        emoji = {"good": "✅", "risky": "⚠️", "wrong": "❌"}.get(verdict, "❓")
        msg = f"{emoji} AI 分析: {data.get('analysis', '无分析')}\n\n结论: {verdict} — {data.get('reason', '')}"

        return AnalyzeFixResponse(
            status="success", analysis=data.get("analysis", ""),
            verdict=verdict, fixed_ir=fixed_ir,
            message=ChatMessage(role="assistant", content=msg),
        )
    except Exception as e:
        return AnalyzeFixResponse(status="error", message=ChatMessage(role="assistant", content=str(e)), error_detail=str(e))


class LLMConnectionRequest(PydanticBaseModel):
    api_url: str
    api_key: str
    model_name: str = "deepseek-flash"
    api_protocol: Literal["chat_completions", "messages", "responses"] = "chat_completions"


LLM_PROBE_TIMEOUT = 30.0
LLM_PROBE_MAX_TOKENS = 256


def _connection_failure(code, message, upstream_status=None):
    payload = {"success": False, "code": code, "error": message}
    if upstream_status is not None:
        payload["upstream_status"] = upstream_status
    return JSONResponse(status_code=502, content=payload)


def _connection_error(exc):
    if isinstance(exc, (APITimeoutError, asyncio.TimeoutError)):
        return _connection_failure("timeout", "模型服务请求超时，请稍后重试或检查网络。")
    if isinstance(exc, APIConnectionError):
        return _connection_failure("network_error", "无法连接模型服务，请检查地址、网络或代理。")
    if isinstance(exc, APIStatusError):
        errors = {
            400: ("invalid_parameters", "模型服务拒绝请求参数，请检查协议、模型及 token 预算是否兼容。"),
            401: ("authentication_failed", "模型服务认证失败（401），请检查 API Key。"),
            403: ("permission_denied", "模型服务拒绝访问（403），请检查密钥权限或访问限制。"),
            404: ("model_or_path_not_found", "模型或接口路径不存在（404），请检查模型名称、地址和协议。"),
            429: ("rate_limit_or_quota", "模型服务配额不足或请求过于频繁（429），请检查额度或稍后重试。"),
        }
        code, message = errors.get(exc.status_code, ("upstream_error", "模型服务返回错误，请稍后重试或检查服务状态。"))
        return _connection_failure(code, message, exc.status_code)
    if isinstance(exc, APIError) and isinstance(exc.body, dict):
        details = exc.body.get("incomplete_details") or {}
        if exc.body.get("stop_reason") == "max_tokens" or (isinstance(details, dict) and details.get("reason") == "max_output_tokens"):
            return _connection_failure("token_budget_exhausted", "模型响应耗尽 token 预算，请检查推理模式与模型设置。")
    if isinstance(exc, (ValueError, TypeError)):
        return _connection_failure("invalid_configuration", "无法创建模型请求，请检查地址、密钥和协议配置。")
    return _connection_failure("invalid_response", "模型服务未返回有效响应，请检查协议兼容性或稍后重试。")


@app.post("/api/test-connection")
async def test_connection(req: LLMConnectionRequest, _auth=DependsOnAuth):
    client = None
    try:
        client = _make_async_client(req.api_url, req.api_key, timeout=LLM_PROBE_TIMEOUT, api_protocol=req.api_protocol)
        response = await asyncio.wait_for(client.chat.completions.create(
            model=req.model_name, messages=[{"role": "user", "content": "Reply OK."}],
            max_tokens=LLM_PROBE_MAX_TOKENS,
        ), timeout=LLM_PROBE_TIMEOUT)
        if not response.choices:
            return _connection_failure("empty_response", "模型服务返回空响应，请检查模型与协议兼容性。")
        message = response.choices[0].message
        # A reasoning-only reply still proves authentication, routing and inference work.
        if not (message.content or "").strip() and not (getattr(message, "reasoning_content", None) or "").strip():
            return _connection_failure("empty_response", "模型服务返回空内容，可能已耗尽推理 token 预算，请检查模型设置。")
        return {"success": True}
    except Exception as exc:
        return _connection_error(exc)
    finally:
        if client is not None:
            with contextlib.suppress(Exception):
                await client.close()


@app.post("/api/models")
async def list_models(req: LLMConnectionRequest, _auth=DependsOnAuth):
    client = None
    try:
        client = _make_async_client(req.api_url, req.api_key, timeout=LLM_PROBE_TIMEOUT, api_protocol=req.api_protocol)
        page = await asyncio.wait_for(client.models.list(), timeout=LLM_PROBE_TIMEOUT)
        return {"data": [model.model_dump(exclude_none=True) for model in page.data]}
    except Exception as exc:
        return _connection_error(exc)
    finally:
        if client is not None:
            with contextlib.suppress(Exception):
                await client.close()


# ── AI Chat 助手 (SSE 流式) ─────────────────────────────────

class ChatRequest(PydanticBaseModel):
    api_url: str
    api_key: str
    api_protocol: Literal["chat_completions", "messages", "responses"] = "chat_completions"
    model_name: str = "deepseek-flash"
    messages: list[dict]

@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest, _auth=DependsOnAuth):
    """通用 AI 对话，支持 SSE 流式输出"""
    try:
        client = _make_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
    except Exception as e:
        return JSONResponse(status_code=500, content={"error": str(e)})

    async def generate():
        try:
            stream = client.chat.completions.create(
                model=req.model_name,
                messages=req.messages,
                stream=True,
                temperature=0.7,
                max_tokens=4096,
            )
            for chunk in stream:
                delta = chunk.choices[0].delta if chunk.choices else None
                if delta and delta.content:
                    yield f"data: {json.dumps({'content': delta.content})}\n\n"
            yield f"data: {json.dumps({'done': True})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"})


# ── 自动化验证: Testbench 生成 + 仿真沙盒 ──────────────────

class GenTBRequest(PydanticBaseModel):
    api_url: str
    api_key: str
    api_protocol: Literal["chat_completions", "messages", "responses"] = "chat_completions"
    model_name: str = "deepseek-flash"
    ir: HardwareIR
    rtl_code: str
    tb_code: str = ""
    rtl_language: Literal["verilog", "systemverilog"] = "systemverilog"
    preferred_simulator: Literal["auto", "iverilog", "questa"] = "auto"


class RepairSimRequest(GenTBRequest):
    sim_output: str = ""
    verification_status: str = ""


@app.post("/api/repair-sim")
async def repair_sim(req: RepairSimRequest, _auth=DependsOnAuth):
    """根据仿真编译报错、断言失败或缺失 NEXUSRTL_PASS 自检标记，自动闭环修复 RTL / Testbench"""
    import asyncio
    from simulation import lint_rtl_code
    if not (req.rtl_code or "").strip() and not (req.tb_code or "").strip():
        return {"status": "error", "error_detail": "缺少待修复的 RTL 或 Testbench 代码。"}
    try:
        client = _make_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
        lang_hint = (
            "当前目标标准为标准 Verilog-2001/2005（严禁使用 logic/always_ff/always_comb/$fatal 等 SystemVerilog 语法；失败时打印 NEXUSRTL_FAIL 后调用 $finish）。"
            if req.rtl_language == "verilog"
            else "当前目标标准为 SystemVerilog-2012。"
        )
        sys_prompt = (
            "你是一位资深芯片前端与验证自愈专家。请以 HardwareIR 为唯一规格真值，分析仿真报错或自检未通过原因，精准修复 RTL 和/或 Testbench。\n"
            f"- {lang_hint}\n"
            "- 严禁使用 $system、$fopen、$fwrite、$readmemh 等危险系统任务。\n"
            "- Testbench 必须包含 `$dumpfile(\"dump.vcd\"); $dumpvars(0, <tb_top>);`，按 IR 独立计算期望值校验，失败打印 `NEXUSRTL_FAIL` 并结束，全部自检通过后单独打印一行 `NEXUSRTL_PASS` 并 `$finish;`。\n"
            "- 严格按以下标记格式输出（不要遗漏标记，若某一侧无需改动也请完整原样输出）：\n"
            "<<<SUMMARY>>>\n一句话中文说明定位到的根因与修复动作\n<<<RTL>>>\n```verilog\n完整修复后的 RTL 代码\n```\n<<<TB>>>\n```verilog\n完整修复后的 Testbench 代码\n```"
        )
        user_prompt = (
            f"## 仿真状态\n{req.verification_status or 'failed'}\n\n"
            f"## 仿真/编译报错日志\n```\n{(req.sim_output or '')[-4000:]}\n```\n\n"
            f"## HardwareIR 真值规格\n```json\n{req.ir.model_dump_json(indent=2, exclude_none=True)}\n```\n\n"
            f"## 当前 RTL\n```verilog\n{req.rtl_code}\n```\n\n"
            f"## 当前 Testbench\n```verilog\n{req.tb_code}\n```"
        )
        response = await asyncio.to_thread(
            lambda: client.chat.completions.create(
                model=req.model_name,
                messages=[
                    {"role": "system", "content": sys_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=0.1,
                max_tokens=8192,
            )
        )
        raw = (response.choices[0].message.content or "").strip() if response and response.choices else ""
        m_sum = re.search(r"<<<SUMMARY>>>\s*(.*?)\s*<<<RTL>>>", raw, flags=re.DOTALL)
        m_rtl = re.search(r"<<<RTL>>>\s*(.*?)\s*<<<TB>>>", raw, flags=re.DOTALL)
        m_tb = re.search(r"<<<TB>>>\s*(.*)$", raw, flags=re.DOTALL)

        summary = (m_sum.group(1).strip().splitlines()[0] if m_sum and m_sum.group(1).strip() else "已根据仿真日志闭环修复代码。")
        new_rtl = _extract_verilog(m_rtl.group(1)) if m_rtl else ""
        new_tb = _extract_verilog(m_tb.group(1)) if m_tb else ""

        if not new_rtl or "module" not in new_rtl:
            new_rtl = req.rtl_code
        if not new_tb or "module" not in new_tb:
            new_tb = req.tb_code

        expected_ports = [s.name for s in (req.ir.interface_def or []) if getattr(s, "name", None)]
        rtl_lint = await asyncio.to_thread(lint_rtl_code, new_rtl, req.rtl_language, expected_ports)

        return {
            "status": "success",
            "summary": summary,
            "rtl_code": new_rtl,
            "tb_code": new_tb,
            "rtl_changed": new_rtl.strip() != (req.rtl_code or "").strip(),
            "tb_changed": new_tb.strip() != (req.tb_code or "").strip(),
            "rtl_lint": rtl_lint,
        }
    except Exception as exc:
        logger.warning("repair-sim failed: %s", exc)
        return {"status": "error", "error_detail": str(exc)}

@app.post("/api/generate-tb")
async def generate_tb(req: GenTBRequest, _auth=DependsOnAuth):
    """AI 根据 IR + RTL 自动生成 Testbench（内置空响应重试与代码提取加固）"""
    import asyncio
    from prompts import GENERATE_TB_SYSTEM
    try:
        client = _make_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
        sys_prompt = GENERATE_TB_SYSTEM
        if req.rtl_language == "verilog":
            sys_prompt += (
                "\n\n## Verilog-2001/2005 兼容约束（当前为 Verilog 模式）\n"
                "- 严禁使用 SystemVerilog 专属语法（如 `logic`、`bit`、`always_ff`、`always_comb`、`typedef enum`、`++`、`$`/`$fatal` 等）。\n"
                "- 统一使用标准 Verilog-2001 语法（`reg`、`wire`、`integer`、`always`、`localparam`）。\n"
                "- 检查失败或看门狗超时时，打印 `NEXUSRTL_FAIL` 及原因后调用 `$finish;` 结束仿真（不要使用 `$fatal`）。"
            )

        base_user_prompt = (
            f"## 目标语言\n{req.rtl_language}\n\n"
            f"## HardwareIR\n```json\n{req.ir.model_dump_json(indent=2, exclude_none=True)}\n```\n\n"
            f"## RTL Code\n```verilog\n{req.rtl_code}\n```\n\n请生成完整可运行的 Testbench："
        )

        tb_code = ""
        last_raw = ""
        for attempt in range(2):
            user_prompt = base_user_prompt if attempt == 0 else (
                base_user_prompt
                + "\n\n注意：上一次未提取到有效代码。请保持 Testbench 精炼高效（覆盖复位、典型值与边界/溢出共 16~48 组核心自检即可，不要写冗长注释或大段解释），直接输出完整可运行的 ```verilog ... ``` 代码块。"
            )
            response = await asyncio.to_thread(
                lambda: client.chat.completions.create(
                    model=req.model_name,
                    messages=[
                        {"role": "system", "content": sys_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    temperature=0.1 if attempt == 0 else 0.2,
                    max_tokens=8192 if attempt == 0 else 12000,
                )
            )
            msg = response.choices[0].message if response and response.choices else None
            last_raw = (getattr(msg, "content", None) or "").strip()
            tb_code = _extract_verilog(last_raw)
            if tb_code and re.search(r"\bmodule\b", tb_code):
                break
            logger.warning("generate-tb attempt %d returned empty/invalid TB (raw_len=%d)", attempt + 1, len(last_raw))

        if not tb_code:
            return {
                "status": "error",
                "error_detail": "模型连续 2 次未返回有效 Testbench 代码（可能受限于模型输出长度或思考 token 耗尽），请重试或切换模型。",
            }
        return {"status": "success", "tb_code": tb_code}
    except Exception as e:
        return {"status": "error", "error_detail": str(e)}


@app.get("/api/sim-check")
async def sim_check(_auth=DependsOnAuth):
    """检测系统可用的仿真器"""
    import shutil
    simulators = {}
    # Icarus Verilog
    iv = shutil.which("iverilog")
    vp = shutil.which("vvp")
    simulators["iverilog"] = {"available": iv is not None and vp is not None, "compile": iv, "run": vp}
    # Questa/ModelSim
    qsim = shutil.which("vsim") or shutil.which("questa") or shutil.which("modelsim")
    qlog = shutil.which("vlog")
    simulators["questa"] = {"available": qsim is not None and qlog is not None and shutil.which("vlib") is not None, "compile": qlog, "run": qsim}
    # Verilator
    vl = shutil.which("verilator")
    simulators["verilator"] = {"available": False, "installed": vl is not None, "compile": vl, "run": None}
    # VCS
    vcs = shutil.which("vcs")
    simulators["vcs"] = {"available": False, "installed": vcs is not None, "compile": vcs, "run": shutil.which("simv")}

    available = [k for k, v in simulators.items() if v["available"]]
    return {"simulators": simulators, "available": available, "any_available": len(available) > 0}


@app.post("/api/run-simulation")
async def run_simulation(req: GenTBRequest, _auth=DependsOnAuth):
    """执行仿真，并将运行状态与 TB 自检结果分开返回。"""
    import asyncio
    from simulation import run_simulation_process
    result = await asyncio.to_thread(
        run_simulation_process,
        req.rtl_code,
        req.tb_code,
        rtl_language=req.rtl_language,
        preferred_simulator=req.preferred_simulator,
    )
    vcd_content = result.pop('vcd_content', '')
    if vcd_content:
        try:
            dut_port_names = [s.name for s in (req.ir.interface_def or []) if getattr(s, 'name', None)]
            dut_signed_map = {str(s.name).lower(): bool(getattr(s, 'signed', False)) for s in (req.ir.interface_def or []) if getattr(s, 'name', None)}
            waveform_data = _build_structured_waveform(vcd_content, preferred_names=dut_port_names, signed_map=dut_signed_map)
            if waveform_data:
                result['waveform_data'] = waveform_data
        except Exception as exc:
            logger.warning('Structured VCD parsing failed: %s', exc)
        try:
            result['waveform'] = _generate_waveform_image(vcd_content)
        except Exception as exc:
            logger.warning('Waveform rendering failed: %s', exc)
            result['waveform_notice'] = '仿真日志已保留，波形预览生成失败。'
    return result

# ── VCD 波形渲染 ───────────────────────────────────────────

import io, base64, re

def _parse_vcd_detailed(vcd_text: str):
    """解析 VCD 文本，按 symbol 精确记录每个信号的位宽、模块作用域与跳变序列，并自动重组 Questa/ModelSim 按位拆散的 wire 总线"""
    sym_meta = {}   # {symbol: {"name": str, "width": int, "scope": str, "module_depth": int, "bit_index": int|None}}
    sym_data = {}   # {symbol: [(time, value)]}
    current_time = 0
    scope_stack = []  # [(scope_type, scope_name)]

    for line in vcd_text.split('\n'):
        stripped = line.strip()
        if not stripped:
            continue

        if stripped.startswith('$scope'):
            parts = stripped.split()
            if len(parts) >= 3:
                scope_stack.append((parts[1].lower(), parts[2]))
            continue
        if stripped.startswith('$upscope'):
            if scope_stack:
                scope_stack.pop()
            continue

        if stripped.startswith('#'):
            try:
                current_time = int(stripped[1:])
            except ValueError:
                pass
            continue

        if stripped.startswith('$var'):
            parts = stripped.split()
            if len(parts) >= 5:
                w = int(parts[2]) if parts[2].isdigit() else 1
                sym = parts[3]
                ref_tokens = parts[4:-1] if parts[-1] == '$end' else parts[4:]
                full_ref = ' '.join(ref_tokens).strip()
                if sym and full_ref and full_ref != '$end':
                    bit_index = None
                    if w == 1:
                        m_bit = re.match(r'^([^\[\s]+)\s*\[(\d+)\]$', full_ref)
                        if m_bit:
                            clean_name = m_bit.group(1)
                            bit_index = int(m_bit.group(2))
                        else:
                            clean_name = re.sub(r'\s*\[\d+(?::\d+)?\]$', '', full_ref).split()[0]
                    else:
                        clean_name = re.sub(r'\s*\[\d+(?::\d+)?\]$', '', full_ref).split()[0]

                    scope_path = '.'.join(name for _, name in scope_stack)
                    is_pure_module = all(stype == 'module' for stype, _ in scope_stack)
                    mod_depth = len(scope_stack) if is_pure_module else 0

                    if sym not in sym_meta:
                        sym_meta[sym] = {
                            "name": clean_name,
                            "width": w,
                            "scope": scope_path,
                            "depth": len(scope_stack),
                            "max_depth": mod_depth,
                            "bit_index": bit_index,
                        }
                        sym_data[sym] = []
                    else:
                        if w > sym_meta[sym]["width"]:
                            sym_meta[sym]["width"] = w
                            sym_meta[sym]["bit_index"] = None
                        if mod_depth > sym_meta[sym]["max_depth"]:
                            sym_meta[sym]["max_depth"] = mod_depth
            continue

        if not stripped.startswith('$'):
            # 单比特: 0sym / 1sym / xsym / zsym（支持多字符 VCD symbol）
            m1 = re.match(r'^([01xXzZ])(\S+)$', stripped)
            if m1:
                val_char, sym = m1.group(1), m1.group(2)
                info = sym_meta.get(sym)
                if info and info["width"] == 1:
                    v_low = val_char.lower()
                    val = 1 if v_low == '1' else (0 if v_low == '0' else v_low)
                    seq = sym_data[sym]
                    if not seq or seq[-1][0] != current_time:
                        seq.append((current_time, val))
                    else:
                        seq[-1] = (current_time, val)
                continue

            # 多比特: bxxxx sym
            m2 = re.match(r'^b([01xXzZ]+)\s+(\S+)$', stripped)
            if m2:
                bin_str, sym = m2.group(1), m2.group(2)
                info = sym_meta.get(sym)
                if info:
                    bin_low = bin_str.lower()
                    if 'x' in bin_low:
                        val = 'x'
                    elif 'z' in bin_low:
                        val = 'z'
                    else:
                        try:
                            val = int(bin_low, 2)
                        except ValueError:
                            val = 'x'
                    seq = sym_data[sym]
                    if not seq or seq[-1][0] != current_time:
                        seq.append((current_time, val))
                    else:
                        seq[-1] = (current_time, val)
                continue

    # 自动重组 Questa/ModelSim 按位拆散的多比特 wire 向量（如 sum [3], sum [2], sum [1], sum [0]）
    bit_groups = {}  # {(scope, name): {bit_idx: (sym, meta)}}
    for sym, meta in sym_meta.items():
        b_idx = meta.get("bit_index")
        if b_idx is not None and sym_data.get(sym):
            key = (meta["scope"], meta["name"])
            if key not in bit_groups:
                bit_groups[key] = {}
            if b_idx not in bit_groups[key]:
                bit_groups[key][b_idx] = (sym, meta)

    merged_syms = set()
    synthetic_buses = []
    for (scope, name), bits_map in bit_groups.items():
        if len(bits_map) < 2:
            continue
        indices = sorted(bits_map.keys())
        min_idx, max_idx = indices[0], indices[-1]
        width = max_idx - min_idx + 1
        max_mod_depth = max(m.get("max_depth", 0) for _, m in bits_map.values())

        # 收集所有位的变化时刻并按时间合并成整型/不定态序列
        all_times = sorted({t for b_sym, _ in bits_map.values() for t, _ in sym_data.get(b_sym, [])})
        cursors = {idx: 0 for idx in indices}
        cur_vals = {idx: 'x' for idx in indices}
        bus_pts = []
        for t in all_times:
            for idx in indices:
                b_sym = bits_map[idx][0]
                seq = sym_data[b_sym]
                c = cursors[idx]
                while c < len(seq) and seq[c][0] <= t:
                    cur_vals[idx] = seq[c][1]
                    c += 1
                cursors[idx] = c
            vals_now = [cur_vals[idx] for idx in indices]
            if any(v == 'x' for v in vals_now):
                bus_val = 'x'
            elif any(v == 'z' for v in vals_now):
                bus_val = 'z'
            else:
                acc = 0
                for idx in indices:
                    if cur_vals[idx] == 1:
                        acc |= (1 << (idx - min_idx))
                bus_val = acc
            if not bus_pts or bus_pts[-1][1] != bus_val or len(bus_pts) == 1:
                bus_pts.append((t, bus_val))

        if bus_pts:
            for b_sym, _ in bits_map.values():
                merged_syms.add(b_sym)
            synthetic_buses.append({
                "name": name,
                "width": width,
                "scope": scope,
                "max_depth": max_mod_depth,
                "points": bus_pts,
            })

    # 按信号名去重：优先选择有跳变且位宽更大（非单比特片段）的 symbol，且优先纯 module DUT 层
    by_name = {}
    for bus in synthetic_buses:
        pts = bus["points"]
        name = bus["name"]
        existing = by_name.get(name)
        score = (len(pts) > 1, bus["width"], bus["max_depth"] >= 2, len(pts))
        if existing is None or score > existing["score"]:
            by_name[name] = {**bus, "score": score}

    for sym, meta in sym_meta.items():
        if sym in merged_syms:
            continue
        pts = sym_data.get(sym, [])
        if not pts:
            continue
        name = meta["name"]
        existing = by_name.get(name)
        score = (len(pts) > 1, meta["width"], meta.get("max_depth", 0) >= 2, len(pts))
        if existing is None or score > existing["score"]:
            by_name[name] = {
                "name": name,
                "width": meta["width"],
                "scope": meta["scope"],
                "max_depth": meta.get("max_depth", meta.get("depth", 0)),
                "points": pts,
                "score": score,
            }
    return by_name


def _build_structured_waveform(vcd_text: str, preferred_names=None, max_signals: int = 10, max_points: int = 800, signed_map=None):
    """构建前端 Logic Analyzer 所需的结构化波形数据（优先展示 DUT 端口，过滤 TB 辅助变量，避免截断后半段时序）"""
    by_name = _parse_vcd_detailed(vcd_text)
    if not by_name:
        return None

    preferred_lower = [str(n).lower() for n in (preferred_names or []) if n]
    preferred_rank = {name: idx for idx, name in enumerate(preferred_lower)}

    all_items = list(by_name.values())
    active_candidates = [
        item for item in all_items
        if len(item["points"]) > 1 or any(v in ('x', 'z') for _, v in item["points"])
    ]
    if not active_candidates:
        active_candidates = all_items

    # 优先从全量 VCD 信号中按 IR 端口顺序匹配 DUT 端口（含常量复位/使能信号），避免混入 TB 临时变量
    dut_sigs = [item for item in all_items if item["name"].lower() in preferred_rank]
    dut_sigs.sort(key=lambda c: preferred_rank[c["name"].lower()])

    # 常见 Testbench 内部辅助变量黑名单
    tb_noise = {
        'i', 'j', 'k', 'idx', 'checks', 'errors', 'err_cnt', 'pass_cnt', 'fail_cnt',
        'pass_count', 'fail_count', 'seed', 'ev', 'eb', 'tag', 'expected', 'exp',
        'msg', 'test_cnt', 'cycle', 'a_ext', 'b_ext', 'ta', 'tb', 'te', 'tc',
    }
    dut_scoped = [
        c for c in active_candidates
        if c["name"].lower() not in preferred_rank
        and c.get("max_depth", 0) >= 2
        and c["name"].lower() not in tb_noise
    ]
    other_sigs = [
        c for c in active_candidates
        if c["name"].lower() not in preferred_rank
        and c.get("max_depth", 0) < 2
        and c["name"].lower() not in tb_noise
    ]
    noise_sigs = [
        c for c in active_candidates
        if c["name"].lower() not in preferred_rank and c["name"].lower() in tb_noise
    ]

    if dut_sigs:
        # 已匹配到 IR 接口定义的 DUT 端口时，纯粹只展示 DUT 端口，彻底杜绝 TB 临时/task 变量混入
        selected = dut_sigs[:max_signals]
    elif dut_scoped:
        selected = dut_scoped[:max_signals]
    else:
        selected = other_sigs[:max_signals] or noise_sigs[:max_signals]

    max_t = max((t for s in selected for t, _ in s["points"]), default=0)
    end_time = max(max_t + max(10, int(max_t * 0.02)), 20)

    # 统计被测端口比特翻转覆盖率（Toggle Coverage：每个比特位是否同时经历过 0 与 1）
    total_bits = 0
    toggled_bits = 0
    total_transitions = 0
    for s in selected:
        w = max(1, int(s.get('width') or 1))
        pts = s.get('points') or []
        total_transitions += max(0, len(pts) - 1)
        # 仅统计正常有限位宽信号（排除超大字符串辅助寄存器）
        if w > 128:
            continue
        mask = (1 << w) - 1
        seen_0 = 0
        seen_1 = 0
        for _, v in pts:
            if isinstance(v, int):
                uv = v & mask
                seen_1 |= uv
                seen_0 |= ((~uv) & mask)
        total_bits += w
        toggled_bits += bin(seen_0 & seen_1).count('1')

    coverage = {
        'total_bits': total_bits,
        'toggled_bits': toggled_bits,
        'toggle_pct': round(100.0 * toggled_bits / total_bits, 1) if total_bits > 0 else 0.0,
        'transitions': total_transitions,
    }

    # 统一共享时间轴抽样：所有信号严格在同一组同步时间戳上取值，彻底消除按各自索引抽样导致的跨信号 1 周期错位
    all_times = sorted({t for s in selected for t, _ in (s.get('points') or [])})
    if len(all_times) <= max_points:
        shared_times = None
    else:
        step = (len(all_times) - 1) / (max_points - 1)
        shared_times = [all_times[int(round(i * step))] for i in range(max_points)]

    def compress_points(pts):
        if shared_times is None:
            return [{'t': t, 'v': v} for t, v in pts]
        if not pts:
            return []
        sampled = []
        cursor = 0
        cur_val = pts[0][1]
        n_pts = len(pts)
        for t in shared_times:
            while cursor < n_pts and pts[cursor][0] <= t:
                cur_val = pts[cursor][1]
                cursor += 1
            if not sampled or sampled[-1]['v'] != cur_val:
                sampled.append({'t': t, 'v': cur_val})
        return sampled

    return {
        'end_time': end_time,
        'coverage': coverage,
        'signals': [
            {
                'name': s['name'],
                'width': s['width'],
                'signed': bool((signed_map or {}).get(str(s['name']).lower(), False)),
                'points': compress_points(s['points']),
            }
            for s in selected
        ],
    }


def _parse_vcd_signals(vcd_text: str):
    """兼容旧版调用：返回 {name: [(time, value)]}"""
    by_name = _parse_vcd_detailed(vcd_text)
    return {name: item["points"] for name, item in by_name.items()}


def _generate_waveform_image(vcd_text: str) -> str:
    """从 VCD 文本生成暗色波形图，返回 Base64 字符串（标注 X 不定态 / Z 高阻态）"""
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    data = _parse_vcd_signals(vcd_text)
    if not data:
        return ""

    # 选取有跳变或含不定态/高阻态的信号（最多8个）
    signal_names = [
        name for name, vals in data.items()
        if len(vals) > 1 or any(v[1] in ('x', 'z') for v in vals)
    ][:8]
    if not signal_names:
        return ""

    # 暗色主题设置
    plt.style.use('dark_background')
    fig, axes = plt.subplots(len(signal_names), 1, figsize=(12, 2.5 * len(signal_names)), sharex=True)
    if len(signal_names) == 1:
        axes = [axes]

    fig.patch.set_facecolor('#0f172a')
    global_max_time = max(
        (v[0] for name in signal_names for v in data.get(name, [])),
        default=0,
    )
    end_time = global_max_time + 100

    for ax, name in zip(axes, signal_names):
        vals = sorted(data.get(name, []), key=lambda v: v[0])
        if not vals:
            continue

        num_vals = [v[1] for v in vals if isinstance(v[1], (int, float)) and v[1] >= 0]
        if num_vals:
            y_min, y_max = min(num_vals), max(num_vals)
            if y_min == y_max:
                y_lo, y_hi = (0.0, 1.0) if y_min in (0, 1) else (y_min - 0.5, y_max + 0.5)
            else:
                y_lo, y_hi = float(y_min), float(y_max)
        else:
            y_lo, y_hi = 0.0, 1.0
        y_mid = (y_lo + y_hi) / 2.0
        y_pad = 0.15 * max(y_hi - y_lo, 1.0)

        seg_times: list[int] = []
        seg_vals: list[float] = []

        def _flush_segment():
            if len(seg_times) >= 2:
                ax.step(seg_times, seg_vals, where='post', color='#22d3ee', linewidth=1.5)
            seg_times.clear()
            seg_vals.clear()

        for idx, (t0, val) in enumerate(vals):
            t1 = vals[idx + 1][0] if idx + 1 < len(vals) else end_time
            if t1 < t0:
                t1 = t0
            if val in ('x', 'z'):
                _flush_segment()
                if t1 > t0:
                    if val == 'x':
                        ax.axvspan(t0, t1, color='#ef4444', alpha=0.28, hatch='///', edgecolor='#f87171', linewidth=0.6)
                        if (t1 - t0) >= end_time * 0.03:
                            ax.text((t0 + t1) / 2.0, y_mid, 'X', color='#fca5a5', fontsize=8, fontweight='bold', ha='center', va='center')
                    else:
                        ax.axvspan(t0, t1, color='#f59e0b', alpha=0.22)
                        ax.hlines(y_mid, t0, t1, colors='#fbbf24', linestyles='--', linewidth=1.2)
                        if (t1 - t0) >= end_time * 0.03:
                            ax.text((t0 + t1) / 2.0, y_mid, 'Z', color='#fde68a', fontsize=8, fontweight='bold', ha='center', va='center')
            elif isinstance(val, (int, float)) and val >= 0:
                if not seg_times:
                    seg_times.append(t0)
                    seg_vals.append(val)
                elif seg_times[-1] != t0 or seg_vals[-1] != val:
                    seg_times.append(t0)
                    seg_vals.append(val)
                if t1 > t0:
                    seg_times.append(t1)
                    seg_vals.append(val)
        _flush_segment()

        ax.set_ylim(y_lo - y_pad, y_hi + y_pad)

        # 样式
        ax.set_facecolor('#0f172a')
        ax.set_ylabel(name, color='#e2e8f0', fontsize=9, rotation=0, labelpad=60)
        ax.tick_params(colors='#64748b', labelsize=8)
        ax.grid(True, alpha=0.15, color='#334155')
        ax.spines['top'].set_visible(False)
        ax.spines['right'].set_visible(False)
        ax.spines['bottom'].set_color('#334155')
        ax.spines['left'].set_color('#334155')

    # 时间轴标签
    ax_time = axes[-1] if len(signal_names) > 1 else axes[0]
    unit = 'ns'
    divisor = 1000
    ax_time.set_xlabel(f'时间 ({unit})', color='#64748b')
    # 将原始时间单位转换为 ns
    def tick_formatter(x, _):
        return f'{x/divisor:.0f}'
    ax_time.xaxis.set_major_formatter(plt.FuncFormatter(tick_formatter))

    plt.tight_layout(pad=0.5)

    # 转 Base64
    buf = io.BytesIO()
    fig.savefig(buf, format='png', dpi=120, bbox_inches='tight', facecolor='#0f172a')
    buf.seek(0)
    img_base64 = base64.b64encode(buf.read()).decode('utf-8')
    plt.close(fig)
    buf.close()

    return f"data:image/png;base64,{img_base64}"


@app.get("/api/waveform/{sim_id}")
async def get_waveform(sim_id: str, _auth=DependsOnAuth):
    """根据仿真 ID 获取波形图（当前简化：直接从最新 VCD 生成）"""
    # 简化实现：直接返回固定提示
    return {"status": "ok", "message": "波形图需仿真后生成"}


# ── 第三步: IR → RTL (SSE 流式) ──────────────────────────────

@app.post("/api/generate-rtl")
async def generate_rtl(req: GenerateRTLRequest, _auth=DependsOnAuth):
    """
    根据已验证的 HardwareIR 生成可综合 Verilog RTL 代码。

    - stream=true (默认): 返回 SSE 流式响应
    - stream=false: 返回完整 JSON
    """
    logger.info(f"GenerateRTL: module={req.ir.module_name}, stream={req.stream}")

    # Every public generation entry must validate the submitted IR before any LLM call.
    ctx = StaticChecker(req.ir).run()
    if has_fatal(ctx):
        return JSONResponse(status_code=422, content={
            'status': 'error', 'stage': 'static-check',
            'error_detail': '当前 IR 存在致命缺陷，请修复并重新检查后生成。',
            'defects': [d.model_dump() for d in ctx.defects],
            'fatals': [d.model_dump() for d in ctx.fatals],
        })

    if req.stream:
        return StreamingResponse(
            _generate_rtl_stream(req),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )
    else:
        # 非流式
        try:
            client = _make_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
        except Exception as e:
            return GenerateRTLResponse(
                rtl_language=req.rtl_language,
                status="error",
                message=ChatMessage(role="assistant", content=f"无法创建 LLM 客户端: {e}"),
                error_detail=str(e),
            )

        try:
            response = client.chat.completions.create(
                model=req.model_name,
                messages=[
                    {"role": "system", "content": build_rtl_system_prompt(req.rtl_language)},
                    {"role": "user", "content": _build_rtl_user_prompt(req.ir, req.extra_instruction, req.rtl_language)},
                ],
                temperature=0.1,
                max_tokens=8192,
            )
            raw = response.choices[0].message.content or ""
            rtl_code = _extract_verilog(raw)
            rtl_code, rtl_lint = await _post_rtl_verify_and_heal(client, req, rtl_code)

            return GenerateRTLResponse(
                rtl_language=req.rtl_language,
                status="success",
                rtl_code=rtl_code,
                rtl_lint=rtl_lint,
                module_name=req.ir.module_name,
                message=ChatMessage(
                    role="assistant",
                    content=f"RTL 代码已生成，模块: {req.ir.module_name}，共 {len(rtl_code)} 字符。",
                ),
            )

        except (APIError, APIConnectionError, APITimeoutError, AuthenticationError) as e:
            logger.error(f"LLM API error: {e}")
            return GenerateRTLResponse(
                rtl_language=req.rtl_language,
                status="error",
                message=ChatMessage(role="assistant", content=f"RTL 生成失败: {e}"),
                error_detail=str(e),
            )


@app.post("/api/generate-direct-rtl")
async def generate_direct_rtl(req: NL2IRRequest, _auth=DependsOnAuth):
    """从自然语言直接生成 RTL，不创建 IR，也不执行 IR 静态检查。"""
    logger.info("GenerateDirectRTL: request received")
    try:
        client = _make_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
        response = client.chat.completions.create(
            model=req.model_name,
            messages=[
                {"role": "system", "content": build_rtl_system_prompt(req.rtl_language, direct=True)},
                {"role": "user", "content": build_direct_rtl_user_prompt(req.message, req.extra_instruction, req.rtl_language)},
            ],
            temperature=0.1,
            max_tokens=8192,
        )
        rtl_code = _extract_verilog(response.choices[0].message.content or "")
        if not rtl_code:
            raise ValueError("模型没有返回 RTL 代码")
        return GenerateRTLResponse(
            rtl_language=req.rtl_language,
            status="success",
            rtl_code=rtl_code,
            message=ChatMessage(role="assistant", content=f"直接 RTL 已生成，共 {len(rtl_code)} 字符。"),
        )
    except (APIError, APIConnectionError, APITimeoutError, AuthenticationError, ValueError) as e:
        logger.error(f"Direct RTL error: {e}")
        return GenerateRTLResponse(
            rtl_language=req.rtl_language,
            status="error",
            message=ChatMessage(role="assistant", content=f"直接 RTL 生成失败: {e}"),
            error_detail=str(e),
        )


async def _post_rtl_verify_and_heal(client, req: GenerateRTLRequest, rtl_code: str):
    """对生成的 RTL 执行确定性端口/语法预检（含 iverilog -t null），若未通过则自动触发 1 次静默纠错"""
    import asyncio
    from simulation import lint_rtl_code
    expected_ports = [s.name for s in (req.ir.interface_def or []) if getattr(s, "name", None)]
    lint = await asyncio.to_thread(lint_rtl_code, rtl_code, req.rtl_language, expected_ports)
    if lint.get("passed"):
        return rtl_code, lint

    try:
        fix_prompt = (
            f"上一轮生成的 RTL 未通过语法与接口预检，报错如下：\n```\n{lint.get('errors', '')}\n```\n\n"
            f"请严格对照 HardwareIR 修复上述问题并输出完整可编译的 ```verilog ... ``` 代码块：\n"
            f"## HardwareIR\n```json\n{req.ir.model_dump_json(indent=2, exclude_none=True)}\n```\n\n"
            f"## 待修复 RTL\n```verilog\n{rtl_code}\n```"
        )
        resp = await asyncio.to_thread(
            lambda: client.chat.completions.create(
                model=req.model_name,
                messages=[
                    {"role": "system", "content": build_rtl_system_prompt(req.rtl_language)},
                    {"role": "user", "content": fix_prompt},
                ],
                temperature=0.05,
                max_tokens=8192,
            )
        )
        repaired = _extract_verilog((resp.choices[0].message.content or "") if resp and resp.choices else "")
        if repaired and "module" in repaired:
            lint2 = await asyncio.to_thread(lint_rtl_code, repaired, req.rtl_language, expected_ports)
            lint2["auto_repaired"] = True
            if lint2.get("passed"):
                return repaired, lint2
    except Exception as exc:
        logger.warning("Post-RTL auto-repair skipped: %s", exc)
    return rtl_code, lint


async def _generate_rtl_stream(req: GenerateRTLRequest) -> AsyncGenerator[str, None]:
    """SSE 流式生成 RTL 代码"""
    try:
        client = _make_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
    except Exception as e:
        yield f"data: {json.dumps({'error': str(e)})}\n\n"
        yield f"data: {json.dumps({'done': True})}\n\n"
        return

    accumulated = ""
    try:
        stream = client.chat.completions.create(
            model=req.model_name,
            messages=[
                {"role": "system", "content": build_rtl_system_prompt(req.rtl_language)},
                {"role": "user", "content": _build_rtl_user_prompt(req.ir, req.extra_instruction, req.rtl_language)},
            ],
            temperature=0.1,
            max_tokens=8192,
            stream=True,
        )

        for chunk in stream:
            delta = chunk.choices[0].delta if chunk.choices else None
            if delta is None:
                continue
            content = delta.content or ""
            if content:
                accumulated += content
                yield f"data: {json.dumps({'content': content})}\n\n"

        # 流结束，执行 Post-RTL 语法/端口预检（若异常则自动静默纠错一次）并发送完整代码和 done 标记
        clean_code = _extract_verilog(accumulated)
        clean_code, rtl_lint = await _post_rtl_verify_and_heal(client, req, clean_code)
        yield f"data: {json.dumps({'done': True, 'rtl_code': clean_code, 'rtl_lint': rtl_lint, 'rtl_language': req.rtl_language, 'module_name': req.ir.module_name, 'total_chars': len(clean_code)})}\n\n"

    except (APIError, APIConnectionError, APITimeoutError, AuthenticationError) as e:
        logger.error(f"Stream error: {e}")
        yield f"data: {json.dumps({'error': str(e)})}\n\n"
        yield f"data: {json.dumps({'done': True})}\n\n"


# ── 一体化端点: 三步一次完成 ──────────────────────────────────

@app.post("/api/generate")
async def generate_all_in_one(req: NL2IRRequest, _auth=DependsOnAuth):
    """
    一体化端点: NL → IR → 静态检查 → RTL (SSE 流式)。

    做事方式：
    1. 调用 LLM 提取 HardwareIR
    2. 执行静态检查
    3. 如果有 Fatal, 返回错误，不生成 RTL
    4. 如果通过, 流式返回 RTL + IR
    """
    logger.info(f"Generate all-in-one: model={req.model_name}")

    # Step 1: NL → IR（复用两阶段提取；异步客户端避免阻塞事件循环）
    client = None
    try:
        client = _make_async_client(req.api_url, req.api_key, api_protocol=req.api_protocol)
        ir = await _nl_to_ir_two_phase(client, req.model_name, req.message)
    except UpstreamBusy as exc:
        return JSONResponse(exc.payload())
    except ValueError as e:
        return JSONResponse(
            status_code=422,
            content={
                "status": "error",
                "stage": "nl-to-ir",
                "error_detail": str(e),
                "message": {
                    "role": "assistant",
                    "content": f"IR 提取失败: {e}",
                    "timestamp": time.time(),
                },
            },
        )
    except (APIError, APIConnectionError, APITimeoutError, AuthenticationError) as e:
        return JSONResponse(
            status_code=502,
            content={
                "status": "error",
                "stage": "nl-to-ir",
                "error_detail": str(e),
                "message": {
                    "role": "assistant",
                    "content": f"LLM API 错误: {e}",
                    "timestamp": time.time(),
                },
            },
        )
    finally:
        if client is not None:
            await client.close()

    # Step 2: 静态检查
    checker = StaticChecker(ir)
    ctx = checker.run()

    if has_fatal(ctx):
        return JSONResponse(
            status_code=422,
            content={
                "status": "error",
                "stage": "static-check",
                "ir": ir.model_dump(),
                "defects": [d.model_dump() for d in ctx.defects],
                "fatals": [d.model_dump() for d in ctx.fatals],
                "warnings": [d.model_dump() for d in ctx.warnings],
                "message": {
                    "role": "assistant",
                    "content": (
                        f"静态检查未通过: {len(ctx.fatals)} 个致命缺陷。"
                        f"请修改需求后重试。\n"
                        + "\n".join(f"- {f.title}: {f.clarification_needed}" for f in ctx.fatals)
                    ),
                    "timestamp": time.time(),
                },
            },
        )

    # Step 3: IR → RTL (SSE 流式)
    gen_req = GenerateRTLRequest(
        api_url=req.api_url,
        api_key=req.api_key,
        api_protocol=req.api_protocol,
        model_name=req.model_name,
        ir=ir,
        stream=True,
        extra_instruction=req.extra_instruction,
        rtl_language=req.rtl_language,
    )

    return StreamingResponse(
        _generate_all_in_one_stream(gen_req, ir, ctx),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


async def _generate_all_in_one_stream(
    gen_req: GenerateRTLRequest,
    ir: HardwareIR,
    ctx,
) -> AsyncGenerator[str, None]:
    """一体化端点的 SSE 流：先发 IR 元数据，再发 RTL 流"""
    # 先发送 IR 和检查结果元数据
    meta = {
        "stage": "meta",
        "rtl_language": gen_req.rtl_language,
        "ir": ir.model_dump(),
        "warnings_count": len(ctx.warnings),
        "warnings": [w.model_dump() for w in ctx.warnings[:3]],
    }
    yield f"data: {json.dumps(meta, ensure_ascii=False)}\n\n"

    # 再流式发送 RTL
    async for chunk in _generate_rtl_stream(gen_req):
        yield chunk


# ── 辅助: 生成 JWT token (开发用) ─────────────────────────────

@app.post("/api/auth/token")
async def auth_token(username: str = "", password: str = ""):
    """
    简易认证端点，返回 JWT token（仅当 JWT_SECRET 已设置时）。

    开发阶段如果未设置 JWT_SECRET，直接返回成功。
    """
    if SKIP_AUTH:
        return {"token": "dev-mode-no-auth-needed", "message": "开发模式 — 无需认证"}

    # 简单验证: 从环境变量读取允许的用户
    expected_user = os.getenv("AUTH_USERNAME", "admin")
    expected_pass = os.getenv("AUTH_PASSWORD", "nexusrtl")

    if username != expected_user or password != expected_pass:
        raise HTTPException(status_code=401, detail="用户名或密码错误")

    from jose import jwt as jose_jwt
    payload = {"sub": username, "iat": int(time.time()), "exp": int(time.time()) + 86400}
    token = jose_jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return {"token": token, "message": "认证成功"}


# ── 全局异常处理 ──────────────────────────────────────────────

@app.exception_handler(ValueError)
async def value_error_handler(request: Request, exc: ValueError):
    """统一拦截数据校验错误，返回结构化中文提示"""
    logger.warning(f"ValueError on {request.url}: {exc}")
    return JSONResponse(
        status_code=422,
        content={
            "status": "error",
            "error_detail": str(exc),
            "message": {
                "role": "assistant",
                "content": f"数据校验失败：{exc}",
                "timestamp": time.time(),
            },
        },
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception(f"Unhandled exception on {request.url}")
    return JSONResponse(
        status_code=500,
        content={
            "status": "error",
            "error_detail": str(exc),
            "message": {
                "role": "system",
                "content": f"服务器内部错误: {exc}",
                "timestamp": time.time(),
            },
        },
    )


# ═══════════════════════════════════════════════════════════════
# 入口
# ═══════════════════════════════════════════════════════════════

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", "8080"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
else:
    # Docker 模式下挂载前端静态文件
    if os.path.exists("static"):
        app.mount("/", StaticFiles(directory="static", html=True), name="static")
