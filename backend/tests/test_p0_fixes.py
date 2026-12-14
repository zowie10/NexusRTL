import asyncio
import json
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import main
from models import HardwareIR
from static_checker import StaticChecker


def _mock_async_client(*payloads):
    client = MagicMock()
    client.with_options.return_value = client
    client.close = AsyncMock()
    client.chat.completions.create = AsyncMock(
        side_effect=[
            SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(p, ensure_ascii=False)))])
            for p in payloads
        ]
    )
    return client


class P0RegressionTests(unittest.TestCase):
    def test_single_letter_signal_variable_closure_and_word_boundary(self):
        # 1) 单字母变量 x 在 FSM 条件中被引用但未定义 → 必须触发变量闭环 Fatal
        ir_missing = HardwareIR(
            module_name="top_single",
            interface_def=[
                {"name": "clk", "width": 1, "direction": "input"},
                {"name": "z", "width": 1, "direction": "output"},
            ],
            timing_fsm={
                "initial_state": "S0",
                "clock_name": "clk",
                "fsm_states": [
                    {"name": "S0", "outputs": [{"signal_name": "z", "value": "0"}], "default_transition": "S0"},
                    {"name": "S1", "outputs": [{"signal_name": "z", "value": "q"}], "default_transition": "S0"},
                ],
                "fsm_transitions": [
                    {"from_state": "S0", "to_state": "S1", "condition": "x == 1'b1"},
                ],
            },
            control_data_flow={
                "trigger_sources": [{"signal_name": "z", "trigger_condition": "posedge clk", "logic_description": "z"}],
                "data_path_logic": [],
            },
        )
        defects = StaticChecker(ir_missing).run().defects
        closure = [d for d in defects if d.type == "fatal" and "变量闭环破裂" in d.title]
        self.assertEqual(len(closure), 1)
        self.assertIn("x", closure[0].description)
        self.assertIn("q", closure[0].description)

        # 2) 短信号名 a 不应被 data_in 子串误匹配为“已使用”或导致误报位宽冲突
        ir_substr = HardwareIR(
            module_name="substr_guard",
            interface_def=[
                {"name": "a", "width": 16, "direction": "input"},
                {"name": "data_in", "width": 4, "direction": "input"},
                {"name": "y", "width": 4, "direction": "output"},
            ],
            control_data_flow={
                "trigger_sources": [{"signal_name": "y", "trigger_condition": "组合逻辑", "logic_description": "data_in"}],
                "data_path_logic": [{"name": "y", "expression": "data_in", "description": "透传 data_in"}],
            },
        )
        substr_defects = StaticChecker(ir_substr).run().defects
        unused = [d for d in substr_defects if "未使用输入: 'a'" in d.title]
        width_conflict = [d for d in substr_defects if "输出位宽可能不足: 'y'" in d.title]
        self.assertEqual(len(unused), 1, "输入 'a' 不应被 data_in 子串误判为已使用")
        self.assertEqual(len(width_conflict), 0, "16 位输入 'a' 不应被表达式 'data_in' 误命中为截断风险")

    def test_fsm_unreachable_detects_isolated_cycle(self):
        # S0 自环；S1 <-> S2 形成孤立环（均有入边，但从初态 S0 不可达）
        # S3 通过 S0 的 default_transition 可达（验证 BFS 遍历 default_transition）
        ir = HardwareIR(
            module_name="fsm_cycle",
            interface_def=[
                {"name": "clk", "width": 1, "direction": "input"},
                {"name": "x", "width": 1, "direction": "input"},
                {"name": "z", "width": 1, "direction": "output"},
            ],
            timing_fsm={
                "initial_state": "S0",
                "clock_name": "clk",
                "fsm_states": [
                    {"name": "S0", "outputs": [{"signal_name": "z", "value": "0"}], "default_transition": "S3"},
                    {"name": "S3", "outputs": [{"signal_name": "z", "value": "1"}], "default_transition": "S0"},
                    {"name": "S1", "outputs": [{"signal_name": "z", "value": "0"}], "default_transition": "S2"},
                    {"name": "S2", "outputs": [{"signal_name": "z", "value": "1"}], "default_transition": "S1"},
                ],
                "fsm_transitions": [
                    {"from_state": "S0", "to_state": "S0", "condition": "x == 1'b1"},
                    {"from_state": "S1", "to_state": "S2", "condition": "x == 1'b1"},
                    {"from_state": "S2", "to_state": "S1", "condition": "x == 1'b0"},
                ],
            },
            control_data_flow={
                "trigger_sources": [{"signal_name": "z", "trigger_condition": "posedge clk", "logic_description": "z"}],
            },
        )
        defects = StaticChecker(ir).run().defects
        unreachable = [d for d in defects if "FSM 不可达" in d.title]
        unreachable_locs = {d.related_field for d in unreachable}
        self.assertIn("timing_fsm.fsm_states[S1]", unreachable_locs, f"应检出孤立环状态 S1: {unreachable_locs}")
        self.assertIn("timing_fsm.fsm_states[S2]", unreachable_locs, f"应检出孤立环状态 S2: {unreachable_locs}")
        self.assertNotIn("timing_fsm.fsm_states[S0]", unreachable_locs)
        self.assertNotIn("timing_fsm.fsm_states[S3]", unreachable_locs, "通过 default_transition 可达的 S3 不应误报")

    def test_sanitize_and_normalize_preserve_registers_and_reset_ambiguity(self):
        raw = {
            "module_name": "acc_mod",
            "interface_def": [
                {"name": "clk", "width": 1, "direction": "input"},
                {"name": "din", "width": 8, "direction": "input"},
                {"name": "dout", "width": 16, "direction": "output"},
            ],
            "constraints": {"reset_behavior": "无复位"},
            "control_data_flow": {
                "trigger_sources": [
                    {"signal_name": "acc", "trigger_condition": "posedge clk", "logic_description": "acc + din"},
                    {"signal_name": "dout", "trigger_condition": "posedge clk", "logic_description": "acc"},
                ],
                "data_path_logic": [],
            },
        }
        main._normalize_ir_fields(raw)
        main._sanitize_ir_data(raw)

        # reset_behavior 应归一化为 unspecified，而不是偷偷改为 async_active_low
        self.assertEqual(raw["constraints"]["reset_behavior"], "unspecified")
        # acc 不应被篡改为 dout，而应归入 data_path_logic；trigger_sources 只保留端口 dout
        ts_names = [t["signal_name"] for t in raw["control_data_flow"]["trigger_sources"]]
        dp_names = [d["name"] for d in raw["control_data_flow"]["data_path_logic"]]
        self.assertEqual(ts_names, ["dout"])
        self.assertIn("acc", dp_names)

        ir = HardwareIR(**raw)
        defects = StaticChecker(ir).run().defects
        self.assertTrue(any("缺少复位定义" in d.title for d in defects))

    def test_nl_to_ir_split_unwraps_control_data_flow(self):
        fsm_payload = {
            "initial_state": "IDLE",
            "clock_name": "clk",
            "clock_edge": "posedge",
            "fsm_states": [
                {"name": "IDLE", "description": "wait", "outputs": [{"signal_name": "dout", "value": "0"}], "default_transition": "IDLE"},
                {"name": "RUN", "description": "run", "outputs": [{"signal_name": "dout", "value": "acc"}], "default_transition": "IDLE"},
            ],
            "fsm_transitions": [
                {"from_state": "IDLE", "to_state": "RUN", "condition": "en == 1'b1"},
            ],
        }
        datapath_payload = {
            "control_data_flow": {
                "trigger_sources": [
                    {"signal_name": "dout", "trigger_condition": "posedge clk", "logic_description": "acc"},
                ],
                "data_path_logic": [
                    {"name": "acc", "expression": "acc + din", "description": "累加寄存器"},
                ],
            }
        }
        req = main.NL2IRSplitRequest(
            api_url="https://example.invalid/v1",
            api_key="unused",
            model_name="mock",
            message="带使能 en 的累加模块",
            module_name="acc_split",
            interface_def=[
                {"name": "clk", "width": 1, "direction": "input"},
                {"name": "en", "width": 1, "direction": "input"},
                {"name": "din", "width": 8, "direction": "input"},
                {"name": "dout", "width": 16, "direction": "output"},
            ],
            constraints={"reset_behavior": "unspecified"},
        )
        client = _mock_async_client(fsm_payload, datapath_payload)
        with patch.object(main, "_make_async_client", return_value=client):
            resp = asyncio.run(main.nl_to_ir_split(req))

        self.assertEqual(resp.status, "success")
        self.assertIsNotNone(resp.ir)
        self.assertEqual(len(resp.ir.control_data_flow.trigger_sources), 1)
        self.assertEqual(resp.ir.control_data_flow.trigger_sources[0].signal_name, "dout")
        self.assertEqual(len(resp.ir.control_data_flow.data_path_logic), 1)
        self.assertEqual(resp.ir.control_data_flow.data_path_logic[0].name, "acc")


if __name__ == "__main__":
    unittest.main()
