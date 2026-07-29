"""
NexusRTL 数据模型定义 (Pydantic)

四维度 HardwareIR：接口定义 / 时序状态迁移 / 控制数据流 / 边界约束
"""

from __future__ import annotations

import time
from enum import Enum
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field, model_validator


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
    description: str = Field(default="", description="信号功能描述")


# ============================================================
# ② 时序与状态迁移 (Timing & FSM)
# ============================================================

class FSMState(BaseModel):
    """有限状态机状态"""
    name: str = Field(..., description="状态名称，如 IDLE, WORKING, DONE")
    description: str = Field(default="", description="状态行为描述")


class FSMTransition(BaseModel):
    """有限状态机状态迁移"""
    from_state: str = Field(..., description="源状态名")
    to_state: str = Field(..., description="目标状态名")
    condition: str = Field(..., description="迁移条件，如 counter == 3'd5")


class TimingFSM(BaseModel):
    """时序与状态迁移规格"""
    clock_name: str = Field(default="clk", description="主时钟信号名")
    reset_name: str = Field(default="rst_n", description="复位信号名")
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


class DataPathLogic(BaseModel):
    """数据通路逻辑单元"""
    name: str = Field(..., description="逻辑单元名称，如 counter, adder, comparator")
    expression: str = Field(default="", description="逻辑表达式或 HDL 片段")
    description: str = Field(default="", description="功能描述")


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


class OverflowHandling(str, Enum):
    WRAP = "wrap"
    SATURATE = "saturate"
    CARRY_OUT = "carry_out"
    TRAP = "trap"


class Constraints(BaseModel):
    """边界约束条件"""
    reset_behavior: ResetBehavior = Field(default=ResetBehavior.ASYNC_ACTIVE_LOW, description="复位行为")
    reset_value: str = Field(default="0", description="寄存器/FSM 复位初值")
    overflow_handling: OverflowHandling = Field(default=OverflowHandling.WRAP, description="溢出处理策略")
    clock_frequency_mhz: float = Field(default=50.0, gt=0, le=3000, description="时钟频率 (MHz)")
    max_latency_cycles: Optional[int] = Field(default=None, ge=0, description="最大延迟周期约束")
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
    model_name: str = Field(default="deepseek-chat", description="模型名称")
    message: str = Field(..., min_length=1, description="用户的自然语言硬件需求描述")
    extra_instruction: str = Field(default="", description="额外的约束或风格指导")


class StaticCheckRequest(BaseModel):
    """静态检查请求"""
    ir: HardwareIR = Field(..., description="待检查的 HardwareIR 对象")


class GenerateRTLRequest(BaseModel):
    """RTL 生成请求（BYOK 模式）"""
    api_url: str = Field(..., description="LLM API 地址")
    api_key: str = Field(..., description="LLM API Key")
    model_name: str = Field(default="deepseek-chat", description="模型名称")
    ir: HardwareIR = Field(..., description="已通过检查的 HardwareIR")
    stream: bool = Field(default=True, description="是否使用流式输出 (SSE)")
    extra_instruction: str = Field(default="", description="额外的 RTL 风格指导")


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
    status: Literal["success", "error"] = "success"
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
    rtl_code: Optional[str] = Field(default=None, description="生成的 Verilog RTL 代码")
    module_name: str = Field(default="", description="模块名")
    message: ChatMessage = Field(..., description="助手消息")
    error_detail: Optional[str] = Field(default=None)


