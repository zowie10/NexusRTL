export const workspaceCopy = lang => (zh, en) => lang === 'en' ? en : zh;

const fixed = new Map(Object.entries({
  '欢迎使用 NexusRTL — 结构化硬件自动化设计平台。请输入您的硬件设计需求，AI 将引导您完成从自然语言到 RTL 代码的全流程。': 'Welcome to NexusRTL. Describe your hardware design to get started with the workflow from natural language to RTL.',
  '✅ [演示] IR 模型已生成。请点击"执行静态检查"继续。': '✅ [Demo] IR generated. Run a static check to continue.',
  '已识别硬件需求，准备提取 IR…': 'Hardware requirements recognized. Preparing to extract IR…',
  '正在提取硬件 IR…': 'Extracting hardware IR…',
  'API 认证失败，请重新配置。': 'API authentication failed. Review your configuration.',
  'API Key 无效或已失效，请重新配置。': 'The API key is invalid or expired. Review your configuration.',
  '需求需要确认：请返回此会话重新提交，并确认是否继续硬件生成。': 'Confirmation required. Return to this conversation and submit again to confirm hardware generation.',
  '已取消，请重新输入硬件描述。': 'Cancelled. Enter a new hardware description.',
  '意图检查未通过，用户确认继续，结果可能不准确。': 'The intent check failed. You chose to continue, so results may be inaccurate.',
  '已在本地识别明确的硬件需求。': 'Hardware requirements recognized locally.',
  '意图检查超时，将继续提取 IR。': 'The intent check timed out. Continuing with IR extraction.',
  '意图检查超时（15秒），将继续提取 IR。': 'The intent check timed out (15 seconds). Continuing with IR extraction.',
  '意图服务暂不可用，将继续提取 IR。': 'The intent service is unavailable. Continuing with IR extraction.',
  '已识别硬件需求。': 'Hardware requirements recognized.',
  '模型服务繁忙，暂未生成 IR，可稍后重试或切换服务商。': 'The model service is busy. Retry IR generation later or switch providers.',
  '正在检查当前 IR…': 'Checking the current IR…',
  '[演示] 静态检查通过，有 2 个警告。': '[Demo] Static check passed with 2 warnings.',
  '当前 IR 通过，可生成 RTL。': 'The current IR passed the check. You can generate RTL.',
  '❌ 无法连接后端，请重试静态检查。': '❌ Cannot reach the backend. Retry the static check.',
  '正在自动修复 IR…': 'Automatically repairing IR…',
  '修复失败，请在检查卡片重试或换个方案。': 'Repair failed. Retry from the check card or try a different fix.',
  '↩️ 已撤销，IR 和缺陷已恢复到修复前。': '↩️ Repair undone. The previous IR and defects have been restored.',
  'IR 修复完成': 'IR repair complete',
  'AI 返回的 IR 没有实际变化': 'The AI returned unchanged IR',
  'IR 已变更，此请求结果不再应用。': 'The IR changed. This result no longer applies.',
  '请求已中断，请重新执行。': 'The request was interrupted. Run it again.',
  '正在生成 RTL…': 'Generating RTL…',
  '正在直接生成 RTL…': 'Generating RTL directly…',
  '[演示] RTL 代码已生成': '[Demo] RTL generated',
  'RTL 代码已生成': 'RTL generated',
  '直接 RTL 已生成': 'Direct RTL generated',
  '代码流提前结束，请重试。': 'The code stream ended early. Try again.',
  '正在生成 Testbench…': 'Generating the testbench…',
  'Testbench 已生成': 'Testbench generated',
  'Testbench 返回为空，请重试。': 'The testbench was empty. Try again.',
  '⏳ 正在拆分模式分步推导 FSM 与数据流...': '⏳ Deriving the FSM and data flow in split mode…',
  '✅ 拆分模式完成，IR 已更新。': '✅ Split mode complete. The IR has been updated.',
  '✅ 继续生成完成，IR 已更新。': '✅ Generation complete. The IR has been updated.',
  '⚡ 正在运行仿真...': '⚡ Running the simulation…',
  '✅ Testbench 自检通过。此结果仅覆盖该 Testbench 的检查项。': '✅ The testbench self-check passed. This result only covers the checks in this testbench.',
  '⚠️ 仿真运行完成，但没有有效的自检通过标记，功能尚未验证。': '⚠️ The simulation completed without a valid self-check pass marker. Functionality has not been verified.',
  '正在保存设计…': 'Saving the design…',
  '请选择 .txt 提示词文档。': 'Select a .txt prompt file.',
  '文档超过 1 MB，请精简后再导入。': 'The file exceeds 1 MB. Reduce its size before importing.',
  '文档为空，请选择包含提示词的 TXT 文件。': 'The file is empty. Select a TXT file containing a prompt.',
  '文件包含非文本内容，请选择纯文本 TXT 文档。': 'The file contains non-text data. Select a plain text TXT file.',
  '无法读取本地会话，当前内容尚未持久保存。请检查浏览器存储权限后重试。': 'Cannot load local sessions. Your current work has not been saved. Check browser storage permissions and try again.',
  '本地会话保存失败；请保留当前页面并重试，内容尚未可靠保存。': 'Could not save the local session. Keep this page open and try again.',
  '已暂停提取硬件 IR，可点击继续。': 'Paused IR extraction. Click Continue to resume.',
  '已暂停静态检查，可点击继续。': 'Paused static check. Click Continue to resume.',
  '已暂停自动修复 IR，可点击继续。': 'Paused automatic IR repair. Click Continue to resume.',
  '已暂停生成 RTL，可点击继续。': 'Paused RTL generation. Click Continue to resume.',
  '已暂停直接生成 RTL，可点击继续。': 'Paused direct RTL generation. Click Continue to resume.',
  '已暂停生成 Testbench，可点击继续。': 'Paused testbench generation. Click Continue to resume.',
  '已暂停仿真运行。': 'Paused simulation.',
  '请先点击浏览，选择项目保存文件夹。': 'Click Browse to select a folder first.',
  '请输入有效项目名称，不能使用系统保留名称。': 'Enter a valid project name without reserved system names.',
  '该文件夹中已存在同名项目，请更换项目名称。': 'A project with this name already exists in this folder. Choose another name.',
  '请用 Chrome 或 Edge 选择文件夹，或继续后端默认保存。': 'Use Chrome or Edge to select a folder, or save to the backend default location.',
  '请使用 Chrome 或 Edge 打开已有项目文件夹。': 'Use Chrome or Edge to open an existing project folder.',
  '项目配置中的名称无效。': 'The project configuration contains an invalid name.',
  '已恢复此浏览器关联的项目会话。': 'Restored the project session linked to this browser.',
  '此文件夹没有本地会话历史，已打开空白会话；磁盘项目仅保存代码文件。': 'No local session history found for this folder. Opened a blank session; disk projects store code files only.',
  '请选择含 nexusrtl.project.json 的项目文件夹。': 'Select a project folder containing nexusrtl.project.json.',
}));

