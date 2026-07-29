"""
NexusRTL 静态缺陷检查引擎 (Static Checker)

纯本地规则引擎 — 不调用大模型，基于预定义规则对 HardwareIR 做检查。
Fatal 级缺陷 → 中断流程；Warning 级 → 可忽略。
"""

from __future__ import annotations
from typing import Optional
from dataclasses import dataclass, field
from models import HardwareIR, SignalDef, SignalDirection, Defect


@dataclass
class CheckContext:
    ir: HardwareIR
    defects: list[Defect] = field(default_factory=list)
    fatals: list[Defect] = field(default_factory=list)
    warnings: list[Defect] = field(default_factory=list)
    output_signals: set[str] = field(default_factory=set)
    input_signals: set[str] = field(default_factory=set)
    all_signals: set[str] = field(default_factory=set)
    triggered_signals: set[str] = field(default_factory=set)

    def __post_init__(self):
        for sig in self.ir.interface_def:
            self.all_signals.add(sig.name)
            if sig.direction in (SignalDirection.OUTPUT, SignalDirection.INOUT):
                self.output_signals.add(sig.name)
            if sig.direction in (SignalDirection.INPUT, SignalDirection.INOUT):
                self.input_signals.add(sig.name)
        for ts in self.ir.control_data_flow.trigger_sources:
            self.triggered_signals.add(ts.signal_name)

    def _add(self, level, title, description, clarification="", related_field=None, suggestions=None):
        d = Defect(type=level, title=title, description=description,
                   clarification_needed=clarification, related_field=related_field,
                   suggestions=suggestions or [])
        self.defects.append(d)
        (self.fatals if level == "fatal" else self.warnings).append(d)

    def fatal(self, title, description, clarification="", related_field=None, suggestions=None):
        self._add("fatal", title, description, clarification, related_field, suggestions)

    def warn(self, title, description, clarification="", related_field=None, suggestions=None):
        self._add("warning", title, description, clarification, related_field, suggestions)


