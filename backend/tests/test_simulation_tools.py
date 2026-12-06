"""Opt-in local simulator smoke tests; no API key or model access required."""
import os
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from simulation import run_simulation_process

RTL = 'module dut(input wire a, input wire b, output wire y); assign y = a & b; endmodule'
TB = '''`timescale 1ns/1ps
module tb;
  reg a, b;
  wire y;
  dut instance_dut(.a(a), .b(b), .y(y));
  initial begin
    $dumpfile("dump.vcd"); $dumpvars(0, tb);
    a=0; b=1; #1;
    if (y !== 1'b0) begin $display("NEXUSRTL_FAIL"); $fatal(1, "wrong output"); end
    a=1; b=1; #1;
    if (y !== 1'b1) begin $display("NEXUSRTL_FAIL"); $fatal(1, "wrong output"); end
    $display("NEXUSRTL_PASS"); $finish;
  end
  initial begin #100; $fatal(1, "timeout"); end
endmodule
'''


@unittest.skipUnless(os.environ.get('NEXUSRTL_RUN_SIMULATOR_TESTS') == '1', 'opt-in local simulator tests')
class LocalSimulatorTests(unittest.TestCase):
    def test_correct_design_passes(self):
        result = run_simulation_process(RTL, TB)
        self.assertEqual(result['verification_status'], 'passed', result)
        self.assertIn('$enddefinitions', result.get('vcd_content', ''))

    def test_incorrect_design_fails(self):
        result = run_simulation_process(RTL.replace('a & b', 'a | b'), TB)
        self.assertEqual(result['verification_status'], 'failed', result)
        self.assertIn('NEXUSRTL_FAIL', result.get('sim_output', ''))

    def test_observation_only_is_unverified(self):
        result = run_simulation_process(RTL, 'module tb; initial begin $display("finished"); $finish; end endmodule')
        self.assertEqual(result['verification_status'], 'unverified', result)


if __name__ == '__main__':
    unittest.main()
