"""
NexusRTL 静态缺陷检查引擎 — 14条规则，用户友好提示
"""
from __future__ import annotations
from collections import deque
import re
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
        for s in self.ir.timing_fsm.fsm_states:
            self.triggered_signals.update(o.signal_name for o in s.outputs)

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
        # 新增：变量闭环 & 格式完整性
        self.check_cdf_empty()
        self.check_trigger_output_parity()
        self.check_variable_closure()
        self.check_overflow_notes_mismatch()
        # 新增：需求语义校验
        self.check_handshake_completeness()
        self.check_fsm_completeness()
        self.check_signed_attribute()
        # 新增：IR 保真度检查
        self.check_ir_fidelity()
        self.check_arithmetic_width_ambiguity()
        self.check_stateful_without_clock()
        self.check_clock_signal_validity()
        self.check_output_width_conflict()
        self.check_reset_consistency()
        return self.ctx

    def check_module_name(self):
        name = (self.ir.module_name or "").strip()
        if not name or name == "unnamed_module":
            self.ctx.fatal("模块名缺失", "模块名称为空或为默认值，请指定有意义的模块名。",
                           "请问这个模块应该起什么名字？", "module_name",
                           ["为模块指定名字，如 key_debounce"])

    def check_interface_empty(self):
        if not self.ir.interface_def:
            self.ctx.fatal("接口定义为空", "①号表格(接口定义)为空，至少需要一个输入或输出信号。",
                           "请问这个模块需要哪些信号？", "interface_def",
                           ["添加至少一个输入或输出信号"])

    def check_output_dangling(self):
        for sig_name in self.ctx.output_signals:
            if sig_name not in self.ctx.triggered_signals:
                self.ctx.fatal(
                    f"接口悬空: '{sig_name}' 缺少驱动逻辑",
                    f"输出信号 '{sig_name}' 在③号表格(控制与数据流)中没有驱动定义。",
                    f"请问输出信号 '{sig_name}' 应该由什么逻辑驱动？", f"trigger_sources[signal_name={sig_name}]",
                    [f"在③号表格中新增一行，触发源填 '{sig_name}'", f"在逻辑表达式列填写 '{sig_name}' 的驱动方式"])

    def check_fsm_reset(self):
        fsm = self.ir.timing_fsm
        if not fsm.fsm_states:
            return
        reset_value = (fsm.initial_state or "").strip()
        names = {s.name for s in fsm.fsm_states}
        for target in [fsm.initial_state, *[s.default_transition for s in fsm.fsm_states], *[t.to_state for t in fsm.fsm_transitions], *[t.from_state for t in fsm.fsm_transitions]]:
            if target and target not in names:
                self.ctx.fatal("FSM 状态引用不存在", f"未定义状态: {target}", related_field="timing_fsm")
        for s in fsm.fsm_states:
            for output in s.outputs:
                if output.signal_name not in self.ctx.output_signals:
                    self.ctx.fatal("FSM 输出引用不存在", f"{s.name}: {output.signal_name}", related_field="timing_fsm.fsm_states")
        if not reset_value:
            self.ctx.fatal(
                "FSM 复位遗漏: 未指定初始状态",
                f"模块包含 {len(fsm.fsm_states)} 个状态，但复位初始状态未指定。",
                f"状态列表: {[s.name for s in fsm.fsm_states]}，请选择一个作为复位状态。",
                "timing_fsm.initial_state",
                [f"设置FSM初态为 '{fsm.fsm_states[0].name}'"])
        if fsm.fsm_transitions and reset_value:
            if not any(t.from_state == reset_value for t in fsm.fsm_transitions):
                self.ctx.warn(
                    f"FSM 初始状态 '{reset_value}' 无出边",
                    f"复位进入 '{reset_value}' 后无法切换到其他状态。",
                    "请问复位后应该进入哪个状态？该状态如何离开？", "timing_fsm.fsm_transitions",
                    ["在②号表格中添加从该状态出发的 transition", "如为终止状态可忽略"])

    def check_register_reset(self):
        keywords = ["reg", "counter", "register", "ff", "flop", "accumulator"]
        reset_value = (self.ir.constraints.reset_value or "").strip()
        for dp in self.ir.control_data_flow.data_path_logic:
            if any(kw in dp.name.lower() or kw in dp.description.lower() for kw in keywords):
                if not reset_value and not any(kw in (dp.expression + dp.description).lower()
                                               for kw in ["reset", "rst", "init", "clear"]):
                    self.ctx.fatal(
                        f"复位遗漏: '{dp.name}' 缺少复位定义",
                        f"组件 '{dp.name}' 是寄存器类时序逻辑，没有体现复位行为。",
                        f"请问复位时该寄存器的初始值应该是什么？",
                        f"data_path_logic[{dp.name}]",
                        ["在④号表格的「复位初值」列填 0", "在③号表格的逻辑表达式中加入 if(!rst_n) 分支"])

    def check_cdc(self):
        for sig in self.ir.interface_def:
            if sig.cdc_flag and not (sig.cdc_sync_mechanism or "").strip():
                self.ctx.warn(
                    f"CDC 风险: '{sig.name}' 跨时钟域但无同步方案",
                    f"信号 '{sig.name}' 标记了跨时钟域(cdc=true)，但未指定同步方式。",
                    f"请问信号 '{sig.name}' 跨时钟域时采用什么同步方案？",
                    f"interface_def[{sig.name}].cdc_sync_mechanism",
                    ["双触发器同步器 (2-FF)", "异步 FIFO", "握手协议"])

    def check_unused_input(self):
        all_src = set()
        all_text = ""
        for ts in self.ir.control_data_flow.trigger_sources:
            all_src.update(ts.source_signals)
            all_text += " " + (ts.logic_description or "")
        for t in self.ir.timing_fsm.fsm_transitions:
            all_text += " " + (t.condition or "")
        for s in self.ir.timing_fsm.fsm_states:
            for out in s.outputs:
                all_text += " " + (out.value or "")
        for sig_name in self.ctx.input_signals:
            if sig_name in (self.ir.timing_fsm.clock_name, self.ir.timing_fsm.reset_name):
                continue
            if sig_name in all_src or self._contains_signal(all_text, sig_name, case_insensitive=True):
                continue
            if any(self._contains_signal(dp.expression or "", sig_name)
                   or self._contains_signal(dp.description or "", sig_name, case_insensitive=True)
                   for dp in self.ir.control_data_flow.data_path_logic):
                continue
            self.ctx.warn(
                f"未使用输入: '{sig_name}' 没有被引用",
                f"输入信号 '{sig_name}' 在①号表格中定义了，但在③号表格的逻辑中没用到。",
                f"请问输入信号 '{sig_name}' 的作用是什么？如果不使用是否需要删除？",
                f"interface_def[{sig_name}]",
                [f"在③号表格的逻辑表达式中加入 {sig_name} 条件", "如不需要则从①号表格中删除"])

    def check_fsm_deadlock(self):
        fsm = self.ir.timing_fsm
        if not fsm.fsm_states or not fsm.fsm_transitions:
            return
        outgoing = {t.from_state for t in fsm.fsm_transitions} | {s.name for s in fsm.fsm_states if s.default_transition}
        for s in fsm.fsm_states:
            if s.name not in outgoing:
                self.ctx.warn(
                    f"FSM 死锁: '{s.name}' 无出边",
                    f"状态 '{s.name}' 进入后无法离开。",
                    "请问复位后应该进入哪个状态？该状态如何离开？", "timing_fsm.fsm_transitions",
                    ["在②号表格添加 transition", "如为终止状态可忽略"])

    def check_fsm_unreachable(self):
        fsm = self.ir.timing_fsm
        if not fsm.fsm_states or not fsm.fsm_transitions:
            return
        state_names = {s.name for s in fsm.fsm_states}
        reset_state = (fsm.initial_state or "").strip()

        if reset_state and reset_state in state_names:
            adj: dict[str, set[str]] = {name: set() for name in state_names}
            for t in fsm.fsm_transitions:
                if t.from_state in adj and t.to_state in state_names:
                    adj[t.from_state].add(t.to_state)
            for s in fsm.fsm_states:
                if s.default_transition and s.default_transition in state_names:
                    adj[s.name].add(s.default_transition)

            visited = {reset_state}
            queue = deque([reset_state])
            while queue:
                curr = queue.popleft()
                for nxt in adj.get(curr, ()):
                    if nxt not in visited:
                        visited.add(nxt)
                        queue.append(nxt)

            for s in fsm.fsm_states:
                if s.name not in visited:
                    self.ctx.warn(
                        f"FSM 不可达: '{s.name}' 无法从初态 '{reset_state}' 到达",
                        f"状态 '{s.name}' 无法从初始状态 '{reset_state}' 沿转移路径到达（可能是缺少入边或孤立环）。",
                        "请问这个状态在什么条件下会被进入？", f"timing_fsm.fsm_states[{s.name}]",
                        [f"在②号表格中添加从可达状态指向 '{s.name}' 的 transition", "如不需要则删除该状态"])
            return

        incoming = {t.to_state for t in fsm.fsm_transitions} | {s.default_transition for s in fsm.fsm_states if s.default_transition}
        for s in fsm.fsm_states:
            if s.name != reset_state and s.name not in incoming:
                self.ctx.warn(
                    f"FSM 不可达: '{s.name}' 缺少入边",
                    f"状态 '{s.name}' 没有任何迁移指向它，永远到不了。",
                    "请问这个状态在什么条件下会被进入？", f"timing_fsm.fsm_states[{s.name}]",
                    [f"在②号表格中添加指向 '{s.name}' 的 transition", "如不需要则删除该状态"])

    def check_bad_signal_ref(self):
        for ts in self.ir.control_data_flow.trigger_sources:
            for src_sig in ts.source_signals:
                if src_sig not in self.ctx.all_signals:
                    self.ctx.warn(
                        f"未定义信号引用: '{src_sig}'",
                        f"③号表格中引用了 '{src_sig}'，但①号表格中没有这个信号。",
                        f"请问信号 '{src_sig}' 是真实存在的信号吗？是否需要添加到接口定义中？",
                        f"trigger_sources[{ts.signal_name}]",
                        [f"在①号表格中添加信号 '{src_sig}'", "修正③号表格中的信号名"])

    def check_width_unspecified(self):
        for sig in self.ir.interface_def:
            if sig.width != 0:
                continue
            # 根据数据通路推断建议位宽
            suggestions = []
            for dp in self.ir.control_data_flow.data_path_logic:
                expr = (dp.expression or "") + " " + (dp.description or "")
                if not self._contains_signal(expr, sig.name):
                    continue
                # 找参与运算的输入信号位宽
                in_widths = [s.width for s in self.ir.interface_def
                             if s.width > 0 and self._contains_signal(expr, str(s.name)) and s.direction.value == 'input']
                if in_widths:
                    max_w = max(in_widths)
                    if '+' in expr or '-' in expr:
                        suggestions.append(f"设为 {max_w + 1}（{max_w}位运算 + 进位/借位）")
                    elif '*' in expr:
                        suggestions.append(f"设为 {max_w * 2}（{max_w}位乘法）")
                    suggestions.append(f"设为 {max_w}（与输入同宽，舍去进位）")
                break
            if not suggestions:
                suggestions = ["设为 8", "设为 16", "设为 32"]
            self.ctx.warn(
                f"位宽未指定: '{sig.name}'",
                f"信号 '{sig.name}' 的位宽为「未定义」（0），用户没有指定。",
                f"请问信号 '{sig.name}' 的位宽应该是多少？",
                f"interface_def[{sig.name}].width",
                suggestions)

    def check_notes_warnings(self):
        notes = (self.ir.notes or "").strip()
        if not notes:
            return

        # 用正则提取所有 ⚠️ 声明（notes 可能用换行或分号拼接多条），按出现顺序去重
        raw_warnings = re.findall(r'⚠️[^；;\n]*', notes)
        if not raw_warnings:
            return

        warnings_found = []
        seen_warnings = set()
        param_names = []
        seen_params = set()
        for w in raw_warnings:
            clean = w.lstrip("⚠️").strip()
            if not clean or clean in seen_warnings:
                continue
            seen_warnings.add(clean)
            # 先剥离括号内冗长解释，避免截断成半个未闭合括号
            no_paren = re.sub(r'（[^）]*）|\([^)]*\)', '', clean).strip()
            m = re.match(r"未指定\s*([^，,。；;：:]+)", no_paren)
            if m:
                pname = m.group(1).strip()
            else:
                head = re.split(r'[，,。；;]', no_paren)[0].strip()
                pname = head[:24].rstrip('（(').strip() or clean[:18].rstrip('（(').strip()
            if pname and pname not in seen_params:
                seen_params.add(pname)
                param_names.append(pname)
                warnings_found.append(clean)

        if not param_names:
            return

        # 生成去重后的真实可选项：全盘接受 + 每参数接受
        options = ["✅ 全盘接受所有默认值并确认"]
        options += [f"接受默认：{p} 并确认" for p in param_names]

        self.ctx.warn(
            f"信息缺失提醒（{len(param_names)} 项未指定）",
            "以下参数未在需求中明确，已按默认策略补全，建议确认：\n" +
            "\n".join(f"  ⚠️ {w}" for w in warnings_found),
            "请问以下参数是否全部接受默认值？", "notes",
            options)

    # ═══════════════════════════════════════════════════════════
    # 变量闭环 & 格式完整性（确定性规则，不依赖 LLM）
    # ═══════════════════════════════════════════════════════════

    def _contains_signal(self, text: str, sig_name: str, case_insensitive: bool = False) -> bool:
        """按 ASCII 标识符边界匹配信号名，避免短名（如 a）误命中长名（如 data_in），并兼容中英混排文本"""
        if not text or not sig_name:
            return False
        flags = re.IGNORECASE if case_insensitive else 0
        return bool(re.search(rf'(?<![A-Za-z0-9_]){re.escape(sig_name)}(?![A-Za-z0-9_])', text, flags))

    def _extract_identifiers(self, text: str) -> set[str]:
        """从 Verilog 表达式/条件中提取非关键字标识符（支持单字母信号，避免吞入相邻中文）"""
        if not text:
            return set()
        # Verilog 关键字 + 硬件原语
        keywords = {
            "posedge", "negedge", "or", "and", "not", "assign", "always",
            "begin", "end", "if", "else", "case", "endcase", "wire", "reg",
            "input", "output", "inout", "module", "endmodule", "parameter",
            "localparam", "signed", "unsigned", "_",
        }
        # 匹配 Verilog 标识符（含单字母信号如 x/z/a/b/q）: [a-zA-Z_][a-zA-Z0-9_]*
        text = re.sub(r"(?:\d+)?'[sS]?[bBoOdDhH][0-9a-fA-F_xXzZ?]+|'[01xXzZ]", " ", text)
        ids = set(re.findall(r'(?<![A-Za-z0-9_])([a-zA-Z_][a-zA-Z0-9_]*)(?![A-Za-z0-9_])', text))
        # 过滤数字字面量
        ids = {i for i in ids if not re.match(r'^\d+[bo]?[xXzZ_]', i) and not i.startswith("0x")}
        return ids - keywords

    def _all_defined_vars(self) -> dict[str, str]:
        """收集 data_path_logic 中所有已定义变量的 name -> expression"""
        defined: dict[str, str] = {}
        for dp in self.ir.control_data_flow.data_path_logic:
            name = (dp.name or "").strip()
            expr = (dp.expression or "").strip()
            if name:
                defined[name] = expr
        return defined

    def check_cdf_empty(self):
        """[Fatal] control_data_flow.trigger_sources 为空数组"""
        ts = self.ir.control_data_flow.trigger_sources
        if not ts and not self.ctx.output_signals.issubset(self.ctx.triggered_signals):
            self.ctx.fatal(
                "control_data_flow 为空",
                "③号表格（控制与数据流）的 trigger_sources 为空数组，所有输出信号缺少驱动逻辑。",
                "请为每个输出信号指定触发源和逻辑表达式。",
                "control_data_flow.trigger_sources",
                [
                    "为每个 output 信号添加一条 trigger_source",
                    "signal_name 填输出信号名，logic_description 填驱动算式",
                    "如 dout 由 acc 驱动则填 logic_description='acc'",
                ])

    def check_trigger_output_parity(self):
        """[Warning] 检查输出信号是否都有驱动"""
        ts_count = len(self.ir.control_data_flow.trigger_sources)
        pure_outputs = set(n for n in self.ctx.output_signals
                        if n not in self.ctx.input_signals)
        if ts_count == 0:
            return  # 由 check_cdf_empty 处理
        missing = pure_outputs - self.ctx.triggered_signals
        if missing:
            self.ctx.warn(
                f"输出信号缺少驱动: {', '.join(sorted(missing))}",
                f"以下输出信号在 trigger_sources 中没有对应的驱动定义。",
                f"这些输出信号应该由什么逻辑驱动？",
                "control_data_flow.trigger_sources",
                [f"为 {m} 添加 trigger_source 条目" for m in sorted(missing)])

    def check_variable_closure(self):
        """[Fatal] 变量闭环铁律：FSM 条件中引用的非接口变量必须在 data_path_logic 中定义"""
        defined = self._all_defined_vars()
        iface_names = self.ctx.all_signals  # 接口信号不需要在 data_path_logic 中定义

        # 收集所有被引用的非接口变量
        dangling_vars: dict[str, list[str]] = {}  # var -> [来源描述]

        # 1) FSM 转移条件
        for t in self.ir.timing_fsm.fsm_transitions:
            cond = (t.condition or "").strip()
            ids = self._extract_identifiers(cond)
            for vid in ids:
                if vid not in iface_names and vid not in defined:
                    dangling_vars.setdefault(vid, []).append(
                        f"FSM 转移 {t.from_state}→{t.to_state} 条件 '{cond[:40]}'")

        for s in self.ir.timing_fsm.fsm_states:
            for output in s.outputs:
                for vid in self._extract_identifiers(output.value):
                    if vid not in iface_names and vid not in defined:
                        dangling_vars.setdefault(vid, []).append(f"FSM {s.name} 输出 {output.signal_name}")
        if not dangling_vars:
            return

        lines = []
        for var, sources in sorted(dangling_vars.items()):
            lines.append(f"  • {var} — 出现在: {'; '.join(sources[:2])}")

        suggestions = []
        for var in dangling_vars:
            suggestions.append(
                f"在 data_path_logic 中添加条目: name='{var}', expression='<{var} 的更新算式>'")

        self.ctx.fatal(
            f"变量闭环破裂: {len(dangling_vars)} 个未定义变量",
            f"以下变量在条件/表达式中被引用，但未在 data_path_logic 中定义:\n" + "\n".join(lines),
            "请为每个未定义变量补充 data_path_logic 条目（含位宽声明和 RHS 算式）。",
            "control_data_flow.data_path_logic",
            suggestions)

    def check_overflow_notes_mismatch(self):
        """[Warning] notes 中的溢出声明与 constraints.overflow_handling 矛盾"""
        notes = (self.ir.notes or "").strip()
        if not notes:
            return
        overflow = str(self.ir.constraints.overflow_handling.value if hasattr(
            self.ir.constraints.overflow_handling, 'value') else self.ir.constraints.overflow_handling)

        # notes 说"回绕"但约束不是 wrap
        if "回绕" in notes and overflow != "wrap":
            suggestions = (
                ["删除 notes 中'回绕'声明并追加 '• 用户已确认溢出行为：饱和截断'", "统一为 'wrap' 并更新 constraints"]
                if overflow == "saturate"
                else [f"统一为 '{overflow}' 并更新 notes", "统一为 'wrap' 并更新 constraints"]
            )
            self.ctx.warn(
                f"溢出声明矛盾: notes 含'回绕'但约束为 '{overflow}'",
                f"notes 中有回绕相关声明，但 constraints.overflow_handling 实际为 '{overflow}'。",
                f"请确认溢出行为是 '{overflow}' 还是 'wrap'。",
                "constraints.overflow_handling",
                suggestions)
        # 约束是 wrap 但 notes 明确提及"饱和"（排除“未指定”类提醒）
        if overflow == "wrap" and "饱和" in notes and "未指定" not in notes:
            self.ctx.warn(
                "溢出声明矛盾: 约束为 'wrap' 但 notes 提及'饱和'",
                "notes 中有饱和相关声明，但 constraints.overflow_handling 为 'wrap'。",
                "请确认溢出行为。", "constraints.overflow_handling",
                ["若需求有饱和截断则改为 'saturate'", "若确认回绕则清理 notes 中饱和相关声明"])

    def check_handshake_completeness(self):
        """[Warning] Valid/Ready 握手：FSM 转移条件只用单边信号"""
        # 找出接口中的 valid/ready 信号对
        valid_names = {s.name for s in self.ir.interface_def
                       if re.search(r'valid', s.name, re.IGNORECASE)}
        ready_names = {s.name for s in self.ir.interface_def
                       if re.search(r'ready', s.name, re.IGNORECASE)}

        if not valid_names and not ready_names:
            return

        for t in self.ir.timing_fsm.fsm_transitions:
            cond = (t.condition or "").strip()
            if not cond:
                continue
            has_valid = any(re.search(r'\b' + re.escape(v) + r'\b', cond) for v in valid_names)
            has_ready = any(re.search(r'\b' + re.escape(r) + r'\b', cond) for r in ready_names)
            # 有 valid 没 ready，或有 ready 没 valid → 可能不完整
            if has_valid and not has_ready:
                partner = [r for r in ready_names if r.replace('ready','') in cond or 'ready' in cond.lower()]
                self.ctx.warn(
                    f"握手条件不完整: {t.from_state}→{t.to_state}",
                    f"转移条件 '{cond}' 包含 valid 但缺少 ready 信号。Valid/Ready 协议要求双边握手。",
                    f"请补全 {t.from_state}→{t.to_state} 的握手条件为 valid && ready。",
                    f"timing_fsm.fsm_transitions[{t.from_state}→{t.to_state}]",
                    [f"将条件改为完整握手: <valid> && <ready>"])
            if has_ready and not has_valid:
                self.ctx.warn(
                    f"握手条件不完整: {t.from_state}→{t.to_state}",
                    f"转移条件 '{cond}' 包含 ready 但缺少 valid 信号。Valid/Ready 协议要求双边握手。",
                    f"请补全 {t.from_state}→{t.to_state} 的握手条件为 valid && ready。",
                    f"timing_fsm.fsm_transitions[{t.from_state}→{t.to_state}]",
                    [f"将条件改为完整握手: <valid> && <ready>"])

    def check_fsm_completeness(self):
        """[Fatal] FSM 有转移边但缺 fsm_states 定义"""
        has_transitions = len(self.ir.timing_fsm.fsm_transitions) > 0
        has_states = len(self.ir.timing_fsm.fsm_states) > 0
        if has_transitions and not has_states:
            self.ctx.fatal(
                "FSM 不完整: 有转移边但无状态定义",
                "timing_fsm.fsm_transitions 存在，但 fsm_states 为空。每个转移边引用的状态必须有对应定义。",
                "请补充 fsm_states 列表。",
                "timing_fsm.fsm_states",
                ["为每个转移边中出现的 from_state/to_state 添加 fsm_states 条目"])

    def check_signed_attribute(self):
        """[Warning] 数据信号符号类型未声明"""
        arith = str(self.ir.constraints.arithmetic_type or "").lower()
        # 约束声明 signed → 检查是否落实到信号
        if arith == "signed":
            for sig in self.ir.interface_def:
                name = str(sig.name or "").lower()
                if name in ("clk", "clock", "rst", "rst_n", "reset", "en", "ce"):
                    continue
                if "valid" in name or "ready" in name or "enable" in name or "interrupt" in name:
                    continue
                if sig.width > 1 and getattr(sig, 'signed', None) is not True:
                    self.ctx.warn(
                        f"signed 属性缺失: '{sig.name}'",
                        f"constraints.arithmetic_type=signed，但信号 '{sig.name}' (width={sig.width}) 未标记 signed=true。",
                        f"请确认 '{sig.name}' 是否有符号。",
                        f"interface_def[{sig.name}].signed",
                        [f"设 signed=true"])
        # 无约束声明，检查是否存在符号不确定的数据信号（仅输入操作数）
        elif not arith:
            unchecked = [s for s in self.ir.interface_def
                         if getattr(s, 'width', 0) > 1 and getattr(s, 'signed', None) is None
                         and hasattr(s, 'direction') and (s.direction.value if hasattr(s.direction, 'value') else str(s.direction)) == 'input'
                         and not any(k in str(s.name).lower() for k in ("clk","rst","valid","ready","en","ce"))]
            if unchecked:
                names = [s.name for s in unchecked]
                self.ctx.warn(
                    f"操作数符号类型未定义: {', '.join(names[:3])}",
                    f"数据信号 {', '.join(names)} 的符号类型未指定。无符号/有符号会影响算术运算和比较结果。",
                    "请指定 signed=true（有符号）或 signed=false（无符号）。",
                    "interface_def",
                    ["统一设为 signed=true（有符号）", "统一设为 signed=false（无符号）"])


    def check_arithmetic_width_ambiguity(self):
        """[Warning] 算术运算结果位宽歧义：输入位宽已知但输出位宽未定义"""
        inputs = [s for s in self.ir.interface_def
                  if getattr(s, 'width', 0) > 1 and s.direction.value in ('input', 'inout')]
        outputs = [s for s in self.ir.interface_def
                   if getattr(s, 'direction', None) and str(s.direction.value) in ('output', 'inout')]
        # 查找 data_path_logic 中的算术运算
        arith_ops = re.compile(r'[+\-*]')
        for dp in self.ir.control_data_flow.data_path_logic:
            expr = (dp.expression or "") + (dp.description or "")
            if not arith_ops.search(expr):
                continue
            for out in outputs:
                if getattr(out, 'width', 0) == 0:
                    # 找到参与运算的输入
                    in_widths = [getattr(s, 'width', 0) for s in inputs
                                 if self._contains_signal(expr, str(s.name)) and getattr(s, 'width', 0) > 0]
                    if in_widths:
                        max_in = max(in_widths)
                        self.ctx.warn(
                            f"算术结果位宽歧义: '{out.name}'",
                            f"数据通路含算术运算（{dp.name}），输入位宽已知（最大 {max_in} 位），"
                            f"但输出 '{out.name}' 位宽未定义。加法可能需 {max_in + 1} 位，乘法可能需 {max_in * 2} 位。",
                            f"输出 '{out.name}' 的期望位宽是多少？",
                            f"interface_def[{out.name}].width",
                            [f"设 width={max_in + 1}（加法器）", f"设 width={max_in * 2}（乘法器）"])

    def check_stateful_without_clock(self):
        """[Warning] 检测到状态结构但缺少时钟定义"""
        has_fsm = len(self.ir.timing_fsm.fsm_states) > 0 or len(self.ir.timing_fsm.fsm_transitions) > 0
        has_reg = any(k in str(dp.name).lower() + str(dp.description).lower()
                      for dp in self.ir.control_data_flow.data_path_logic
                      for k in ("counter", "register", "acc", "accumulator", "cnt", "pipeline"))
        if not has_fsm and not has_reg:
            return
        has_clock = any("clk" in str(s.name).lower() or "clock" in str(s.name).lower()
                        for s in self.ir.interface_def)
        if not has_clock:
            self.ctx.warn(
                "状态逻辑缺少时钟信号",
                f"IR 包含状态结构（{'FSM' if has_fsm else ''}{' + ' if has_fsm and has_reg else ''}{'寄存器/计数器' if has_reg else ''}），"
                "但 interface_def 中没有时钟信号 clk。时序逻辑需要时钟驱动。",
                "是否需要添加时钟信号 clk？",
                "interface_def",
                ["添加 clk (input, 1bit)", "如为纯组合逻辑请删除时序结构"])

    def check_ir_fidelity(self):
        bs = self.ir.behavior_summary
        if not bs or not isinstance(bs, dict):
            return

        # 1. 用户明确要求的算术符号 vs 实际接口 signed
        arith = bs.get("arithmetic_type", "")
        if arith == "signed":
            for sig in self.ir.interface_def:
                if getattr(sig, 'signed', None) is None and getattr(sig, 'width', 0) > 1:
                    if not any(k in str(sig.name).lower() for k in ("valid", "ready", "clk", "rst", "en")):
                        self.ctx.warn(
                            f"保真度: '{sig.name}' 缺少 signed",
                            f"behavior_summary 标记 arithmetic_type=signed，但 '{sig.name}' 未设 signed=true。",
                            f"请确认 '{sig.name}' 是否有符号。",
                            f"interface_def[{sig.name}].signed",
                            ["设 signed=true"])
        if arith == "unsigned":
            for sig in self.ir.interface_def:
                if hasattr(sig, 'signed') and sig.signed is True:
                    self.ctx.warn(
                        f"保真度冲突: '{sig.name}' signed=true 但需求为 unsigned",
                        f"behavior_summary 标记 arithmetic_type=unsigned，但 '{sig.name}' 设了 signed=true。",
                        "", f"interface_def[{sig.name}].signed",
                        ["改为 signed=false 或不填"])

        # 2. FSM 状态必须标 derived（除非用户显式命名）
        stateful = bs.get("stateful", False)
        if stateful and self.ir.timing_fsm.fsm_states:
            for s in self.ir.timing_fsm.fsm_states:
                src = getattr(s, 'source_type', None)
                if src != "derived" and src != "explicit":
                    self.ctx.warn(
                        f"保真度: FSM 状态 '{s.name}' 缺少 source 标记",
                        f"behavior_summary.stateful=true 但状态 '{s.name}' 未标 source。FSM 状态属推导信息，应标 'derived'。",
                        "", f"timing_fsm.fsm_states[{s.name}]",
                        ["设 source_type='derived'（LLM推导）或 source_type='explicit'（用户明确命名）"])

        # 3. 检查实现细节关键词（counter/register/buffer/shift_reg）是否标 derived
        impl_keywords = ("counter", "register", "buffer", "shift_reg", "shift_register",
                         "accumulator", "pipeline", "fifo", "ram", "cache")
        for dp in self.ir.control_data_flow.data_path_logic:
            name_lower = str(dp.name).lower()
            desc_lower = str(dp.description).lower()
            if any(k in name_lower or k in desc_lower for k in impl_keywords):
                src = getattr(dp, 'source_type', None)
                if src != "derived":
                    self.ctx.warn(
                        f"保真度: '{dp.name}' 是实现细节，应标 derived",
                        f"data_path_logic 中 '{dp.name}' 涉及实现结构（计数器/寄存器/缓冲），"
                        "应设 source_type='derived'，并在 description 标注'推导'。",
                        "", f"data_path_logic[{dp.name}]",
                        ["设 source_type='derived'", "description 改写为需求语义而非实现描述"])


    def check_clock_signal_validity(self):
        """[Warning] clk 信号必须是 1 位 input"""
        for s in self.ir.interface_def:
            if str(s.name).lower() in ("clk", "clock", "clk_i", "sys_clk", "aclk"):
                issues = []
                if str(s.direction.value) != "input":
                    issues.append(f"方向为 {s.direction.value}（应为 input）")
                if getattr(s, 'width', 1) != 1:
                    issues.append(f"位宽为 {s.width}（应为 1）")
                if issues:
                    self.ctx.warn(
                        f"时钟信号 '{s.name}' 定义异常: {'; '.join(issues)}",
                        f"时钟信号应为 1 位 input。", "", f"interface_def[{s.name}]",
                        ["改正方向为 input", "改正位宽为 1"])

    def check_output_width_conflict(self):
        """[Warning] 数据通路表达式的输入位宽 > 输出位宽，可能截断"""
        for dp in self.ir.control_data_flow.data_path_logic:
            expr = dp.expression or ""
            for out_sig in self.ir.interface_def:
                if str(out_sig.direction.value) not in ("output", "inout"):
                    continue
                out_w = getattr(out_sig, 'width', 0)
                if out_w <= 0:
                    continue
                # 找表达式里引用的输入信号
                in_widths = [getattr(s, 'width', 0) for s in self.ir.interface_def
                             if self._contains_signal(expr, str(s.name)) and getattr(s, 'width', 0) > out_w
                             and str(s.direction.value) in ("input", "inout")]
                if in_widths:
                    self.ctx.warn(
                        f"输出位宽可能不足: '{out_sig.name}' ({out_w} 位)",
                        f"表达式引用了更宽的输入信号（最大 {max(in_widths)} 位），"
                        f"但输出 '{out_sig.name}' 仅有 {out_w} 位，可能发生截断。",
                        f"'{out_sig.name}' 的位宽是否需要增大？",
                        f"interface_def[{out_sig.name}].width",
                        [f"增大为 {max(in_widths)} 位或以上"])

    def check_reset_consistency(self):
        """[Warning] FSM/寄存器存在但复位行为未指定"""
        has_state = (len(self.ir.timing_fsm.fsm_states) > 0
                     or any(k in str(dp.name).lower() + str(dp.description).lower()
                            for dp in self.ir.control_data_flow.data_path_logic
                            for k in ("counter", "register", "acc", "cnt")))
        if not has_state:
            return
        rb = str(self.ir.constraints.reset_behavior.value if hasattr(
            self.ir.constraints.reset_behavior, 'value') else self.ir.constraints.reset_behavior)
        if rb == "unspecified":
            self.ctx.warn(
                "时序逻辑缺少复位定义",
                "IR 包含状态结构（FSM/寄存器/计数器），但 reset_behavior 为 unspecified。"
                "时序逻辑通常需要定义复位行为。",
                "复位是异步低电平、同步高电平，还是不需要复位？",
                "constraints.reset_behavior",
                ["设为 async_active_low（异步低电平）", "如确实不需要复位请忽略"])


def run_static_check(ir: HardwareIR) -> CheckContext:
    return StaticChecker(ir).run()


def has_fatal(ctx: CheckContext) -> bool:
    return len(ctx.fatals) > 0


def is_clean(ctx: CheckContext) -> bool:
    return len(ctx.defects) == 0
