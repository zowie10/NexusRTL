"""
NexusRTL Backend — FastAPI 应用

三步处理流:
  1. NL → IR  (大模型结构化提取)
  2. 静态检查 (本地规则引擎拦截)
  3. IR → RTL (大模型代码生成, 支持 SSE 流式)

BYOK 模式 — 前端每次请求自带 api_url / api_key / model_name
"""

from __future__ import annotations

import json
import logging
import os
import re
import time
from typing import AsyncGenerator, Optional

from fastapi import FastAPI, HTTPException, Request, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from openai import OpenAI, APIError, APIConnectionError, APITimeoutError, AuthenticationError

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
    SYSTEM_PROMPT_NL2IR,
    SYSTEM_PROMPT_GENERATE_RTL,
    SYSTEM_PROMPT_AUTO_FIX,
    SYSTEM_PROMPT_ANALYZE_FIX,
    HARDWARE_IR_JSON_SCHEMA,
)
from static_checker import StaticChecker, has_fatal, is_clean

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
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
        "http://localhost:8080",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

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

def _make_client(api_url: str, api_key: str, timeout: float = 120.0) -> OpenAI:
    """根据前端提供的 api_url / api_key 动态创建 OpenAI 客户端"""
    # 确保 base_url 以 /v1 结尾（兼容用户输入）
    base_url = api_url.rstrip("/")
    if not base_url.endswith("/v1"):
        if "/v1" not in base_url:
            base_url = base_url + "/v1"
    return OpenAI(base_url=base_url, api_key=api_key, timeout=timeout)


def _build_nl2ir_user_prompt(message: str, extra: str = "") -> str:
    """构造 NL→IR 的用户提示词"""
    schema_block = HARDWARE_IR_JSON_SCHEMA.strip()
    prompt = f"""请将以下硬件需求提取为 HardwareIR JSON。

## 期望的 JSON Schema
```json
{schema_block}
```

## 用户需求
{message}
"""
    if extra:
        prompt += f"\n## 额外约束\n{extra}\n"
    prompt += "\n现在请只输出 JSON："
    return prompt


def _build_rtl_user_prompt(ir: HardwareIR, extra: str = "") -> str:
    """构造 IR→RTL 的用户提示词"""
    ir_json = ir.model_dump_json(indent=2, exclude_none=True)
    prompt = f"""请根据以下 HardwareIR 生成可综合的 Verilog RTL 代码。

## HardwareIR
```json
{ir_json}
```
"""
    if extra:
        prompt += f"\n## 额外要求\n{extra}\n"
    prompt += "\n现在请输出纯 Verilog 代码（不要 markdown 标记）："
    return prompt


def _extract_verilog(text: str) -> str:
    """从 LLM 输出中提取纯 Verilog 代码（去掉 markdown 标记）"""
    # 尝试匹配 ```verilog ... ``` 或 ``` ... ```
    pattern = r"```(?:verilog|systemverilog|sv)?\s*\n(.*?)```"
    match = re.search(pattern, text, re.DOTALL | re.IGNORECASE)
    if match:
        return match.group(1).strip()
    # 如果没有 markdown 标记，返回原文本
    return text.strip()


def _parse_ir_json(raw_json: str) -> HardwareIR:
    """将 LLM 返回的 JSON 字符串解析为 HardwareIR，失败抛出 ValueError"""

    # 预处理：移除 markdown 代码块标记
    cleaned = raw_json.strip()
    cleaned = re.sub(r"^```(?:json)?\s*\n?", "", cleaned)
    cleaned = re.sub(r"\n?\s*```\s*$", "", cleaned)

    # 尝试直接解析
    for attempt in range(2):
        try:
            data = json.loads(cleaned)
            _normalize_ir_fields(data)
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

    raise ValueError(f"JSON 解析失败: {raw_json[:500]}")


def _repair_json(text: str) -> str:
    """修复 LLM 常见的 JSON 格式错误"""
    # 移除对象/数组中最后一个元素后面的逗号 (trailing comma)
    text = re.sub(r",\s*([}\]])", r"\1", text)
    # 修复行末缺失逗号：如果一行以 " 或数字结束，下一行以 " 或 { 开始，中间缺逗号
    text = re.sub(r'"\s*\n\s*"', '",\n"', text)
    return text


