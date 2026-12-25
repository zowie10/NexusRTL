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
    if re.search(r'\bNEXUSRTL_UNVERIFIED\b', log, re.IGNORECASE):
        return {'status': 'success', 'verification_status': 'unverified', 'functional_passed': None}
    if re.search(r'^\s*(?:#\s*)?(?:\[PASS\]\s*)?NEXUSRTL_PASS(?:\b|[:\s—\-].*)$', log, re.MULTILINE):
        return {'status': 'success', 'verification_status': 'passed', 'functional_passed': True}
    return {'status': 'success', 'verification_status': 'unverified', 'functional_passed': None}


def lint_rtl_code(rtl_code: str, rtl_language: str = 'systemverilog', expected_ports=None) -> dict:
    """Fast deterministic Post-RTL syntax, port & synthesis-hygiene pre-check (uses iverilog -t null when available)."""
    code = (rtl_code or '').strip()
    if not code:
        return {'checked': True, 'tool': 'builtin', 'passed': False, 'auto_repaired': False,
                'warnings': '', 'errors': 'RTL 代码为空。'}

    issues = []
    warnings = []
    clean = re.sub(r'/\*.*?\*/|//[^\n]*', '', code, flags=re.DOTALL)
    if not re.search(r'\bmodule\s+[a-zA-Z_][a-zA-Z0-9_$]*', clean):
        issues.append('缺少合法的 module 声明。')
    if not re.search(r'\bendmodule\b', clean):
        issues.append('缺少闭合的 endmodule（代码可能被截断）。')

    begins = len(re.findall(r'\bbegin\b', clean))
    ends = len(re.findall(r'\bend\b', clean))
    if begins != ends:
        issues.append(f'begin/end 数量不匹配（begin={begins}, end={ends}）。')

    is_verilog = str(rtl_language or '').strip().lower() == 'verilog'
    if is_verilog:
        sv_kw = re.findall(r'\b(?:always_ff|always_comb|always_latch|typedef\s+enum)\b', clean)
        if sv_kw:
            issues.append(f'Verilog-2001 模式下误用了 SystemVerilog 专属关键字: {", ".join(sorted(set(sv_kw)))}。')

    for p in (expected_ports or []):
        pname = str(p).strip()
        if pname and not re.search(rf'\b{re.escape(pname)}\b', clean):
            issues.append(f'缺少 HardwareIR 接口中声明的端口信号: {pname}。')

    tool = 'builtin'
    if not issues and shutil.which('iverilog'):
        tool = 'iverilog'
        dut_file = 'dut.v' if is_verilog else 'dut.sv'
        std_flag = '-g2005' if is_verilog else '-g2012'
        try:
            with tempfile.TemporaryDirectory(prefix='nexusrtl-lint-') as directory:
                (Path(directory) / dut_file).write_text(code, encoding='utf-8')
                proc = subprocess.run(
                    ['iverilog', std_flag, '-Wall', '-t', 'null', dut_file],
                    cwd=directory, capture_output=True, text=True, errors='replace', timeout=8,
                )
                diag = ((proc.stdout or '') + '\n' + (proc.stderr or '')).strip()
                if proc.returncode != 0:
                    issues.append(diag or 'iverilog 语法与类型预检未通过。')
                elif diag:
                    warnings.append(diag)
        except (subprocess.TimeoutExpired, OSError):
            pass

    return {
        'checked': True,
        'tool': tool,
        'passed': len(issues) == 0,
        'auto_repaired': False,
        'warnings': '\n'.join(warnings).strip(),
        'errors': '\n'.join(issues).strip(),
    }


def run_simulation_process(rtl_code, tb_code, rtl_language='systemverilog', preferred_simulator='auto'):
    has_iverilog = bool(shutil.which('iverilog') and shutil.which('vvp'))
    has_questa = bool(shutil.which('vlib') and shutil.which('vlog') and (shutil.which('vsim') or shutil.which('questa')))
    pref = str(preferred_simulator or 'auto').strip().lower()
    simulator = None
    if pref == 'iverilog':
        if has_iverilog:
            simulator = 'Icarus Verilog'
        else:
            return {'status': 'error', 'verification_status': 'tool_error', 'functional_passed': None,
                    'error_detail': '当前已指定 Icarus Verilog，但本机/服务器未检测到 iverilog / vvp。'}
    elif pref in ('questa', 'modelsim'):
        if has_questa:
            simulator = 'Questa/ModelSim'
        else:
            return {'status': 'error', 'verification_status': 'tool_error', 'functional_passed': None,
                    'error_detail': '当前已指定 Questa/ModelSim，但本机/服务器未检测到 vlib / vlog / vsim。'}
    else:
        # 默认以 Icarus Verilog 为主，未安装时自动回退至 Questa/ModelSim
        if has_iverilog:
            simulator = 'Icarus Verilog'
        elif has_questa:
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
                vcd_size = waveform.stat().st_size
                if vcd_size <= 8 * 1024 * 1024:
                    result['vcd_content'] = waveform.read_text(encoding='utf-8', errors='replace')
                else:
                    # 大 VCD（如 8 位加法器 65536 组穷举）不再直接丢弃，流式保留完整头部与前 2500 个时间戳用于波形预览
                    sampled_lines = []
                    seen_enddefs = False
                    timestamps = 0
                    max_bytes = 2 * 1024 * 1024
                    acc_bytes = 0
                    with waveform.open('r', encoding='utf-8', errors='replace') as fh:
                        for line in fh:
                            if not seen_enddefs:
                                sampled_lines.append(line)
                                acc_bytes += len(line)
                                if '$enddefinitions' in line:
                                    seen_enddefs = True
                                continue
                            if line.startswith('#'):
                                timestamps += 1
                                if timestamps > 2500 or acc_bytes >= max_bytes:
                                    break
                            sampled_lines.append(line)
                            acc_bytes += len(line)
                    result['vcd_content'] = ''.join(sampled_lines)
                    result['waveform_notice'] = f'VCD 原始体积 {vcd_size / (1024 * 1024):.1f} MiB，已自动截取前 {min(timestamps, 2500)} 个关键时序周期用于波形预览。'
            return result
    except subprocess.TimeoutExpired as exc:
        def as_text(value):
            return value.decode(errors='replace') if isinstance(value, bytes) else (value or '')
        return {'status': 'error', 'verification_status': 'timeout', 'functional_passed': None,
                'error_detail': f'{phase} 阶段超时。', 'sim_output': as_text(exc.stdout) + as_text(exc.stderr)}
    except OSError as exc:
        return {'status': 'error', 'verification_status': 'tool_error', 'functional_passed': None,
                'error_detail': str(exc)}