class StaticChecker:
    def __init__(self, ir: HardwareIR):
        self.ir = ir
        self.ctx = CheckContext(ir=ir)

    def run(self) -> CheckContext:
        self.check_module_name()
        self.check_interface_empty()
        self.check_output_dangling()
        self.check_fsm_reset()
        self.check_register_reset()
        self.check_cdc()
        self.check_unused_input()
        self.check_fsm_deadlock()
        self.check_fsm_unreachable()
        self.check_bad_signal_ref()
        self.check_width_unspecified()
        self.check_notes_warnings()
        return self.ctx

    def check_module_name(self):
        name = (self.ir.module_name or "").strip()
        if not name or name == "unnamed_module":
            self.ctx.fatal("模块名缺失", "模块名称为空或为默认值，请指定有意义的模块名。",
                           "请提供模块名称", "module_name",
                           ["为模块指定名字，如 key_debounce"])

    def check_interface_empty(self):
        if not self.ir.interface_def:
            self.ctx.fatal("接口定义为空", "interface_def 为空，至少需要 clk 和 rst_n。",
                           "请补充接口定义", "interface_def",
                           ["添加 clk (input, 1bit)", "添加 rst_n (input, 1bit)"])

    def check_output_dangling(self):
        for sig_name in self.ctx.output_signals:
            if sig_name not in self.ctx.triggered_signals:
                self.ctx.fatal(
                    f"接口悬空: '{sig_name}' 缺少触发源",
                    f"输出信号 '{sig_name}' 在 trigger_sources 中没有驱动逻辑定义。",
                    f"请补充 '{sig_name}' 的 trigger_source", f"trigger_sources[signal_name={sig_name}]",
                    [f"在 trigger_sources 中新增条目，signal_name='{sig_name}'", f"填写 '{sig_name}' 的 logic_description"])

    def check_fsm_reset(self):
        fsm = self.ir.timing_fsm
        if not fsm.fsm_states:
            return
        reset_value = (self.ir.constraints.reset_value or "").strip()
        if not reset_value:
            self.ctx.fatal(
                "FSM 复位遗漏: reset_value 未定义",
                f"模块包含 {len(fsm.fsm_states)} 个 FSM 状态，但 reset_value 为空。",
                f"状态列表: {[s.name for s in fsm.fsm_states]}，请指定初始状态。",
                "constraints.reset_value",
                [f"设置 reset_value = '{fsm.fsm_states[0].name}'"])
        if fsm.fsm_transitions and reset_value:
            if not any(t.from_state == reset_value for t in fsm.fsm_transitions):
                self.ctx.warn(
                    f"FSM 初始状态 '{reset_value}' 无出边",
                    f"复位进入 '{reset_value}' 后无法迁移到其他状态。",
                    "请补充从该状态出发的迁移", "timing_fsm.fsm_transitions",
                    ["添加从该状态出发的 transition", "如为终止状态可忽略"])

    def check_register_reset(self):
        keywords = ["reg", "counter", "register", "ff", "flop", "accumulator"]
        reset_value = (self.ir.constraints.reset_value or "").strip()
        for dp in self.ir.control_data_flow.data_path_logic:
            if any(kw in dp.name.lower() or kw in dp.description.lower() for kw in keywords):
                if not reset_value and not any(kw in (dp.expression + dp.description).lower()
                                               for kw in ["reset", "rst", "init", "clear"]):
                    self.ctx.fatal(
                        f"复位遗漏: '{dp.name}' 缺少复位定义",
                        f"组件 '{dp.name}' 为寄存器类时序逻辑，未体现复位行为。",
                        f"请说明 '{dp.name}' 的复位条件", f"data_path_logic[{dp.name}]",
                        [f"在 '{dp.name}' 的 expression 中添加复位赋值", "设置 constraints.reset_value"])

    def check_cdc(self):
        for sig in self.ir.interface_def:
            if sig.cdc_flag and not (sig.cdc_sync_mechanism or "").strip():
                self.ctx.warn(
                    f"CDC 风险: '{sig.name}' 无同步机制",
                    f"信号 '{sig.name}' 标记跨时钟域但未说明同步方案。",
                    f"请为 '{sig.name}' 指定同步机制", f"interface_def[{sig.name}].cdc_sync_mechanism",
                    ["双触发器同步器 (2-FF)", "异步 FIFO", "握手协议"])

    def check_unused_input(self):
        all_src = set()
        all_text = ""
        for ts in self.ir.control_data_flow.trigger_sources:
            all_src.update(ts.source_signals)
            all_text += " " + ts.logic_description.lower()
        for sig_name in self.ctx.input_signals:
            if sig_name in (self.ir.timing_fsm.clock_name, self.ir.timing_fsm.reset_name):
                continue
            if sig_name in all_src or sig_name.lower() in all_text:
                continue
            if any(sig_name in dp.expression or sig_name.lower() in dp.description.lower()
                   for dp in self.ir.control_data_flow.data_path_logic):
                continue
            self.ctx.warn(
                f"未使用输入: '{sig_name}' 未被引用",
                f"输入信号 '{sig_name}' 在 trigger_sources/data_path_logic 中均未被引用。",
                f"请确认 '{sig_name}' 是否必要", f"interface_def[{sig_name}]",
                [f"将 '{sig_name}' 添加为某 trigger_source 的 source_signal",
                 f"在 data_path_logic 中引用 '{sig_name}'", "如不需要则从接口中删除"])

    def check_fsm_deadlock(self):
        fsm = self.ir.timing_fsm
        if not fsm.fsm_states or not fsm.fsm_transitions:
            return
        outgoing = {t.from_state for t in fsm.fsm_transitions}
        for s in fsm.fsm_states:
            if s.name not in outgoing:
                self.ctx.warn(
                    f"FSM 死锁: '{s.name}' 无出边",
                    f"状态 '{s.name}' 没有任何出发迁移。",
                    f"请补充从 '{s.name}' 出发的迁移", "timing_fsm.fsm_transitions",
                    ["添加 transition", "如为终止状态可忽略"])

    def check_fsm_unreachable(self):
        fsm = self.ir.timing_fsm
        if not fsm.fsm_states or not fsm.fsm_transitions:
            return
        incoming = {t.to_state for t in fsm.fsm_transitions}
        reset_state = (self.ir.constraints.reset_value or "").strip()
        for s in fsm.fsm_states:
            if s.name != reset_state and s.name not in incoming:
                self.ctx.warn(
                    f"FSM 不可达: '{s.name}' 缺入边",
                    f"状态 '{s.name}' 没有任何迁移指向它，永远无法到达。",
                    f"请为 '{s.name}' 添加入边或删除该状态", f"timing_fsm.fsm_states[{s.name}]",
                    [f"添加指向 '{s.name}' 的 transition", "如不需要则删除该状态"])

    def check_bad_signal_ref(self):
        for ts in self.ir.control_data_flow.trigger_sources:
            for src_sig in ts.source_signals:
                if src_sig not in self.ctx.all_signals:
                    self.ctx.warn(
                        f"未定义信号引用: '{src_sig}'",
                        f"trigger_source 中引用了 '{src_sig}'，但该信号不在 interface_def 中。",
                        f"请添加 '{src_sig}' 或修正引用", f"trigger_sources[{ts.signal_name}]",
                        [f"在 interface_def 中添加信号 '{src_sig}'", "修正 source_signals"])

    def check_width_unspecified(self):
        for sig in self.ir.interface_def:
            if sig.width == 0:
                self.ctx.warn(
                    f"位宽未指定: '{sig.name}'",
                    f"信号 '{sig.name}' ({sig.direction.value}) 位宽为 0，用户未指定。",
                    f"请指定 '{sig.name}' 的位宽", f"interface_def[{sig.name}].width",
                    ["指定具体位宽数值（如 8/16/32）", "在需求中补充位宽信息"])

    def check_notes_warnings(self):
        notes = (self.ir.notes or "").strip()
        if not notes:
            return
        for line in notes.split("\n"):
            s = line.strip()
            if s.startswith("⚠️"):
                self.ctx.warn(
                    "信息缺失提醒",
                    s.lstrip("⚠️").strip(),
                    "请补充对应信息", "notes",
                    ["根据提示补充缺失的信息"])


def run_static_check(ir: HardwareIR) -> CheckContext:
    return StaticChecker(ir).run()


def has_fatal(ctx: CheckContext) -> bool:
    return len(ctx.fatals) > 0


def is_clean(ctx: CheckContext) -> bool:
    return len(ctx.defects) == 0