const count = (n, item) => `${n} ${item}${Number(n) === 1 ? '' : 's'}`;
const fallback = new Map([['请重试。', 'Try again.'], ['未知错误', 'Unknown error'], ['网络错误', 'Network error']]);
const details = text => fallback.get(text) ?? text;
const legacyTemplates = [
  [/^项目已就绪：浏览器所选文件夹 ([\s\S]+)；生成内容保存到 src \/ ir \/ tb。$/, (_, path) => `Project ready: browser folder ${path}. Generated files save to src / ir / tb.`],
  [/^项目文件夹「([\s\S]+)」已创建，但初始化未完成。请检查文件夹权限和磁盘空间。$/, (_, name) => `Project folder "${name}" was created, but initialization did not finish. Check folder permissions and disk space.`],
  [/^(IR 部分生成|IR 已生成) · (\d+) 个接口 · (时序待补全|无需状态机|(\d+) 个状态) · ([\s\S]+)$/, (_, status, ports, timing, states, module) => `${status === 'IR 部分生成' ? 'IR partially generated' : 'IR generated'} · ${count(ports, 'interface signal')} · ${states ? count(states, 'state') : timing === '时序待补全' ? 'Timing incomplete' : 'No FSM needed'} · ${module === '未命名模块' ? 'Unnamed module' : module}`],
  [/^⚠️ 已提取出 (\d+) 个接口信号，但时序\/数据流推导超时。请在弹出的对话框中选择降级方式继续。$/, (_, n) => `⚠️ Extracted ${count(n, 'interface signal')}, but timing and data-flow inference timed out. Choose a fallback option in the dialog to continue.`],
  [/^正在用硬件流程锁定模型基于保留的 (\d+) 个接口信号继续推导…$/, (_, n) => `Continuing with the hardware workflow model and ${count(n, 'retained interface signal')}…`],
  [/^检查发现 (\d+) 个致命错误 · (\d+) 个警告，请修复后复检。$/, (_, fatal, warning) => `Found ${count(fatal, 'fatal error')} and ${count(warning, 'warning')}. Fix the issues and run the check again.`],
  [/^检查通过但 (\d+) 个警告。$/, (_, n) => `Static check passed with ${count(n, 'warning')}.`],
  [/^检查未通过 · (\d+) 个警告，请复核当前 IR。$/, (_, n) => `Static check failed · ${count(n, 'warning')}. Review the current IR.`],
  [/^❌ 后端校验失败 \((\d+)\)$/, (_, code) => `❌ Backend validation failed (${code})`],
  [/^已记录缺陷 "([\s\S]+)" 的处理，请重新执行静态检查确认。$/, (_, id) => `Recorded the action for defect "${id}". Run the static check again to verify it.`],
  [/^意图检查失败（([\s\S]+)），将继续提取 IR。$/, (_, error) => `Intent check failed (${details(error)}). Continuing with IR extraction.`],
  [/^网络错误: ([\s\S]+)。请检查 API 地址后重试。$/, (_, error) => `Network error: ${error}. Check the API URL and try again.`],
  [/^已保存至 ([\s\S]+)$/, (_, path) => `Saved to ${path}`],
  [/^保存失败：([\s\S]*?) (可能已写入部分文件，可重试续存。)?代码仍可复制。$/, (_, error, partial) => `Save failed: ${error} ${partial ? 'Some files may have been written. Retry to finish saving. ' : ''}You can still copy the code.`],
];
const errorPrefixes = new Map(Object.entries({
  'IR 提取失败: ': 'IR extraction failed: ',
  '自动修复失败: ': 'Automatic repair failed: ',
  '自动修复网络错误: ': 'Network error during automatic repair: ',
  'RTL 生成失败: ': 'RTL generation failed: ',
  '直接 RTL 生成失败: ': 'Direct RTL generation failed: ',
  'Testbench 生成失败: ': 'Testbench generation failed: ',
  '生成出错: ': 'Generation error: ',
  '网络错误: ': 'Network error: ',
  '❌ 拆分模式失败: ': '❌ Split mode failed: ',
  '❌ 拆分模式请求失败: ': '❌ Split mode request failed: ',
  '❌ 继续生成失败: ': '❌ Continued generation failed: ',
  '❌ 继续生成请求失败: ': '❌ Continued generation request failed: ',
  '❌ 仿真失败: ': '❌ Simulation failed: ',
  '❌ 仿真出错: ': '❌ Simulation error: ',
}));

