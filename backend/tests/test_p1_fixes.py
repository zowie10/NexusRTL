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

    def test_questa_bit_blasted_vcd_reassembly_and_tb_task_filtering(self):
        from simulation import classify_result
        vcd = """$scope module tb_adder_4b $end
$var reg 4 ! a [3:0] $end
$var reg 4 " b [3:0] $end
$var wire 1 # sum [3] $end
$var wire 1 $ sum [2] $end
$var wire 1 % sum [1] $end
$var wire 1 & sum [0] $end
$scope task check_case $end
$var reg 4 ' ta [3:0] $end
$var reg 4 ( tb [3:0] $end
$var reg 4 ) te [3:0] $end
$upscope $end
$upscope $end
$enddefinitions $end
#0
b0000 !
b0000 "
0#
0$
0%
0&
bx '
bx (
bx )
#1000
b1111 !
b1111 "
1#
1$
1%
0&
b1111 '
b1111 (
b1110 )
"""
        wf = main._build_structured_waveform(vcd, preferred_names=["a", "b", "sum"])
        self.assertEqual([s["name"] for s in wf["signals"]], ["a", "b", "sum"])
        sum_sig = wf["signals"][2]
        self.assertEqual(sum_sig["width"], 4)
        self.assertEqual(sum_sig["points"], [{"t": 0, "v": 0}, {"t": 1000, "v": 14}])
        self.assertEqual(wf["coverage"]["total_bits"], 12)
        self.assertEqual(wf["coverage"]["toggled_bits"], 11)  # a[3:0]=4, b[3:0]=4, sum[3:1]=3 (sum[0] stayed 0)
        self.assertTrue(classify_result(0, "# NEXUSRTL_PASS: 16/16 checks ok\n", "")["functional_passed"])

    def test_post_rtl_lint_and_repair_sim_endpoint(self):
        from simulation import lint_rtl_code
        from fastapi.testclient import TestClient

        bad_v2001 = "module m(input a, output logic y); always_comb y = a; endmodule"
        res_bad = lint_rtl_code(bad_v2001, rtl_language="verilog", expected_ports=["a", "y", "missing_p"])
        self.assertFalse(res_bad["passed"])
        self.assertIn("always_comb", res_bad["errors"])
        self.assertIn("missing_p", res_bad["errors"])

        good_v2001 = "module m(input a, output y); assign y = a; endmodule"
        res_ok = lint_rtl_code(good_v2001, rtl_language="verilog", expected_ports=["a", "y"])
        self.assertTrue(res_ok["passed"])

        class FakeMsg:
            content = (
                "<<<SUMMARY>>>\n补充了 NEXUSRTL_PASS 自检标记并修正输出表达式\n"
                "<<<RTL>>>\n```verilog\nmodule m(input a, output y); assign y = a; endmodule\n```\n"
                "<<<TB>>>\n```verilog\nmodule tb; initial begin $display(\"NEXUSRTL_PASS\"); $finish; end endmodule\n```"
            )

        class FakeChoice:
            message = FakeMsg()

        class FakeResp:
            choices = [FakeChoice()]

        class FakeCompletions:
            @staticmethod
            def create(**kwargs):
                return FakeResp()

        class FakeClient:
            chat = type("C", (), {"completions": FakeCompletions()})()

        with patch.object(main, "_make_client", return_value=FakeClient()):
            with TestClient(main.app) as api:
                r = api.post("/api/repair-sim", json={
                    "api_url": "https://example.invalid/v1",
                    "api_key": "sk-test",
                    "model_name": "deepseek-flash",
                    "ir": {"module_name": "m", "interface_def": [{"name": "a", "direction": "input", "bit_width": 1}, {"name": "y", "direction": "output", "bit_width": 1}]},
                    "rtl_code": "module m(input a, output y); assign y = ~a; endmodule",
                    "tb_code": "module tb; initial $finish; endmodule",
                    "rtl_language": "verilog",
                    "sim_output": "NEXUSRTL_FAIL: mismatch",
                    "verification_status": "failed",
                })
                body = r.json()
                self.assertEqual(body["status"], "success")
                self.assertTrue(body["rtl_changed"])
                self.assertTrue(body["tb_changed"])
                self.assertTrue(body["rtl_lint"]["passed"])
                self.assertIn("NEXUSRTL_PASS", body["tb_code"])


if __name__ == "__main__":
    unittest.main()
