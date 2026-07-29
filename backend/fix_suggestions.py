"""批量给 StaticChecker 规则补 suggestions"""
import re

with open('D:/Project/NexusRTL/backend/static_checker.py', 'r', encoding='utf-8') as f:
    content = f.read()

replacements = [
    # F3 接口悬空
    (
        '''clarification=f"请补充输出信号 '{sig_name}' 的触发源定义（trigger_source），描述它的驱动逻辑。"''',
        '''clarification=f"请补充输出信号 '{sig_name}' 的触发源定义（trigger_source），描述它的驱动逻辑。",
                    suggestions=[
                        f"在 control_data_flow.trigger_sources 中新增条目，signal_name='{sig_name}'",
                        f"填写 '{sig_name}' 的 logic_description（如 '由计数器驱动'）",
                    ],'''
    ),
    # F4 FSM 复位
    (
        '''f"FSM 状态列表: {[s.name for s in fsm.fsm_states]}。"''',
        '''f"FSM 状态列表: {[s.name for s in fsm.fsm_states]}。请指定复位时的初始状态。",
                suggestions=[
                    f"设置 reset_value = '{fsm.fsm_states[0].name}'（以 {fsm.fsm_states[0].name} 为复位初始状态）",
                ],'''
    ),
    # F4 FSM 初始无出边
    (
        '''"请检查 FSM 迁移表是否完整。"''',
        '''"请检查 FSM 迁移表是否完整。",
                suggestions=[
                    "为该状态添加至少一条 fsm_transition（出边）",
                    "如果这是终止状态，可忽略此警告",
                ],'''
    ),
    # F5 寄存器复位遗漏
    (
        '''f"请说明 '{dp.name}' 的复位初值或复位条件。"''',
        '''f"请说明 '{dp.name}' 的复位初值或复位条件。",
                    suggestions=[
                        f"在 '{dp.name}' 的 expression 字段中添加复位赋值逻辑",
                        f"设置 constraints.reset_value 为明确的复位值",
                    ],'''
    ),
    # W1 CDC 同步
    (
        '''f"请为信号 '{sig.name}' 描述跨时钟域同步机制，"''',
        '''f"请为信号 '{sig.name}' 描述跨时钟域同步机制，",
                    suggestions=[
                        "双触发器同步器 (2-FF synchronizer) — 适用于单比特控制信号",
                        "异步 FIFO — 适用于多比特数据总线",
                        "握手协议 (request-acknowledge) — 适用于低速控制信号",
                    ],'''
    ),
    # W2 未使用输入
    (
        '''f"请确认 '{sig_name}' 是否必要，或将其从接口中移除。"''',
        '''f"请确认 '{sig_name}' 是否必要，或将其从接口中移除。",
                    suggestions=[
                        f"将 '{sig_name}' 添加到某 trigger_source 的 source_signals 中",
                        f"在 data_path_logic 中添加引用 '{sig_name}' 的逻辑",
                        f"如果该信号确实不需要，从 interface_def 中删除",
                    ],'''
    ),
    # W3 FSM 不可达/死锁
    (
        '''f"进入状态 '{state_name}' 后无法迁移到其他状态。"''',
        '''f"进入状态 '{state_name}' 后无法迁移到其他状态。",
                    suggestions=[
                        f"添加从 '{state_name}' 出发的 fsm_transition",
                        "如果这是终止状态，可忽略此警告",
                    ],'''
    ),
    (
        '''f"状态 '{state_name}' 没有任何迁移 (transition) 指向它，"''',
        '''f"状态 '{state_name}' 没有任何迁移 (transition) 指向它，",
                    suggestions=[
                        f"添加一条目标为 '{state_name}' 的 fsm_transition",
                        "或将该状态从 fsm_states 中移除",
                    ],'''
    ),
    # W4 触发源引用不存在
    (
        '''f"请将 '{src_sig}' 添加到接口定义中，或修正 source_signals。"''',
        '''f"请将 '{src_sig}' 添加到接口定义中，或修正 source_signals。",
                    suggestions=[
                        f"在 interface_def 中添加信号 '{src_sig}'",
                        f"修正 source_signals 中的信号名",
                    ],'''
    ),
    # W5 位宽未指定
    (
        '''f"请指定信号 '{sig.name}' 的位宽，如 8、16、32 等。"''',
        '''f"请指定信号 '{sig.name}' 的位宽，如 8、16、32 等。",
                    suggestions=[
                        "指定具体位宽数值，如计数器常用 8/16/32",
                        "在需求中补充位宽信息后重新提取 IR",
                    ],'''
    ),
]

count = 0
for old, new in replacements:
    if old in content:
        content = content.replace(old, new)
        count += 1
    else:
        print(f'NOT FOUND: {old[:60]}...')

with open('D:/Project/NexusRTL/backend/static_checker.py', 'w', encoding='utf-8') as f:
    f.write(content)

print(f'Replaced {count}/{len(replacements)} rules')