class AutoFixRequest(BaseModel):
    """AI 自动修复 IR 请求"""
    api_url: str = Field(..., description="LLM API 地址")
    api_key: str = Field(..., description="LLM API Key")
    model_name: str = Field(default="deepseek-chat", description="模型名称")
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
    model_name: str = Field(default="deepseek-chat")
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
      "width": "整数位宽",
      "direction": "input | output | inout",
      "cdc_flag": "boolean, 是否跨时钟域",
      "cdc_sync_mechanism": "若cdc_flag=true则填写同步机制，否则null",
      "description": "信号功能描述"
    }
  ],
  "timing_fsm": {
    "clock_name": "时钟信号名，默认clk",
    "reset_name": "复位信号名，默认rst_n",
    "pipeline_stages": "流水线级数，0表示无流水线",
    "fsm_states": [
      { "name": "状态名", "description": "状态描述" }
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
        "logic_description": "逻辑描述"
      }
    ],
    "data_path_logic": [
      {
        "name": "逻辑单元名",
        "expression": "逻辑表达式",
        "description": "描述"
      }
    ]
  },
  "constraints": {
    "reset_behavior": "async_active_low | async_active_high | sync_active_low | sync_active_high",
    "reset_value": "复位初值",
    "overflow_handling": "wrap | saturate | carry_out | trap",
    "clock_frequency_mhz": "时钟频率(MHz)",
    "max_latency_cycles": "最大延迟周期，无约束则null",
    "additional_constraints": ["额外约束"]
  },
  "notes": "补充说明",
  "exception_logic": "异常/边界情况处理逻辑"
}
"""

SYSTEM_PROMPT_NL2IR = """你是一位资深的数字电路设计专家。用户会用自然语言描述一个硬件模块的需求，你需要将这些需求提取并填充到一个结构化的硬件中间表示 (HardwareIR) JSON 中。

## 核心规则
1. **接口定义 (interface_def)**：从需求中识别所有输入/输出信号，推断位宽和方向。如果提到跨时钟域信号，标记 cdc_flag=true 并给出同步机制建议。若无跨时钟域，所有信号的 cdc_flag=false，cdc_sync_mechanism=null。
2. **时序与状态迁移 (timing_fsm)**：如果需求中描述了状态机行为，提取状态和迁移条件。如果需求没有提到状态机（如纯组合逻辑或简单时序逻辑），fsm_states 和 fsm_transitions 设为空数组 []，pipeline_stages 设为 0（表示无流水线）。
3. **控制与数据流逻辑 (control_data_flow)**：每个 output/inout 信号以及模块内核心内部寄存器（如计数器、移位寄存器）必须有对应的数据流定义。识别计数器、比较器、加法器等数据通路组件。
4. **边界约束条件 (constraints)**：识别复位方式、溢出处理策略、时钟频率等。**重要：对于 clocks 行为，必须严格按以下规则填写字段：**
   - "低电平复位" → reset_behavior="async_active_low"（默认异步低）
   - "高电平复位" → reset_behavior="async_active_high"
   - 如果明确提到"同步复位"，才用 sync_active_low/sync_active_high
   - 未指定时钟频率时，clock_frequency_mhz=50.0（保守默认值）
   - overflow_handling：有进位/溢出信号 → "carry_out"；有饱和 → "saturate"；有回绕 → "wrap"

## 🚫 表达式与命名硬性红线（违反将导致编译失败）
1. **严禁中文/大白话逻辑表达式**：在 `logic_expression` 或 `trigger_condition` 中，**绝对禁止**出现诸如“当...时”、“置1”、“清零”等任何人类自然语言描述。必须统一转换为标准的三目运算符、类 Verilog 赋值语句或纯逻辑运算符。
   - *错误示例*："当状态为DONE时，data_valid置1，否则置0"
   - *正确示例*："data_valid = (current_state == DONE) ? 1'b1 : 1'b0"
2. **状态机名称必须严格全等**：在整个 JSON 中，同一状态                                                                                                                                                                                            的字符串名称必须完全一致。例如，如果在 `fsm_transitions` 中定义了状态为 `"IDLE"`，则在 `constraints.initial_values` 中对应的状态也必须是精确的 `"IDLE"`，严禁写成 `"IDLE状态"` 或 `"idle"`。
3. **信号引用的一致性**：在控制与数据流逻辑中引用的每一个变量名（如 `shift_reg`, `bit_cnt`），必须与 `interface_def` 中的端口名或内部声明的信号名完全同名，禁止无中生有。

## 关键参数缺失处理原则
- **位宽是用户必须明确的参数**。如果用户没有说"X位"、"N比特"等明确位宽描述，**严禁猜测**。width 填 0，并在 notes 中必须加 "⚠️ 未指定 {信号名} 位宽"。
- 计数值/最大值：没说就 notes 加 "⚠️ 未指定最大值"。
- 时钟频率：没提 → 50MHz，notes 加 "⚠️ 未指定时钟频率，默认 50MHz"。
- notes **要么为空字符串 ""，要么只能包含实质性的 ⚠️ 警告内容**，禁止写 "无"、"暂无" 或填充任何解释性文字。
"""

SYSTEM_PROMPT_GENERATE_RTL = """你是一位资深的 RTL 设计工程师，精通可综合的 Verilog/SystemVerilog 代码编写。