def _normalize_ir_fields(data: dict) -> dict:
    """将前端可能的字段名映射到 HardwareIR 字段，并修复常见类型错误"""
    # 修复 constraints 中的类型问题
    if "constraints" in data and isinstance(data["constraints"], dict):
        c = data["constraints"]
        # reset_value 必须是字符串
        if "reset_value" in c and not isinstance(c["reset_value"], str):
            c["reset_value"] = str(c["reset_value"])
        # 修复 interface_def 中的 width 类型（LLM 可能返回字符串）
    if "interface_def" in data:
        for item in data["interface_def"]:
            if "width" in item and not isinstance(item["width"], int):
                try:
                    item["width"] = int(item["width"])
                except (ValueError, TypeError):
                    item["width"] = 0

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
                    if "logic_expr" in dp and "expression" not in dp:
                        dp["expression"] = dp.pop("logicExpr")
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


# ═══════════════════════════════════════════════════════════════
# 路由
# ═══════════════════════════════════════════════════════════════

# ── 健康检查 ──────────────────────────────────────────────────

@app.get("/api/health")
async def health():
    return {"status": "ok", "service": "NexusRTL", "version": "0.1.0"}


# ── 第一步: NL → IR ───────────────────────────────────────────

@app.post("/api/nl-to-ir", response_model=NL2IRResponse)
async def nl_to_ir(req: NL2IRRequest, _auth=DependsOnAuth):
    """
    将自然语言硬件需求提取为结构化的 HardwareIR。

    BYOK 模式 — 由前端提供 LLM API 地址、Key 和模型名。
    """
    logger.info(f"NL→IR: model={req.model_name}, msg_len={len(req.message)}")
    start_ts = time.time()

    try:
        client = _make_client(req.api_url, req.api_key)
    except Exception as e:
        logger.error(f"Failed to create LLM client: {e}")
        return NL2IRResponse(
            status="error",
            message=ChatMessage(role="assistant", content=f"无法创建 LLM 客户端: {e}"),
            error_detail=str(e),
        )

    try:
        response = client.chat.completions.create(
            model=req.model_name,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT_NL2IR},
                {"role": "user", "content": _build_nl2ir_user_prompt(req.message, req.extra_instruction)},
            ],
            temperature=0.2,
            max_tokens=4096,
            response_format={"type": "json_object"},  # JSON 模式强制结构化输出
        )
        raw_content = response.choices[0].message.content or ""
        logger.info(f"LLM response received in {time.time() - start_ts:.1f}s, len={len(raw_content)}")

        ir = _parse_ir_json(raw_content)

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

    except ValueError as e:
        # JSON 解析失败
        logger.warning(f"IR parse error: {e}")
        return NL2IRResponse(
            status="error",
            message=ChatMessage(
                role="assistant",
                content=f"LLM 返回的 JSON 格式无法解析: {e}\n请调整需求描述后重试。",
            ),
            error_detail=str(e),
        )
    except (APIError, APIConnectionError, APITimeoutError, AuthenticationError) as e:
        logger.error(f"LLM API error: {e}")
        return NL2IRResponse(
            status="error",
            message=ChatMessage(role="assistant", content=f"LLM API 调用失败: {e}"),
            error_detail=str(e),
        )


# ── 意图检查 ──────────────────────────────────────────────

@app.post("/api/check-intent")
async def check_intent(req: NL2IRRequest, _auth=DependsOnAuth):
    """快速判断用户输入是否为硬件设计需求"""
    try:
        client = _make_client(req.api_url, req.api_key)
        response = client.chat.completions.create(
            model=req.model_name,
            messages=[
                {"role": "system", "content": """任务：分析用户的输入是否属于或暗示了"数字逻辑/硬件电路设计需求"。

【逻辑判定准则（请按此逻辑进行推理）】
1. 关键词映射识别：如果输入中包含计数器、分频器、译码器、加法器、选择器、状态机、时钟(clk)、复位(rst)、使能(en)、位宽等任何数字逻辑术语，必须归类为硬件需求。
2. 边界宽容原则：硬件需求往往是不完整的。诸如"设计一个带使能信号的8位计数器"或"写个3-8译码器"，即使缺少时钟和复位描述，也属于典型的初学者硬件需求，切勿将其误判为纯软件或闲聊。
3. 负向排除条件：仅当输入是纯粹的日常问候("你好")、无意义字符，或者纯纯的软件前端开发("写个Python网页")时，才判定为非硬件需求。

【输出格式红线】
请先进行分析与推理，但在你回复的绝对最后一行，必须独占一行且仅输出以下两种确切格式之一（不要带任何其他标点符号）：
<result>yes</result>
或
<result>no</result>"""},
                {"role": "user", "content": req.message}
            ],
            max_tokens=200, temperature=0,
        )
        answer = (response.choices[0].message.content or "").strip()
        # 解析 <result>yes</result> 或 <result>no</result>
        import re
        match = re.search(r'<result>\s*(yes|no)\s*</result>', answer, re.IGNORECASE)
        is_hw = match.group(1).lower() == 'yes' if match else True  # 解析失败默认放行
        return {"is_hardware": is_hw}
    except Exception as e:
        return {"is_hardware": True, "error": str(e)}  # 失败默认放行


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
        client = _make_client(req.api_url, req.api_key)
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
                {"role": "system", "content": SYSTEM_PROMPT_AUTO_FIX},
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
        client = _make_client(req.api_url, req.api_key)
    except Exception as e:
        return AnalyzeFixResponse(status="error", message=ChatMessage(role="assistant", content=str(e)), error_detail=str(e))

    try:
        response = client.chat.completions.create(
            model=req.model_name,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT_ANALYZE_FIX},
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


