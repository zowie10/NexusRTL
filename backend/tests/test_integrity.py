import asyncio
import sys
import unittest
from pathlib import Path
from subprocess import CompletedProcess, TimeoutExpired
from unittest.mock import AsyncMock, patch
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from simulation import classify_result, run_simulation_process


class SimulationTests(unittest.TestCase):
    def test_exit_and_self_check_are_separate(self):
        self.assertIsNone(classify_result(0, 'finished normally', '')['functional_passed'])
        self.assertIsNone(classify_result(0, 'PASS', '')['functional_passed'])
        self.assertTrue(classify_result(0, '# NEXUSRTL_PASS\n', '')['functional_passed'])
        for code, out, err in [(1, 'NEXUSRTL_PASS', ''), (0, 'FAIL: wrong output', ''),
                               (0, 'NEXUSRTL_PASS\nNEXUSRTL_FAIL', ''), (0, '', '** Error: assertion'),
                               (0, '', 'FATAL: wrong value')]:
            with self.subTest(code=code, out=out, err=err):
                self.assertEqual(classify_result(code, out, err)['status'], 'error')

    def test_license_failure_is_not_a_functional_failure(self):
        result = classify_result(4, '', 'Unable to checkout a license.\n** Error: Invalid license environment.')
        self.assertEqual(result['verification_status'], 'tool_error')
        self.assertIsNone(result['functional_passed'])

    def test_icarus_runs_in_isolated_directory_and_keeps_full_vcd(self):
        calls = []
        def run(args, **kwargs):
            calls.append((args, kwargs))
            if args[0] == 'vvp':
                (Path(kwargs['cwd']) / 'dump.vcd').write_text('wave\n' * 2000)
                return CompletedProcess(args, 0, 'NEXUSRTL_PASS\n', '')
            return CompletedProcess(args, 0, '', '')
        with patch('simulation.shutil.which', side_effect=lambda name: name if name in ('iverilog', 'vvp') else None), \
             patch('simulation.subprocess.run', side_effect=run):
            result = run_simulation_process('module dut; endmodule', 'module tb; endmodule')
        self.assertTrue(result['functional_passed'])
        self.assertEqual(len(result['vcd_content']), 10000)
        self.assertEqual(calls[0][1]['cwd'], calls[1][1]['cwd'])
        self.assertFalse(Path(calls[0][1]['cwd']).exists())
        self.assertIn('-s', calls[0][0])

    def test_compile_runtime_and_timeout_failures(self):
        scenarios = [
            ([CompletedProcess([], 1, '', 'syntax error')], 'compile_error'),
            ([CompletedProcess([], 0, '', ''), CompletedProcess([], 1, 'FAIL', 'bad')], 'failed'),
            ([CompletedProcess([], 0, '', ''), TimeoutExpired('vvp', 30, output=b'partial')], 'timeout'),
        ]
        for responses, expected in scenarios:
            with self.subTest(expected=expected), \
                 patch('simulation.shutil.which', side_effect=lambda name: name if name in ('iverilog', 'vvp') else None), \
                 patch('simulation.subprocess.run', side_effect=responses):
                result = run_simulation_process('module dut; endmodule', 'module tb; endmodule')
                self.assertEqual(result['status'], 'error')
                self.assertEqual(result['verification_status'], expected)

    def test_questa_checks_library_and_runtime(self):
        with patch('simulation.shutil.which', side_effect=lambda name: name if name in ('vlib', 'vlog', 'vsim') else None), \
             patch('simulation.subprocess.run', side_effect=[CompletedProcess([], 0, '', ''),
                   CompletedProcess([], 0, '', ''), CompletedProcess([], 0, '# FAIL: wrong output', '')]) as run:
            result = run_simulation_process('module dut; endmodule', '// module fake;\nmodule real_tb; endmodule')
            self.assertEqual(result['verification_status'], 'failed')
            self.assertEqual(run.call_args[0][0][-1], 'real_tb')

    def test_unsupported_simulator_is_not_reported_as_runnable(self):
        with patch('simulation.shutil.which', side_effect=lambda name: name if name == 'verilator' else None):
            self.assertEqual(run_simulation_process('x', 'y')['verification_status'], 'tool_error')