export function localizeWorkspaceStatus(text, lang) {
  if (lang !== 'en' || !text) return text;
  if (fixed.has(text)) return fixed.get(text);
  for (const [pattern, format] of legacyTemplates) {
    const match = pattern.exec(text);
    if (match) return format(...match);
  }
  for (const [prefix, english] of errorPrefixes) {
    if (text.startsWith(prefix)) return english + details(text.slice(prefix.length));
  }
  return text;
}

// Legacy snapshots persist rendered Chinese text, and button-generated user rows have no provenance flag.
export function workspaceMessageText(message, lang) {
  const text = typeof message.content === 'string' ? message.content : message.text || '';
  return message.role === 'user' ? text : localizeWorkspaceStatus(text, lang);
}

export function localizeSessionName(name, lang) {
  if (lang !== 'en' || !name) return name;
  if (name === '临时 最近使用【时间未知】') return 'Temporary · Last used (unknown)';
  const recentMatch = /^临时 最近使用【(.+)】$/.exec(name);
  if (recentMatch) return `Temporary · ${recentMatch[1]}`;
  const tempMatch = /^临时 (.+)$/.exec(name);
  if (tempMatch) return `Temporary ${tempMatch[1]}`;
  return name;
}

export function workspaceSaveText(save, lang) {
  const t = workspaceCopy(lang);
  if (save.status === 'pending') return save.text ? localizeWorkspaceStatus(save.text, lang) : t('正在保存设计…', 'Saving the design…');
  if (save.path != null) return t(`已保存至 ${save.path}`, `Saved to ${save.path}`);
  if (save.error != null) return t(
    `保存失败：${save.error} ${save.destination?.project ? '可能已写入部分文件，可重试续存。' : ''}代码仍可复制。`,
    `Save failed: ${save.error} ${save.destination?.project ? 'Some files may have been written. Retry to finish saving. ' : ''}You can still copy the code.`,
  );
  return localizeWorkspaceStatus(save.text, lang);
}
