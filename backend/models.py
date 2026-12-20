"""
NexusRTL 数据模型定义 (Pydantic)

四维度 HardwareIR：接口定义 / 时序状态迁移 / 控制数据流 / 边界约束
"""

from __future__ import annotations

import time
from enum import Enum
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator


# ============================================================
# ① 接口定义 (Interface Definition)                           #
# ============================================================

class SignalDirection(str, Enum):
    INPUT = "input"
    OUTPUT = "output"
    INOUT = "inout"


class SignalDef(BaseModel):
    """单个端口/信号定义"""
    name: str = Field(..., description="信号名称，如 clk, rst_n, key_in")
    width: int = Field(default=0, ge=0, le=4096, description="位宽，0 表示未指定")
    direction: SignalDirection = Field(..., description="信号方向")
    cdc_flag: bool = Field(default=False, description="是否存在跨时钟域风险")
    cdc_sync_mechanism: Optional[str] = Field(
        default=None,
        description="跨时钟域同步机制说明（如双触发器同步/异步FIFO），cdc_flag=True 时必须填写"
    )
    registered: Optional[bool] = Field(default=None, description="输出是否寄存；null=未知")
    signed: Optional[bool] = Field(default=None, description="有符号标记：true=有符号, false=无符号, null=未指定")
    source_type: Optional[str] = Field(default=None, description="来源：explicit=用户明确描述, derived=LLM推导, default=系统默认")
    description: str = Field(default="", description="信号功能描述")


# ============================================================
# ② 时序与状态迁移 (Timing & FSM)
# ============================================================

class FSMOutput(BaseModel):
    signal_name: str
    value: str
    source_type: Optional[str] = None

    @field_validator("value", mode="before")
    @classmethod
    def normalize_integer_literal(cls, value: Any) -> Any:
        # JSON integer literals retain their exact value; bool is not an HDL expression.
        if type(value) is int:
            return str(value)
        if not isinstance(value, str):
            raise ValueError("FSM output value must be an expression string or integer literal")
        return value


class FSMState(BaseModel):
    """有限状态机状态"""
    name: str = Field(..., description="状态名称，如 IDLE, WORKING, DONE")
    outputs: list[FSMOutput] = Field(default_factory=list)
    default_transition: Optional[str] = None
    description: str = Field(default="", description="状态行为描述")
    source_type: Optional[str] = Field(default=None, description="来源：explicit=用户明确描述, derived=LLM推导, default=系统默认")


class FSMTransition(BaseModel):
    """有限状态机状态迁移"""
    from_state: str = Field(..., description="源状态名")
    to_state: str = Field(..., description="目标状态名")
    condition: str = Field(..., description="迁移条件，如 counter == 3'd5")


class TimingFSM(BaseModel):
    """时序与状态迁移规格"""
    initial_state: Optional[str] = None
    initial_state_source_type: Optional[str] = None
    clock_name: str = Field(default="", description="主时钟信号名，空表示未知")
    clock_edge: Optional[Literal["posedge", "negedge"]] = None
    clock_source_type: Optional[str] = None
    reset_name: str = Field(default="", description="复位信号名，空表示未知")
    reset_source_type: Optional[str] = None
    pipeline_stages: int = Field(default=0, ge=0, le=128, description="流水线级数，0 表示无流水线")
    fsm_states: list[FSMState] = Field(default_factory=list, description="FSM 状态列表")
    fsm_transitions: list[FSMTransition] = Field(default_factory=list, description="FSM 状态迁移列表")


# ============================================================
# ③ 控制与数据流逻辑 (Control & Data Flow)
# ============================================================

class TriggerSource(BaseModel):
    """输出信号的触发源定义"""
    signal_name: str = Field(..., description="被触发的输出信号名")
    trigger_condition: str = Field(default="", description="触发条件表达式，如 always_ff @(posedge clk)")
    source_signals: list[str] = Field(default_factory=list, description="驱动该输出的源信号列表")
    logic_description: str = Field(default="", description="组合/时序逻辑描述")
    source_type: Optional[str] = Field(default=None, description="来源：explicit/derived/default")


class DataPathLogic(BaseModel):
    """数据通路逻辑单元"""
    name: str = Field(..., description="逻辑单元名称，如 counter, adder, comparator")
    expression: str = Field(default="", description="逻辑表达式或 HDL 片段")
    description: str = Field(default="", description="功能描述")
    source_type: Optional[str] = Field(default=None, description="来源：explicit/derived/default")