# ── AI Chat 助手 (SSE 流式) ─────────────────────────────────

from pydantic import BaseModel as PydanticBaseModel

class ChatRequest(PydanticBaseModel):
    api_url: str
    api_key: str
    model_name: str = "deepseek-chat"
    messages: list[dict]

@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest, _auth=DependsOnAuth):
    """通用 AI 对话，支持 SSE 流式输出"""
    try:
        client = _make_client(req.api_url, req.api_key)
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
    model_name: str = "deepseek-chat"
    ir: HardwareIR
    rtl_code: str
    tb_code: str = ""

@app.post("/api/generate-tb")
async def generate_tb(req: GenTBRequest, _auth=DependsOnAuth):
    """AI 根据 IR + RTL 自动生成 Testbench"""
    try:
        client = _make_client(req.api_url, req.api_key)
        response = client.chat.completions.create(
            model=req.model_name,
            messages=[
                {"role": "system", "content": """你是一位资深的数字电路验证工程师。根据用户提供的 HardwareIR 和 RTL 代码，生成一个完整的、可综合的 Verilog Testbench 文件。

## 要求
1. 包含 `$dumpfile("dump.vcd")` 和 `$dumpvars(0, tb_top)` 生成波形文件
2. 生成 `timescale 1ns/1ps
3. 包含时钟生成（默认 10ns 周期 = 100MHz）
4. 包含复位序列（先复位，延迟后释放）
5. 根据 IR 中的接口信号生成对应的测试激励
6. 使用 $monitor 打印关键信号
7. 使用 $finish 结束仿真
9. 只输出纯 Verilog 代码，不要 markdown 标记。"""},
                {"role": "user", "content": f"## HardwareIR\n```json\n{req.ir.model_dump_json(indent=2, exclude_none=True)}\n```\n\n## RTL Code\n```verilog\n{req.rtl_code}\n```\n\n请生成 Testbench："},
            ],
            temperature=0.1, max_tokens=4096,
        )
        tb_code = _extract_verilog(response.choices[0].message.content or "")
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
    simulators["questa"] = {"available": qsim is not None and qlog is not None, "compile": qlog, "run": qsim}
    # Verilator
    vl = shutil.which("verilator")
    simulators["verilator"] = {"available": vl is not None, "compile": vl, "run": None}
    # VCS
    vcs = shutil.which("vcs")
    simulators["vcs"] = {"available": vcs is not None, "compile": vcs, "run": shutil.which("simv")}

    available = [k for k, v in simulators.items() if v["available"]]
    return {"simulators": simulators, "available": available, "any_available": len(available) > 0}