class GenerationGateTests(unittest.TestCase):
    def test_valid_ir_reaches_generation_in_both_modes(self):
        import main
        from models import GenerateRTLRequest, HardwareIR
        ir = HardwareIR(module_name='and_gate', interface_def=[
            {'name': name, 'width': 1, 'direction': direction, 'signed': False}
            for name, direction in [('a', 'input'), ('b', 'input'), ('y', 'output')]
        ], control_data_flow={
            'trigger_sources': [{'signal_name': 'y', 'trigger_condition': '组合逻辑',
                                 'source_signals': ['a', 'b'], 'logic_description': 'a & b'}],
            'data_path_logic': [{'name': 'y', 'expression': 'a & b'}],
        })
        rtl = 'module and_gate(input a, input b, output y); assign y=a & b; endmodule'
        async def collect(response):
            return ''.join([chunk async for chunk in response.body_iterator])
        for language, stream in [('verilog', True), ('verilog', False), ('systemverilog', True), ('systemverilog', False)]:
            with self.subTest(language=language, stream=stream), patch.object(main, '_make_client') as make_client:
                make_client.return_value.chat.completions.create.return_value = (
                    [SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content=rtl))])]
                    if stream else SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=rtl))])
                )
                response = asyncio.run(main.generate_rtl(GenerateRTLRequest(
                    api_url='https://example.invalid', api_key='unused', ir=ir, stream=stream,
                    rtl_language=language, extra_instruction='keep signal names')))
                if stream:
                    self.assertEqual(response.status_code, 200)
                    self.assertIn('"done": true', asyncio.run(collect(response)))
                else:
                    self.assertEqual(response.status, 'success')
                    self.assertEqual(response.rtl_code, rtl)
                make_client.return_value.chat.completions.create.assert_called_once()
                messages = make_client.return_value.chat.completions.create.call_args.kwargs['messages']
                self.assert_language_prompts(messages, language)
                self.assertIn('keep signal names', messages[1]['content'])
                self.assertIn('and_gate', messages[1]['content'])

    def assert_language_prompts(self, messages, language):
        standard = 'IEEE 1364-2001' if language == 'verilog' else 'IEEE 1800-2012'
        for message in messages:
            self.assertIn(standard, message['content'])
            self.assertIn('```' + language, message['content'])
            self.assertNotIn('__RTL_', message['content'])
            self.assertNotIn('不要 markdown', message['content'])
        if language == 'verilog':
            self.assertIn('wire/reg', messages[0]['content'])
            self.assertNotIn('IEEE 1800-2012', messages[0]['content'])
        else:
            self.assertIn('always_ff', messages[0]['content'])

    def test_direct_generation_uses_selected_language_and_extra_instruction(self):
        import main
        from models import NL2IRRequest
        for language in ('verilog', 'systemverilog'):
            with self.subTest(language=language), patch.object(main, '_make_client') as make_client:
                make_client.return_value.chat.completions.create.return_value = SimpleNamespace(
                    choices=[SimpleNamespace(message=SimpleNamespace(content=f'```{language}\nmodule dut; endmodule\n```'))])
                response = asyncio.run(main.generate_direct_rtl(NL2IRRequest(
                    api_url='https://example.invalid', api_key='unused', message='make an adder',
                    extra_instruction='use named ports', rtl_language=language)))
                self.assertEqual(response.rtl_code, 'module dut; endmodule')
                messages = make_client.return_value.chat.completions.create.call_args.kwargs['messages']
                self.assert_language_prompts(messages, language)
                self.assertIn('make an adder', messages[1]['content'])
                self.assertIn('use named ports', messages[1]['content'])

    def test_all_in_one_propagates_language(self):
        import main
        from models import NL2IRRequest, HardwareIR
        ir = HardwareIR(module_name='dut')
        async def collect(response):
            return ''.join([chunk async for chunk in response.body_iterator])
        for language in ('verilog', 'systemverilog'):
            with self.subTest(language=language), \
                 patch.object(main, '_make_async_client', return_value=AsyncMock()) as make_async_client, \
                 patch.object(main, '_nl_to_ir_two_phase', AsyncMock(return_value=ir)) as two_phase, \
                 patch.object(main, '_make_client') as make_client, \
                 patch.object(main, 'StaticChecker') as checker:
                checker.return_value.run.return_value = SimpleNamespace(fatals=[], warnings=[])
                make_client.return_value.chat.completions.create.side_effect = [
                    [SimpleNamespace(choices=[SimpleNamespace(delta=SimpleNamespace(content='module dut; endmodule'))])],
                ]
                response = asyncio.run(main.generate_all_in_one(NL2IRRequest(
                    api_url='https://example.invalid', api_key='unused', message='adder', rtl_language=language)))
                events = asyncio.run(collect(response))
                self.assertIn('"rtl_language": "' + language + '"', events)
                two_phase.assert_awaited_once()
                make_async_client.return_value.close.assert_awaited_once()
                messages = make_client.return_value.chat.completions.create.call_args.kwargs['messages']
                self.assert_language_prompts(messages, language)

    def test_language_defaults_and_validation(self):
        from models import GenerateRTLRequest, HardwareIR, NL2IRRequest
        from pydantic import ValidationError
        for model, fields in ((GenerateRTLRequest, {'ir': HardwareIR()}), (NL2IRRequest, {'message': 'adder'})):
            fields.update(api_url='https://example.invalid', api_key='unused')
            self.assertEqual(model(**fields).rtl_language, 'verilog')
            for invalid in ('vhdl', 'Verilog', '', None):
                with self.subTest(model=model, language=invalid), self.assertRaises(ValidationError):
                    model(**fields, rtl_language=invalid)

    def test_both_generation_modes_reject_fatal_ir_before_llm(self):
        import main
        from models import GenerateRTLRequest, HardwareIR
        for stream in (True, False):
            with self.subTest(stream=stream), patch.object(main, '_make_client') as make_client:
                request = GenerateRTLRequest(api_url='https://example.invalid', api_key='unused',
                                            ir=HardwareIR(module_name='empty'), stream=stream)
                response = asyncio.run(main.generate_rtl(request))
                self.assertEqual(response.status_code, 422)
                make_client.assert_not_called()


if __name__ == '__main__':
    unittest.main()
