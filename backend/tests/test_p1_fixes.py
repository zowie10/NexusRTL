import asyncio
import json
import unittest
from subprocess import CompletedProcess
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import main
from models import HARDWARE_IR_JSON_SCHEMA, HardwareIR
from simulation import run_simulation_process
from static_checker import StaticChecker


class P1RegressionTests(unittest.TestCase):
    def test_hardware_ir_json_schema_synced_with_models(self):
        parsed = json.loads(HARDWARE_IR_JSON_SCHEMA)
        sig_schema = parsed["interface_def"][0]
        for key in ("registered", "signed", "source_type"):
            self.assertIn(key, sig_schema)

        fsm_schema = parsed["timing_fsm"]
        self.assertIn("initial_state_source_type", fsm_schema)
        self.assertIn("source_type", fsm_schema["fsm_states"][0])
        self.assertIn("source_type", fsm_schema["fsm_states"][0]["outputs"][0])

        cdf_schema = parsed["control_data_flow"]
        self.assertIn("source_type", cdf_schema["trigger_sources"][0])
        self.assertIn("source_type", cdf_schema["data_path_logic"][0])

        c_schema = parsed["constraints"]
        self.assertIn("unspecified", c_schema["reset_behavior"])
        self.assertIn("unspecified", c_schema["overflow_handling"])
        self.assertIn("arithmetic_type", c_schema)
        self.assertIn("behavior_summary", parsed)

    def test_overflow_notes_mismatch_deduplicated(self):
        ir_sat = HardwareIR(
            module_name="sat_adder",
            interface_def=[
                {"name": "a", "width": 8, "direction": "input", "signed": False},
                {"name": "b", "width": 8, "direction": "input", "signed": False},
                {"name": "y", "width": 8, "direction": "output", "signed": False},
            ],
            control_data_flow={
                "trigger_sources": [{"signal_name": "y", "trigger_condition": "组合逻辑", "logic_description": "a + b"}],
                "data_path_logic": [{"name": "y", "expression": "a + b"}],
            },
            constraints={"overflow_handling": "saturate"},
            notes="⚠️ 默认回绕处理",
        )
        defects = StaticChecker(ir_sat).run().defects
        overflow_warns = [d for d in defects if "溢出声明矛盾" in d.title]
        self.assertEqual(len(overflow_warns), 1, f"溢出声明矛盾应去重为 1 条，实际: {[d.title for d in overflow_warns]}")

        # wrap + notes 含“未指定是否饱和”不应误报
        ir_wrap_unspec = HardwareIR(
            module_name="wrap_adder",
            interface_def=[
                {"name": "a", "width": 8, "direction": "input", "signed": False},
                {"name": "b", "width": 8, "direction": "input", "signed": False},
                {"name": "y", "width": 8, "direction": "output", "signed": False},
            ],
            control_data_flow={
                "trigger_sources": [{"signal_name": "y", "trigger_condition": "组合逻辑", "logic_description": "a + b"}],
                "data_path_logic": [{"name": "y", "expression": "a + b"}],
            },
            constraints={"overflow_handling": "wrap"},
            notes="⚠️ 未指定饱和或回绕策略",
        )
        wrap_warns = [d for d in StaticChecker(ir_wrap_unspec).run().defects if "溢出声明矛盾" in d.title]
        self.assertEqual(len(wrap_warns), 0)

    def test_combinational_todo_placeholder_rejected_by_fail_fast(self):
        phase1_payload = {
            "module_name": "comb_fail",
            "interface_def": [
                {"name": "a", "width": 4, "direction": "input"},
                {"name": "y", "width": 4, "direction": "output"},
            ],
            "constraints": {"clock_frequency_mhz": 0},
            "behavior_summary": {"has_fsm": False, "internal_registers": []},
        }
        client = MagicMock()
        client.with_options.return_value = client
        client.chat.completions.create = AsyncMock(
            side_effect=[
                SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(phase1_payload)))]),
                # Phase 2 combinational 返回空，触发 TODO 兜底 → 必须被 Fail-Fast 拦截
                SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=""))]),
            ]
        )
        with self.assertRaises(ValueError) as ctx:
            asyncio.run(main._nl_to_ir_two_phase_impl(client, "mock", "纯组合逻辑 y = ~a"))
        self.assertIn("control_data_flow", str(ctx.exception))

    def test_vcd_preserves_x_and_z_states_and_renders_waveform(self):
        vcd = """$timescale 1ps $end
$scope module tb $end
$var wire 1 ! rst_q $end
$var wire 4 " bus $end
$upscope $end
$enddefinitions $end
#0
x!
bxxxx "
#1000
z!
bzzzz "
#2000
1!
b1010 "
#3000
0!
b0011 "
"""
        parsed = main._parse_vcd_signals(vcd)
        self.assertEqual(parsed["rst_q"], [(0, "x"), (1000, "z"), (2000, 1), (3000, 0)])
        self.assertEqual(parsed["bus"], [(0, "x"), (1000, "z"), (2000, 10), (3000, 3)])

        img = main._generate_waveform_image(vcd)
        self.assertTrue(img.startswith("data:image/png;base64,"))

    def test_simulation_allows_sformat_and_respects_rtl_language(self):
        rtl = "module dut(input a, output y); assign y = a; endmodule"
        tb = 'module tb; reg [63:0] s; initial begin $sformat(s, "ok"); $display("NEXUSRTL_PASS"); $finish; end endmodule'

        # 1) Icarus Verilog: verilog -> dut.v / tb.v + -g2005; systemverilog -> dut.sv / tb.sv + -g2012
        for lang, expected_flag, expected_dut in [
            ("verilog", "-g2005", "dut.v"),
            ("systemverilog", "-g2012", "dut.sv"),
        ]:
            calls = []

            def fake_run(args, **kwargs):
                calls.append(args)
                if args[0] == "vvp":
                    return CompletedProcess(args, 0, "NEXUSRTL_PASS\n", "")
                return CompletedProcess(args, 0, "", "")

            with patch("simulation.shutil.which", side_effect=lambda n: n if n in ("iverilog", "vvp") else None), \
                 patch("simulation.subprocess.run", side_effect=fake_run):
                res = run_simulation_process(rtl, tb, rtl_language=lang)
            self.assertEqual(res["verification_status"], "passed", res)
            self.assertIn(expected_flag, calls[0])
            self.assertIn(expected_dut, calls[0])

        # 2) Questa/ModelSim: verilog omits -sv and uses dut.v; systemverilog uses -sv and dut.sv
        for lang, expect_sv_flag, expected_dut in [
            ("verilog", False, "dut.v"),
            ("systemverilog", True, "dut.sv"),
        ]:
            calls = []

            def fake_questa(args, **kwargs):
                calls.append(args)
                if args[0] == "vsim":
                    return CompletedProcess(args, 0, "NEXUSRTL_PASS\n", "")
                return CompletedProcess(args, 0, "", "")

            with patch("simulation.shutil.which", side_effect=lambda n: n if n in ("vlib", "vlog", "vsim") else None), \
                 patch("simulation.subprocess.run", side_effect=fake_questa):
                res = run_simulation_process(rtl, tb, rtl_language=lang)
            self.assertEqual(res["verification_status"], "passed", res)
            vlog_cmd = calls[1]
            self.assertEqual("-sv" in vlog_cmd, expect_sv_flag)
            self.assertIn(expected_dut, vlog_cmd)

        # 3) Dangerous $system is still blocked
        with patch("simulation.shutil.which", side_effect=lambda n: n if n in ("iverilog", "vvp") else None):
            blocked = run_simulation_process(rtl, 'module tb; initial $system("echo hi"); endmodule')
        self.assertEqual(blocked["verification_status"], "invalid_input")


if __name__ == "__main__":
    unittest.main()