@app.post("/api/run-simulation")
async def run_simulation(req: GenTBRequest, _auth=DependsOnAuth):
    """运行仿真 (自动选择可用仿真器)"""
    import subprocess, tempfile, shutil

    # 检测可用仿真器
    sim = "iverilog"
    if shutil.which("iverilog") and shutil.which("vvp"):
        sim = "iverilog"
    elif shutil.which("vlog") and (shutil.which("vsim") or shutil.which("questa")):
        sim = "questa"
    elif shutil.which("verilator"):
        sim = "verilator"
    else:
        return {"status": "error", "error_detail": "未检测到任何仿真器。请安装以下任一工具：\n- Icarus Verilog: https://bleyer.org/icarus/\n- Questa/ModelSim\n- Verilator: https://www.veripool.org/verilator/"}

    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            rtl_path = os.path.join(tmpdir, "dut.v")
            tb_path = os.path.join(tmpdir, "tb.v")
            with open(rtl_path, "w") as f: f.write(req.rtl_code)
            with open(tb_path, "w") as f: f.write(req.tb_code)

            if sim == "iverilog":
                vvp_out = os.path.join(tmpdir, "sim.vvp")
                cr = subprocess.run(["iverilog", "-g2012", "-o", vvp_out, rtl_path, tb_path], capture_output=True, text=True, timeout=30)
                if cr.returncode != 0:
                    return {"status": "error", "error_detail": f"Icarus 编译失败:\n{cr.stderr[:500]}"}
                sr = subprocess.run(["vvp", vvp_out], capture_output=True, text=True, timeout=30)
                return {"status": "success", "sim_output": sr.stdout[:2000], "simulator": "Icarus Verilog", "compile_warnings": cr.stderr[:300] if cr.stderr else ""}

            elif sim == "questa":
                vlog = shutil.which("vlog")
                vsim = shutil.which("vsim") or shutil.which("questa")
                # 创建工作库
                subprocess.run(["vlib", "work"], capture_output=True, text=True, timeout=10, cwd=tmpdir)
                cr = subprocess.run([vlog, "-sv", "+acc", "-work", "work", rtl_path, tb_path], capture_output=True, text=True, timeout=30, cwd=tmpdir)
                if cr.returncode != 0:
                    cr = subprocess.run([vlog, "+acc", rtl_path, tb_path], capture_output=True, text=True, timeout=30, cwd=tmpdir)
                if cr.returncode != 0:
                    return {"status": "error", "error_detail": f"Questa 编译失败:\n{cr.stderr[:800] or cr.stdout[:800]}"}
                tb_match = re.search(r'module\s+(\w+)', req.tb_code)
                tb_top = tb_match.group(1) if tb_match else "tb"
                sr = subprocess.run([vsim, "-c", "-do", "run -all; quit", "-work", "work", tb_top], capture_output=True, text=True, timeout=30, cwd=tmpdir)
                # 读取 VCD 波形文件
                vcd_content = ""
                vcd_path = os.path.join(tmpdir, "dump.vcd")
                if os.path.exists(vcd_path):
                    with open(vcd_path, "r") as f:
                        vcd_content = f.read()[:5000]
                # 提取信号变化摘要
                lines = sr.stdout.split('\n')
                summary = [l for l in lines if 'time=' in l or 'PASS' in l or 'FAIL' in l]
                summary_text = '\n'.join(summary[:20]) if summary else sr.stdout[:1500]
                # 生成波形图
                waveform_b64 = ""
                if vcd_content:
                    try:
                        waveform_b64 = _generate_waveform_image(vcd_content)
                    except: pass
                return {"status": "success", "sim_output": summary_text, "waveform": waveform_b64, "simulator": "Questa/ModelSim", "compile_warnings": cr.stderr[:300] if cr.stderr else ""}

            elif sim == "verilator":
                return {"status": "error", "error_detail": "Verilator 暂支持中。请使用 Icarus Verilog 或 Questa。"}

    except subprocess.TimeoutExpired:
        return {"status": "error", "error_detail": "仿真超时"}
    except Exception as e:
        return {"status": "error", "error_detail": str(e)}


# ── VCD 波形渲染 ───────────────────────────────────────────

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import io, base64, re

def _parse_vcd_signals(vcd_text: str):
    """解析 VCD 文本，提取信号名和波形数据。正确处理多比特向量信号"""
    signals = {}  # {symbol: {"name": str, "width": int}}
    data = {}     # {name: [(time, value)]}
    current_time = 0
    scope_stack = []

    for line in vcd_text.split('\n'):
        stripped = line.strip()

        # 时间变化
        if stripped.startswith('#'):
            try: current_time = int(stripped[1:])
            except: pass

        # 变量声明
        elif stripped.startswith('$var'):
            parts = stripped.split()
            if len(parts) >= 5:
                w = int(parts[2]) if len(parts) >= 3 and parts[2].isdigit() else 1
                sym = parts[3] if len(parts) >= 4 else ''
                name = parts[4] if len(parts) >= 5 else sym
                if sym and name != '$end':
                    signals[sym] = {"name": name, "width": w}
                    if name not in data:
                        data[name] = []

        # 信号值变化
        elif stripped and not stripped.startswith('$'):
            # 单比特: 0sym 或 1sym
            m1 = re.match(r'^([01xXzZ])(\S)$', stripped)
            if m1:
                val_char = m1.group(1)
                sym = m1.group(2)
                info = signals.get(sym)
                if info:
                    val = 1 if val_char == '1' else 0
                    # 只记录真正的单比特信号（宽度=1），忽略多比特信号的最低比特片段
                    if info["width"] == 1:
                        data[info["name"]].append((current_time, val))
                continue

            # 多比特: bxxxx sym
            m2 = re.match(r'^b([01xXzZ]+)\s+(\S+)', stripped)
            if m2:
                bin_str = m2.group(1)
                sym = m2.group(2)
                info = signals.get(sym)
                if info:
                    try: val = int(bin_str, 2)
                    except: val = 0
                    data[info["name"]].append((current_time, val))
                continue

    return data