class ControlDataFlow(BaseModel):
    """控制与数据流逻辑规格"""
    trigger_sources: list[TriggerSource] = Field(default_factory=list, description="输出触发源列表")
    data_path_logic: list[DataPathLogic] = Field(default_factory=list, description="数据通路逻辑列表")


# ============================================================
# ④ 边界约束条件 (Boundary Constraints)
# ============================================================

class ResetBehavior(str, Enum):
    ASYNC_ACTIVE_LOW = "async_active_low"
    ASYNC_ACTIVE_HIGH = "async_active_high"
    SYNC_ACTIVE_LOW = "sync_active_low"
    SYNC_ACTIVE_HIGH = "sync_active_high"
    UNSPECIFIED = "unspecified"


class OverflowHandling(str, Enum):
    WRAP = "wrap"
    SATURATE = "saturate"
    CARRY_OUT = "carry_out"
    TRAP = "trap"
    UNSPECIFIED = "unspecified"


class Constraints(BaseModel):
    """边界约束条件"""
    reset_behavior: ResetBehavior = Field(default=ResetBehavior.UNSPECIFIED, description="复位行为")
    reset_value: str = Field(default="0", description="数据寄存器复位初值；FSM初态使用timing_fsm.initial_state")
    overflow_handling: OverflowHandling = Field(default=OverflowHandling.WRAP, description="溢出处理策略")
    clock_frequency_mhz: Optional[float] = Field(default=None, ge=0, le=3000, description="时钟频率 (MHz)；纯组合逻辑(无时钟)可为 0 或 None")
    max_latency_cycles: Optional[int] = Field(default=None, ge=0, description="最大延迟周期约束")
    arithmetic_type: Optional[str] = Field(default=None, description="数值算术类型：signed / unsigned（用户显式指定时锁定，防止默认策略误判）")
    additional_constraints: list[str] = Field(default_factory=list, description="额外约束，如面积/功耗要求")


# ============================================================
# HardwareIR — 顶层 IR
# ============================================================

class HardwareIR(BaseModel):
    """四维度硬件中间表示 (Intermediate Representation)"""
    module_name: str = Field(default="unnamed_module", description="模块名称")
    interface_def: list[SignalDef] = Field(default_factory=list, description="① 接口定义")
    timing_fsm: TimingFSM = Field(default_factory=TimingFSM, description="② 时序与状态迁移")
    control_data_flow: ControlDataFlow = Field(default_factory=ControlDataFlow, description="③ 控制与数据流逻辑")
    constraints: Constraints = Field(default_factory=Constraints, description="④ 边界约束条件")
    notes: str = Field(default="", description="设计备注 / 补充说明")
    exception_logic: str = Field(default="", description="异常/边界情况处理逻辑")
    behavior_summary: dict = Field(default_factory=dict, description="Phase 1 行为摘要，用于 fidelity 检查")

    @model_validator(mode="after")
    def check_consistency(self) -> "HardwareIR":
        """跨维度一致性校验"""
        # 确保所有 trigger_sources 中引用的 signal_name 存在于 interface_def
        output_signals = {s.name for s in self.interface_def if s.direction != SignalDirection.INPUT}
        for ts in self.control_data_flow.trigger_sources:
            if ts.signal_name not in output_signals and ts.signal_name not in {s.name for s in self.interface_def}:
                # 只在信号名完全不存在时报 warning（不去除 input 的情况）
                all_names = {s.name for s in self.interface_def}
                if ts.signal_name not in all_names:
                    raise ValueError(
                        f"控制流中引用了未在接口中定义的信号: '{ts.signal_name}'"
                    )
        return self


# ============================================================
# 请求模型 (Request)
# ============================================================

class NL2IRRequest(BaseModel):
    """自然语言 → IR 请求（BYOK 模式）"""
    api_url: str = Field(..., description="LLM API 地址，如 https://api.deepseek.com/v1")
    api_key: str = Field(..., description="LLM API Key")
    api_protocol: Literal["chat_completions", "messages", "responses"] = "chat_completions"
    model_name: str = Field(default="deepseek-flash", description="模型名称")
    message: str = Field(..., min_length=1, description="用户的自然语言硬件需求描述")
    extra_instruction: str = Field(default="", description="额外的约束或风格指导")
    rtl_language: Literal["verilog", "systemverilog"] = Field(default="verilog", description="RTL 输出语言")


