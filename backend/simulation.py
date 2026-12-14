"""Simulation execution and explicit testbench verdicts (no LLM calls)."""
import re
import shutil
import subprocess
import tempfile
from pathlib import Path


def classify_result(returncode, stdout, stderr):
    """A clean process exit alone does not establish functional correctness."""
    log = stdout + '\n' + stderr
    if re.search(r'unable to checkout a license|invalid license environment|license checkout failed', log, re.IGNORECASE):
        return {'status': 'error', 'verification_status': 'tool_error', 'functional_passed': None,
                'error_detail': '仿真器许可证不可用，功能尚未验证。请检查许可证配置。'}
    failure = re.search(
        r'\bFAIL(?:ED|URE)?\b|\bNEXUSRTL_FAIL\b|\*\*\s*(?:Error|Fatal)\b|'
        r'^\s*#?\s*(?:FATAL|ERROR)\s*:|assert(?:ion)?[^\n]*\b(?:failed|error)\b',
        log, re.IGNORECASE | re.MULTILINE,
    )
    if returncode != 0 or failure:
        return {'status': 'error', 'verification_status': 'failed', 'functional_passed': False,
                'error_detail': f'仿真失败（退出码 {returncode}），请查看仿真日志。'}
    if re.search(r'^\s*(?:#\s*)?NEXUSRTL_PASS\s*$', log, re.MULTILINE):
        return {'status': 'success', 'verification_status': 'passed', 'functional_passed': True}
    return {'status': 'success', 'verification_status': 'unverified', 'functional_passed': None}


def run_simulation_process(rtl_code, tb_code, rtl_language='systemverilog'):
    simulator = None
    if shutil.which('iverilog') and shutil.which('vvp'):
        simulator = 'Icarus Verilog'
    elif shutil.which('vlib') and shutil.which('vlog') and (shutil.which('vsim') or shutil.which('questa')):
        simulator = 'Questa/ModelSim'
    if not simulator:
        return {'status': 'error', 'verification_status': 'tool_error', 'functional_passed': None,
                'error_detail': '未检测到可运行的 Icarus Verilog 或 Questa/ModelSim。Verilator/VCS 尚未接入运行流程。'}
    if not rtl_code.strip() or not tb_code.strip():
        return {'status': 'error', 'verification_status': 'invalid_input', 'functional_passed': None,
                'error_detail': 'RTL 和 Testbench 均不能为空。'}
    dangerous = [r'\$system\b', r'\$fopen\b', r'\$fwrite\b',
                 r'\$sdf_annotate\b', r'\$readmem[hb]', r'\$writemem[hb]', r'\bDPI-C\b']
    for name, code in [('RTL', rtl_code), ('Testbench', tb_code)]:
        if any(re.search(pattern, code, re.IGNORECASE) for pattern in dangerous):
            return {'status': 'error', 'verification_status': 'invalid_input', 'functional_passed': None,
                    'error_detail': f'{name} 包含不允许的文件或系统操作。'}
    # Do not interpret module declarations in comments as the testbench top.
    clean_tb = re.sub(r'/\*.*?\*/|//[^\n]*', '', tb_code, flags=re.DOTALL)
    top = re.search(r'\bmodule\s+(?:automatic\s+)?([a-zA-Z_][a-zA-Z0-9_$]*)', clean_tb)
    if not top:
        return {'status': 'error', 'verification_status': 'invalid_input', 'functional_passed': None,
                'error_detail': 'Testbench 缺少合法模块名称。'}
    is_verilog = str(rtl_language or '').strip().lower() == 'verilog'
    dut_file = 'dut.v' if is_verilog else 'dut.sv'
    tb_file = 'tb.v' if is_verilog else 'tb.sv'
    phase = 'compile'
    try:
        with tempfile.TemporaryDirectory(prefix='nexusrtl-') as directory:
            root = Path(directory)
            (root / dut_file).write_text(rtl_code, encoding='utf-8')
            (root / tb_file).write_text(tb_code, encoding='utf-8')
            def run(args, timeout=30):
                return subprocess.run(args, cwd=directory, capture_output=True, text=True,
                                      errors='replace', timeout=timeout)
            if simulator == 'Icarus Verilog':
                std_flag = '-g2005' if is_verilog else '-g2012'
                compiled = run(['iverilog', std_flag, '-s', top[1], '-o', 'sim.vvp', dut_file, tb_file])
                execute = ['vvp', 'sim.vvp']
            else:
                library = run(['vlib', 'work'], timeout=10)
                if library.returncode:
                    return {'status': 'error', 'verification_status': 'tool_error', 'functional_passed': None,
                            'error_detail': 'Questa 工作库创建失败。', 'sim_output': library.stdout + library.stderr}
                vlog_args = ['vlog', '+acc', '-work', 'work', dut_file, tb_file] if is_verilog else ['vlog', '-sv', '+acc', '-work', 'work', dut_file, tb_file]
                compiled = run(vlog_args)
                execute = [shutil.which('vsim') or shutil.which('questa'), '-c', '-onfinish', 'exit',
                           '-do', 'onerror {quit -code 1}; onbreak {quit -code 1}; run -all; quit -code 0',
                           '-work', 'work', top[1]]
            compile_log = compiled.stdout + compiled.stderr
            if compiled.returncode:
                return {'status': 'error', 'verification_status': 'compile_error', 'functional_passed': False,
                        'error_detail': f'{simulator} 编译失败。', 'compile_log': compile_log,
                        'sim_output': compile_log, 'simulator': simulator}
            phase = 'run'
            completed = run(execute)
            result = classify_result(completed.returncode, completed.stdout, completed.stderr)
            result.update(simulator=simulator, sim_output=completed.stdout + completed.stderr,
                          stdout=completed.stdout, stderr=completed.stderr, returncode=completed.returncode,
                          compile_log=compile_log, compile_warnings=compiled.stderr,
                          verification_basis='testbench_self_report')
            waveform = root / 'dump.vcd'
            if waveform.is_file():
                # Never parse a truncated VCD as if it were a complete waveform.
                if waveform.stat().st_size <= 8 * 1024 * 1024:
                    result['vcd_content'] = waveform.read_text(encoding='utf-8', errors='replace')
                else:
                    result['waveform_notice'] = 'VCD 超过 8 MiB，未生成波形预览。'
            return result
    except subprocess.TimeoutExpired as exc:
        def as_text(value):
            return value.decode(errors='replace') if isinstance(value, bytes) else (value or '')
        return {'status': 'error', 'verification_status': 'timeout', 'functional_passed': None,
                'error_detail': f'{phase} 阶段超时。', 'sim_output': as_text(exc.stdout) + as_text(exc.stderr)}
    except OSError as exc:
        return {'status': 'error', 'verification_status': 'tool_error', 'functional_passed': None,
                'error_detail': str(exc)}
