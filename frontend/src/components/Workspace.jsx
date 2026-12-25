import { useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNexus } from '../context/NexusContext';
import { frontendToBackendIR } from '../data/irConverter.js';
import { exportIRLongImage } from '../data/exportIR.js';
import { formatAllDefectsText } from '../data/defectFormat.js';
import { resolveIRTarget } from '../data/irNavigation.js';
import useIRNavigation from './useIRNavigation';
import ProjectModal from './ProjectModal';
import ProjectSearchModal from './ProjectSearchModal';
import WorkspaceSettings from './WorkspaceSettings';
import { newSession, orderSessionsByRecentUse, sessionWithUsageName, groupSessionsByFolder, formatRelativeTime, sessionConversationTitle, sessionUsedAt } from '../data/designSessions';
import { readPromptFile } from '../data/promptFiles';
import GlassModal from './GlassModal';
import GlassSelect from './GlassSelect';
import ThemeToggle from './ThemeToggle';
import { GlassButton } from './liquid-glass/glass-button';
import { GlassLayer } from './liquid-glass/glass-layer';
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuSeparator,
  GlassDropdownMenuTrigger,
} from './liquid-glass/glass-dropdown-menu';
import { generationId, safeModuleName, saveBundle, storageRequest, openFolderInExplorer } from '../data/sessionStorage';
import StatusMessage from './StatusMessage';
import MessageRail from './MessageRail';
import ProviderModelPicker from './ProviderModelPicker';
import WorkflowMessage from './WorkflowMessage';
import DiagnosticMatrix from './DiagnosticMatrix';
import AsciiSharkSchool from './AsciiSharkSchool';
import { useWorkspacePrefs } from '../lib/workspacePrefs';
import KineticHeroTitle from './KineticHeroTitle';
import CopyButton from './CopyButton';
import { backendToFrontendIR } from '../data/irConverter.js';
import IRChangeSummary from './IRChangeSummary';
import LogicAnalyzerWaveform from './LogicAnalyzerWaveform';
import FSMDetails, { ModuleNameEditor } from './FSMDetails';
import AIChatPanel from './AIChatPanel';
import AIAvatar from './ui/AIAvatar';
import './WorkspacePremium.css';
import { workspaceCopy, workspaceMessageText, workspaceSaveText, localizeWorkspaceStatus, localizeSessionName } from './workspaceCopy.js';
import { 
  Sparkles, ArrowRight, ArrowUpRight, CheckCircle2, FileCode2, FileJson, Image as ImageIcon, Trash2, Pin, PinOff,
  Moon, Sun, Plus, Folder, FolderOpen, FolderPlus, HardDrive, Mic, Send, Loader2, Cpu, Square, Play,
  PanelLeftClose, PanelLeft, PanelRightClose, PanelRight, Check, StopCircle, Pencil, RefreshCw, Bot, Download,
  Cable, Clock, ArrowLeftRight, Shield, StickyNote, AlertCircle, AlertTriangle, X, XCircle, Search, Settings, ChevronDown, ChevronRight, Info, Workflow, Zap, MoreVertical, Copy, CornerDownRight
} from 'lucide-react';

const promptPool = [
  { zh: '设计一个带使能和暂停功能的计数器模块', en: 'Design a counter module with enable and pause controls', tag: '时序逻辑', tagEn: 'TIMING', spec: 'EN / PAUSE', tone: 'blue' },
  { zh: '帮我写一个8位加法器', en: 'Write an 8-bit adder', tag: '算术运算', tagEn: 'ARITH', spec: '8-BIT + CARRY', tone: 'rose' },
  { zh: '设计一个FSM状态机控制器', en: 'Design an FSM controller', tag: '状态控制', tagEn: 'CONTROL', spec: 'MOORE / MEALY', tone: 'violet' },
  { zh: '设计一个异步FIFO，深度16，宽度8位', en: 'Design an async FIFO, depth 16, width 8', tag: '数据通路', tagEn: 'DATAPATH', spec: 'CDC · 16×8', tone: 'amber' },
  { zh: '实现一个UART发送模块，波特率115200', en: 'Implement a UART TX module at 115200 baud', tag: '通信协议', tagEn: 'PROTOCOL', spec: '115200 BAUD', tone: 'emerald' },
  { zh: '设计一个SPI主控制器，支持Mode 0', en: 'Design an SPI master controller, Mode 0', tag: '通信协议', tagEn: 'PROTOCOL', spec: 'SPI MODE 0', tone: 'emerald' },
  { zh: '实现一个PWM发生器，占空比可调', en: 'Implement a PWM generator with adjustable duty cycle', tag: '时序逻辑', tagEn: 'TIMING', spec: 'DUTY CTRL', tone: 'blue' },
  { zh: '设计一个CRC-16校验模块', en: 'Design a CRC-16 checksum module', tag: '算术校验', tagEn: 'ARITH', spec: 'CRC-16', tone: 'rose' },
  { zh: '实现一个4级流水线乘法器', en: 'Implement a 4-stage pipelined multiplier', tag: '数据通路', tagEn: 'DATAPATH', spec: '4-STAGE PIPE', tone: 'amber' },
  { zh: '设计一个按键消抖模块，20ms延时', en: 'Design a button debounce module, 20ms delay', tag: '状态控制', tagEn: 'CONTROL', spec: '20ms FILTER', tone: 'violet' },
  { zh: '实现一个频率分频器，100MHz到1Hz', en: 'Implement a frequency divider, 100MHz to 1Hz', tag: '时序逻辑', tagEn: 'TIMING', spec: '100MHz → 1Hz', tone: 'blue' },
  { zh: '设计一个LED流水灯控制器，8位输出', en: 'Design an LED chaser controller, 8-bit output', tag: '状态控制', tagEn: 'CONTROL', spec: '8-BIT SHIFT', tone: 'violet' },
  { zh: '实现一个握手协议的FIFO读写控制器', en: 'Implement a handshake-based FIFO read/write controller', tag: '数据通路', tagEn: 'DATAPATH', spec: 'VALID / READY', tone: 'amber' },
  { zh: '设计一个简单的总线仲裁器，4主机轮询', en: 'Design a simple bus arbiter, 4-master round-robin', tag: '数据通路', tagEn: 'DATAPATH', spec: '4-MASTER RR', tone: 'amber' },
  { zh: '实现一个数字时钟，带时分秒显示', en: 'Implement a digital clock with HH:MM:SS display', tag: '时序逻辑', tagEn: 'TIMING', spec: 'HH:MM:SS', tone: 'blue' },
  { zh: '设计一个温度传感器读取模块，I2C接口', en: 'Design a temperature sensor reader, I2C interface', tag: '通信协议', tagEn: 'PROTOCOL', spec: 'I2C MASTER', tone: 'emerald' },
  { zh: '实现一个看门狗定时器，可配置超时', en: 'Implement a watchdog timer with configurable timeout', tag: '状态控制', tagEn: 'CONTROL', spec: 'WDT TIMEOUT', tone: 'violet' },
  { zh: '设计一个数据校验和模块，累加求和', en: 'Design a data checksum module, additive sum', tag: '算术校验', tagEn: 'ARITH', spec: 'ACCUM SUM', tone: 'rose' },
];
const COMPOSER_GLASS_OPTICS = {
  outlineColor: '#000000',
  outlineAlpha: 0.12,
  outlineWidth: 0.85,
  inner: 0.25,
  reflection: 0.28,
  caustic: 0.22,
  rim: 0.88,
  mirror: 0.35,
  saturation: 1.85,
  shadow: 1.45,
  shadowSoftness: 3.8,
  shadowOffset: 1.65,
  shadowFlush: true,
  cursorLight: true,
  dark: {
    tint: 0.44,
    tintColor: '#12151d',
    borderColor: '#ffffff',
    borderAlpha: 0.32,
    outlineColor: '#000000',
    outlineAlpha: 0.26,
  },
};

const pickRandomChips = (count = 3) => {
  const shuffled = [...promptPool].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
};

const stages = [['NL Spec', 'NL Spec'], ['IR 建模', 'IR Modeling'], ['静态检查', 'Static Check'], ['RTL 生成', 'RTL Generation']].map((label, index) => ({ id: index + 1, label }));

const generationModes = {
  nexus: {
    label: ['Nexus 流程', 'Nexus Workflow'],
    description: ['NL → IR → 静态检查 → RTL', 'NL → IR → Static Check → RTL'],
    Icon: Workflow,
  },
  direct: {
    label: ['直接 RTL', 'Direct RTL'],
    description: ['跳过 IR 与静态检查，直接生成代码', 'Generate code directly, skipping IR and static checks'],
    Icon: Zap,
  },
};

function GenerationModePicker({ mode, onChange, disabled, lang }) {
  const copy = workspaceCopy(lang);
  const selected = generationModes[mode];
  const SelectedIcon = selected.Icon;

  return (
    <div className="inline-flex">
      <GlassDropdownMenu>
        <GlassDropdownMenuTrigger
          disabled={disabled}
          className="!h-8 !px-2.5 !text-[12px] !font-medium !gap-1"
          aria-label={`${copy('生成模式：', 'Generation mode: ')}${copy(...selected.label)}`}
        >
          <SelectedIcon size={13} />
          <span>{copy(...selected.label)}</span>
          <ChevronDown size={12} className="shrink-0 opacity-60" />
        </GlassDropdownMenuTrigger>
        <GlassDropdownMenuContent
          align="center"
          sideOffset={12}
          className="min-w-[248px]"
          aria-label={copy('选择生成模式', 'Select generation mode')}
        >
          <div data-glass-item="" className="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-slate-500 dark:text-slate-400 select-none">
            {copy('生成模式', 'Generation mode')}
          </div>
          {Object.entries(generationModes).map(([id, option]) => {
            const Icon = option.Icon;
            const active = mode === id;
            return (
              <GlassDropdownMenuItem
                key={id}
                className="!h-auto !py-2 !items-start justify-between"
                onSelect={() => onChange(id)}
              >
                <span className="inline-flex items-start gap-2.5">
                  <Icon size={15} className="mt-0.5 shrink-0" />
                  <span className="flex flex-col text-left leading-snug">
                    <strong className="text-[13px] font-semibold">{copy(...option.label)}</strong>
                    <small className="text-[11.5px] font-normal opacity-65 whitespace-normal">{copy(...option.description)}</small>
                  </span>
                </span>
                {active && <Check size={14} className="mt-0.5 shrink-0 text-blue-500" />}
              </GlassDropdownMenuItem>
            );
          })}
        </GlassDropdownMenuContent>
      </GlassDropdownMenu>
    </div>
  );
}

function IRHelpTooltip({ title, text }) {
  const triggerRef = useRef(null);
  const [pos, setPos] = useState(null);

  const openTip = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const popW = 248;
    const pad = 12;
    const centerX = rect.left + rect.width / 2;
    const left = Math.max(pad, Math.min(window.innerWidth - popW - pad, centerX - popW / 2));
    const arrowLeft = Math.max(16, Math.min(popW - 16, centerX - left));
    const showAbove = rect.top > 130;
    setPos({
      left,
      top: showAbove ? rect.top - 10 : rect.bottom + 10,
      arrowLeft,
      placement: showAbove ? 'top' : 'bottom',
    });
  }, []);

  const closeTip = useCallback(() => setPos(null), []);

  useEffect(() => {
    if (!pos) return undefined;
    const onDismiss = () => setPos(null);
    window.addEventListener('scroll', onDismiss, true);
    window.addEventListener('resize', onDismiss);
    return () => {
      window.removeEventListener('scroll', onDismiss, true);
      window.removeEventListener('resize', onDismiss);
    };
  }, [pos]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="ws-ir-help-btn"
        aria-label={title}
        onMouseEnter={openTip}
        onMouseLeave={closeTip}
        onFocus={openTip}
        onBlur={closeTip}
        onClick={() => (pos ? closeTip() : openTip())}
      >
        ?
      </button>
      {pos && createPortal(
        <div
          role="tooltip"
          className={`ws-ir-popover is-${pos.placement}`}
          style={{ left: `${pos.left}px`, top: `${pos.top}px`, '--arrow-left': `${pos.arrowLeft}px` }}
        >
          <div className="ws-ir-popover-title">{title}</div>
          <p className="ws-ir-popover-text">{text}</p>
        </div>,
        document.body
      )}
    </>
  );
}