class StaticCheckRequest(BaseModel):
    """静态检查请求"""
    ir: HardwareIR = Field(..., description="待检查的 HardwareIR 对象")


class GenerateRTLRequest(BaseModel):
    """RTL 生成请求（BYOK 模式）"""
    api_url: str = Field(..., description="LLM API 地址")
    api_key: str = Field(..., description="LLM API Key")
    api_protocol: Literal["chat_completions", "messages", "responses"] = "chat_completions"
    model_name: str = Field(default="deepseek-flash", description="模型名称")
    ir: HardwareIR = Field(..., description="已通过检查的 HardwareIR")
    stream: bool = Field(default=True, description="是否使用流式输出 (SSE)")
    extra_instruction: str = Field(default="", description="额外的 RTL 风格指导")
    rtl_language: Literal["verilog", "systemverilog"] = Field(default="verilog", description="RTL 输出语言")


# ============================================================
# 响应模型 (Response)
# ============================================================

class ChatMessage(BaseModel):
    """对话消息"""
    role: Literal["user", "assistant", "system"] = "assistant"
    content: str
    timestamp: float = Field(default_factory=time.time)


class Defect(BaseModel):
    """静态检查发现的缺陷"""
    type: Literal["fatal", "warning"] = Field(..., description="缺陷级别")
    title: str = Field(..., description="缺陷标题")
    description: str = Field(..., description="缺陷详情")
    clarification_needed: str = Field(default="", description="需要用户澄清的问题")
    related_field: Optional[str] = Field(default=None, description="关联的 IR 字段路径")
    suggestions: list[str] = Field(default_factory=list, description="修复建议")


class NL2IRResponse(BaseModel):
    """NL → IR 响应"""
    status: Literal["success", "error", "partial"] = "success"
    ir: Optional[HardwareIR] = Field(default=None, description="提取的硬件 IR")
    message: ChatMessage = Field(..., description="助手消息")
    error_detail: Optional[str] = Field(default=None, description="错误详情（status=error 时）")


class StaticCheckResponse(BaseModel):
    """静态检查响应"""
    status: Literal["success", "error", "warning"] = "success"
    defects: list[Defect] = Field(default_factory=list, description="缺陷列表")
    fatals: list[Defect] = Field(default_factory=list, description="Fatal 级缺陷")
    warnings: list[Defect] = Field(default_factory=list, description="Warning 级缺陷")
    passed: bool = Field(default=False, description="是否通过检查（无 Fatal）")
    message: ChatMessage = Field(..., description="助手消息")


class GenerateRTLResponse(BaseModel):
    """RTL 生成响应（非流式）"""
    status: Literal["success", "error"] = "success"
    rtl_code: Optional[str] = Field(default=None, description="生成的 RTL 代码")
    rtl_language: Literal["verilog", "systemverilog"] = "verilog"
    module_name: str = Field(default="", description="模块名")
    message: ChatMessage = Field(..., description="助手消息")
    error_detail: Optional[str] = Field(default=None)
    rtl_lint: Optional[dict] = Field(default=None, description="Post-RTL 语法与端口预检结果")


class AutoFixRequest(BaseModel):
    """AI 自动修复 IR 请求"""
    api_url: str = Field(..., description="LLM API 地址")
    api_key: str = Field(..., description="LLM API Key")
    api_protocol: Literal["chat_completions", "messages", "responses"] = "chat_completions"
    model_name: str = Field(default="deepseek-flash", description="模型名称")
    ir: HardwareIR = Field(..., description="当前有缺陷的 HardwareIR")
    defects: list[Defect] = Field(..., description="待修复的缺陷列表")


class AutoFixResponse(BaseModel):
    """AI 自动修复 IR 响应"""
    status: Literal["success", "error"] = "success"
    fixed_ir: Optional[HardwareIR] = Field(default=None, description="修复后的 IR")
    message: ChatMessage = Field(..., description="助手消息")
    error_detail: Optional[str] = Field(default=None)


class AnalyzeFixRequest(BaseModel):
    """AI 分析自定义修复方案"""
    api_url: str = Field(...)
    api_key: str = Field(...)
    api_protocol: Literal["chat_completions", "messages", "responses"] = "chat_completions"
    model_name: str = Field(default="deepseek-flash")
    ir: HardwareIR = Field(...)
    defect: Defect = Field(...)
    user_solution: str = Field(..., description="用户提出的自定义修复方案")