def _generate_waveform_image(vcd_text: str) -> str:
    """从 VCD 文本生成暗色波形图，返回 Base64 字符串"""
    data = _parse_vcd_signals(vcd_text)
    if not data:
        return ""

    # 选取有数据的信号（最多8个）
    signal_names = [name for name, vals in data.items() if len(vals) > 1][:8]
    if not signal_names:
        return ""

    # 暗色主题设置
    plt.style.use('dark_background')
    fig, axes = plt.subplots(len(signal_names), 1, figsize=(12, 2.5 * len(signal_names)), sharex=True)
    if len(signal_names) == 1:
        axes = [axes]

    fig.patch.set_facecolor('#0f172a')

    for ax, name in zip(axes, signal_names):
        vals = [v for v in data.get(name, []) if v[1] >= 0]
        vals.sort(key=lambda v: v[0])
        if not vals: continue

        # 添加仿真结束时刻的保持点
        max_time = max(v[0] for v in vals)
        vals.append((max_time + 100, vals[-1][1]))

        times = [v[0] for v in vals]
        values = [v[1] for v in vals]
        ax.step(times, values, where='post', color='#22d3ee', linewidth=1.5)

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
            client = _make_client(req.api_url, req.api_key)
        except Exception as e:
            return GenerateRTLResponse(
                status="error",
                message=ChatMessage(role="assistant", content=f"无法创建 LLM 客户端: {e}"),
                error_detail=str(e),
            )

        try:
            response = client.chat.completions.create(
                model=req.model_name,
                messages=[
                    {"role": "system", "content": SYSTEM_PROMPT_GENERATE_RTL},
                    {"role": "user", "content": _build_rtl_user_prompt(req.ir, req.extra_instruction)},
                ],
                temperature=0.1,
                max_tokens=8192,
            )
            raw = response.choices[0].message.content or ""
            rtl_code = _extract_verilog(raw)

            return GenerateRTLResponse(
                status="success",
                rtl_code=rtl_code,
                module_name=req.ir.module_name,
                message=ChatMessage(
                    role="assistant",
                    content=f"RTL 代码已生成，模块: {req.ir.module_name}，共 {len(rtl_code)} 字符。",
                ),
            )

        except (APIError, APIConnectionError, APITimeoutError, AuthenticationError) as e:
            logger.error(f"LLM API error: {e}")
            return GenerateRTLResponse(
                status="error",
                message=ChatMessage(role="assistant", content=f"RTL 生成失败: {e}"),
                error_detail=str(e),
            )


async def _generate_rtl_stream(req: GenerateRTLRequest) -> AsyncGenerator[str, None]:
    """SSE 流式生成 RTL 代码"""
    try:
        client = _make_client(req.api_url, req.api_key)
    except Exception as e:
        yield f"data: {json.dumps({'error': str(e)})}\n\n"
        yield f"data: {json.dumps({'done': True})}\n\n"
        return

    accumulated = ""
    try:
        stream = client.chat.completions.create(
            model=req.model_name,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT_GENERATE_RTL},
                {"role": "user", "content": _build_rtl_user_prompt(req.ir, req.extra_instruction)},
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

        # 流结束，发送完整代码和 done 标记
        clean_code = _extract_verilog(accumulated)
        yield f"data: {json.dumps({'done': True, 'rtl_code': clean_code, 'module_name': req.ir.module_name, 'total_chars': len(clean_code)})}\n\n"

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

    # Step 1: NL → IR
    try:
        client = _make_client(req.api_url, req.api_key)
        response = client.chat.completions.create(
            model=req.model_name,
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT_NL2IR},
                {"role": "user", "content": _build_nl2ir_user_prompt(req.message, req.extra_instruction)},
            ],
            temperature=0.2,
            max_tokens=4096,
            response_format={"type": "json_object"},
        )
        raw_content = response.choices[0].message.content or ""
        ir = _parse_ir_json(raw_content)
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
        model_name=req.model_name,
        ir=ir,
        stream=True,
        extra_instruction=req.extra_instruction,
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
    payload = {"sub": username, "iat": int(time.time())}
    token = jose_jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return {"token": token, "message": "认证成功"}


# ── 全局异常处理 ──────────────────────────────────────────────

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