你将收到一个经过验证的 HardwareIR JSON，请严格根据其中的规格生成可综合的 Verilog RTL 代码。

## 编码规范
1. 使用标准的 Verilog-2001 语法，`always_ff`/`always_comb` 可用（SystemVerilog 风格更好）。
2. 所有寄存器必须在复位时赋予初值（根据 constraints.reset_behavior 和 reset_value）。
3. 接口信号按 interface_def 定义，方向、位宽必须完全一致。
4. FSM 推荐使用三段式状态机写法，状态编码使用 localparam。
5. 如果 cdc_flag=true 的信号，必须在代码中实现 cdc_sync_mechanism 描述的同步器。
6. 添加清晰的注释，标注每个逻辑块的功能。
7. 输出信号必须由 trigger_sources 中定义的逻辑驱动。
8. 只输出纯 Verilog 代码，不要包含任何 markdown 代码块标记或额外解释。"""

SYSTEM_PROMPT_AUTO_FIX = """你是一位资深的数字电路设计专家。你会收到一个 HardwareIR JSON 和一份缺陷报告列表。
请根据缺陷报告中的每一条问题，修改 HardwareIR 中对应的字段来修复缺陷，然后返回完整的修复后的 HardwareIR JSON。

## 修复规则
- 如果缺陷是"接口悬空"：在 control_data_flow.trigger_sources 中为该输出信号添加驱动逻辑条目。
- 如果缺陷是"复位遗漏"：在 constraints.reset_value 中填写复位初值，或在相关 data_path_logic 中添加复位描述。
- 如果缺陷是"CDC 同步缺失"：在对应信号的 cdc_sync_mechanism 中填写同步机制（如"双触发器同步器"）。
- 其他缺陷请根据 description 和 suggestions 字段合理修复。

## 要求
- 修复后必须保持 JSON 结构完整，不能删除任何已有字段。
- 修复应精确针对缺陷，不要修改无关部分。
- 只输出修复后的完整 HardwareIR JSON，不要有任何其他文本。"""

SYSTEM_PROMPT_ANALYZE_FIX = """你是一位资深的数字电路设计专家。用户针对 HardwareIR 中的一个缺陷提出了自定义修复方案，请分析这个方案的合理性并给出建议。

## 输出格式
请输出一个 JSON：
{
  "analysis": "对该方案的评估分析（100字内）",
  "verdict": "good" 或 "risky" 或 "wrong",
  "reason": "简短原因",
  "fixed_ir": { ... 修复后的完整 HardwareIR（如果你认为方案可行）或保持原 IR（如果方案不可行） ... }
}

## 规则
- 判断用户方案在数字电路设计中是否合理、可综合。
- 如果方案合理 (good)：按方案修改 IR 并返回 fixed_ir。
- 如果方案有风险 (risky)：指出风险，但仍返回按方案修改的 IR（供用户参考）。
- 如果方案错误 (wrong)：指出为什么错，返回原始 IR 不变。
- 只输出 JSON，不要有任何其他文本。"""


__all__ = [
    "SignalDirection", "SignalDef",
    "FSMState", "FSMTransition", "TimingFSM",
    "TriggerSource", "DataPathLogic", "ControlDataFlow",
    "ResetBehavior", "OverflowHandling", "Constraints",
    "HardwareIR",
    "NL2IRRequest", "StaticCheckRequest", "GenerateRTLRequest", "AutoFixRequest",
    "ChatMessage", "Defect",
    "NL2IRResponse", "StaticCheckResponse", "GenerateRTLResponse", "AutoFixResponse",
    "SYSTEM_PROMPT_NL2IR", "SYSTEM_PROMPT_GENERATE_RTL", "SYSTEM_PROMPT_AUTO_FIX",
    "HARDWARE_IR_JSON_SCHEMA",
]