class AnalyzeFixResponse(BaseModel):
    """AI 分析结果"""
    status: Literal["success", "error"] = "success"
    analysis: str = Field(default="", description="AI 分析文本")
    verdict: str = Field(default="", description="good / risky / wrong")
    fixed_ir: Optional[HardwareIR] = Field(default=None, description="按方案修改后的 IR")
    message: ChatMessage = Field(...)
    error_detail: Optional[str] = Field(default=None)


# ============================================================
# 大模型 Prompt 模板
# ============================================================

HARDWARE_IR_JSON_SCHEMA = """
{
  "module_name": "string, 模块名称",
  "interface_def": [
    {
      "name": "信号名",
      "width": "整数位宽，0表示未指定",
      "direction": "input | output | inout",
      "cdc_flag": "boolean, 是否跨时钟域",
      "cdc_sync_mechanism": "若cdc_flag=true则填写同步机制，否则null",
      "registered": "boolean | null, 输出是否寄存；null=未知",
      "signed": "boolean | null, true=有符号, false=无符号, null=未指定",
      "source_type": "explicit | derived | default | null",
      "description": "信号功能描述"
    }
  ],
  "timing_fsm": {
    "initial_state": "初始状态名，未知null",
    "initial_state_source_type": "explicit | derived | default | null",
    "clock_name": "时钟信号名，未知空字符串",
    "clock_edge": "posedge | negedge | null",
    "clock_source_type": "explicit | derived | default | null",
    "reset_name": "复位信号名，未知空字符串",
    "reset_source_type": "explicit | derived | default | null",
    "pipeline_stages": "流水线级数，0表示无流水线",
    "fsm_states": [
      {
        "name": "状态名",
        "description": "状态描述",
        "outputs": [
          {
            "signal_name": "输出信号名",
            "value": "输出表达式",
            "source_type": "explicit | derived | default | null"
          }
        ],
        "default_transition": "默认目标状态或null",
        "source_type": "explicit | derived | default | null"
      }
    ],
    "fsm_transitions": [
      { "from_state": "源状态", "to_state": "目标状态", "condition": "迁移条件" }
    ]
  },
  "control_data_flow": {
    "trigger_sources": [
      {
        "signal_name": "被驱动的输出信号名",
        "trigger_condition": "触发条件",
        "source_signals": ["源信号列表"],
        "logic_description": "规范 RHS 硬件表达式",
        "source_type": "explicit | derived | default | null"
      }
    ],
    "data_path_logic": [
      {
        "name": "逻辑单元名",
        "expression": "规范 RHS 硬件表达式",
        "description": "功能描述",
        "source_type": "explicit | derived | default | null"
      }
    ]
  },
  "constraints": {
    "reset_behavior": "async_active_low | async_active_high | sync_active_low | sync_active_high | unspecified",
    "reset_value": "数据寄存器复位初值；FSM初态使用timing_fsm.initial_state",
    "overflow_handling": "wrap | saturate | carry_out | trap | unspecified",
    "clock_frequency_mhz": "时钟频率(MHz)；纯组合逻辑可为0或null",
    "max_latency_cycles": "最大延迟周期，无约束则null",
    "arithmetic_type": "signed | unsigned | null, 数值算术类型",
    "additional_constraints": ["额外约束"]
  },
  "notes": "补充说明",
  "exception_logic": "异常/边界情况处理逻辑",
  "behavior_summary": "Phase 1 行为摘要对象"
}
"""

from prompts import (
    NL2IR_PHASE1_SYSTEM,
    GENERATE_RTL_SYSTEM,
    DIRECT_RTL_SYSTEM,
    AUTO_FIX_SYSTEM,
    ANALYZE_FIX_SYSTEM,
)

__all__ = [
    "SignalDirection", "SignalDef",
    "FSMState", "FSMTransition", "TimingFSM",
    "TriggerSource", "DataPathLogic", "ControlDataFlow",
    "ResetBehavior", "OverflowHandling", "Constraints",
    "HardwareIR",
    "NL2IRRequest", "StaticCheckRequest", "GenerateRTLRequest", "AutoFixRequest",
    "ChatMessage", "Defect",
    "NL2IRResponse", "StaticCheckResponse", "GenerateRTLResponse", "AutoFixResponse",
    "NL2IR_PHASE1_SYSTEM", "GENERATE_RTL_SYSTEM", "DIRECT_RTL_SYSTEM", "AUTO_FIX_SYSTEM",
    "HARDWARE_IR_JSON_SCHEMA",
]