export default function Workspace({ onConfigAPI, onHome, lang = 'zh', theme = 'system', onThemeChange, onOpenSettings, storageConfig = null, storageError = '', onReady }) {
  const copy = workspaceCopy(lang);
  const { state, getLiveState, addMessage, updateMessage, sessionFetch, applyIRFix, beginRepair, endRepair, isRevisionCurrent, sessionId, sessions, sessionReady, sessionError, switchSession, updateSessions, setWorkspaceUI, isSessionVisible: isSessionCurrent, setSaveDestination, submitNL, generateDirectRTL, runStaticCheck, pauseTask, autoFixIR, generateRTL, generateTB, runSim, repairSim, undoFix, undoAllFixes, redoFix, updateInterface, updateTimingFSM, updateControlData, updateConstraint, setNotes, setExceptionLogic, ignoreDefect } = useNexus();
  const input = state.workspaceUI?.input || '';
  const inputRef = useRef(input);
  inputRef.current = input;
  const generationMode = state.workspaceUI?.generationMode || 'nexus';
  const directRun = state.workspaceUI?.directRun || false;
  const workspacePrefs = useWorkspacePrefs();
  const rtlLanguage = state.workspaceUI?.rtlLanguage || workspacePrefs.defaultRtlLang || 'verilog';
  const languagePicker = <GlassSelect id="workspace-rtl-language" label={copy('RTL 语言', 'RTL language')} value={rtlLanguage}
    onChange={value => setWorkspaceUI({ rtlLanguage: value })} disabled={state.isProcessing || state.simRunning} className="text-[12px] !h-8 !px-2.5"
    options={[{ value: 'verilog', label: 'Verilog' }, { value: 'systemverilog', label: 'SystemVerilog' }]} />;
  const setInput = useCallback(value => setWorkspaceUI({ input: typeof value === 'function' ? value(inputRef.current) : value }), [setWorkspaceUI]);
  const setGenerationMode = value => setWorkspaceUI({ generationMode: value });
  const setDirectRun = value => setWorkspaceUI({ directRun: value });
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState(null);
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [previewFileId, setPreviewFileId] = useState(null);
  const promptFileRef = useRef(null);
  const importSequence = useRef(0);
  const [sidebarOn, setSidebarOn] = useState(() => !window.matchMedia('(max-width: 600px)').matches);
  const [listening, setListening] = useState(false);
  const [voiceInterim, setVoiceInterim] = useState('');
  const recognitionRef = useRef(null);
  const voiceBaseRef = useRef('');
  const voiceFinalRef = useRef('');
  const voiceLatestRef = useRef('');
  const [exportError, setExportError] = useState('');
  const [showProjectModal, setShowProjectModal] = useState(false);
  const projects = orderSessionsByRecentUse(sessions.filter(row => !row.hidden && (row.project || row.snapshot?.messages?.some(message => message.role === 'user') || (row.sessionId === sessionId && state.messages.some(message => message.role === 'user'))))).map(sessionWithUsageName);
  const activeRecord = sessions.find(row => row.sessionId === sessionId);
  const activeProject = activeRecord?.project || null;
  const [projectError, setProjectError] = useState('');
  const [projectNotice, setProjectNotice] = useState('');
  const [projectSearch, setProjectSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteFolderTarget, setDeleteFolderTarget] = useState(null);
  const [collapsedFolders, setCollapsedFolders] = useState({});
  const [folderMenuKey, setFolderMenuKey] = useState(null);
  const [renameTarget, setRenameTarget] = useState(null);
  const [conversationName, setConversationName] = useState('');
  const [projectActionBusy, setProjectActionBusy] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [editingMsg, setEditingMsg] = useState(null);
  const [manualCards, setManualCards] = useState({});
  const [assistantQuote, setAssistantQuote] = useState(null);
  const [showIRPanel, setShowIRPanel] = useState(false);
  const [irExportMenuOpen, setIrExportMenuOpen] = useState(false);
  const [irImageExporting, setIrImageExporting] = useState(false);
  const irPanelRef = useRef(null);
  const navigateIR = useIRNavigation(irPanelRef);
  const [chatOpen, setChatOpen] = useState(false);
  const [showAITip, setShowAITip] = useState(true);
  const [showChips, setShowChips] = useState(true);
  const [hiddenChips, setHiddenChips] = useState([]);
  const [exitingChips, setExitingChips] = useState([]);
  const [shufflingChips, setShufflingChips] = useState(false);
  const [chipBatchKey, setChipBatchKey] = useState(0);
  const [randomChips, setRandomChips] = useState(() => pickRandomChips());
  const dismissChip = useCallback(origIdx => {
    setExitingChips(prev => prev.includes(origIdx) ? prev : [...prev, origIdx]);
    setTimeout(() => {
      setHiddenChips(prev => prev.includes(origIdx) ? prev : [...prev, origIdx]);
      setExitingChips(prev => prev.filter(id => id !== origIdx));
    }, 310);
  }, []);
  const shuffleChips = useCallback(() => {
    setShufflingChips(true);
    setTimeout(() => {
      setRandomChips(pickRandomChips(3));
      setHiddenChips([]);
      setExitingChips([]);
      setChipBatchKey(k => k + 1);
      setShufflingChips(false);
    }, 170);
  }, []);
  const hasSent = state.messages.some(message => message.role === 'user');
  useEffect(() => {
    importSequence.current += 1;
    setImporting(false); setImportNotice(null); setAttachedFiles([]); setPreviewFileId(null); setManualCards(state.workspaceUI?.manualCards || {}); setEditingMsg(null);
    setAssistantQuote(null);
    setShowIRPanel(Boolean(state.interfaceDefs?.length)); setChatOpen(false);
    setSaveResults({}); setExportIntent(null); setExportChoice(false); setExportError('');
    setIrExportMenuOpen(false); setIrImageExporting(false);
    setProjectNotice(''); setProjectError('');
  }, [sessionId]);
  const timelineLatestMsg = state.messages.filter(m => m.kind).at(-1);
  const timelineLatest = timelineLatestMsg?.id;
  const isBusy = state.isProcessing || state.simRunning;
  const currentStage = state.currentStage || 1;
  const hasIR = (state.interfaceDefs || []).length > 0;
  const irLocked = hasIR || Boolean(state.backendIR) || currentStage >= 2 || Boolean(state.rtlCode);
  const pausedResumeAction = !isBusy && timelineLatestMsg?.status === 'cancelled' && timelineLatestMsg.revision === state.irRevision
    ? (timelineLatestMsg.kind === 'tb' ? generateTB
      : timelineLatestMsg.kind === 'rtl' ? (timelineLatestMsg.direct ? (!irLocked ? () => generateDirectRTL(state.nlInput || state.messages.find(m => m.role === 'user')?.content || '') : null) : !state.generateLocked ? generateRTL : null)
      : timelineLatestMsg.kind === 'check' ? runStaticCheck
      : timelineLatestMsg.operation === 'ir' ? (!irLocked ? () => submitNL(timelineLatestMsg.requestText) : null)
      : timelineLatestMsg.operation === 'fix' ? autoFixIR : null)
    : null;
  const [saveResults, setSaveResults] = useState({});
  const [exportIntent, setExportIntent] = useState(null);
  const [exportChoice, setExportChoice] = useState(false);
  const [exportSaving, setExportSaving] = useState(false);
  const [warningConfirmOpen, setWarningConfirmOpen] = useState(false);
  const remainingWarnings = (state.defects || []).filter(d => d.type === 'warning' && !d.ignored && !d.resolved);
  const requestGenerateRTL = () => {
    if (remainingWarnings.length > 0) {
      setWarningConfirmOpen(true);
      return;
    }
    generateRTL();
  };
  const confirmIgnoreAndGenerateRTL = () => {
    for (const w of remainingWarnings) ignoreDefect(w.id);
    setWarningConfirmOpen(false);
    generateRTL();
  };
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (saveResults.export?.status !== 'success') return undefined;
    const timer = setTimeout(() => {
      setSaveResults(previous => previous.export?.status === 'success' ? { ...previous, export: null } : previous);
    }, 5500);
    return () => clearTimeout(timer);
  }, [saveResults.export]);
  useLayoutEffect(() => { setSaveDestination({ project: activeProject, config: storageConfig, apiUrl: state.apiUrl }); }, [activeProject, storageConfig, state.apiUrl, setSaveDestination]);
  const persist = useCallback(async (key, destination, bundle, authorize = false) => {
    setSaveResults(previous => ({ ...previous, [key]: { status: 'pending', destination, bundle } }));
    try {
      const result = await saveBundle(destination?.apiUrl || state.apiUrl, destination, bundle, authorize);
      if (mounted.current && isSessionCurrent()) {
        const saveResult = { status: 'success', path: result.path };
        setSaveResults(previous => ({ ...previous, [key]: { ...saveResult, destination, bundle } }));
        updateMessage(key, undefined, { saveResult });
      }
      return true;
    } catch (error) {
      if (mounted.current && isSessionCurrent()) setSaveResults(previous => ({ ...previous, [key]: { status: 'error', error: error.message, destination, bundle } }));
      return false;
    }
  }, [state.apiUrl, isSessionCurrent, updateMessage]);
  const requestExport = bundle => {
    const intent = { generation_id: generationId(), module_name: safeModuleName(state.moduleName), ...bundle };
    setExportError('');
    if (!activeProject || !activeProject.directoryHandle) { setExportIntent(intent); setExportChoice(true); }
    else void persist('export', { project: activeProject }, intent, true);
  };
  const downloadCode = (code, name, language) => requestExport({ module_name: safeModuleName(code.match(/\bmodule\s+(\w+)/)?.[1] || state.moduleName), rtl_language: language || state.messages.filter(message => message.kind === 'rtl' && message.code === code).at(-1)?.rtlLanguage || 'verilog', ...(name.includes('tb') ? { tb: code } : { rtl: code }) });

  const taRef = useRef(null);
  const taRef2 = useRef(null);
  const isDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

  const t = {
    newProject: copy('新建项目', 'New project'),
    searchProject: copy('搜索项目…', 'Search projects…'),
    recentProjects: copy('最近项目', 'Recent projects'),
    welcomeTitle: copy('请输入您的硬件设计需求', 'Describe your hardware design needs'),
    describe: copy('描述您需要的数字电路模块', 'Describe the digital circuit module you need'),
    placeholder: copy('描述硬件需求...', 'Describe your hardware requirements…'),
    importPrompt: copy('导入 TXT 提示词', 'Import TXT prompt'),
    importPending: copy('正在读取文档…', 'Reading the file…'),
    importDecodeError: copy('无法解码文档，请另存为 UTF-8 TXT 后重试。', 'Cannot decode the file. Save it as UTF-8 TXT and try again.'),
    assistant: copy('打开 AI 助手', 'Open AI assistant'),
    voice: copy('语音输入', 'Voice input'),
    stopVoice: copy('停止语音输入', 'Stop voice input'),
    send: copy('发送需求', 'Send requirements'),
    check: copy('检查', 'Check'),
    recheck: copy('再次检查', 'Check again'),
    generateRTL: copy('生成RTL', 'Generate RTL'),
    generateTB: copy('生成TB', 'Generate TB'),
    runSim: copy('运行仿真', 'Run Sim'),
    copy: copy('复制', 'Copy'),
    copyCode: copy('复制代码', 'Copy code'),
    download: copy('下载', 'Download'),
    close: copy('关闭', 'Close'),
    cancel: copy('取消', 'Cancel'),
    undo: copy('撤销', 'Undo'),
    pin: copy('置顶', 'Pin'),
    unpin: copy('取消置顶', 'Unpin'),
    empty: copy('暂无数据', 'No data'),
    rows: n => copy(`${n} 条`, `${n} ${n === 1 ? 'row' : 'rows'}`),
    chars: n => copy(`${n} 字符`, `${n} ${n === 1 ? 'character' : 'characters'}`),
  };
  const importText = importing ? t.importPending : importNotice?.fileName != null
    ? copy(`已导入 ${importNotice.fileName}，可编辑后发送。`, `Imported ${importNotice.fileName}. You can edit it before sending.`)
    : importNotice?.decodeError ? t.importDecodeError : localizeWorkspaceStatus(importNotice?.text, lang);

  const bg = isDark?'bg-zinc-950':'bg-white', surface = isDark?'bg-zinc-900':'bg-zinc-50';
  const border = isDark?'border-zinc-800':'border-zinc-200', text = isDark?'text-zinc-200':'text-zinc-800';
  const text2 = isDark?'text-zinc-500':'text-zinc-400', text3 = isDark?'text-zinc-600':'text-zinc-300';

  const isProcessing = state.isProcessing;
  const hasChecked = state.messages.some(message => message.kind === 'check');

  useEffect(() => {
    return () => { importSequence.current += 1; };
  }, [isProcessing, currentStage, irLocked]);
  useLayoutEffect(() => {
    const resize = () => {
      for (const ref of [taRef, taRef2]) if (ref.current) {
        const textarea = ref.current;
        const previousScroll = textarea.scrollTop;
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(textarea.scrollHeight, parseFloat(getComputedStyle(textarea).maxHeight)) + 'px';
        textarea.scrollTop = textarea.selectionEnd === textarea.value.length ? textarea.scrollHeight : previousScroll;
      }
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [input, hasSent]);
  const importPrompt = async event => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length || isProcessing || irLocked) return;
    const sequence = ++importSequence.current;
    setImporting(true); setImportNotice(null);
    try {
      const loaded = [];
      for (const file of files) {
        const content = await readPromptFile(file);
        if (sequence !== importSequence.current) return;
        const ext = (file.name.match(/\.([^/.]+)$/)?.[1] || 'TXT').toUpperCase().slice(0, 4);
        const displayName = file.name.replace(/\.[^/.]+$/, '') || file.name;
        loaded.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          displayName,
          ext,
          content,
          chars: content.length,
        });
      }
      if (sequence !== importSequence.current) return;
      setAttachedFiles(prev => {
        const next = [...prev];
        for (const item of loaded) {
          const existingIdx = next.findIndex(f => f.name === item.name);
          if (existingIdx >= 0) next[existingIdx] = item;
          else next.push(item);
        }
        return next;
      });
      (taRef.current || taRef2.current)?.focus();
    } catch (error) {
      if (sequence === importSequence.current) setImportNotice({ error: true, decodeError: error instanceof TypeError, text: error.message });
    } finally { if (sequence === importSequence.current) setImporting(false); }
  };

  const removeAttachment = id => {
    setAttachedFiles(prev => prev.filter(f => f.id !== id));
    setPreviewFileId(prev => prev === id ? null : prev);
    setImportNotice(null);
  };

  const moveAttachmentToInput = file => {
    setInput(previous => previous.trim() ? `${previous}\n\n${file.content}` : file.content);
    removeAttachment(file.id);
    (taRef.current || taRef2.current)?.focus();
  };

  const hasPromptContent = Boolean(input.trim() || attachedFiles.length > 0);
  const canSend = hasPromptContent && !importing && !isProcessing && !irLocked;
  const lockedPlaceholder = copy('IR 已生成，可在右侧微调，或新建对话提交新需求', 'IR generated — edit in inspector or start a new chat for a new spec');

  // IR 数据到达时自动弹出面板
  useEffect(() => { if (hasIR) setShowIRPanel(true); }, [hasIR]);

  // 快捷键
  useEffect(()=>{
    const handler = (e) => {
      if ((e.ctrlKey||e.metaKey) && e.key==='k') { e.preventDefault(); setChatOpen(true); }
      if ((e.ctrlKey||e.metaKey) && e.key==='n') { e.preventDefault(); setShowProjectModal(true); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  },[]);


  const applyMatrixFix = useCallback(async (items, solutionByDefectId, { userReceipt = '', targetTitle = '' } = {}) => {
    if (!items?.length) return { ok: false, error: copy('未选择待修复项', 'No items selected') };
    if (!beginRepair()) return { ok: false, error: copy('当前已有进行中的请求或模型未就绪，请稍候重试', 'Another request is running or model config is unavailable') };
    const live = getLiveState() || state;
    const revision = live.irRevision;
    if (userReceipt) {
      addMessage('user', userReceipt);
    }
    const label = targetTitle || (items.length === 1 ? items[0].title : copy(`${items.length} 项静态检查决策`, `${items.length} static check decisions`));
    const normalizedSolutions = {};
    for (const d of items) {
      const sol = typeof solutionByDefectId === 'function'
        ? solutionByDefectId(d)
        : (typeof solutionByDefectId === 'string'
            ? solutionByDefectId
            : (solutionByDefectId?.[d.id] || ''));
      if (sol) normalizedSolutions[d.id] = sol;
    }
    const appliedText = typeof solutionByDefectId === 'string'
      ? solutionByDefectId
      : items.length === 1 && normalizedSolutions[items[0].id]
        ? normalizedSolutions[items[0].id]
        : '';
    const eventId = addMessage('assistant', copy(`正在修复「${label}」…`, `Applying fix: ${label}…`), {
      kind: 'progress',
      operation: 'card-fix',
      revision,
      status: 'pending',
    });
    let result = { ok: false, error: '' };
    try {
      const backendIR = frontendToBackendIR(live);
      const defectsPayload = items.map(d => {
        const sol = normalizedSolutions[d.id] || `${d.title}: ${d.description || ''}`;
        return {
          type: d.type,
          title: d.title,
          description: d.description,
          clarification_needed: d.clarificationQuestion || '',
          suggestions: [sol],
        };
      });
      const res = await sessionFetch(`${live.apiUrl}/auto-fix`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_url: live.llmApiUrl,
          api_key: live.llmApiKey,
          model_name: live.llmModelName,
          api_protocol: live.llmApiProtocol,
          ir: backendIR,
          defects: defectsPayload,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!isSessionCurrent()) return { ok: false, error: copy('会话已切换', 'Session changed') };
      if (res.ok && data.status === 'success' && data.fixed_ir) {
        applyIRFix(backendToFrontendIR(data.fixed_ir), items[0].id, revision, eventId, {
          defectIds: items.map(item => item.id),
          targetTitle: label,
          appliedSolution: appliedText,
          solutionByDefectId: normalizedSolutions,
        });
        result = { ok: true };
      } else {
        const errText = data?.error_detail || data?.detail || data?.message?.content || `HTTP ${res.status}`;
        result = { ok: false, error: String(errText).slice(0, 120) };
        if (isRevisionCurrent(revision)) {
          updateMessage(eventId, revision, {
            status: 'error',
            content: copy(`修复失败：${result.error}`, `Repair failed: ${result.error}`),
          });
        }
      }
    } catch (error) {
      console.error('matrix auto-fix error:', error);
      result = { ok: false, error: error?.message || copy('网络或模型请求异常', 'Network or model error') };
      if (isSessionCurrent() && isRevisionCurrent(revision)) {
        updateMessage(eventId, revision, {
          status: 'error',
          content: copy(`修复请求失败：${result.error}`, `Repair request failed: ${result.error}`),
        });
      }
    } finally {
      endRepair();
    }
    return result;
  }, [state, getLiveState, beginRepair, endRepair, addMessage, updateMessage, sessionFetch, isSessionCurrent, isRevisionCurrent, applyIRFix, copy]);

  const handleAnalyzeAdvice = useCallback(async (defect, advice) => {
    if (!advice?.trim()) return null;
    try {
      const backendIR = frontendToBackendIR(state);
      const res = await sessionFetch(`${state.apiUrl}/analyze-fix`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_url: state.llmApiUrl,
          api_key: state.llmApiKey,
          model_name: state.llmModelName,
          api_protocol: state.llmApiProtocol,
          ir: backendIR,
          defect: {
            type: defect.type,
            title: defect.title,
            description: defect.description,
            clarification_needed: defect.clarificationQuestion || '',
            suggestions: defect.options || [],
          },
          user_solution: advice,
        }),
      });
      const data = await res.json();
      if (!isSessionCurrent()) return null;
      return data.status === 'success'
        ? data
        : { verdict: 'error', analysis: copy('AI 评估失败，你仍可直接点击「按此要求修改 IR」。', 'Evaluation failed. You can still apply your instruction directly.') };
    } catch (error) {
      return { verdict: 'error', analysis: error.message || copy('网络错误', 'Network error') };
    }
  }, [state, sessionFetch, isSessionCurrent, copy]);

  // 跳转到右侧 AI 助手问答抽屉（仅问答解惑，绝不修改 IR）
  const handleAskAssistant = useCallback(group => {
    const defect = group.primary;
    const title = group.isGroup ? `${group.ruleKey}（${group.items.length} 项）` : defect.title;
    setAssistantQuote({
      title,
      description: defect.description || defect.clarificationQuestion || '',
      options: Array.isArray(defect.options) ? defect.options.slice(0, 6) : [],
    });
    setChatOpen(true);
  }, []);

  const handleCommitDecisions = useCallback(async decisions => {
    if (!decisions?.length) return false;
    const solutionMap = Object.fromEntries(decisions.map(({ defect, solution }) => [defect.id, solution]));
    const batchTitle = decisions.length === 1
      ? decisions[0].defect.title
      : copy(`批量决策（${decisions.length} 项）`, `Batch decisions (${decisions.length})`);
    return await applyMatrixFix(decisions.map(d => d.defect), solutionMap, {
      targetTitle: batchTitle,
    });
  }, [applyMatrixFix, copy]);

  const handleSend = async () => {
    const typed = input.trim();
    const fileBlocks = attachedFiles.map(f => f.content.trim()).filter(Boolean);
    const txt = [typed, ...fileBlocks].filter(Boolean).join('\n\n');
    if (!txt || isProcessing || importing || irLocked) return;
    setImportNotice(null);
    setAttachedFiles([]);
    setPreviewFileId(null);
    const isDirect = generationMode === 'direct';
    setInput('');
    setDirectRun(isDirect);
    if (taRef.current) { taRef.current.style.height = 'auto'; }
    if (taRef2.current) { taRef2.current.style.height = 'auto'; }
    await (isDirect ? generateDirectRTL(txt) : submitNL(txt));
  };
  const handleKeyDown = e => {
    if (workspacePrefs.sendKey === 'ctrl_enter') {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleSend();
      }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const previewFile = attachedFiles.find(f => f.id === previewFileId) || null;
  const attachmentTray = (attachedFiles.length > 0 || importing || importNotice?.error) ? (
    <div className="ws-attachment-tray">
      {attachedFiles.length > 0 && (
        <div className="ws-attachment-list">
          {attachedFiles.map(file => {
            const isPreviewing = previewFileId === file.id;
            return (
              <div
                key={file.id}
                className={`ws-attachment-card ${isPreviewing ? 'is-active' : ''}`}
                title={`${file.name} · ${t.chars(file.chars)}`}
              >
                <button
                  type="button"
                  className="ws-attachment-main"
                  onClick={() => setPreviewFileId(prev => prev === file.id ? null : file.id)}
                >
                  <span className="ws-attachment-badge">{file.ext}</span>
                  <span className="ws-attachment-name">{file.displayName}</span>
                </button>
                <button
                  type="button"
                  className="ws-attachment-remove"
                  aria-label={copy(`移除 ${file.name}`, `Remove ${file.name}`)}
                  title={copy(`移除 ${file.name}`, `Remove ${file.name}`)}
                  onClick={e => { e.stopPropagation(); removeAttachment(file.id); }}
                >
                  <X className="w-3 h-3" strokeWidth={2.5} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {previewFile && (
        <div className="ws-attachment-preview">
          <div className="ws-attachment-preview-head">
            <span className="ws-attachment-preview-meta">
              <strong>{previewFile.name}</strong>
              <span>{t.chars(previewFile.chars)}</span>
            </span>
            <div className="ws-attachment-preview-actions">
              <button type="button" onClick={() => moveAttachmentToInput(previewFile)}>
                {copy('填入输入框编辑', 'Edit in input')}
              </button>
              <button type="button" onClick={() => setPreviewFileId(null)}>
                {copy('收起', 'Close')}
              </button>
            </div>
          </div>
          <pre className="ws-attachment-preview-body">{previewFile.content}</pre>
        </div>
      )}
      {importing && <p role="status" className="workspace-import-notice ws-import-inline">{t.importPending}</p>}
      {importNotice?.error && <p role="alert" className="workspace-import-notice ws-import-inline is-error">{importText}</p>}
    </div>
  ) : null;

  const stopVoice = useCallback(() => {
    const active = recognitionRef.current;
    if (active) {
      try { active.stop(); } catch { /* ignore */ }
    } else {
      setListening(false);
      setVoiceInterim('');
    }
  }, []);

  useEffect(() => () => {
    const active = recognitionRef.current;
    if (active) {
      recognitionRef.current = null;
      try { active.abort(); } catch { /* ignore */ }
    }
  }, [sessionId]);

  const startVoice = useCallback(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    if (listening || recognitionRef.current) {
      stopVoice();
      return;
    }
    const r = new SR();
    r.lang = lang === 'en' ? 'en-US' : 'zh-CN';
    r.interimResults = true;
    r.continuous = true;
    r.maxAlternatives = 1;
    const base = inputRef.current.replace(/\s*\[语音…\]$/, '').trimEnd();
    voiceBaseRef.current = base;
    voiceFinalRef.current = '';
    voiceLatestRef.current = '';
    recognitionRef.current = r;
    const joinText = (prefix, spoken) => {
      const cleanSpoken = spoken.trim();
      if (!prefix) return cleanSpoken;
      if (!cleanSpoken) return prefix;
      return `${prefix} ${cleanSpoken}`;
    };
    r.onresult = e => {
      if (!isSessionCurrent() || recognitionRef.current !== r) return;
      let finalText = '';
      let interimText = '';
      for (let i = 0; i < e.results.length; i += 1) {
        const piece = e.results[i][0]?.transcript || '';
        if (e.results[i].isFinal) finalText += piece;
        else interimText += piece;
      }
      voiceFinalRef.current = finalText;
      const combined = (finalText + interimText).trim();
      voiceLatestRef.current = combined;
      setVoiceInterim(interimText.trim());
      setInput(joinText(voiceBaseRef.current, combined));
    };
    const finishVoice = () => {
      if (recognitionRef.current === r) recognitionRef.current = null;
      if (!isSessionCurrent()) return;
      const committed = (voiceFinalRef.current || voiceLatestRef.current).trim();
      if (committed) {
        setInput(joinText(voiceBaseRef.current, committed));
      }
      setVoiceInterim('');
      setListening(false);
      (taRef.current || taRef2.current)?.focus();
    };
    r.onend = finishVoice;
    r.onerror = finishVoice;
    setVoiceInterim('');
    setListening(true);
    try {
      r.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
    }
  }, [listening, stopVoice, isSessionCurrent, setInput, lang]);

  const voiceBanner = listening ? (
    <div className="ws-voice-banner" role="status" aria-live="polite">
      <span className="ws-voice-live-dot" aria-hidden="true" />
      <span className="ws-voice-live-bars" aria-hidden="true"><span /><span /><span /><span /><span /></span>
      <span className="ws-voice-live-text">
        {voiceInterim
          ? copy(`正在识别：${voiceInterim}`, `Listening: ${voiceInterim}`)
          : copy('正在聆听语音，请直接说话…', 'Listening for speech…')}
      </span>
      <button type="button" onClick={stopVoice} className="ws-voice-stop-pill">
        {copy('完成', 'Done')}
      </button>
    </div>
  ) : null;

  const selectProject = async record => {
    if (record.sessionId === sessionId && record.taskStatus?.status !== 'complete') return;
    await switchSession(record, { acknowledge: true });
  };
  const removeProject = async record => {
    const now = Date.now();
    if (!await updateSessions(sessions.map(row => row.sessionId === record.sessionId ? { ...row, hidden: true, deletedAt: now } : row))) return false;
    if (record.sessionId === sessionId) return switchSession(newSession());
    return true;
  };
  const removeFolderGroup = async folder => {
    const now = Date.now();
    const ids = new Set(folder.sessions.map(s => s.sessionId));
    if (!await updateSessions(sessions.map(row => ids.has(row.sessionId) ? { ...row, hidden: true, deletedAt: now } : row))) return false;
    if (ids.has(sessionId)) return switchSession(newSession());
    return true;
  };
  const createConversationInFolder = async folder => {
    setCollapsedFolders(prev => ({ ...prev, [folder.key]: false }));
    setFolderMenuKey(null);
    await switchSession(newSession(folder.project));
  };
  const copyFolderName = async folder => {
    setFolderMenuKey(null);
    try {
      await navigator.clipboard?.writeText(folder.name);
      setProjectNotice(copy(`已复制项目名称：${folder.name}`, `Copied project name: ${folder.name}`));
    } catch {
      setProjectNotice(folder.name);
    }
  };
  const rememberFolderFsPath = async (folder, fsPath) => {
    if (!fsPath || folder.project?.fsPath === fsPath) return;
    const ids = new Set(folder.sessions.map(s => s.sessionId));
    await updateSessions(sessions.map(row => ids.has(row.sessionId) && row.project
      ? { ...row, project: { ...row.project, fsPath } }
      : row));
  };
  const revealFolderInExplorer = async folder => {
    setFolderMenuKey(null);
    setProjectError('');
    try {
      const result = await openFolderInExplorer(state.apiUrl, {
        fs_path: folder.project?.fsPath || null,
        project_id: folder.project?.projectId || null,
        name: folder.name,
        rel_path: folder.path,
      });
      if (result?.path) await rememberFolderFsPath(folder, result.path);
    } catch (error) {
      if (error.status === 404) {
        try {
          setProjectNotice(copy('未自动定位到项目路径，请选择一次该项目文件夹以在资源管理器中打开…', 'Project path not found automatically. Select the folder once to reveal it…'));
          const picked = await storageRequest(state.apiUrl, '/pick-directory', {
            title: copy(`请选择项目「${folder.name}」所在的文件夹`, `Locate project folder: ${folder.name}`),
          }, 'POST');
          if (!picked?.path) {
            setProjectNotice('');
            return;
          }
          const opened = await openFolderInExplorer(state.apiUrl, { fs_path: picked.path });
          if (opened?.path) {
            await rememberFolderFsPath(folder, opened.path);
            setProjectNotice('');
          }
          return;
        } catch (pickError) {
          setProjectError(pickError.message);
          return;
        }
      }
      setProjectError(error.message);
    }
  };
  const toggleFolderCollapsed = key => {
    setCollapsedFolders(prev => ({ ...prev, [key]: !prev[key] }));
  };
  useEffect(() => {
    if (!folderMenuKey) return undefined;
    const onPointerDown = event => {
      if (!event.target.closest?.('.ws-folder-menu-wrap')) setFolderMenuKey(null);
    };
    const onKeyDown = event => {
      if (event.key === 'Escape') setFolderMenuKey(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [folderMenuKey]);
  useEffect(() => {
    if (!irExportMenuOpen) return undefined;
    const onPointerDown = event => {
      if (!event.target.closest?.('.ws-ir-export-wrap')) setIrExportMenuOpen(false);
    };
    const onKeyDown = event => {
      if (event.key === 'Escape') setIrExportMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [irExportMenuOpen]);
  const handleHome = async () => {
    onHome?.();
  };
  const toggleProjectPin = record => { void updateSessions(sessions.map(row => row.sessionId === record.sessionId ? { ...row, pinned: !row.pinned } : row)); };
  const exportIR = () => {
    setIrExportMenuOpen(false);
    requestExport({ ir: frontendToBackendIR(state) });
  };
  const exportIRImage = async () => {
    if (!hasIR || irImageExporting) return;
    setIrExportMenuOpen(false);
    setExportError('');
    setIrImageExporting(true);
    setSaveResults(previous => ({
      ...previous,
      export: { status: 'pending', kind: 'ir-image', text: copy('正在生成 IR 长图片…', 'Rendering IR long image…') },
    }));
    try {
      const { filename } = await exportIRLongImage(state, { lang, dark: isDark });
      if (mounted.current && isSessionCurrent()) {
        setSaveResults(previous => ({
          ...previous,
          export: { status: 'success', kind: 'ir-image', text: copy(`已导出长图片：${filename}`, `Exported long image: ${filename}`) },
        }));
      }
    } catch (error) {
      if (mounted.current && isSessionCurrent()) {
        setSaveResults(previous => ({
          ...previous,
          export: { status: 'error', kind: 'ir-image', text: copy(`长图片导出失败：${error.message}`, `Long image export failed: ${error.message}`) },
        }));
      }
    } finally {
      if (mounted.current) setIrImageExporting(false);
    }
  };
  const startTemporary = () => switchSession(newSession());
  const chooseExportFolder = async () => {
    try {
      if (!window.showDirectoryPicker) throw new Error('请用 Chrome 或 Edge 选择文件夹，或继续后端默认保存。');
      const directory = await window.showDirectoryPicker({ mode: 'readwrite', id: 'nexusrtl-export' });
      const project = { name: directory.name, path: directory.name, directoryHandle: directory };
      if (!await switchSession({ ...activeRecord, project, name: project.name, path: project.path }, { bind: true })) return;
      setExportChoice(false);
      const intent = exportIntent; setExportIntent(null);
      await persist('export', { project }, intent, true);
    } catch (error) { if (error.name !== 'AbortError') setExportError(error.message); }
  };
  const handleCreateProject = async info => {
    const binding = Boolean(exportIntent);
    const target = binding ? { ...activeRecord, project: info, name: info.name, path: info.path } : newSession(info);
    if (!await switchSession(target, { bind: binding })) return false;
    setProjectNotice(`项目已就绪：浏览器所选文件夹 ${info.path}；生成内容保存到 src / ir / tb。`);
    if (exportIntent) { const intent = exportIntent; setExportIntent(null); await persist('export', { project: info }, intent, true); }
    return true;
  };
  const openExistingProject = async () => {
    try {
      if (!window.showDirectoryPicker) throw new Error('请使用 Chrome 或 Edge 打开已有项目文件夹。');
      const directory = await window.showDirectoryPicker({ mode: 'readwrite', id: 'nexusrtl-open-project' });
      const file = await directory.getFileHandle('nexusrtl.project.json');
      const data = JSON.parse(await (await file.getFile()).text());
      if (typeof data.name !== 'string' || !data.name.trim()) throw new Error('项目配置中的名称无效。');
      if (!isSessionCurrent()) return;
      let existing;
      for (const row of sessions) {
        if (row.project?.directoryHandle && await directory.isSameEntry(row.project.directoryHandle)) { existing = row; break; }
        if (data.projectId && row.project?.projectId === data.projectId) existing = row;
      }
      const project = { name: data.name, path: directory.name, directoryHandle: directory, projectId: data.projectId };
      const target = existing ? { ...existing, project, hidden: false } : newSession(project);
      if (await switchSession(target)) setProjectNotice(existing ? '已恢复此浏览器关联的项目会话。' : '此文件夹没有本地会话历史，已打开空白会话；磁盘项目仅保存代码文件。');
    } catch (error) {
      if (error.name !== 'AbortError') setProjectError(error.name === 'NotFoundError' ? '请选择含 nexusrtl.project.json 的项目文件夹。' : error.message);
    }
  };

  // ── 表格字段更新路由 ──
  const updateSectionField = (id, fields) => {
    const prefix = String(id).split('-')[0];
    if (prefix==='if') updateInterface(id,fields);
    else if (prefix==='fsm') updateTimingFSM(id,fields);
    else if (prefix==='cdf'||prefix==='dp') updateControlData(id,fields);
    else if (prefix==='con') updateConstraint(id,fields);
  };

  // ── DimensionSection 组件 ──
  const viewIRChange = (rowId) => {
    setShowIRPanel(true);
    navigateIR(resolveIRTarget(rowId, state));
  };

  const inferIRTarget = useCallback((defect, currentState) => {
    const direct = resolveIRTarget(defect?.relatedField, currentState);
    if (direct) return direct;
    const textBlob = `${defect?.title || ''} ${defect?.description || ''}`;
    if (/模块名|module.?name|unnamed_module/i.test(textBlob)) return 'module_name';
    if (/位宽|符号|端口|信号|interface|cdc|signed|width|direction/i.test(textBlob)) {
      const sig = (currentState.interfaceDefs || []).find(r => r.signalName && new RegExp(`\\b${r.signalName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(textBlob));
      return sig?.id || 'interface_def';
    }
    if (/状态|fsm|时钟|复位|pipeline|clock|reset/i.test(textBlob)) {
      const hasFsm = Boolean(currentState.fsmDetails?.fsm_states?.length || currentState.fsmDetails?.fsm_transitions?.length);
      return hasFsm ? 'timing_fsm' : 'timing_fsm_legacy';
    }
    if (/触发|数据通路|trigger|datapath|data.?path/i.test(textBlob)) return 'control_data_flow';
    if (/溢出|约束|constraint|overflow|latency/i.test(textBlob)) return currentState.constraints?.[0]?.id || 'constraints';
    if (/异常|exception/i.test(textBlob)) return 'exception_logic';
    if (/注释|note/i.test(textBlob)) return 'notes';
    return 'module_name';
  }, []);

  const DimSection = ({ icon, iconBg = 'bg-slate-100 dark:bg-slate-800', title, columns, data, getValues, getFields, emptyHint, target, tooltip }) => (
    <div data-glass-host="" data-ir-target={target} className="ws-ir-card rounded-[16px]">
      <GlassLayer material="clear" tint={0.5} blur={3.5} swell={false} pull={false} restHeight={52} optics={COMPOSER_GLASS_OPTICS} />
      <div className="ws-ir-card-header">
        <span className={`ws-ir-icon-badge ${iconBg}`}>{icon}</span>
        <span className="text-[12px] font-semibold tracking-tight text-slate-800 dark:text-slate-100 truncate">{title}</span>
        {tooltip && <IRHelpTooltip title={title} text={tooltip} />}
        <span className="ws-ir-count-pill shrink-0">{t.rows((data||[]).length)}</span>
        <CopyButton lang={lang} getText={()=>(data||[]).map(r=>{const v=getValues(r);const f=getFields(r);return Object.keys(f).map((k,i)=>v[i]).join(' | ')}).join('\n')||'(empty)'} className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0" title={copy('复制此表', 'Copy table')} iconClassName="w-3 h-3"/>
      </div>
      {(data||[]).length>0 ? (
        <table className="w-full table-fixed text-[11.5px]">
          <thead><tr className={`border-b ${border}`}>{columns.map((c,i)=><th key={i} className={`text-left px-1.5 py-1.5 font-medium ${text2}`}>{c}</th>)}</tr></thead>
          <tbody>
            {(data||[]).map(row => {
              const vals = getValues(row);
              const fields = getFields(row);
              const keys = Object.keys(fields);
              return (
                <tr key={row.id} id={`workspace-ir-${row.id}`} data-ir-target={row.id} className={`border-b ${border} last:border-b-0 hover:bg-slate-50/80 dark:hover:bg-zinc-800/30 transition-colors group`}>
                  {keys.map((k,i)=>(<td key={k} className="px-1.5 py-1.5">
                    {k === 'signed' ? <GlassSelect plain id={`workspace-ir-${row.id}-signed`} label={copy(`${row.signalName} 符号类型`, `${row.signalName} signedness`)} value={row.signed === true ? 'true' : row.signed === false ? 'false' : ''}
                      onChange={value => updateSectionField(row.id, { signed: value === '' ? null : value === 'true' })}
                      className={`ws-ir-signed-select w-full min-w-0 ${state.highlightedCells?.[row.id]?.signed ? 'text-amber-700 dark:text-amber-300 font-semibold' : text}`}
                      options={[{ value: '', label: copy('未指定', 'Unspecified') }, { value: 'true', label: copy('有符号', 'Signed') }, { value: 'false', label: copy('无符号', 'Unsigned') }]} />
                    : <input aria-label={`${row.id} ${columns[i]}`} title={String(vals[i] ?? '')} value={vals[i]??''} onChange={e=>updateSectionField(row.id,{[k]:e.target.value})}
                      className={`w-full bg-transparent rounded-md px-1.5 py-0.5 text-xs truncate border border-transparent group-hover:border-slate-300 dark:group-hover:border-zinc-600 focus:border-blue-500 focus:bg-white dark:focus:bg-zinc-800/70 focus:outline-none font-mono ${state.highlightedCells?.[row.id]?.[k] ? 'text-amber-700 dark:text-amber-300 font-semibold' : text}`} />}
                  </td>))}
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : <div className="py-5 px-3 text-[11.5px] text-slate-400 dark:text-slate-500 text-center">{emptyHint || t.empty}</div>}
    </div>
  );

  useLayoutEffect(() => {
    if (sessionReady) onReady?.();
  }, [sessionReady, onReady]);

  if (!sessionReady) return <div role="status" className="p-8">{copy('正在恢复本地会话…', 'Restoring local session…')}</div>;
  return (
    <div className="workspace-viewport flex flex-col overflow-hidden bg-[#F5F5F7] dark:bg-[#121214]">
      <div className="flex-1 min-h-0 flex overflow-hidden workspace-shell">
        <aside className={`workspace-sidebar ws-sidebar-glass ${sidebarOn ? 'is-expanded' : 'is-collapsed'} shrink-0 border-r ${border}`}>
          <div className="flex flex-col h-full w-full">
            <div className="ws-sidebar-header h-12 shrink-0 border-b border-slate-200/60 dark:border-slate-800/70">
              <div className="ws-sidebar-brand select-none" aria-hidden={!sidebarOn}>
                <span className="ws-sidebar-brand-logo">
                  <img src="/logo-new.png" alt="" draggable={false} className="w-6 h-6 object-contain pointer-events-none" />
                </span>
                <span className="ws-sidebar-brand-name font-semibold text-[14px] tracking-tight text-slate-900 dark:text-slate-100">NexusRTL</span>
              </div>
              <button type="button" onClick={() => setSidebarOn(value => !value)} aria-expanded={sidebarOn}
                aria-label={sidebarOn ? copy('折叠侧边栏', 'Collapse sidebar') : copy('展开侧边栏', 'Expand sidebar')} title={sidebarOn ? copy('折叠侧边栏', 'Collapse sidebar') : copy('展开侧边栏', 'Expand sidebar')}
                className="ws-sidebar-toggle">
                <span className="ws-sidebar-toggle-icons" aria-hidden="true">
                  <PanelLeftClose className={`ws-sidebar-toggle-icon ${sidebarOn ? 'is-visible' : ''}`} />
                  <PanelLeft className={`ws-sidebar-toggle-icon ${!sidebarOn ? 'is-visible' : ''}`} />
                </span>
              </button>
            </div>
            <div className="ws-sidebar-actions pt-3 pb-2.5 space-y-2 shrink-0">
              <GlassButton
                size="sm"
                pull={false}
                aria-label={t.newProject}
                title={sidebarOn ? undefined : t.newProject}
                onClick={() => setShowProjectModal(true)}
                className={sidebarOn ? '!w-full !h-9 !px-3 !justify-start !rounded-2xl !text-[12.5px] !font-medium !gap-2.5' : '!w-10 !h-10 !p-0 !mx-auto !rounded-full !justify-center'}
              >
                <Plus className="w-3.5 h-3.5 shrink-0 opacity-85" strokeWidth={2.2} />
                {sidebarOn && <span className="flex-1 text-left truncate">{t.newProject}</span>}
              </GlassButton>
              <GlassButton
                size="sm"
                pull={false}
                aria-label={t.searchProject}
                title={sidebarOn ? undefined : t.searchProject}
                onClick={() => setSearchOpen(true)}
                className={sidebarOn ? '!w-full !h-[35px] !px-3 !justify-start !rounded-2xl !text-[12px] !font-medium !gap-2.5' : '!w-10 !h-10 !p-0 !mx-auto !rounded-full !justify-center'}
              >
                <Search className="w-3.5 h-3.5 shrink-0 opacity-70" />
                {sidebarOn && <span className="flex-1 text-left truncate opacity-75">{t.searchProject}</span>}
              </GlassButton>
              <GlassButton
                size="sm"
                pull={false}
                aria-label={copy('打开已有项目', 'Open existing project')}
                title={sidebarOn ? undefined : copy('打开已有项目', 'Open existing project')}
                onClick={openExistingProject}
                className={sidebarOn ? '!w-full !h-[35px] !px-3 !justify-start !rounded-2xl !text-[12px] !font-medium !gap-2.5' : '!w-10 !h-10 !p-0 !mx-auto !rounded-full !justify-center'}
              >
                <FolderOpen className="w-3.5 h-3.5 shrink-0 opacity-70" />
                {sidebarOn && <span className="flex-1 text-left truncate opacity-85">{copy('打开已有项目', 'Open existing project')}</span>}
              </GlassButton>
            </div>
            <div className="ws-sidebar-body flex-1 min-h-0 flex flex-col overflow-hidden" inert={!sidebarOn || undefined} aria-hidden={!sidebarOn}>
              <div className="ws-sidebar-body-inner flex-1 min-h-0 flex flex-col">
                <div className="mx-3 border-t border-slate-200/70 dark:border-slate-800/80 shrink-0" />
                {projectNotice && <p role="status" className="text-xs text-slate-500 px-3.5 py-1.5 break-all">{localizeWorkspaceStatus(projectNotice, lang)}</p>}
                {(sessionError || projectError) && <p role="alert" className="text-xs text-red-600 px-3.5 py-1.5">{localizeWorkspaceStatus(sessionError || projectError, lang)}</p>}
                <div className="flex-1 overflow-y-auto px-2.5 pb-2">
                  {(() => {
                    const { folders: projectFolders, temporary: temporarySessions } = groupSessionsByFolder(projects);
                    const renderSessionRow = (p, siblingCount) => {
                      const title = sessionConversationTitle(p, lang, { siblingCount });
                      const removeLabelName = p.project && siblingCount <= 1 ? p.project.name : title;
                      const relTime = formatRelativeTime(sessionUsedAt(p), lang);
                      return (
                        <div className={`workspace-project-row ws-chat-row ${sessionId === p.sessionId ? 'is-current' : ''}`} key={p.sessionId}>
                          <button
                            type="button"
                            className="workspace-project ws-chat-btn"
                            aria-current={sessionId === p.sessionId ? 'true' : undefined}
                            onClick={() => selectProject(p)}
                            onDoubleClick={() => { setRenameTarget(p); setConversationName(title); }}
                            title={title}
                          >
                            {p.pinned && <Pin size={11.5} className="ws-chat-pin-mark" aria-label={copy('已置顶', 'Pinned')} />}
                            <span className="ws-chat-title">{title}</span>
                          </button>
                          {p.taskStatus?.status === 'complete' ? (
                            <button type="button" className="workspace-project-task is-complete" aria-label={copy(`查看已完成的任务：${title}`, `View completed task: ${title}`)} title={copy('查看已完成的任务', 'View completed task')} onClick={() => selectProject(p)}><CheckCircle2 size={13.5} /></button>
                          ) : p.taskStatus ? (
                            <span className={`workspace-project-task is-${p.taskStatus.status}`} role="status" aria-label={p.taskStatus.status === 'running' ? copy(`正在执行：${p.taskStatus.label || '生成任务'}`, `Running: ${p.taskStatus.label || 'Generation task'}`) : p.taskStatus.status === 'complete' ? copy('任务已完成', 'Task completed') : p.taskStatus.status === 'error' ? copy('任务失败', 'Task failed') : copy('任务已中断', 'Task interrupted')} title={p.taskStatus.label || (p.taskStatus.status === 'complete' ? copy('任务已完成', 'Task completed') : p.taskStatus.status === 'error' ? copy('任务失败，点击项目查看', 'Task failed. Click to view.') : copy('任务执行中', 'Task running'))}>
                              {p.taskStatus.status === 'running' ? <Loader2 size={13.5} className="animate-spin" /> : p.taskStatus.status === 'complete' ? <CheckCircle2 size={13.5} /> : <AlertCircle size={13.5} />}
                            </span>
                          ) : relTime ? (
                            <span className="ws-chat-time">{relTime}</span>
                          ) : null}
                          <div className="workspace-project-actions">
                            <button type="button" className="workspace-project-pin" aria-label={`${p.pinned ? t.unpin : t.pin} ${title}`} title={p.pinned ? t.unpin : t.pin} onClick={() => toggleProjectPin(p)}>{p.pinned ? <PinOff size={12.5} /> : <Pin size={12.5} />}</button>
                            <button type="button" className="workspace-project-remove" aria-label={copy(`从最近项目移除 ${removeLabelName}`, `Remove ${removeLabelName} from recent projects`)} title={copy('删除对话（保留磁盘文件）', 'Remove conversation (keeps disk files)')} onClick={() => setDeleteTarget(p)}><Trash2 size={12.5} /></button>
                          </div>
                        </div>
                      );
                    };
                    return (
                      <>
                        <section aria-label={copy('项目', 'Projects')} className="workspace-project-group">
                          <div className="ws-folder-section-bar">
                            <h2 className="workspace-project-group-title">{copy('项目', 'Projects')}</h2>
                            <button type="button" className="ws-folder-section-add" aria-label={copy('新建项目文件夹', 'Create project folder')} title={copy('新建项目文件夹', 'Create project folder')} onClick={() => setShowProjectModal(true)}>
                              <FolderPlus size={13.5} />
                            </button>
                          </div>
                          {!projectFolders.length && !temporarySessions.length && (
                            <div className="workspace-project-empty">
                              <p>{copy('还没有最近项目', 'No recent projects')}</p>
                              <span>{copy('新建或打开项目后，会显示在这里。', 'Create or open a project to see it here.')}</span>
                            </div>
                          )}
                          {!projectFolders.length && temporarySessions.length > 0 && (
                            <div className="workspace-project-empty ws-folder-empty-compact">
                              <p>{copy('暂无绑定文件夹的项目', 'No folder projects yet')}</p>
                            </div>
                          )}
                          {projectFolders.map(folder => {
                            const collapsed = Boolean(collapsedFolders[folder.key]);
                            const menuOpen = folderMenuKey === folder.key;
                            const hasCurrent = folder.sessions.some(s => s.sessionId === sessionId);
                            return (
                              <div className={`ws-folder-group ${hasCurrent ? 'has-current' : ''} ${menuOpen ? 'is-menu-open' : ''}`} key={folder.key}>
                                <div className="ws-folder-header">
                                  <button
                                    type="button"
                                    className="ws-folder-toggle"
                                    aria-expanded={!collapsed}
                                    onClick={() => toggleFolderCollapsed(folder.key)}
                                    title={folder.path}
                                  >
                                    {collapsed ? <Folder size={14} className="ws-folder-icon" /> : <FolderOpen size={14} className="ws-folder-icon" />}
                                    <span className="ws-folder-name">{folder.name}</span>
                                  </button>
                                  <div className="ws-folder-actions">
                                    <div className="ws-folder-menu-wrap">
                                      <GlassDropdownMenu>
                                        <GlassDropdownMenuTrigger
                                          className="!h-7 !w-7 !p-0 !rounded-full"
                                          aria-label={copy(`项目菜单：${folder.name}`, `Project menu: ${folder.name}`)}
                                          title={copy('更多操作', 'More actions')}
                                        >
                                          <MoreVertical size={13.5} />
                                        </GlassDropdownMenuTrigger>
                                        <GlassDropdownMenuContent align="start" sideOffset={10} className="min-w-[208px]">
                                          <GlassDropdownMenuItem onSelect={() => void createConversationInFolder(folder)}>
                                            <Plus size={14} />
                                            <span>{copy('在此项目新建对话', 'New chat in project')}</span>
                                          </GlassDropdownMenuItem>
                                          <GlassDropdownMenuItem onSelect={() => void copyFolderName(folder)}>
                                            <Copy size={14} />
                                            <span>{copy('复制项目名称', 'Copy project name')}</span>
                                          </GlassDropdownMenuItem>
                                          <GlassDropdownMenuItem onSelect={() => void revealFolderInExplorer(folder)}>
                                            <FolderOpen size={14} />
                                            <span>{copy('在文件资源管理器中显示', 'Reveal in File Explorer')}</span>
                                          </GlassDropdownMenuItem>
                                          <GlassDropdownMenuSeparator />
                                          <GlassDropdownMenuItem destructive onSelect={() => setDeleteFolderTarget(folder)}>
                                            <Trash2 size={14} />
                                            <span>{copy('删除项目', 'Delete project')}</span>
                                          </GlassDropdownMenuItem>
                                        </GlassDropdownMenuContent>
                                      </GlassDropdownMenu>
                                    </div>
                                    <GlassButton
                                      size="sm"
                                      pull={false}
                                      className="!h-7 !w-7 !p-0 !rounded-full"
                                      aria-label={copy(`在 ${folder.name} 中新建对话`, `New conversation in ${folder.name}`)}
                                      title={copy('在此项目新建对话', 'New chat in project')}
                                      onClick={() => void createConversationInFolder(folder)}
                                    >
                                      <Plus size={13.5} />
                                    </GlassButton>
                                  </div>
                                </div>
                                {!collapsed && (
                                  <div className="ws-folder-children">
                                    {folder.sessions.map(p => renderSessionRow(p, folder.sessions.length))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </section>
                        {temporarySessions.length > 0 && (
                          <section aria-label={copy('临时对话', 'Temporary chats')} className="workspace-project-group ws-temp-group">
                            <div className="ws-folder-section-bar">
                              <h2 className="workspace-project-group-title">{copy('临时对话', 'Temporary')}</h2>
                              <button
                                type="button"
                                className="ws-folder-section-add"
                                aria-label={copy('新建临时对话', 'New temporary chat')}
                                title={copy('新建临时对话', 'New temporary chat')}
                                onClick={() => void startTemporary()}
                              >
                                <Plus size={13.5} />
                              </button>
                            </div>
                            <div className="ws-temp-list">
                              {temporarySessions.map(p => renderSessionRow(p, temporarySessions.length))}
                            </div>
                          </section>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>
            {/* 底部设置与菜单 - 始终显示 */}
            <div className="ws-sidebar-footer mt-auto shrink-0 border-t border-slate-200/60 dark:border-slate-800/70">
              <WorkspaceSettings lang={lang} expanded={sidebarOn} onHome={handleHome} onOpenSettings={onOpenSettings} />
            </div>
          </div>
        </aside>

        <main className="flex-1 min-w-0 flex overflow-hidden">
          <div className={`workspace-conversation min-w-0 flex-1 flex flex-col border-r ${border}`}>
            {/* 顶部步骤条 Header Bar（与左右两栏 48px 严格一字齐平） */}
            <div className="ws-topbar shrink-0 h-12 flex items-center justify-between gap-2 px-3">
              <div className="flex items-center gap-2 min-w-0">
                {activeProject && (
                  <div
                    className="inline-flex items-center gap-1.5 max-w-[168px] px-2.5 h-[30px] rounded-full border border-slate-200/80 dark:border-zinc-700/80 bg-white/80 dark:bg-zinc-800/80 text-[12px] font-semibold text-slate-700 dark:text-slate-200 shrink-0"
                    role="status"
                    aria-label={copy('当前项目', 'Current project')}
                  >
                    <FolderOpen size={13.5} className="text-blue-600 dark:text-sky-400 shrink-0" />
                    <span className="truncate" title={activeProject.path}>{activeProject.name}</span>
                  </div>
                )}
              <div data-glass-host="" className="ws-stage-track ws-stage-track-compact min-w-0 rounded-full">
                <GlassLayer material="clear" tint={0.48} blur={3} swell={false} pull={false} restHeight={30} optics={COMPOSER_GLASS_OPTICS} />
                {stages.map((s,i)=>(
                  <div key={s.id} className="flex items-center shrink-0">
                    <div className={`ws-stage-pill ${currentStage===s.id ? 'is-active' : currentStage > s.id ? 'is-done' : ''}`}>
                      <span className="ws-stage-dot" />
                      {isProcessing&&currentStage===s.id?<Loader2 className="w-2.5 h-2.5 animate-spin text-[#007AFF] dark:text-[#0A84FF]"/>:null}
                      <span className="whitespace-nowrap">{copy(...s.label)}</span>
                    </div>
                    {i<3&&<ArrowRight className="w-2.5 h-2.5 mx-0.5 text-slate-300/80 dark:text-zinc-600 shrink-0" />}
                  </div>
                ))}
              </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <GlassButton
                  size="sm"
                  pull={false}
                  material={chatOpen ? 'tinted' : 'clear'}
                  onClick={() => setChatOpen(true)}
                  aria-label={t.assistant}
                  aria-expanded={chatOpen}
                  title={copy('打开 AI 助手，对当前 IR 进行智能补全与诊断 (Ctrl+K)', 'Open AI Assistant for global IR completion & diagnostics (Ctrl+K)')}
                  className={`ws-topbar-ai-btn !h-[30px] !px-2.5 !text-[12px] !font-medium !gap-1.5 ${chatOpen ? 'is-active' : ''}`}
                >
                  <AIAvatar size="xs" color="blue" blinking={chatOpen} rimmed={false} />
                  <span>{copy('AI 助手', 'AI Assistant')}</span>
                </GlassButton>
                <ThemeToggle
                  theme={isDark ? 'dark' : 'light'}
                  onThemeChange={next => onThemeChange?.(next)}
                />
                <GlassButton
                  size="sm"
                  pull={false}
                  material={showIRPanel ? 'tinted' : 'clear'}
                  onClick={() => setShowIRPanel(!showIRPanel)}
                  className={`ws-ir-toggle !h-[30px] !px-2.5 !text-[12px] !font-medium !gap-1.5 ${showIRPanel ? 'is-active' : ''}`}
                  aria-expanded={showIRPanel}
                  aria-controls="workspace-ir-panel"
                  title={showIRPanel ? copy('折叠 IR 面板', 'Collapse IR panel') : copy('展开 IR 面板', 'Expand IR panel')}
                >
                  <span className="hidden sm:inline">IR</span>
                  {showIRPanel ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRight className="w-3.5 h-3.5" />}
                </GlassButton>
              </div>
            </div>
            {/* 内容区域 - 居中显示 */}
            <div className="workspace-message-area ws-welcome-stage">
            {!hasSent && <div className="ws-welcome-ambient" aria-hidden="true" />}
            {!hasSent && workspacePrefs.oceanBg && <AsciiSharkSchool dark={isDark} />}
            <MessageRail lang={lang} messages={hasSent ? state.messages : []} sessionId={sessionId} />
            <div id="workspace-message-scroll" className={`workspace-message-scroll flex-1 min-h-0 overflow-y-auto overflow-x-hidden ${(!hasSent) ? 'workspace-welcome flex items-center justify-center' : ''}`}>
              <div className={`mx-auto ${(!hasSent) ? 'max-w-2xl w-full px-4' : 'max-w-3xl px-4 py-4'}`}>
                {(hasSent)?<div className="space-y-3">
                {(() => {
                  const checkEventIds = state.messages.filter(m => m.kind === 'check').map(m => m.id);
                  const checkUserIds = state.messages.filter(m => m.role === 'user' && (m.uiAction === 'check' || m.content === '请开始静态检查')).map(m => m.id);
                  const totalCheckEvents = checkEventIds.length;
                  const totalCheckUsers = checkUserIds.length;

                  // Group all `kind === 'fix'` messages belonging to the same check/RTL round segment
                  // so consecutive repairs render as ONE clean summary bubble instead of stacking 4-5 identical bubbles.
                  const fixGroupsByAnchorId = new Map();
                  const suppressedFixIds = new Set();
                  let currentSegmentFixes = [];
                  const flushFixSegment = () => {
                    if (currentSegmentFixes.length > 0) {
                      const anchor = currentSegmentFixes.at(-1);
                      fixGroupsByAnchorId.set(anchor.id, currentSegmentFixes);
                      for (let k = 0; k < currentSegmentFixes.length - 1; k += 1) {
                        suppressedFixIds.add(currentSegmentFixes[k].id);
                      }
                      currentSegmentFixes = [];
                    }
                  };
                  for (const m of state.messages) {
                    if (m.kind === 'fix') {
                      currentSegmentFixes.push(m);
                    } else if (m.kind === 'check' || m.kind === 'rtl' || m.kind === 'tb') {
                      flushFixSegment();
                    }
                  }
                  flushFixSegment();
                  const lastFixAnchorId = [...fixGroupsByAnchorId.keys()].at(-1) || null;
                  const hasActiveUndoableFix = (state.irFixHistory || []).some(e => !e.undone) || Boolean(state.irSnapshotBeforeFix);
                  const hasRedoableFix = (state.irRedoStack || []).length > 0;

                  return state.messages.map((msg,i)=>{const txt = workspaceMessageText(msg, lang);
                  if (msg.operation === 'card-fix' && msg.kind !== 'fix') return null;
                  if (msg.kind === 'fix') {
                    if (suppressedFixIds.has(msg.id)) return null;
                    const groupMsgs = fixGroupsByAnchorId.get(msg.id) || [msg];
                    const isLatestRound = msg.id === lastFixAnchorId;
                    return (
                      <div key={msg.id} data-message-id={msg.id}>
                        <IRChangeSummary
                          lang={lang}
                          report={msg.report}
                          roundReports={groupMsgs.map(m => m.report).filter(Boolean)}
                          isLatestRound={isLatestRound}
                          currentRevision={state.irRevision}
                          onUndo={undoFix}
                          onUndoAll={undoAllFixes}
                          onRedo={redoFix}
                          canUndo={isLatestRound && hasActiveUndoableFix && !state.hasGeneratedRTL && !state.rtlCode && !isBusy}
                          canRedo={isLatestRound && hasRedoableFix && !state.hasGeneratedRTL && !state.rtlCode && !isBusy}
                          busy={isBusy}
                        />
                      </div>
                    );
                  }
                  if (msg.kind) {
                    const current = msg.revision === state.irRevision;
                    const activeCheck = msg.kind === 'check' && msg.id === state.checkEventId && current && !state.rtlCode;
                    const latestCheck = msg.kind === 'check' && msg.id === state.checkEventId && !state.rtlCode;
                    const checkRoundIdx = msg.kind === 'check' ? checkEventIds.indexOf(msg.id) + 1 : 0;
                    const isLatestCheckRound = checkRoundIdx > 0 && checkRoundIdx === totalCheckEvents;
                    const checkRoundBadge = checkRoundIdx > 0 ? (
                      <span className={`ws-check-round-badge ${isLatestCheckRound ? 'is-latest' : 'is-past'}`}>
                        {isLatestCheckRound
                          ? copy(`第 ${checkRoundIdx} 轮 · 最新`, `Round #${checkRoundIdx} · Latest`)
                          : copy(`第 ${checkRoundIdx} 轮 · 历史`, `Round #${checkRoundIdx} · Past`)}
                      </span>
                    ) : null;
                    const historical = !current || (msg.id !== timelineLatest && !activeCheck);
                    const retry = current && !isProcessing && !state.simRunning ? msg.kind === 'sim' ? runSim : msg.kind === 'tb' ? generateTB : msg.kind === 'rtl' ? (msg.direct ? (!irLocked && msg.id === timelineLatest ? () => generateDirectRTL(state.nlInput || state.messages.find(m => m.role === 'user')?.content || '') : null) : !state.generateLocked ? requestGenerateRTL : null) : msg.kind === 'check' ? runStaticCheck : msg.operation === 'ir' ? (!irLocked && msg.id === timelineLatest ? () => submitNL(msg.requestText) : null) : msg.operation === 'fix' ? autoFixIR : null : null;
                    const checkDefects = msg.kind === 'check' && msg.status === 'complete'
                      ? (latestCheck ? (state.defects || []) : (msg.defects || []))
                      : [];
                    const checkIdx = checkDefects.length ? state.messages.findIndex(m => m.id === msg.id) : -1;
                    const fixMessagesAfterCheck = checkIdx >= 0
                      ? state.messages.slice(checkIdx + 1)
                        .filter(m => m.kind === 'fix' && !m.report?.undone && (m.report?.changes?.length > 0))
                      : [];
                    const repairReportsByDefectId = new Map();
                    for (const fixMsg of fixMessagesAfterCheck) {
                      const ids = fixMsg.report?.defectIds?.length
                        ? fixMsg.report.defectIds
                        : (fixMsg.report?.defectId ? [fixMsg.report.defectId] : []);
                      for (const id of ids) {
                        repairReportsByDefectId.set(id, fixMsg.report);
                      }
                    }
                    const repairedIds = new Set(repairReportsByDefectId.keys());
                    const checkHeadingAction = checkDefects.length > 0 ? (
                      <CopyButton
                        lang={lang}
                        getText={() => formatAllDefectsText(checkDefects, { lang, summary: txt, repairedIds })}
                        className="ws-copy-all-defects-btn"
                        iconClassName="w-3.5 h-3.5"
                        title={copy(`一键复制全部 ${checkDefects.length} 条警告与错误信息`, `Copy all ${checkDefects.length} errors and warnings`)}
                        copiedLabel={copy('已复制全部', 'Copied all')}
                      >
                        <span>{copy('复制全部', 'Copy all')}</span>
                      </CopyButton>
                    ) : null;
                    const body = <>
                      {msg.kind === 'check' && msg.status === 'complete' && checkDefects.length > 0 && (
                        <DiagnosticMatrix
                          key={`${sessionId}-${msg.id}`}
                          defects={checkDefects}
                          repairedIds={repairedIds}
                          repairReportsByDefectId={repairReportsByDefectId}
                          irFixHistory={state.irFixHistory || []}
                          historical={!latestCheck}
                          rtlGenerated={Boolean(state.hasGeneratedRTL || state.rtlCode)}
                          roundNumber={checkRoundIdx || null}
                          busy={isBusy}
                          lang={lang}
                          onJump={d => { setShowIRPanel(true); navigateIR(inferIRTarget(d, state)); }}
                          onViewIRChange={viewIRChange}
                          onUndoFix={undoFix}
                          onIgnore={defectId => ignoreDefect(defectId)}
                          onAdoptFix={(items, solution, meta) => applyMatrixFix(items, solution, meta)}
                          onAnalyzeAdvice={handleAnalyzeAdvice}
                          onAskAssistant={handleAskAssistant}
                          onCommitDecisions={handleCommitDecisions}
                        />
                      )}
                      {msg.kind === 'sim' && (msg.waveformData || msg.waveformUrl || msg.simOutput) && (
                        <LogicAnalyzerWaveform
                          waveformData={msg.waveformData}
                          waveformUrl={msg.waveformUrl}
                          simOutput={msg.simOutput}
                          verificationStatus={msg.verificationStatus}
                          moduleName={state.moduleName}
                          interfaceDefs={state.interfaceDefs}
                          lang={lang}
                          onRepairSim={!historical ? repairSim : null}
                          busy={isProcessing || state.simRunning}
                        />
                      )}
                      {msg.code && (
                        <details open={!historical} className="ws-code-card">
                          <summary className="ws-code-header">
                            <span className="ws-code-title">
                              <FileCode2 className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                              <span>{msg.kind === 'tb' ? (msg.rtlLanguage === 'systemverilog' ? 'SystemVerilog Testbench' : 'Verilog Testbench') : msg.rtlLanguage === 'systemverilog' ? 'SystemVerilog RTL' : 'Verilog RTL'}</span>
                              <span className="ws-code-meta">{t.chars(msg.code.length)}</span>
                              {msg.rtlLint?.passed && (
                                <span
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25"
                                  title={msg.rtlLint.auto_repaired ? copy('生成后预检发现语法/端口异常并已自动静默纠错通过', 'Auto-repaired and passed Post-RTL lint') : copy(`已通过 ${msg.rtlLint.tool === 'iverilog' ? 'Icarus Verilog' : '结构化'} 语法与接口预检`, 'Passed Post-RTL syntax & port lint')}
                                >
                                  ✓ {msg.rtlLint.auto_repaired ? copy('已自愈预检', 'Auto-healed') : copy('预检通过', 'Lint OK')}
                                </span>
                              )}
                            </span>
                            <span className="ws-code-actions" onClick={e => e.stopPropagation()}>
                              <CopyButton lang={lang} getText={() => msg.code} className="ws-code-btn" title={t.copyCode} iconClassName="w-3 h-3"><span>{t.copy}</span></CopyButton>
                              <button type="button" onClick={() => downloadCode(msg.code, msg.kind === 'tb' ? 'nexus_tb.sv' : 'nexus_rtl.v', msg.rtlLanguage)} className="ws-code-btn"><Download className="w-3 h-3" /><span>{t.download}</span></button>
                              <ChevronDown className="ws-code-chevron w-3.5 h-3.5" />
                            </span>
                          </summary>
                          <pre className="ws-code-pre"><code>{msg.code}</code></pre>
                        </details>
                      )}</>;
                    const save = saveResults[msg.id] || msg.saveResult;
                    return <div key={msg.id} data-message-id={msg.id}><WorkflowMessage lang={lang} kind={msg.kind} status={msg.status} text={txt} roundBadge={checkRoundBadge} headingAction={checkHeadingAction} failedCheck={msg.kind === 'check' && msg.status === 'complete' && !msg.passed} warningCheck={msg.warning || (msg.kind === 'check' && msg.status === 'complete' && msg.passed && msg.defects?.some(d => d.type === 'warning'))} onRetry={retry} busy={isProcessing || state.simRunning}>{body}{save && <div role={save.status === 'error' ? 'alert' : 'status'} className={`ws-save-badge ${save.status === 'error' ? 'is-error' : save.status === 'success' ? 'is-success' : ''}`}><p>{save.status === 'success' ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : save.status === 'error' ? <AlertCircle className="w-3.5 h-3.5 shrink-0" /> : <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />}<span>{workspaceSaveText(save, lang)}</span></p>{save.status === 'error' && <div className="ws-save-badge-actions"><button type="button" onClick={() => void persist(msg.id, save.destination, save.bundle, true)}>{copy('重新授权并重试保存', 'Authorize again and retry')}</button><button type="button" onClick={() => { setExportIntent(save.bundle); setExportChoice(true); }}>{copy('选择文件夹 / 后端默认保存', 'Choose folder or backend default')}</button></div>}</div>}</WorkflowMessage></div>;
                  }
                  const userCheckIdx = msg.role === 'user' && (msg.uiAction === 'check' || msg.content === '请开始静态检查')
                    ? checkUserIds.indexOf(msg.id) + 1
                    : 0;
                  const userCheckLabel = userCheckIdx > 0
                    ? (userCheckIdx === totalCheckUsers
                        ? copy(`第 ${userCheckIdx} 次 · 最新`, `#${userCheckIdx} · Latest`)
                        : copy(`第 ${userCheckIdx} 次`, `#${userCheckIdx}`))
                    : '';
                  return(<div key={msg.id || i} data-message-id={msg.id}>
                  <div className={`flex flex-col ${msg.role==='user'?'items-end':'items-start'} group`}>
                    <div className={`max-w-[85%] px-4 py-2.5 relative ${msg.role==='user' ? 'ws-msg-user' : 'workspace-assistant-bubble border'}`}>
                      {editingMsg===i?<textarea autoFocus defaultValue={txt} onKeyDown={e=>{if(e.key==='Escape')setEditingMsg(null)}} className="w-full bg-transparent outline-none resize-none text-sm"/>:msg.role==='user'?(
                        <p className="whitespace-pre-wrap break-words flex items-center gap-2 flex-wrap">
                          {userCheckLabel && <span className="ws-user-round-tag">{userCheckLabel}</span>}
                          <span>{txt}</span>
                        </p>
                      ):<StatusMessage text={txt}/>}
                    </div>
                    {txt && (
                      <div className={`ws-msg-hover-actions ${msg.role==='user' ? 'justify-end pr-1' : 'justify-start pl-1'}`}>
                        <CopyButton
                          lang={lang}
                          getText={() => txt}
                          className="ws-msg-copy-btn"
                          iconClassName="w-3.5 h-3.5"
                          title={copy('复制内容', 'Copy message')}
                          copiedLabel={copy('已复制', 'Copied')}
                        />
                      </div>
                    )}
                  </div>
                  </div>);});
                })()}

                {/* RTL 代码块 */}
                {state.rtlCode && !state.messages.some(m => m.kind === 'rtl') && (
                  <>
                  <div className="flex justify-start">
                    <div className="workspace-assistant-bubble max-w-[95%] rounded-2xl overflow-hidden border">
                      <div className={`flex items-center justify-between px-4 py-2 border-b ${border}`}>
                        <span className={`text-xs font-medium font-mono ${text2}`}>📄 {copy('RTL 代码', 'RTL code')} · {t.chars(state.rtlCode.length)}</span>
                        <div className="flex items-center gap-1">
                          <CopyButton lang={lang} getText={()=>state.rtlCode} className={`text-[10px] flex items-center gap-1 px-2 py-0.5 rounded hover:bg-zinc-700/30 transition-colors ${text2}`} title={copy('复制 RTL 代码', 'Copy RTL code')} iconClassName="w-3 h-3">{t.copy}</CopyButton>
                          <button onClick={() => downloadCode(state.rtlCode, 'nexus_rtl.v')} className={`text-[10px] flex items-center gap-1 px-2 py-0.5 rounded hover:bg-zinc-700/30 transition-colors ${text2}`}><Download className="w-3 h-3"/>{t.download}</button>
                        </div>
                      </div>
                      <pre className="p-4 overflow-x-auto"><code className={`text-xs font-mono leading-relaxed whitespace-pre ${text}`}>{state.rtlCode}</code></pre>
                    </div>
                  </div>
                  {!directRun && !state.tbCode && !state.simRunning && (
                    <div className="flex justify-start ml-2 mt-1">
                      <button onClick={generateTB} className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors">
                        ∟ {t.generateTB}
                      </button>
                    </div>
                  )}
                  </>
                )}
                {/* TB 代码块 */}
                {state.tbCode && !state.messages.some(m => m.kind === 'tb') && (
                  <>
                  <div className="flex justify-start">
                    <div className="workspace-assistant-bubble max-w-[95%] rounded-2xl overflow-hidden border">
                      <div className={`flex items-center justify-between px-4 py-2 border-b ${border}`}>
                        <span className={`text-xs font-medium font-mono ${text2}`}>🧪 Testbench · {t.chars(state.tbCode.length)}</span>
                        <CopyButton lang={lang} getText={()=>state.tbCode} className={`text-[10px] flex items-center gap-1 px-2 py-0.5 rounded hover:bg-zinc-700/30 transition-colors ${text2}`} title={copy('复制 TB 代码', 'Copy testbench code')} iconClassName="w-3 h-3">{t.copy}</CopyButton>
                      </div>
                      <pre className="p-4 overflow-x-auto"><code className={`text-xs font-mono leading-relaxed whitespace-pre ${text}`}>{state.tbCode}</code></pre>
                    </div>
                  </div>
                  </>
                )}
                {/* 兼容旧会话的仿真波形与日志（仅当消息流中无 kind='sim' 时兜底渲染） */}
                {(state.waveformData || state.waveformUrl || state.simOutput) && !state.messages.some(m => m.kind === 'sim') && (
                  <LogicAnalyzerWaveform
                    waveformData={state.waveformData}
                    waveformUrl={state.waveformUrl}
                    simOutput={state.simOutput}
                    moduleName={state.moduleName}
                    lang={lang}
                  />
                )}
              </div>:<div className="flex flex-col items-center w-full">
                <KineticHeroTitle title={t.welcomeTitle} subtitle={t.describe} lang={lang} />
                {/* 输入框 - 居中显示（LeiBox WebGL2 液态玻璃大框） */}
                <div className="w-full max-w-2xl ws-welcome-composer-wrap">
                  <div data-glass-host="" className={`workspace-composer ws-composer-shell rounded-[26px] ${listening ? 'is-voice-active' : ''}`}>
                    <GlassLayer material="clear" tint={0.45} blur={3.5} swell={false} pull={false} restHeight={56} optics={COMPOSER_GLASS_OPTICS} />
                    <div className="ws-composer-action-strip flex items-center gap-1.5 px-4 py-2 border-b border-slate-200/40 dark:border-white/10 rounded-t-[26px]">
                      <div className="flex-1" />
                      {[
                        { label:hasChecked ? t.recheck : t.check, ok: hasIR && state.generateLocked, action: runStaticCheck },
                        { label:t.generateRTL, ok: currentStage >= 3 && !state.generateLocked && !state.rtlCode, action: requestGenerateRTL },
                        { label:t.generateTB, ok: !directRun && !!state.rtlCode && !state.tbCode, action: generateTB },
                        { label:t.runSim, ok: !!state.rtlCode && !!state.tbCode, action: runSim },
                      ].filter(p=>p.ok).map(p=>(
                        <button key={p.label} onClick={p.action} disabled={isProcessing}
                          className="ws-apple-action-btn">{p.label}</button>
                      ))}
                    </div>
                    {voiceBanner}
                    {attachmentTray}<div className="workspace-composer-body">
                      <textarea ref={taRef} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={handleKeyDown} placeholder={irLocked ? lockedPlaceholder : attachedFiles.length > 0 ? copy('可补充额外要求，或直接回车发送附件…', 'Add notes or press Enter to send attached file…') : t.placeholder} rows={1} disabled={isProcessing || irLocked} className="workspace-composer-textarea resize-none outline-none bg-transparent text-slate-800 dark:text-slate-100 placeholder:text-slate-400/90 disabled:cursor-not-allowed"/>
                      <div className="workspace-composer-toolbar">
                      <GlassButton size="sm" pull={false} aria-label={t.importPrompt} title={t.importPrompt} onClick={()=>promptFileRef.current?.click()} disabled={importing || isProcessing || irLocked} className="!w-8 !h-8 !p-0 shrink-0"><Plus className="w-[16px] h-[16px]"/></GlassButton>

                      <div className="flex items-center gap-1 min-w-0 flex-nowrap justify-end">
                        <ProviderModelPicker lang={lang} onConfigure={onConfigAPI} designFlow disabled={isProcessing || state.simRunning}/>
                        <GenerationModePicker lang={lang} mode={generationMode} onChange={setGenerationMode} disabled={isProcessing || irLocked}/>
                        {generationMode === 'direct' && !isProcessing && !irLocked && languagePicker}
                        <span className="hidden sm:block w-px h-4 bg-slate-200/80 dark:bg-slate-700/80 mx-0.5 shrink-0" aria-hidden="true" />
                        <GlassButton size="sm" pull={false} material={listening ? 'tinted' : 'clear'} aria-label={listening ? t.stopVoice : t.voice} aria-pressed={listening} onClick={startVoice} className={`!w-8 !h-8 !p-0 shrink-0 ${listening ? '!bg-[#ff3b30] !text-white ws-mic-btn-live' : ''}`}>{listening ? <span className="mic-wave"><span /><span /><span /><span /><span /></span> : <Mic className="w-4 h-4"/>}</GlassButton>
                        {isBusy ? (
                          <GlassButton key="hero-pause-btn" size="sm" pull={false} material="tinted" aria-label={copy('暂停运行', 'Pause')} title={copy('暂停运行', 'Pause')} onClick={() => { pauseTask(); }} className="ws-pause-active !w-8 !h-8 !p-0 shrink-0 !bg-slate-900 !text-white dark:!bg-white dark:!text-slate-900"><Square className="w-3.5 h-3.5" fill="currentColor"/></GlassButton>
                        ) : (
                          <GlassButton key="hero-send-btn" size="sm" pull={false} material={canSend ? 'tinted' : 'clear'} aria-label={t.send} onClick={() => { void handleSend(); }} disabled={!canSend} className={`!w-8 !h-8 !p-0 shrink-0 ${canSend ? 'ws-send-active !bg-[#007aff] !text-white' : ''}`}><Send className="w-4 h-4 -translate-x-[0.5px] translate-y-[0.5px]"/></GlassButton>
                        )}
                      </div>
                      </div>
                    </div>
                  </div>
                  {/* 极简示例建议 — 留白克制，带流畅删除折叠与换一批过渡动画 */}
                  <div className={`mt-5 workspace-chips-area transition-opacity duration-200 ${(hasIR || hasPromptContent) ? 'opacity-0 pointer-events-none select-none' : 'opacity-100'}`}
                    aria-hidden={Boolean(hasIR || hasPromptContent)} inert={Boolean(hasIR || hasPromptContent) || undefined}>
                    <div className={`ws-prompt-row ${shufflingChips ? 'is-shuffling' : ''}`}>
                    {randomChips.map((item,origIdx)=>({ item, c: copy(item.zh, item.en), origIdx })).filter(({origIdx}) => !hiddenChips.includes(origIdx)).map(({ item, c, origIdx }, visibleIdx)=>{
                      const isExiting = exitingChips.includes(origIdx);
                      return (
                      <div key={`${chipBatchKey}-${item.spec}-${origIdx}`} className={`ws-prompt-slot ${isExiting ? 'is-exiting' : ''}`}>
                        <div role="button" tabIndex={0} style={{ '--stagger-index': visibleIdx }}
                          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setInput(c); taRef.current?.focus(); } }}
                          className={`ws-prompt-card ws-prompt-card-enter group ${isExiting ? 'is-exiting' : ''}`}
                          onClick={()=>{ if (isExiting) return; setInput(c); taRef.current?.focus(); }}>
                          <span className="text-[12.5px] leading-[1.6] font-normal text-slate-600 dark:text-slate-300 group-hover:text-slate-950 dark:group-hover:text-white pr-4 transition-colors">{c}</span>
                          <span className="ws-prompt-arrow self-end"><ArrowUpRight className="w-3.5 h-3.5" /></span>
                          <button type="button" onClick={(e)=>{e.stopPropagation();dismissChip(origIdx);}} className="absolute top-2 right-2 p-1 rounded-full text-slate-300 hover:text-slate-600 hover:bg-slate-100/90 dark:hover:bg-slate-700 dark:hover:text-slate-200 opacity-0 group-hover:opacity-100 transition-opacity" title={t.close} aria-label={t.close}>✕</button>
                        </div>
                      </div>
                      );
                    })}
                    </div>
                    <div className="flex justify-end mt-2">
                      <button
                        type="button"
                        className={`ws-blueprints-shuffle ${shufflingChips ? 'is-spinning' : ''}`}
                        onClick={shuffleChips}
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{copy('换一批', 'More examples')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>}
              </div>
            </div>
            </div>
            {/* 输入框 - 有消息时固定在底部 */}
            {hasSent && (
            <>
            <div className="workspace-composer-dock shrink-0 p-3 pb-4"><div className="max-w-3xl mx-auto">
              {/* 集成输入框（LeiBox WebGL2 液态玻璃大框） */}
              <div data-glass-host="" className={`workspace-composer ws-composer-shell rounded-[26px] ${listening ? 'is-voice-active' : ''}`}>
                <GlassLayer material="clear" tint={0.45} blur={3.5} swell={false} pull={false} restHeight={56} optics={COMPOSER_GLASS_OPTICS} />
                <div className="ws-composer-action-strip flex items-center gap-1.5 px-4 py-2 border-b border-slate-200/40 dark:border-white/10 rounded-t-[26px]">
                  <div className="flex-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500/80 shrink-0" />
                    <span className="truncate">
                      {pausedResumeAction
                        ? copy('当前任务已暂停，可随时继续', 'Task paused. Resume anytime.')
                        : hasIR && state.generateLocked
                          ? (hasChecked ? copy('修改后请再次检查当前 IR', 'Run the check again after editing the IR') : copy('先完成静态检查以解锁 RTL 生成', 'Run static check to unlock RTL generation'))
                          : hasIR && !state.rtlCode
                            ? copy('静态检查已通过 · 可选择目标语言并生成 RTL', 'Static check passed · Ready to generate RTL')
                            : state.rtlCode && !state.tbCode
                              ? copy('RTL 代码已就绪 · 可一键生成自检 Testbench', 'RTL ready · Generate self-checking Testbench')
                              : state.rtlCode && state.tbCode
                                ? copy('RTL 与 Testbench 已就绪 · 点击右侧启动闭环仿真验证', 'RTL & Testbench ready · Run closed-loop simulation')
                                : copy('就绪', 'Ready')}
                    </span>
                  </div>
                  {pausedResumeAction && <button type="button" onClick={pausedResumeAction} className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 shadow-sm transition-colors"><Play size={11} fill="currentColor"/><span>{copy('继续运行', 'Continue')}</span></button>}
                  {hasIR && state.checkStatus === 'failed' && state.checkEventId && <button type="button" onClick={autoFixIR} disabled={isProcessing || state.simRunning} className="text-xs px-2 py-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-40">{copy('自动修复全部', 'Auto-fix all')}</button>}
                  {currentStage >= 3 && !state.generateLocked && !state.rtlCode && !isProcessing && languagePicker}
                  {(() => {
                    if (!state.rtlCode || directRun || state.generateLocked) return null;
                    const generatedLangs = new Set(
                      (state.messages || [])
                        .filter(m => m.kind === 'rtl' && m.revision === state.irRevision && m.status === 'complete' && m.code)
                        .map(m => m.rtlLanguage || 'verilog'),
                    );
                    const hasBoth = generatedLangs.has('verilog') && generatedLangs.has('systemverilog');
                    const altLang = !generatedLangs.has('systemverilog')
                      ? 'systemverilog'
                      : (!generatedLangs.has('verilog') ? 'verilog' : null);
                    return (
                      <>
                        {hasBoth && !state.tbCode && !isProcessing && languagePicker}
                        {altLang && (
                          <button
                            type="button"
                            onClick={() => generateRTL(altLang)}
                            disabled={isProcessing || state.simRunning}
                            className="text-xs px-2.5 py-1 rounded-full border border-slate-200/90 dark:border-zinc-700 bg-white/80 dark:bg-zinc-800/80 text-slate-600 dark:text-slate-200 hover:border-blue-400 hover:text-blue-600 dark:hover:text-sky-300 transition-colors disabled:opacity-40 whitespace-nowrap"
                            title={copy('保留已生成代码，另外再生成另一标准的 RTL 版本', 'Keep the existing RTL and also generate the other HDL standard')}
                          >
                            {altLang === 'systemverilog'
                              ? copy('另生成 SystemVerilog', 'Also generate SV')
                              : copy('另生成 Verilog', 'Also generate Verilog')}
                          </button>
                        )}
                      </>
                    );
                  })()}
                  {[
                    { label:hasChecked ? t.recheck : t.check, ok: hasIR && state.generateLocked, action: runStaticCheck },
                    { label:t.generateRTL, ok: currentStage >= 3 && !state.generateLocked && !state.rtlCode, action: requestGenerateRTL },
                    {
                      label: rtlLanguage === 'systemverilog' ? copy('生成 SV TB', 'Generate SV TB') : copy('生成 Verilog TB', 'Generate Verilog TB'),
                      ok: !directRun && !!state.rtlCode && !state.tbCode,
                      action: () => generateTB(rtlLanguage),
                    },
                    { label:t.runSim, ok: !!state.rtlCode && !!state.tbCode, action: runSim },
                  ].filter(p=>p.ok).map(p=>(
                    <button key={p.label} onClick={p.action} disabled={isProcessing || state.simRunning}
                      className="ws-apple-action-btn">{p.label}</button>
                  ))}
                </div>
                {voiceBanner}
                {attachmentTray}<div className="workspace-composer-body">
                  <textarea ref={taRef2} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={handleKeyDown} placeholder={irLocked ? lockedPlaceholder : attachedFiles.length > 0 ? copy('可补充额外要求，或直接回车发送附件…', 'Add notes or press Enter to send attached file…') : t.placeholder} rows={1} disabled={isProcessing || irLocked} className="workspace-composer-textarea resize-none outline-none bg-transparent text-slate-800 dark:text-slate-100 placeholder:text-slate-400/90 disabled:cursor-not-allowed"/>
                  <div className="workspace-composer-toolbar">
                  <GlassButton size="sm" pull={false} aria-label={t.importPrompt} title={t.importPrompt} onClick={()=>promptFileRef.current?.click()} disabled={importing || isProcessing || irLocked} className="!w-8 !h-8 !p-0 shrink-0"><Plus className="w-[16px] h-[16px]"/></GlassButton>

                  <div className="flex items-center gap-1 min-w-0 flex-nowrap justify-end">
                    <ProviderModelPicker lang={lang} onConfigure={onConfigAPI} designFlow disabled={isProcessing || state.simRunning}/>
                    <GenerationModePicker lang={lang} mode={generationMode} onChange={setGenerationMode} disabled={isProcessing || irLocked}/>
                    {generationMode === 'direct' && !isProcessing && !irLocked && languagePicker}
                    <span className="hidden sm:block w-px h-4 bg-slate-200/80 dark:bg-slate-700/80 mx-0.5 shrink-0" aria-hidden="true" />
                    <GlassButton size="sm" pull={false} material={listening ? 'tinted' : 'clear'} aria-label={listening ? t.stopVoice : t.voice} aria-pressed={listening} onClick={startVoice} className={`!w-8 !h-8 !p-0 shrink-0 ${listening ? '!bg-[#ff3b30] !text-white ws-mic-btn-live' : ''}`}>{listening ? <span className="mic-wave"><span /><span /><span /><span /><span /></span> : <Mic className="w-4 h-4"/>}</GlassButton>
                    {isBusy ? (
                      <GlassButton key="bottom-pause-btn" size="sm" pull={false} material="tinted" aria-label={copy('暂停运行', 'Pause')} title={copy('暂停运行', 'Pause')} onClick={() => { pauseTask(); }} className="ws-pause-active !w-8 !h-8 !p-0 shrink-0 !bg-slate-900 !text-white dark:!bg-white dark:!text-slate-900"><Square className="w-3.5 h-3.5" fill="currentColor"/></GlassButton>
                    ) : (
                      <GlassButton key="bottom-send-btn" size="sm" pull={false} material={canSend ? 'tinted' : 'clear'} aria-label={t.send} onClick={() => { void handleSend(); }} disabled={!canSend} className={`!w-8 !h-8 !p-0 shrink-0 ${canSend ? 'ws-send-active !bg-[#007aff] !text-white' : ''}`}><Send className="w-4 h-4 -translate-x-[0.5px] translate-y-[0.5px]"/></GlassButton>
                    )}
                  </div>
                  </div>
                </div>
              </div>
            </div></div>
            </>
            )}
          </div>

          {/* IR Panel — 四维度可编辑表格 */}
          <div id="workspace-ir-panel" className={`workspace-ir-panel ${showIRPanel ? 'is-open' : ''}`} inert={!showIRPanel} aria-hidden={!showIRPanel}>
          <div className="workspace-ir-panel-content ws-ir-surface min-h-0 flex flex-col">
            <div className="ws-ir-header shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500/80" />
                <span className="text-[12px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">Hardware IR</span>
              </div>
              <div className="flex items-center gap-1">
                <CopyButton lang={lang} getText={()=>JSON.stringify(frontendToBackendIR(state),null,2)} className="ws-ir-action-btn" title={copy('复制 Hardware IR', 'Copy Hardware IR')} iconClassName="w-3.5 h-3.5"><span>{t.copy}</span></CopyButton>
                <div className="ws-ir-export-wrap">
                  <button
                    type="button"
                    onClick={() => setIrExportMenuOpen(open => !open)}
                    disabled={!hasIR || irImageExporting}
                    className={`ws-ir-action-btn ${irExportMenuOpen ? 'is-open' : ''}`}
                    aria-haspopup="menu"
                    aria-expanded={irExportMenuOpen}
                    aria-label={copy('导出 Hardware IR', 'Export Hardware IR')}
                  >
                    {irImageExporting ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                    <span>{copy('导出', 'Export')}</span>
                    <ChevronDown size={12} className={`ws-ir-export-caret ${irExportMenuOpen ? 'is-open' : ''}`} />
                  </button>
                  {irExportMenuOpen && hasIR && (
                    <div className="ws-ir-export-menu" role="menu" aria-label={copy('选择导出格式', 'Choose export format')}>
                      <button
                        type="button"
                        role="menuitem"
                        className="ws-ir-export-item"
                        onClick={() => void exportIRImage()}
                      >
                        <span className="ws-ir-export-item-icon is-image"><ImageIcon size={15} /></span>
                        <span className="ws-ir-export-item-copy">
                          <strong>{copy('导出长图片 (PNG)', 'Export Long Image (PNG)')}</strong>
                          <small>{copy('高清完整规格长图，无截断', 'Full 2× datasheet PNG, no clipping')}</small>
                        </span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="ws-ir-export-item"
                        onClick={exportIR}
                        aria-label={copy('导出 Hardware IR JSON', 'Export Hardware IR JSON')}
                      >
                        <span className="ws-ir-export-item-icon is-json"><FileJson size={15} /></span>
                        <span className="ws-ir-export-item-copy">
                          <strong>{copy('导出 JSON (.ir.json)', 'Export JSON (.ir.json)')}</strong>
                          <small>{copy('保存结构化 IR 数据文件', 'Save structured IR JSON file')}</small>
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div ref={irPanelRef} className="flex-1 overflow-y-auto p-3 space-y-2.5">
              <ModuleNameEditor lang={lang} />
              {/* ① 接口定义 */}
              {exportError && <p role="alert" className="text-xs text-red-600 px-2 py-1">{localizeWorkspaceStatus(exportError, lang)}</p>}
              <DimSection icon={<Cable className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />} iconBg="bg-blue-500/10" target="interface_def" title={copy('接口定义 · Interface', 'Interface')}
                columns={copy(['信号名','位宽','方向','符号类型','CDC/跨时钟域'], ['Signal', 'Width', 'Direction', 'Signedness', 'CDC'])} data={state.interfaceDefs}
                getValues={r=>[r.signalName,r.bitWidth,r.direction,r.signed,r.cdc]}
                getFields={r=>({signalName:r.signalName,bitWidth:r.bitWidth,direction:r.direction,signed:r.signed,cdc:r.cdc})}
                emptyHint={copy('暂无接口定义', 'No interface definitions')} tooltip={copy('这个模块有哪些输入/输出信号、每个信号多少位、方向是什么', 'Module inputs and outputs, their widths, and their directions')} />
              <FSMDetails lang={lang} />
              {!(state.fsmDetails?.fsm_states?.length || state.fsmDetails?.fsm_transitions?.length) && <DimSection icon={<Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />} iconBg="bg-emerald-500/10" target="timing_fsm_legacy" title={copy('时序与状态迁移 · Timing & FSM', 'Timing & FSM')}
                columns={copy(['流水线级数','状态转移','转移条件'], ['Pipeline stages', 'Transition', 'Condition'])} data={state.timingFSM}
                getValues={r=>[r.pipelineStages,r.stateTransition,r.condition]}
                getFields={r=>({pipelineStages:r.pipelineStages,stateTransition:r.stateTransition,condition:r.condition})}
                emptyHint={copy('无需状态机', 'No FSM needed')} tooltip={copy('有没有状态？在不同状态之间怎么切换？', 'States and the conditions for switching between them')} />}
              <DimSection icon={<ArrowLeftRight className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />} iconBg="bg-amber-500/10" target="control_data_flow" title={copy('控制与数据流 · Control & Data', 'Control & Data Flow')}
                columns={copy(['触发源','逻辑表达式','数据通路'], ['Trigger', 'Expression', 'Data path'])} data={(() => {
                  const rows = state.controlDataFlow || [];
                  const tsSet = new Set(
                    rows
                      .filter(r => r.id?.startsWith('ts-'))
                      .map(r => `${String(r.signalName || '').trim().toLowerCase()}::${String(r.logicExpr || '').replace(/\s+/g, '').toLowerCase()}`),
                  );
                  return rows.filter(r => {
                    if (!r.id?.startsWith('dp-')) return true;
                    if (state.highlightedCells?.[r.id]) return true;
                    const key = `${String(r.name || '').trim().toLowerCase()}::${String(r.expression || '').replace(/\s+/g, '').toLowerCase()}`;
                    return !tsSet.has(key);
                  });
                })()}
                getValues={r=>r.id.startsWith('ts-')?[r.signalName,r.logicExpr,r.triggerCondition]:[r.name,r.expression,r.description]}
                getFields={r=>r.id.startsWith('ts-')?{signalName:r.signalName,logicExpr:r.logicExpr,triggerCondition:r.triggerCondition}:{name:r.name,expression:r.expression,description:r.description}}
                emptyHint={t.empty} tooltip={copy('每个输出信号是怎么算出来的？由什么触发？', 'How each output is calculated and what triggers it')} />
              <DimSection icon={<Shield className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />} iconBg="bg-rose-500/10" target="constraints" title={copy('边界约束 · Constraints', 'Constraints')}
                columns={copy(['溢出处理','复位初值','极限情况'], ['Overflow', 'Reset value', 'Edge cases'])} data={state.constraints}
                getValues={r=>[r.overflowHandling,r.resetValue,r.edgeCase]}
                getFields={r=>({overflowHandling:r.overflowHandling,resetValue:r.resetValue,edgeCase:r.edgeCase})}
                emptyHint={copy('暂无约束', 'No constraints')} tooltip={copy('超出最大值怎么办？复位后初始值是什么？', 'Overflow behavior and the initial value after reset')} />
              {/* Notes */}
              <div data-glass-host="" className="ws-ir-card rounded-[16px]">
                <GlassLayer material="clear" tint={0.5} blur={3.5} swell={false} pull={false} restHeight={52} optics={COMPOSER_GLASS_OPTICS} />
                <div className="ws-ir-card-header">
                  <span className="ws-ir-icon-badge bg-violet-500/10"><StickyNote className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" /></span>
                  <span className="text-[12px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">{copy('通用注释 · Notes', 'Notes')}</span>
                </div>
                <textarea data-ir-target="notes" value={(state.notes||'').replace(/📌\s*/g, '• ')} onChange={e=>setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs leading-relaxed resize-none outline-none bg-transparent text-slate-700 dark:text-slate-200 placeholder:text-slate-400/80" rows={3} placeholder={copy('添加通用设计注释…', 'Add general design notes…')} />
              </div>
              {/* 异常逻辑 */}
              <div data-glass-host="" className="ws-ir-card rounded-[16px]">
                <GlassLayer material="clear" tint={0.5} blur={3.5} swell={false} pull={false} restHeight={52} optics={COMPOSER_GLASS_OPTICS} />
                <div className="ws-ir-card-header">
                  <span className="ws-ir-icon-badge bg-amber-500/10"><AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /></span>
                  <span className="text-[12px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">{copy('异常备选逻辑 · Exception Logic', 'Exception Logic')}</span>
                </div>
                <textarea data-ir-target="exception_logic" value={state.exceptionLogic||''} onChange={e=>setExceptionLogic(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs leading-relaxed resize-none outline-none bg-transparent text-rose-600 dark:text-rose-400 placeholder:text-slate-400/80" rows={3} placeholder={copy('添加异常备选逻辑…', 'Add fallback exception logic…')} />
              </div>
            </div>
          </div>
          </div>
        </main>
      </div>
<input ref={promptFileRef} type="file" accept=".txt,text/plain" multiple hidden onChange={importPrompt} aria-label={copy('提示词文件', 'Prompt file')} />
      {saveResults.export && (
        <div
          role={saveResults.export.status === 'error' ? 'alert' : 'status'}
          className={`ws-export-toast ${saveResults.export.status === 'success' ? 'is-success' : saveResults.export.status === 'error' ? 'is-error' : ''}`}
        >
          <span className="ws-export-toast-icon">
            {saveResults.export.status === 'success'
              ? <CheckCircle2 size={15} />
              : saveResults.export.status === 'error'
                ? <AlertCircle size={15} />
                : <Loader2 size={15} className="animate-spin" />}
          </span>
          <span className="ws-export-toast-text">{workspaceSaveText(saveResults.export, lang)}</span>
          {saveResults.export.status === 'error' && (saveResults.export.kind === 'ir-image' || saveResults.export.bundle) && (
            <button
              type="button"
              className="ws-export-toast-retry"
              onClick={() => {
                if (saveResults.export.kind === 'ir-image') void exportIRImage();
                else void persist('export', saveResults.export.destination, saveResults.export.bundle, true);
              }}
            >
              {saveResults.export.kind === 'ir-image' ? copy('重试导出', 'Retry export') : copy('重试保存', 'Retry save')}
            </button>
          )}
          <button
            type="button"
            className="ws-export-toast-close"
            aria-label={copy('关闭提示', 'Dismiss notification')}
            onClick={() => setSaveResults(previous => ({ ...previous, export: null }))}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {deleteTarget && <GlassModal lang={lang} title={copy('删除对话', 'Delete conversation')} description={copy('此操作仅从侧边栏移除该对话记录，不会删除本地磁盘文件。', 'This only removes the conversation from the sidebar. Files on disk will be kept.')} onClose={() => setDeleteTarget(null)}>
        {close => <>
          <div className="glass-modal-content">
            <div className="glass-confirm-card">
              <span className="glass-confirm-icon"><Trash2 size={17} /></span>
              <div className="glass-confirm-body">
                <div className="glass-confirm-title">{sessionConversationTitle(deleteTarget, lang)}</div>
                <div className="glass-confirm-meta">
                  {deleteTarget.project
                    ? copy(`所属项目：${deleteTarget.project.name}`, `Project: ${deleteTarget.project.name}`)
                    : copy('临时对话', 'Temporary conversation')}
                </div>
              </div>
            </div>
          </div>
          <footer className="model-config-footer glass-modal-footer-split">
            <p className="glass-export-footer-note"><Shield size={13} /><span>{copy('磁盘文件会保留', 'Files on disk are kept')}</span></p>
            <div className="model-config-actions">
              <button type="button" className="model-config-cancel" disabled={projectActionBusy} onClick={close}>{t.cancel}</button>
              <button type="button" className="glass-modal-danger" disabled={projectActionBusy} onClick={async () => { setProjectActionBusy(true); try { if (await removeProject(deleteTarget)) close(); } finally { setProjectActionBusy(false); } }}>
                {projectActionBusy && <Loader2 size={13.5} className="animate-spin" />}
                <span>{projectActionBusy ? copy('正在删除…', 'Deleting…') : copy('确认删除', 'Delete')}</span>
              </button>
            </div>
          </footer>
        </>}
      </GlassModal>}
      {deleteFolderTarget && <GlassModal lang={lang} title={copy('删除项目', 'Delete project')} description={copy('将从侧边栏移除该项目及旗下全部对话记录，磁盘文件夹与代码会保留。', 'This removes the project and its conversations from the sidebar. Project files on disk will be kept.')} onClose={() => setDeleteFolderTarget(null)}>
        {close => <>
          <div className="glass-modal-content">
            <div className="glass-confirm-card">
              <span className="glass-confirm-icon"><Trash2 size={17} /></span>
              <div className="glass-confirm-body">
                <div className="glass-confirm-title">{deleteFolderTarget.name}</div>
                <div className="glass-confirm-meta">
                  {copy(`将同时移除 ${deleteFolderTarget.sessions.length} 个对话记录`, `Will remove ${deleteFolderTarget.sessions.length} conversation(s) from sidebar`)}
                </div>
              </div>
            </div>
          </div>
          <footer className="model-config-footer glass-modal-footer-split">
            <p className="glass-export-footer-note"><Shield size={13} /><span>{copy('磁盘文件夹会保留', 'Folder on disk is kept')}</span></p>
            <div className="model-config-actions">
              <button type="button" className="model-config-cancel" disabled={projectActionBusy} onClick={close}>{t.cancel}</button>
              <button type="button" className="glass-modal-danger" disabled={projectActionBusy} onClick={async () => { setProjectActionBusy(true); try { if (await removeFolderGroup(deleteFolderTarget)) close(); } finally { setProjectActionBusy(false); } }}>
                {projectActionBusy && <Loader2 size={13.5} className="animate-spin" />}
                <span>{projectActionBusy ? copy('正在删除…', 'Deleting…') : copy('确认删除', 'Delete')}</span>
              </button>
            </div>
          </footer>
        </>}
      </GlassModal>}
      {renameTarget && <GlassModal lang={lang} title={copy('重命名对话', 'Rename conversation')} description={copy('设置此对话在侧边栏中的显示名称。', 'Set the display name for this conversation in the sidebar.')} onClose={() => setRenameTarget(null)}>
        {close => <form onSubmit={async event => { event.preventDefault(); if (!conversationName.trim() || projectActionBusy) return; setProjectActionBusy(true); try { if (await updateSessions(sessions.map(row => row.sessionId === renameTarget.sessionId ? { ...row, customName: conversationName.trim(), name: conversationName.trim() } : row))) close(); } finally { setProjectActionBusy(false); } }}><div className="glass-modal-content"><div className="model-config-field"><label htmlFor="conversation-name">{copy('对话名称', 'Conversation name')}</label><input id="conversation-name" value={conversationName} onChange={event => setConversationName(event.target.value)} maxLength={120} required /></div></div><footer className="model-config-footer"><div className="model-config-actions"><button type="button" className="model-config-cancel" disabled={projectActionBusy} onClick={close}>{t.cancel}</button><button type="submit" className="model-config-save" disabled={!conversationName.trim() || projectActionBusy}>{copy('保存名称', 'Save name')}</button></div></footer></form>}
      </GlassModal>}
      {showProjectModal&&<ProjectModal lang={lang} onClose={()=>{setShowProjectModal(false); setExportIntent(null);}} onCreate={handleCreateProject} onTemporary={startTemporary}/>}
      {warningConfirmOpen && <GlassModal
        lang={lang}
        title={copy(`仍有 ${remainingWarnings.length} 个未忽略的警告`, `${remainingWarnings.length} warnings remaining`)}
        description={copy('生成 RTL 前建议处理或忽略全部剩余警告。是否忽略这些警告并立即生成 RTL？', 'All remaining warnings should be handled or ignored before generating RTL. Ignore them and proceed?')}
        onClose={() => setWarningConfirmOpen(false)}>
        {close => <>
          <div className="glass-modal-content">
            <ul className="max-h-44 overflow-y-auto space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              {remainingWarnings.map(w => (
                <li key={w.id} className="flex items-start gap-2 px-3 py-2 rounded-xl bg-amber-500/5 border border-amber-500/20">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{w.title}</span>
                </li>
              ))}
            </ul>
          </div>
          <footer className="model-config-footer">
            <div className="model-config-actions">
              <button type="button" className="model-config-cancel" onClick={close}>{copy('取消，先去处理', 'Cancel')}</button>
              <button type="button" className="model-config-save" onClick={confirmIgnoreAndGenerateRTL}>{copy('忽略全部并生成 RTL', 'Ignore all & generate RTL')}</button>
            </div>
          </footer>
        </>}
      </GlassModal>}
      {exportChoice && <GlassModal lang={lang} title={copy('保存设计内容', 'Save design')} description={copy('当前为临时会话或尚未授权项目文件夹，请选择保存方式。', 'This session has no authorized project folder. Choose where to save.')} onClose={() => { if (exportSaving) return; setExportChoice(false); setExportIntent(null); setExportError(''); }}>
        {close => <>
          <div className="glass-modal-content" style={{ gap: '14px' }}>
            <div className="glass-export-section">
              <div className="glass-export-label">{copy('后端默认目录', 'Backend default location')}</div>
              <button
                type="button"
                className="glass-export-card is-primary"
                disabled={!storageConfig || exportSaving}
                aria-label={copy('继续后端默认保存', 'Save to backend default')}
                onClick={async () => {
                  if (exportSaving) return;
                  const intent = exportIntent;
                  setExportSaving(true);
                  setExportError('');
                  try {
                    const ok = await persist('export', { config: storageConfig }, intent);
                    if (ok) {
                      setExportIntent(null);
                      setExportChoice(false);
                    } else {
                      setExportError(copy('保存到后端默认目录失败，请重试或选择本地文件夹。', 'Failed to save to backend default. Retry or choose a local folder.'));
                    }
                  } finally {
                    setExportSaving(false);
                  }
                }}
              >
                <span className="glass-export-icon">{exportSaving ? <Loader2 size={17} className="animate-spin" /> : <HardDrive size={17} />}</span>
                <span className="glass-export-body">
                  <span className="glass-export-title-row">
                    <span className="glass-export-title">{exportSaving ? copy('正在保存到后端默认目录…', 'Saving to backend default…') : copy('继续后端默认保存', 'Save to backend default')}</span>
                    <span className="glass-export-badge">{exportSaving ? copy('保存中', 'Saving') : storageConfig ? copy('快捷', 'Quick') : copy('不可用', 'Unavailable')}</span>
                  </span>
                  <span className="glass-export-path">{storageConfig?.root || localizeWorkspaceStatus(storageError, lang) || copy('默认目录不可用', 'Default location unavailable')}</span>
                </span>
                {exportSaving ? <Loader2 size={16} className="glass-export-arrow animate-spin" /> : <ArrowRight size={16} className="glass-export-arrow" />}
              </button>
            </div>
            <div className="glass-export-section">
              <div className="glass-export-label">{copy('浏览器本地文件夹（与后端目录相互独立）', 'Browser local folder (separate from backend)')}</div>
              <button
                type="button"
                className="glass-export-card"
                disabled={exportSaving}
                aria-label={copy('选择文件夹并保存', 'Choose folder and save')}
                onClick={chooseExportFolder}
              >
                <span className="glass-export-icon"><FolderOpen size={17} /></span>
                <span className="glass-export-body">
                  <span className="glass-export-title">{copy('选择文件夹并保存', 'Choose folder and save')}</span>
                  <span className="glass-export-desc">{copy('选择已有本地文件夹并立即导出', 'Pick an existing local folder and export now')}</span>
                </span>
                <ChevronRight size={16} className="glass-export-arrow" />
              </button>
              <button
                type="button"
                className="glass-export-card"
                disabled={exportSaving}
                aria-label={copy('创建项目并保存', 'Create project and save')}
                onClick={() => { setExportChoice(false); setShowProjectModal(true); }}
              >
                <span className="glass-export-icon"><FolderPlus size={17} /></span>
                <span className="glass-export-body">
                  <span className="glass-export-title">{copy('创建项目并保存', 'Create project and save')}</span>
                  <span className="glass-export-desc">{copy('新建标准项目目录结构后再保存', 'Create a new project folder structure and save')}</span>
                </span>
                <ChevronRight size={16} className="glass-export-arrow" />
              </button>
            </div>
            {exportError && <p role="alert" className="model-config-error">{localizeWorkspaceStatus(exportError, lang)}</p>}
          </div>
          <footer className="model-config-footer glass-modal-footer-split">
            <p className="glass-export-footer-note"><Info size={13} /><span>{copy('取消将不会导出文件', 'Cancel to skip exporting')}</span></p>
            <div className="model-config-actions">
              <button type="button" className="model-config-cancel" disabled={exportSaving} onClick={close}>{t.cancel}</button>
            </div>
          </footer>
        </>}
      </GlassModal>}
      {searchOpen && <ProjectSearchModal lang={lang} projects={projects} query={projectSearch} onQueryChange={setProjectSearch}
        onClose={()=>setSearchOpen(false)} onSelect={selectProject} />}
      {/* AI Chat 面板 */}
      <AIChatPanel
        lang={lang}
        key={sessionId}
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        onConfigure={onConfigAPI}
        contextQuote={assistantQuote}
        onClearQuote={() => setAssistantQuote(null)}
      />
    </div>
  );
}

