import { useState, useEffect, useRef, useMemo } from 'react';
import { GlassTabs } from './liquid-glass/glass-tabs';
import { AccountBurn } from './leibox/account-burn/AccountBurn';
import DoodleCrewFooter from './ui/DoodleCrewFooter';
import ThemeToggle from './ThemeToggle';
import {
  GitBranch, BookOpen, Rocket, Menu, X, Globe, Copy, Check,
  ChevronDown, ArrowRight, ArrowUpRight, Layers, ShieldCheck, Cpu, Activity, Sparkles,
  FileCode2, CheckCircle2, AlertTriangle, Terminal, Wand2,
  Download, FolderOpen, KeyRound, History, Sliders
} from 'lucide-react';
import './LandingPage.css';

const CLONE_TABS = [
  { id: 'https', label: 'HTTPS', cmd: 'git clone https://github.com/zowie10/NexusRTL.git' },
  { id: 'ssh', label: 'SSH', cmd: 'git clone git@github.com:zowie10/NexusRTL.git' },
  { id: 'cli', label: 'GitHub CLI', cmd: 'gh repo clone zowie10/NexusRTL' },
];

const SPEC_TICKER = [
  '4D HARDWARE IR',
  'SYSTEMVERILOG 2017',
  'PRE-RTL STATIC CHECK GATE',
  'ZERO-LATCH VERIFICATION',
  'CDC CLOCK-DOMAIN AUDIT',
  'SELF-CHECKING TESTBENCH',
  'AXI4-LITE · UART · SPI · FIFO',
  'LOCAL PROJECT WORKSPACE',
];

// 磁性吸附物理微交互
const handleMagneticMove = (e) => {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  const dx = e.clientX - (rect.left + rect.width / 2);
  const dy = e.clientY - (rect.top + rect.height / 2);
  el.style.transform = `translate3d(${(dx * 0.16).toFixed(1)}px, ${(dy * 0.22).toFixed(1)}px, 0)`;
};

const handleMagneticLeave = (e) => {
  e.currentTarget.style.transform = '';
};

// Showcase 卡片聚光高光 + 3D 视差微倾斜
const handleShowcaseMove = (e) => {
  const card = e.currentTarget;
  const rect = card.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;
  card.style.setProperty('--spot-x', `${px.toFixed(0)}px`);
  card.style.setProperty('--spot-y', `${py.toFixed(0)}px`);
  const nx = (px / rect.width - 0.5) * 2;
  const ny = (py / rect.height - 0.5) * 2;
  card.style.setProperty('--tilt-x', `${(-ny * 4.2).toFixed(2)}deg`);
  card.style.setProperty('--tilt-y', `${(nx * 4.8).toFixed(2)}deg`);
};

const handleShowcaseLeave = (e) => {
  const card = e.currentTarget;
  card.style.setProperty('--tilt-x', '0deg');
  card.style.setProperty('--tilt-y', '0deg');
};

const i18n = {
  zh: {
    configAPI: '配置 API',
    changelog: '更新日志',
    contact: '联系我们',
    releasePillVersion: 'v2.6.1',
    releasePillText: 'Post-RTL 预检自愈 · 波形覆盖率 · Questa 总线重组',
    releaseModalTitle: '更新日志',
    releases: [
      {
        version: 'v2.6.1',
        date: '2026.12',
        badge: 'LATEST',
        headline: '闭环仿真自愈 · 波形分析仪增强与三栏工作台精修',
        items: [
          { kind: 'NEW', text: '新增 Post-RTL 确定性语法与接口预检（含 iverilog -t null -Wall），异常时后端自动触发静默纠错并点亮「预检通过 / 已自愈预检」徽标。' },
          { kind: 'NEW', text: '新增仿真失败/未自检一键「AI 自愈重跑」（/api/repair-sim），自动诊断报错日志修复 RTL/Testbench 并重跑闭环验证。' },
          { kind: 'NEW', text: '逻辑分析仪新增端口比特翻转覆盖率（Toggle Coverage）统计徽标，最高缩放上限提升至 64× 并支持自适应刻度。' },
          { kind: 'FIXED', text: '修复 Questa/ModelSim 按位拆散总线导致多比特信号变平直线、TB task 变量混入波形，以及带说明的 NEXUSRTL_PASS 误判「未自检」。' },
          { kind: 'FIXED', text: '修复液态玻璃设置弹窗挂载、折叠态侧栏图标 hover 偏移、波形 Bin 模式文字溢出与工作台顶栏三栏 48px 对齐；增强波形横向滚动条对比度。' },
          { kind: 'IMPROVED', text: '一级首页新增版本定位胶囊与香槟金准星光标，修复底部 X-Ray 透视镜双语文字重叠问题；DeepSeek 默认模型升级为 deepseek-flash。' },
        ],
      },
      {
        version: 'v2.6.0',
        date: '2026.12',
        badge: 'RELEASE',
        headline: '静态检查引擎加固 · 仿真波形链路升级与三档工程质感',
        items: [
          { kind: 'NEW', text: '重构 IR 变更回溯栈：基于字段级依赖图实现单条精准撤回、关联修改自动联撤与无损重做（Redo）。' },
          { kind: 'NEW', text: '升级 VCD 全量解析与可缩放逻辑分析仪，支持 Hex/Dec/Bin 总线进制与按 HDL 标准区分 -g2012 / -g2005 编译。' },
          { kind: 'FIXED', text: '加固静态检查内核：修复单字母信号词边界漏检、改为基于 BFS 的 FSM 孤立环不可达遍历并消除复位歧义掩盖。' },
          { kind: 'IMPROVED', text: '推出「基础工程 / 精密硅晶 / 液态玻璃」三档独立材质与昼夜主题，扩展硬件流程、仿真与本地配置备份设置。' },
        ],
      },
      {
        version: 'v2.5.0',
        date: '2026.11',
        badge: 'MILESTONE',
        headline: '高密度静态检查矩阵与零幻觉自愈门控',
        items: [
          { kind: 'NEW', text: '重构对话流内嵌高密度诊断矩阵，同类规则自动聚合、历史轮次自动折叠快照。' },
          { kind: 'NEW', text: '「信息缺失提醒」支持全盘接受与单项多选混合决策，支持自定义修改要求直连 AI 助手。' },
          { kind: 'FIXED', text: '修复单字母信号闭环漏检、FSM 孤立环不可达误判与 Testbench 偶发解析失败问题。' },
        ],
      },
      {
        version: 'v2.4.0',
        date: '2026.10',
        badge: 'CORE',
        headline: '四维结构化 Hardware IR 与本地项目同步',
        items: [
          { kind: 'NEW', text: '自然语言自动拆解为接口定义、时序 FSM、控制数据流与边界约束四维可编辑表格。' },
          { kind: 'NEW', text: '支持无裁剪 2× 高清 IR 长图 PNG、标准 .ir.json 导出及本地项目目录自动落盘。' },
        ],
      },
    ],
    langLabel: 'EN',
    subtitle: '从自然语言到仿真闭环：重新定义 SystemVerilog RTL 设计与芯片敏捷验证。',
    copy: '复制',
    copied: '已复制',
    docs: '文档',
    start: '开始使用',
    scrollHint: '向下探索核心架构',
    whyEyebrow: 'WHY CHOOSE NEXUSRTL',
    whyTitle: '为什么选择 NexusRTL',
    whyDesc: '告别直接让大模型裸写 Verilog 的幻觉与返工。以结构化硬件中间表示为核心，将芯片前端设计的严谨性带入 AI 时代。',
    card1Tag: 'Structured Hardware IR',
    card1Title: '先建模，再写码',
    card1Text: '将自然语言规格自动拆解为接口定义、时序 FSM、控制数据流与边界约束四维可编辑表格。每一根信号位宽、符号性与跨时钟域属性都清晰可控。',
    card1Chips: ['四维结构化 IR', '双向可视编辑', 'PNG 长图 & JSON 导出'],
    card2Tag: 'Static Check & Self-Healing',
    card2Title: '缺陷前置拦截与自愈',
    card2Text: '在生成第一行 RTL 代码之前，静态检查引擎自动扫描未驱动端口、位宽失配、锁存器隐患与异常逻辑漏洞，并通过交互式追问一键修复。',
    card2Chips: ['零幻觉门控', 'AI 追问澄清', '一键自愈与全量复制'],
    card3Tag: 'RTL to Simulation Loop',
    card3Title: '一键生成代码与验证闭环',
    card3Text: '检查通过后自动生成可综合 Verilog / SystemVerilog 模块与自检 Testbench，支持项目文件夹持久化管理与仿真闭环，一人即是一支芯片前端团队。',
    card3Chips: ['Verilog / SV', '自检 Testbench', '本地项目管理'],
    card4Tag: 'One-Click Export & Sync',
    card4Title: '一键导出、复制与本地归档',
    card4Text: '完整四维 Hardware IR 支持无裁剪高清 PNG 长图与标准 JSON 导出，RTL、Testbench 与诊断报告均可一键复制，并与本地项目目录自动同步落盘。',
    card4Chips: ['IR 高清 PNG 长图', '一键全量复制', '本地文件夹自动落盘'],
    pipeEyebrow: 'ENGINEERING WORKFLOW',
    pipeTitle: '四步完成从想法到可验证硅片代码',
    pipeDesc: '每个阶段均可审查、微调与回溯，让 AI 成为值得信赖的数字电路协作者。',
    steps: [
      { no: '01', accent: '#0070f3', badge: 'NL Spec →', title: '自然语言规格', desc: '用中文或英文描述模块功能、协议、位宽与时序目标，也支持导入需求文档。' },
      { no: '02', accent: '#6366f1', badge: '4D IR JSON →', title: '四维 IR 建模', desc: '自动提取接口、状态机、数据通路与边界约束，右侧检查器实时精细编辑。' },
      { no: '03', accent: '#d99b38', badge: '0 Fatal Gate →', title: '静态检查门控', desc: '在写码前捕获致命逻辑与位宽冲突，支持交互式回答或一键 AI 自动修复。' },
      { no: '04', accent: '#10b981', badge: 'SV + Wave ✓', title: 'RTL 与仿真闭环', desc: '输出规范的 SystemVerilog 与 Testbench，自动归档至项目 src / ir / tb 目录。' },
    ],
    highlightsEyebrow: 'ENGINEERED FOR CONTROL',
    highlightsTitle: '专为真实芯片前端工程而打磨',
    highlightsDesc: '从本地密钥安全、精准版本回溯到多材质工作区，每一处细节都围绕高频硬核开发体验设计。',
    flipHint: '悬停翻转查看详情',
    highlights: [
      {
        tag: 'BYOK · MULTI-LLM',
        image: '/features/feature-models.png',
        title: '多模型自由接入，密钥本地零留存',
        desc: '兼容 OpenAI、DeepSeek、Claude、Gemini 及任意中转接口，API Key 仅保存在本地浏览器，不经第三方服务器。',
        pills: ['OpenAI', 'DeepSeek', 'Claude', 'Gemini'],
        backTitle: '本地零留存 · 多模型直连',
        backPoints: [
          '原生支持 OpenAI / DeepSeek / Claude / Gemini 协议',
          'API Key 仅存于本地浏览器，全程零中转零上传',
          '支持自定义 Base URL 与多配置一键热切换',
        ],
        backFoot: 'LOCAL-FIRST · ZERO LEAK',
      },
      {
        tag: 'SURGICAL UNDO / REDO',
        image: '/features/feature-undo.png',
        title: '单条精准撤回与关联联撤重做',
        desc: '每次静态检查修复独立记录快照，支持任意单条精确回滚、关联字段自动联撤与一键恢复，改动全程可溯。',
        pills: ['单条回滚', '关联联撤', '一键重做'],
        backTitle: '外科手术级 IR 变更回溯',
        backPoints: [
          '每条静态检查修复生成独立 Revision 快照',
          '撤回早期修复时自动识别关联字段并安全联撤',
          '支持误撤回后一键重做（Redo）无损恢复',
        ],
        backFoot: 'IR REVISION GRAPH · SAFE',
      },
      {
        tag: '3 WORKSPACE SURFACES',
        image: '/features/feature-surfaces.png',
        title: '三大工程质感主题与昼夜无缝切换',
        desc: '内置「基础工程纯色」、「精密硅晶」与「液态玻璃」三种界面材质，兼顾低配流畅度与旗舰桌面美学。',
        pills: ['基础工程', '精密硅晶', '液态玻璃'],
        backTitle: '三档材质引擎 · 昼夜自适应',
        backPoints: [
          '基础工程纯色：零毛玻璃开销，低配设备极速响应',
          '精密硅晶：微米级高对比边框与芯片仪表质感',
          '液态玻璃：高定折光层次与日间 / 暗夜无缝切换',
        ],
        backFoot: '60FPS · DAY & NIGHT',
      },
    ],
    closingTitle: '你好，NexusRTL',
    closingDesc: '从自然语言到仿真闭环，零门槛开启敏捷芯片设计。',
    closingCta: '立即进入工作区',
    footerCopy: '© 2026 NexusRTL. 保留所有权利。',
    tipConfig: '请先配置 API',
  },
  en: {
    configAPI: 'Config API',
    changelog: 'Changelog',
    contact: 'Contact',
    releasePillVersion: 'v2.6.1',
    releasePillText: 'Post-RTL Lint · Sim Self-Healing · Toggle Coverage',
    releaseModalTitle: 'Changelog',
    releases: [
      {
        version: 'v2.6.1',
        date: 'Dec 2026',
        badge: 'LATEST',
        headline: 'Closed-Loop Sim Self-Healing · Waveform Upgrade & UI Polish',
        items: [
          { kind: 'NEW', text: 'Added deterministic Post-RTL syntax & port lint (iverilog -t null -Wall) with silent auto-repair and inline lint badges.' },
          { kind: 'NEW', text: 'Added one-click AI Heal & Re-run (/api/repair-sim) to diagnose simulation logs, patch RTL/TB, and re-verify automatically.' },
          { kind: 'NEW', text: 'Added port bit Toggle Coverage badges to the Logic Analyzer, raised max zoom to 64×, and enabled adaptive axis ticks.' },
          { kind: 'FIXED', text: 'Reassembled Questa/ModelSim bit-blasted VCD buses, filtered TB task variables, and recognized NEXUSRTL_PASS with trailing notes.' },
          { kind: 'FIXED', text: 'Restored Liquid Glass settings popup, fixed collapsed sidebar hover shift, prevented Bin label overflow, aligned 48px top bars, and boosted waveform scrollbar visibility.' },
          { kind: 'IMPROVED', text: 'Added Hero release pill and champagne reticle cursor, removed overlapping X-Ray lens text in the closing banner, and switched default DeepSeek model to deepseek-flash.' },
        ],
      },
      {
        version: 'v2.6.0',
        date: 'Dec 2026',
        badge: 'RELEASE',
        headline: 'Static Checker Hardening · VCD Waveform Pipeline & 3 Surfaces',
        items: [
          { kind: 'NEW', text: 'Field-level IR revision graph enabling surgical per-item undo, dependency-aware linked rollback, and lossless Redo.' },
          { kind: 'NEW', text: 'Full-cycle VCD parser & zoomable Logic Analyzer with Hex/Dec/Bin radix and language-aware -g2012 / -g2005 compilation.' },
          { kind: 'FIXED', text: 'Hardened static checker: word-boundary single-letter signal matching, BFS unreachable FSM island detection, and reset preservation.' },
          { kind: 'IMPROVED', text: 'Introduced Pure Solid, Precision Silicon, and Liquid Glass surfaces plus Hardware, Simulation, and JSON backup settings.' },
        ],
      },
      {
        version: 'v2.5.0',
        date: 'Nov 2026',
        badge: 'MILESTONE',
        headline: 'High-Density Diagnostic Matrix & Pre-RTL Gate',
        items: [
          { kind: 'NEW', text: 'Inline 2-row diagnostic matrix with automatic rule grouping and collapsible round snapshots.' },
          { kind: 'NEW', text: 'Multi-select defaults for missing specifications plus custom instruction popovers.' },
          { kind: 'FIXED', text: 'Resolved single-letter signal checks, FSM unreachable island detection, and TB extraction.' },
        ],
      },
      {
        version: 'v2.4.0',
        date: 'Oct 2026',
        badge: 'CORE',
        headline: '4D Structured Hardware IR & Local Workspace Sync',
        items: [
          { kind: 'NEW', text: 'Distill NL specs into editable Interfaces, Timing FSMs, DataFlow, and Constraints.' },
          { kind: 'NEW', text: 'Export unclipped 2x PNG spec sheets, canonical .ir.json, and auto-save to local folders.' },
        ],
      },
    ],
    langLabel: '中文',
    subtitle: 'From Natural Language to Simulation Loop: Redefining SystemVerilog RTL Design & Agile Chip Verification.',
    copy: 'Copy',
    copied: 'Copied',
    docs: 'Docs',
    start: 'Get Started',
    scrollHint: 'Scroll to explore architecture',
    whyEyebrow: 'WHY CHOOSE NEXUSRTL',
    whyTitle: 'Why Choose NexusRTL',
    whyDesc: 'Move beyond raw LLM Verilog generation. Built on a structured Hardware IR core, NexusRTL brings formal front-end rigor to AI-assisted chip design.',
    card1Tag: 'Structured Hardware IR',
    card1Title: 'Model First, Code Second',
    card1Text: 'Automatically distill natural language specs into editable 4D Hardware IR tables—interfaces, timing FSMs, control/data paths, and constraints—before synthesis.',
    card1Chips: ['4D Hardware IR', 'Live Inspector', 'PNG & JSON Export'],
    card2Tag: 'Static Check & Self-Healing',
    card2Title: 'Pre-RTL Defect Interception',
    card2Text: 'Catch undriven ports, bit-width mismatches, latch risks, and CDC gaps before emitting a single line of RTL, with guided AI clarification and one-click auto-fix.',
    card2Chips: ['Strict Check Gate', 'Guided Q&A', 'One-Click Heal'],
    card3Tag: 'RTL to Simulation Loop',
    card3Title: 'RTL, Testbench & Verification',
    card3Text: 'Emit clean synthesizable Verilog or SystemVerilog paired with self-checking Testbenches—a complete front-end engineering loop in one workspace.',
    card3Chips: ['Verilog / SV', 'Self-Checking TB', 'Local Projects'],
    card4Tag: 'One-Click Export & Sync',
    card4Title: 'Instant Export, Copy & Local Vault',
    card4Text: 'Export unclipped high-DPI PNG specs and canonical .ir.json files, copy RTL, Testbench, or check reports in one click, and auto-sync to local folders.',
    card4Chips: ['Full-Height PNG', 'One-Click Copy', 'Local Folder Sync'],
    pipeEyebrow: 'ENGINEERING WORKFLOW',
    pipeTitle: 'Four Steps from Spec to Verifiable Silicon Code',
    pipeDesc: 'Inspect, refine, and trace every stage with full engineering control.',
    steps: [
      { no: '01', accent: '#0070f3', badge: 'NL Spec →', title: 'NL Specification', desc: 'Describe hardware behavior, protocols, bit widths, or import a spec file.' },
      { no: '02', accent: '#6366f1', badge: '4D IR JSON →', title: '4D IR Modeling', desc: 'Extract interfaces, FSM states, data paths, and constraints into a live inspector.' },
      { no: '03', accent: '#d99b38', badge: '0 Fatal Gate →', title: 'Static Check Gate', desc: 'Intercept fatal design defects prior to RTL emission with one-click AI fixes.' },
      { no: '04', accent: '#10b981', badge: 'SV + Wave ✓', title: 'RTL & Simulation', desc: 'Generate clean SystemVerilog & Testbench and save directly to project folders.' },
    ],
    highlightsEyebrow: 'ENGINEERED FOR CONTROL',
    highlightsTitle: 'Crafted for Real Front-End Silicon Work',
    highlightsDesc: 'From local-only API privacy and surgical history rollback to tailored workspace surfaces, built for daily engineering rigor.',
    flipHint: 'Hover to flip details',
    highlights: [
      {
        tag: 'BYOK · MULTI-LLM',
        image: '/features/feature-models.png',
        title: 'Bring Any Model, Zero Server Storage',
        desc: 'Connect OpenAI, DeepSeek, Claude, Gemini, or custom endpoints directly—API keys remain strictly in your local browser.',
        pills: ['OpenAI', 'DeepSeek', 'Claude', 'Gemini'],
        backTitle: 'Local-First · Multi-Provider',
        backPoints: [
          'Native OpenAI, DeepSeek, Claude & Gemini support',
          'API keys stay strictly in browser localStorage',
          'Custom Base URL & instant model switching',
        ],
        backFoot: 'LOCAL-FIRST · ZERO LEAK',
      },
      {
        tag: 'SURGICAL UNDO / REDO',
        image: '/features/feature-undo.png',
        title: 'Per-Item Undo, Linked Rollback & Redo',
        desc: 'Every static-check repair snapshots cleanly with dependency-aware rollback and instant redo for total engineering control.',
        pills: ['Per-Item Undo', 'Linked Rollback', 'Instant Redo'],
        backTitle: 'Surgical IR Revision Control',
        backPoints: [
          'Independent snapshot & diff per repair item',
          'Auto-detects overlapping fields for linked undo',
          'Instant lossless Redo if rolled back by mistake',
        ],
        backFoot: 'IR REVISION GRAPH · SAFE',
      },
      {
        tag: '3 WORKSPACE SURFACES',
        image: '/features/feature-surfaces.png',
        title: 'Three Crafted Surfaces & Day/Night Mode',
        desc: 'Switch between Pure Solid Engineering, Precision Silicon, and Liquid Glass themes to match your hardware and taste.',
        pills: ['Pure Solid', 'Silicon', 'Liquid Glass'],
        backTitle: '3-Tier Surface Engine',
        backPoints: [
          'Pure Solid: zero blur overhead, instant response',
          'Precision Silicon: crisp instrument micro-borders',
          'Liquid Glass: refractive depth with day/night sync',
        ],
        backFoot: '60FPS · DAY & NIGHT',
      },
    ],
    closingTitle: 'Hello, NexusRTL',
    closingDesc: 'From Natural Language to Verified Silicon, Instantly.',
    closingCta: 'Launch Workspace',
    footerCopy: '© 2026 NexusRTL. All rights reserved.',
    tipConfig: 'Please configure API first',
  },
};

export default function LandingPage({ onEnterApp, onConfigAPI, onContact, onDocs, isAuthenticated, modelName, lang = 'zh', onLanguage, theme = 'system', onThemeChange }) {
  const isDark = theme === 'dark' || (theme === 'system' && typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [hoverCharIdx, setHoverCharIdx] = useState(null);
  const [showTip, setShowTip] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [heroParallax, setHeroParallax] = useState(0);
  const [cloneIdx, setCloneIdx] = useState(0);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [scanRow, setScanRow] = useState(0);
  const [irDimTab, setIrDimTab] = useState('interface');
  const [healFixed, setHealFixed] = useState(true);
  const [rtlPreviewTab, setRtlPreviewTab] = useState('rtl');
  const [exportHit, setExportHit] = useState(null);
  const [pipelineBeat, setPipelineBeat] = useState(0);
  const [hoverStep, setHoverStep] = useState(null);
  const [customCursor] = useState(() => (
    typeof window !== 'undefined'
    && window.matchMedia('(hover: hover) and (pointer: fine)').matches
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ));
  const tipShownRef = useRef(false);
  const t = i18n[lang];

  const heroRef = useRef(null);
  const closingRef = useRef(null);
  const fieldCanvasRef = useRef(null);
  const cursorCoreRef = useRef(null);
  const cursorRingRef = useRef(null);
  const stackCardRefs = useRef([]);
  const [burnResetKey, setBurnResetKey] = useState(0);
  const startHandlerRef = useRef(null);
  const docsHandlerRef = useRef(onDocs);
  docsHandlerRef.current = onDocs;

  const toggleLang = () => onLanguage(lang === 'zh' ? 'en' : 'zh');
  const activeClone = CLONE_TABS[cloneIdx];

  // 顶部导航栏滚动状态、阅读进度丝带与首屏视差深度
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 18);
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setScrollProgress(Math.min(1, Math.max(0, y / maxScroll)));
      setHeroParallax(Math.min(1, Math.max(0, y / Math.max(1, window.innerHeight * 0.85))));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // 更新日志弹窗 Esc 快捷关闭
  useEffect(() => {
    if (!changelogOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setChangelogOpen(false);
    };
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      window.removeEventListener('keydown', onKey);
    };
  }, [changelogOpen]);

  // 纵向卡片堆叠物理缩放（仿 Inspira CardStack：下张卡叠上来时，前一张平滑按 scaleMultiplier 缩小并退后）
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let rafId = null;
    const SCALE_STEP = 0.035;
    const updateStack = () => {
      rafId = null;
      const cards = stackCardRefs.current;
      if (!cards || cards.length === 0) return;
      if (window.innerWidth <= 960) {
        cards.forEach((el) => {
          if (!el) return;
          el.style.setProperty('--stack-scale', '1');
          el.style.setProperty('--stack-dim', '1');
        });
        return;
      }
      const rects = cards.map((el) => (el ? el.getBoundingClientRect() : null));
      for (let i = 0; i < cards.length; i++) {
        const el = cards[i];
        const rect = rects[i];
        if (!el || !rect) continue;
        let depth = 0;
        for (let j = i + 1; j < cards.length; j++) {
          const nextRect = rects[j];
          if (!nextRect) continue;
          const overlapSpan = Math.max(240, rect.height * 0.72);
          const dist = nextRect.top - (rect.top + 24 * (j - i));
          const progress = Math.max(0, Math.min(1, 1 - dist / overlapSpan));
          depth += progress;
        }
        const scale = Math.max(0.88, 1 - depth * SCALE_STEP);
        const dim = Math.max(0.88, 1 - depth * 0.045);
        el.style.setProperty('--stack-scale', scale.toFixed(4));
        el.style.setProperty('--stack-dim', dim.toFixed(4));
      }
    };
    const schedule = () => {
      if (rafId === null) rafId = requestAnimationFrame(updateStack);
    };
    updateStack();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  // Showcase 1 IR 行扫描高亮 + 4 步流水线节拍接力
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const irTimer = setInterval(() => setScanRow(r => (r + 1) % 4), 1400);
    const beatTimer = setInterval(() => setPipelineBeat(b => (b + 1) % 4), 1900);
    return () => {
      clearInterval(irTimer);
      clearInterval(beatTimer);
    };
  }, []);

  // 滚动入场动画（IntersectionObserver）
  useEffect(() => {
    const nodes = document.querySelectorAll('.lp-reveal');
    if (!('IntersectionObserver' in window)) {
      nodes.forEach(el => el.classList.add('is-visible'));
      return undefined;
    }
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.14, rootMargin: '0px 0px -40px 0px' }
    );
    nodes.forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // 首屏原创芯片视觉：3nm 硅晶圆裸片光刻显影阵列（Silicon Wafer Die Lithography）+ 点击时钟树曼哈顿级联 + 光刻光标与 X-Ray 透视同步
  useEffect(() => {
    const canvas = fieldCanvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    const DIE_W = 86;
    const DIE_H = 58;
    const GAP = 6;
    const STEP_X = DIE_W + GAP;
    const STEP_Y = DIE_H + GAP;

    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let originX = 0;
    let originY = 0;
    let cells = []; // 每颗晶圆裸片的持久光刻显影余晖状态
    let rafId;
    let time = 0;

    const cascades = []; // 点击触发的同步时钟树曼哈顿级联（tile-by-tile 秩序扩散，绝不杂乱）
    const signalPulses = []; // 鼠标移动触发的硅片金属走线信号脉冲
    let lastHoverKey = '';
    const viewPointer = { x: -999, y: -999 };
    const pointer = { x: -999, y: -999, active: false };
    const ringPos = { x: -999, y: -999, init: false };
    const invertState = { active: false, action: false, down: false, r: 0 };

    const rebuildWafer = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = heroRef.current?.getBoundingClientRect();
      width = Math.round(rect?.width || window.innerWidth);
      height = Math.round(rect?.height || window.innerHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = Math.ceil(width / STEP_X) + 1;
      rows = Math.ceil(height / STEP_Y) + 1;
      originX = Math.round((width - (cols * STEP_X - GAP)) * 0.5);
      originY = Math.round((height - (rows * STEP_Y - GAP)) * 0.5);

      cells = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          // 确定性芯片内部功能分区版型（4 种真实 Die 内部几何切分：Core / SRAM / Bus / IO）
          const variant = (c * 7 + r * 13) % 4;
          cells.push({
            c,
            r,
            x: originX + c * STEP_X,
            y: originY + r * STEP_Y,
            variant,
            energy: 0,
            clockFlash: 0,
            code: `${c.toString(16).toUpperCase().padStart(2, '0')}:${r.toString(16).toUpperCase().padStart(2, '0')}`,
          });
        }
      }
    };

    rebuildWafer();
    window.addEventListener('resize', rebuildWafer);

    const setCursorMode = (mode) => {
      const isAction = mode === 'action';
      const isCard = mode === 'card';
      const isInvert = mode === 'invert' || mode === 'invert-action';
      const isInvertAction = mode === 'invert-action';
      invertState.active = isInvert;
      invertState.action = isInvertAction;
      cursorCoreRef.current?.classList.toggle('is-action', isAction);
      cursorRingRef.current?.classList.toggle('is-action', isAction);
      cursorCoreRef.current?.classList.toggle('is-card', isCard);
      cursorRingRef.current?.classList.toggle('is-card', isCard);
      cursorCoreRef.current?.classList.toggle('is-invert', isInvert);
      cursorRingRef.current?.classList.toggle('is-invert', isInvert);
      cursorRingRef.current?.classList.toggle('is-invert-action', isInvertAction);
    };

    const syncCursorTarget = (target, path) => {
      const inClosing = Boolean(target?.closest?.('.lp-closing'));
      const burningActive = Boolean(closingRef.current?.classList.contains('is-burning-active'));
      const hitButton = Boolean(
        target?.closest?.('a, button')
        || (Array.isArray(path) && path.some(node => node instanceof Element && node.matches?.('a, button')))
      );
      if (inClosing && !burningActive) {
        if (hitButton) {
          setCursorMode('invert-action');
        } else {
          setCursorMode('invert');
        }
      } else if (hitButton || target?.closest?.('[role="tab"], .lp-command-bar')) {
        setCursorMode('action');
      } else if (target?.closest?.('.lp-showcase-card, .lp-pipeline-card')) {
        setCursorMode('card');
      } else {
        setCursorMode('idle');
      }
    };

    const onPointerMove = (e) => {
      const vx = e.clientX;
      const vy = e.clientY;
      viewPointer.x = vx;
      viewPointer.y = vy;

      if (finePointer && !reducedMotion) {
        if (!ringPos.init) {
          ringPos.x = vx;
          ringPos.y = vy;
          ringPos.init = true;
        }
        if (cursorCoreRef.current) {
          cursorCoreRef.current.style.transform = `translate3d(${vx}px, ${vy}px, 0)`;
          cursorCoreRef.current.classList.add('is-visible');
        }
        if (cursorRingRef.current) {
          cursorRingRef.current.classList.add('is-visible');
        }
        syncCursorTarget(e.target, e.composedPath?.());
      }

      const heroRect = heroRef.current?.getBoundingClientRect();
      if (!heroRect || vy < heroRect.top || vy > heroRect.bottom) {
        pointer.active = false;
        return;
      }
      pointer.x = vx - heroRect.left;
      pointer.y = vy - heroRect.top;
      pointer.active = true;
    };

    const onPointerDown = (e) => {
      const heroRect = heroRef.current?.getBoundingClientRect();
      if (heroRect && e.clientY >= heroRect.top && e.clientY <= heroRect.bottom && !e.target?.closest?.('a, button, input, [role="tab"]')) {
        const px = e.clientX - heroRect.left;
        const py = e.clientY - heroRect.top;
        const hitCol = Math.floor((px - originX) / STEP_X);
        const hitRow = Math.floor((py - originY) / STEP_Y);
        cascades.push({
          c0: Math.max(0, Math.min(cols - 1, hitCol)),
          r0: Math.max(0, Math.min(rows - 1, hitRow)),
          step: 0,
          maxStep: 7.5,
          speed: 0.24,
        });
        if (cascades.length > 2) cascades.shift();
      }
      invertState.down = true;
      cursorCoreRef.current?.classList.add('is-down');
      cursorRingRef.current?.classList.add('is-down');
    };

    const onPointerUp = () => {
      invertState.down = false;
      cursorCoreRef.current?.classList.remove('is-down');
      cursorRingRef.current?.classList.remove('is-down');
    };

    const onPointerLeave = () => {
      pointer.active = false;
      invertState.active = false;
      invertState.action = false;
      invertState.down = false;
      viewPointer.x = -1000;
      viewPointer.y = -1000;
      cursorCoreRef.current?.classList.remove('is-visible', 'is-down');
      cursorRingRef.current?.classList.remove('is-visible', 'is-down', 'is-invert', 'is-invert-action');
      closingRef.current?.style.setProperty('--xray-r', '0px');
    };

    const onWindowMouseOut = (e) => {
      if (!e.relatedTarget && !e.toElement) {
        onPointerLeave();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) onPointerLeave();
    };

    const onScrollCursor = () => {
      if (!finePointer || reducedMotion || viewPointer.x < 0 || viewPointer.y < 0) return;
      const el = document.elementFromPoint(viewPointer.x, viewPointer.y);
      if (el) syncCursorTarget(el);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);
    document.documentElement.addEventListener('mouseleave', onPointerLeave);
    window.addEventListener('mouseout', onWindowMouseOut);
    window.addEventListener('blur', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('scroll', onScrollCursor, { passive: true });

    // 绘制单颗硅晶圆裸片内部精密微蚀刻（Apple Silicon 裸片微距光影质感：直交建筑分区 + SRAM 微栅纹理 + 状态微光点）
    const drawDieEtching = (cell, alpha, isClock, dark) => {
      const { x, y, variant } = cell;
      const pad = 7;
      const iw = DIE_W - pad * 2;
      const ih = DIE_H - pad * 2;
      const inkRgb = dark ? '226, 232, 240' : '20, 20, 19';
      const lineTint = isClock ? `rgba(217, 169, 92, ${(0.32 * alpha).toFixed(3)})` : `rgba(${inkRgb}, ${((dark ? 0.24 : 0.2) * alpha).toFixed(3)})`;
      const fillTint = isClock ? `rgba(212, 174, 106, ${(0.1 * alpha).toFixed(3)})` : `rgba(${inkRgb}, ${((dark ? 0.05 : 0.036) * alpha).toFixed(3)})`;
      const finTint = isClock ? `rgba(212, 174, 106, ${(0.18 * alpha).toFixed(3)})` : `rgba(${inkRgb}, ${((dark ? 0.1 : 0.075) * alpha).toFixed(3)})`;

      ctx.strokeStyle = lineTint;
      ctx.fillStyle = fillTint;
      ctx.lineWidth = 0.75;

      const drawFinTexture = (rx, ry, rw, rh) => {
        ctx.strokeStyle = finTint;
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        for (let fx = rx + 4; fx < rx + rw - 2; fx += 4) {
          ctx.moveTo(fx, ry + 2.5);
          ctx.lineTo(fx, ry + rh - 2.5);
        }
        ctx.stroke();
        ctx.strokeStyle = lineTint;
        ctx.lineWidth = 0.75;
      };

      if (variant === 0) {
        // 左侧主逻辑核 + 右侧双 SRAM 阵列（带细密 FinFET 栅格纹理）
        const lw = iw * 0.54;
        const rw = iw * 0.4;
        ctx.fillRect(x + pad, y + pad, lw, ih);
        ctx.strokeRect(x + pad, y + pad, lw, ih);
        drawFinTexture(x + pad, y + pad, lw, ih);
        ctx.strokeRect(x + pad + iw * 0.6, y + pad, rw, ih * 0.44);
        ctx.strokeRect(x + pad + iw * 0.6, y + pad + ih * 0.56, rw, ih * 0.44);
      } else if (variant === 1) {
        // 顶部高速总线桥 + 下方三列流水线单元
        ctx.fillRect(x + pad, y + pad, iw, ih * 0.28);
        ctx.strokeRect(x + pad, y + pad, iw, ih * 0.28);
        const colW = (iw - 8) / 3;
        for (let k = 0; k < 3; k++) {
          const bx = x + pad + k * (colW + 4);
          const by = y + pad + ih * 0.4;
          const bh = ih * 0.6;
          if (k === 1) {
            ctx.fillRect(bx, by, colW, bh);
            drawFinTexture(bx, by, colW, bh);
          }
          ctx.strokeRect(bx, by, colW, bh);
        }
      } else if (variant === 2) {
        // 中心运算核 + 两侧高精度 I/O 焊盘引脚
        const cw = iw * 0.66;
        const cxBox = x + pad + iw * 0.17;
        ctx.fillRect(cxBox, y + pad, cw, ih);
        ctx.strokeRect(cxBox, y + pad, cw, ih);
        drawFinTexture(cxBox, y + pad, cw, ih);
        for (let k = 0; k < 4; k++) {
          const py = y + pad + 5 + k * 10.5;
          ctx.beginPath();
          ctx.moveTo(x + pad, py);
          ctx.lineTo(x + pad + iw * 0.12, py);
          ctx.moveTo(x + pad + iw * 0.88, py);
          ctx.lineTo(x + pad + iw, py);
          ctx.stroke();
        }
      } else {
        // 双对称缓存阵列 + 中央互连通道
        const hw = iw * 0.45;
        ctx.fillRect(x + pad, y + pad, hw, ih * 0.64);
        ctx.strokeRect(x + pad, y + pad, hw, ih * 0.64);
        drawFinTexture(x + pad, y + pad, hw, ih * 0.64);
        ctx.strokeRect(x + pad + iw * 0.55, y + pad + ih * 0.36, hw, ih * 0.64);
      }

      // 左上角洁净室状态微光指示点（极精微 1.4px）
      ctx.fillStyle = isClock
        ? `rgba(184, 134, 48, ${(0.85 * alpha).toFixed(3)})`
        : `rgba(0, 112, 243, ${(0.72 * alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x + pad + 3, y + pad + 3, 1.35, 0, Math.PI * 2);
      ctx.fill();
    };

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      if (!reducedMotion) time += 0.012;

      // 弹簧阻尼更新光刻光标外环 + 同步底部深色横幅隐藏芯片 X-Ray 透视圆孔
      if (finePointer && !reducedMotion && ringPos.init && cursorRingRef.current) {
        ringPos.x += (viewPointer.x - ringPos.x) * 0.19;
        ringPos.y += (viewPointer.y - ringPos.y) * 0.19;
        cursorRingRef.current.style.transform = `translate3d(${ringPos.x.toFixed(1)}px, ${ringPos.y.toFixed(1)}px, 0)`;

        if (closingRef.current) {
          const isBurning = closingRef.current.classList.contains('is-burning-active');
          if (isBurning && invertState.active) {
            setCursorMode('action');
          }
          const targetR = (!isBurning && invertState.active)
            ? (invertState.down ? 50 : invertState.action ? 78 : 66)
            : 0;
          invertState.r += (targetR - invertState.r) * 0.22;
          if (invertState.r > 0.4) {
            const cRect = closingRef.current.getBoundingClientRect();
            const lx = ringPos.x - cRect.left;
            const ly = ringPos.y - cRect.top;
            closingRef.current.style.setProperty('--xray-x', `${lx.toFixed(1)}px`);
            closingRef.current.style.setProperty('--xray-y', `${ly.toFixed(1)}px`);
            closingRef.current.style.setProperty('--xray-r', `${Math.max(0, invertState.r - 1.2).toFixed(1)}px`);
          } else if (invertState.r !== 0) {
            invertState.r = 0;
            closingRef.current.style.setProperty('--xray-r', '0px');
          }
        }
      }

      // 推进点击时钟树曼哈顿级联步进
      for (let i = cascades.length - 1; i >= 0; i--) {
        const cs = cascades[i];
        cs.step += cs.speed;
        if (cs.step > cs.maxStep + 1.5) cascades.splice(i, 1);
      }

      const halfW = width * 0.5;
      const halfH = height * 0.5;
      const maxEdge = Math.hypot(halfW, halfH);

      const dark = document.documentElement.classList.contains('dark');

      // 当前鼠标命中的硅晶圆 Die 坐标
      const hoverC = pointer.active ? Math.floor((pointer.x - originX) / STEP_X) : -99;
      const hoverR = pointer.active ? Math.floor((pointer.y - originY) / STEP_Y) : -99;

      // 鼠标跨过不同裸片时，仅沿晶圆外侧划片通道（Scribe Lanes）发射丝滑光学信号流，绝不穿刺裸片本体
      if (pointer.active && hoverC >= 0 && hoverC < cols && hoverR >= 0 && hoverR < rows) {
        const key = `${hoverC}:${hoverR}`;
        if (key !== lastHoverKey) {
          lastHoverKey = key;
          const laneLeft = originX + hoverC * STEP_X - GAP * 0.5;
          const laneRight = laneLeft + STEP_X;
          const laneTop = originY + hoverR * STEP_Y - GAP * 0.5;
          const laneBottom = laneTop + STEP_Y;
          const picks = [
            { x: laneRight, y: laneTop, dx: 1, dy: 0 },
            { x: laneLeft, y: laneBottom, dx: -1, dy: 0 },
            { x: laneRight, y: laneBottom, dx: 0, dy: 1 },
            { x: laneLeft, y: laneTop, dx: 0, dy: -1 },
          ];
          const chosen = picks[Math.floor(Math.random() * picks.length)];
          const second = picks[(picks.indexOf(chosen) + 2) % 4];
          [chosen, second].forEach((lane, idx) => {
            signalPulses.push({
              x: lane.x,
              y: lane.y,
              dx: lane.dx,
              dy: lane.dy,
              dist: 0,
              maxDist: 160 + Math.random() * 140,
              speed: 3.2 + Math.random() * 1.6,
              gold: idx === 0,
            });
          });
          if (signalPulses.length > 10) signalPulses.splice(0, signalPulses.length - 10);
        }
      } else {
        lastHoverKey = '';
      }

      // 鼠标光刻柔和光学光晕（香槟金丝绒散射）
      if (pointer.active) {
        const spot = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 260);
        if (dark) {
          spot.addColorStop(0, 'rgba(217, 169, 92, 0.14)');
          spot.addColorStop(0.45, 'rgba(217, 169, 92, 0.045)');
          spot.addColorStop(1, 'rgba(217, 169, 92, 0)');
        } else {
          spot.addColorStop(0, 'rgba(196, 148, 66, 0.13)');
          spot.addColorStop(0.45, 'rgba(196, 148, 66, 0.04)');
          spot.addColorStop(1, 'rgba(196, 148, 66, 0)');
        }
        ctx.fillStyle = spot;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 260, 0, Math.PI * 2);
        ctx.fill();
      }

      if (pointer.active && hoverC >= 0 && hoverC < cols && hoverR >= 0 && hoverR < rows) {
        const laneX = originX + hoverC * STEP_X - GAP * 0.5;
        const laneY = originY + hoverR * STEP_Y - GAP * 0.5;
        const focusX = originX + hoverC * STEP_X + DIE_W * 0.5;
        const focusY = originY + hoverR * STEP_Y + DIE_H * 0.5;
        const span = 280;

        const hGrad = ctx.createLinearGradient(focusX - span, laneY, focusX + span, laneY);
        hGrad.addColorStop(0, 'rgba(184, 134, 48, 0)');
        hGrad.addColorStop(0.5, dark ? 'rgba(217, 169, 92, 0.34)' : 'rgba(184, 134, 48, 0.28)');
        hGrad.addColorStop(1, 'rgba(184, 134, 48, 0)');
        ctx.strokeStyle = hGrad;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(focusX - span, laneY);
        ctx.lineTo(focusX + span, laneY);
        ctx.moveTo(focusX - span, laneY + STEP_Y);
        ctx.lineTo(focusX + span, laneY + STEP_Y);
        ctx.stroke();

        const vGrad = ctx.createLinearGradient(laneX, focusY - span, laneX, focusY + span);
        vGrad.addColorStop(0, 'rgba(184, 134, 48, 0)');
        vGrad.addColorStop(0.5, dark ? 'rgba(217, 169, 92, 0.34)' : 'rgba(184, 134, 48, 0.28)');
        vGrad.addColorStop(1, 'rgba(184, 134, 48, 0)');
        ctx.strokeStyle = vGrad;
        ctx.beginPath();
        ctx.moveTo(laneX, focusY - span);
        ctx.lineTo(laneX, focusY + span);
        ctx.moveTo(laneX + STEP_X, focusY - span);
        ctx.lineTo(laneX + STEP_X, focusY + span);
        ctx.stroke();
      }

      // 绘制沿划片道滑行的微光粒子流（柔光光晕头 + 渐变金丝拖尾，零生硬黑点）
      for (let p = signalPulses.length - 1; p >= 0; p--) {
        const sp = signalPulses[p];
        sp.dist += sp.speed;
        const ratio = sp.dist / sp.maxDist;
        if (ratio >= 1) {
          signalPulses.splice(p, 1);
          continue;
        }
        const alpha = Math.sin(ratio * Math.PI) * (dark ? 0.65 : 0.56);
        const tail = Math.min(sp.dist, 72);
        const hx = sp.x + sp.dx * sp.dist;
        const hy = sp.y + sp.dy * sp.dist;
        const tx = sp.x + sp.dx * (sp.dist - tail);
        const ty = sp.y + sp.dy * (sp.dist - tail);
        const rgb = sp.gold
          ? (dark ? '236, 192, 108' : '188, 138, 56')
          : (dark ? '148, 163, 184' : '140, 126, 102');
        const g = ctx.createLinearGradient(tx, ty, hx, hy);
        g.addColorStop(0, `rgba(${rgb}, 0)`);
        g.addColorStop(0.75, `rgba(${rgb}, ${(alpha * 0.55).toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgb}, ${alpha.toFixed(3)})`);
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        const halo = ctx.createRadialGradient(hx, hy, 0, hx, hy, 6.5);
        halo.addColorStop(0, `rgba(${rgb}, ${Math.min(0.9, alpha * 1.2).toFixed(3)})`);
        halo.addColorStop(0.45, `rgba(${rgb}, ${(alpha * 0.32).toFixed(3)})`);
        halo.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(hx, hy, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.font = '500 8.5px "JetBrains Mono", ui-monospace, Menlo, monospace';

      for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        const cx = cell.x + DIE_W * 0.5;
        const cy = cell.y + DIE_H * 0.5;

        // 边缘柔和渐隐（让整张晶圆浮于温润留白画布之中）
        const edgeRatio = Math.hypot((cx - halfW) * 0.85, cy - halfH) / Math.max(1, maxEdge);
        const edgeMask = Math.max(0, Math.min(1, 1.15 - edgeRatio * 0.96));
        if (edgeMask <= 0.02) continue;

        // 标题正中充分留白，保证文字与按钮区域永远干净通透
        const centerDist = Math.hypot((cx - halfW) / Math.max(300, width * 0.31), (cy - halfH * 0.96) / Math.max(210, height * 0.34));
        const safeZone = Math.min(1, Math.max(0.06, (centerDist - 0.58) * 1.15));

        // 鼠标 EUV 光刻曝光激励（主 Die 满幅显影 + 两圈丝滑梯度伴随 + 顺滑拖尾余晖）
        let hoverTarget = 0;
        if (pointer.active) {
          const dc = Math.abs(cell.c - hoverC);
          const dr = Math.abs(cell.r - hoverR);
          const dist = dc + dr;
          if (dc === 0 && dr === 0) hoverTarget = 1;
          else if (dist === 1) hoverTarget = 0.62;
          else if (dc === 1 && dr === 1) hoverTarget = 0.36;
          else if (dist === 2) hoverTarget = 0.2;
        }
        if (hoverTarget > cell.energy) {
          cell.energy += (hoverTarget - cell.energy) * 0.28;
        } else {
          cell.energy *= 0.94;
          if (cell.energy < 0.006) cell.energy = 0;
        }

        // 点击时钟树曼哈顿级联（|dc| + |dr| 精确正交菱形波步进）
        let clockTarget = 0;
        for (let k = 0; k < cascades.length; k++) {
          const cs = cascades[k];
          const manhattan = Math.abs(cell.c - cs.c0) + Math.abs(cell.r - cs.r0);
          const diff = Math.abs(manhattan - cs.step);
          if (diff < 1.2) {
            const fade = Math.max(0, 1 - cs.step / cs.maxStep);
            const pulse = (1 - diff / 1.2) * fade;
            clockTarget = Math.max(clockTarget, pulse);
          }
        }
        if (clockTarget > cell.clockFlash) {
          cell.clockFlash += (clockTarget - cell.clockFlash) * 0.4;
        } else {
          cell.clockFlash *= 0.91;
          if (cell.clockFlash < 0.006) cell.clockFlash = 0;
        }

        const active = Math.min(1, Math.max(cell.energy, cell.clockFlash));
        const isClock = cell.clockFlash > cell.energy * 0.85;
        const breath = (Math.sin(cell.c * 0.42 + cell.r * 0.31 - time * 0.9) + 1) * 0.5;
        const baseAlpha = ((dark ? 0.04 : 0.026) + breath * 0.018) * edgeMask * safeZone;

        // 极简建筑感划片十字准星（+），鼠标经过时点亮香槟金微光
        const crossAlpha = baseAlpha * 1.8 + active * (dark ? 0.55 : 0.48) * edgeMask;
        if (crossAlpha > 0.02) {
          const cx0 = cell.x - GAP * 0.5;
          const cy0 = cell.y - GAP * 0.5;
          const arm = active > 0.2 ? 3.6 : 2.4;
          ctx.strokeStyle = active > 0.18
            ? `rgba(${dark ? '234, 185, 96' : '176, 128, 52'}, ${Math.min(0.78, crossAlpha).toFixed(3)})`
            : `rgba(${dark ? '226, 232, 240' : '20, 20, 19'}, ${Math.min(0.24, crossAlpha).toFixed(3)})`;
          ctx.lineWidth = active > 0.2 ? 1.0 : 0.7;
          ctx.beginPath();
          ctx.moveTo(cx0 - arm, cy0);
          ctx.lineTo(cx0 + arm, cy0);
          ctx.moveTo(cx0, cy0 - arm);
          ctx.lineTo(cx0, cy0 + arm);
          ctx.stroke();
        }

        // 裸片外框（极淡建筑底线 → 鼠标悬停/点击时精准亮金/曜石浮现）
        const borderAlpha = baseAlpha + active * (dark ? 0.44 : 0.36) * edgeMask * (0.5 + safeZone * 0.5);
        ctx.strokeStyle = (isClock || active > 0.45)
          ? `rgba(${dark ? '217, 169, 92' : '176, 128, 52'}, ${borderAlpha.toFixed(3)})`
          : `rgba(${dark ? '226, 232, 240' : '20, 20, 19'}, ${borderAlpha.toFixed(3)})`;
        ctx.lineWidth = active > 0.25 ? 1.05 : 0.55;
        ctx.strokeRect(cell.x + 0.5, cell.y + 0.5, DIE_W - 1, DIE_H - 1);

        // 显影态：鼠标移动与点击波纹显现高定微蚀刻、香槟金对准角标与晶圆坐标
        if (active > 0.05) {
          const vis = active * edgeMask * (0.52 + safeZone * 0.48);

          const sheenOffset = pointer.active
            ? Math.max(-1, Math.min(1, (pointer.x - cx) / 140)) * 0.28
            : 0;
          const sheen = ctx.createLinearGradient(cell.x, cell.y, cell.x + DIE_W, cell.y + DIE_H);
          const stopMid = Math.max(0.15, Math.min(0.85, 0.5 + sheenOffset));
          if (dark) {
            sheen.addColorStop(0, `rgba(251, 191, 36, ${(vis * 0.18).toFixed(3)})`);
            sheen.addColorStop(stopMid, `rgba(212, 174, 106, ${(vis * 0.11).toFixed(3)})`);
            sheen.addColorStop(1, `rgba(255, 255, 255, ${(vis * 0.06).toFixed(3)})`);
          } else {
            sheen.addColorStop(0, `rgba(255, 252, 244, ${(vis * 0.82).toFixed(3)})`);
            sheen.addColorStop(stopMid, `rgba(212, 174, 106, ${(vis * 0.22).toFixed(3)})`);
            sheen.addColorStop(1, `rgba(255, 255, 255, ${(vis * 0.42).toFixed(3)})`);
          }
          ctx.fillStyle = sheen;
          ctx.fillRect(cell.x + 1, cell.y + 1, DIE_W - 2, DIE_H - 2);

          // 内部架构微蚀刻与 FinFET 栅格纹理
          drawDieEtching(cell, Math.min(1, vis * 1.15), isClock || active > 0.55, dark);

          // 顶部 1px 玻璃镜面高光棱边
          ctx.strokeStyle = `rgba(255, 255, 255, ${(vis * (dark ? 0.35 : 0.85)).toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(cell.x + 2, cell.y + 1.5);
          ctx.lineTo(cell.x + DIE_W - 2, cell.y + 1.5);
          ctx.stroke();

          // 四角 4.5px 香槟金光刻对准角标
          const tLen = 4.5;
          ctx.strokeStyle = `rgba(176, 132, 62, ${(vis * 0.84).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(cell.x, cell.y + tLen);
          ctx.lineTo(cell.x, cell.y);
          ctx.lineTo(cell.x + tLen, cell.y);
          ctx.moveTo(cell.x + DIE_W - tLen, cell.y);
          ctx.lineTo(cell.x + DIE_W, cell.y);
          ctx.lineTo(cell.x + DIE_W, cell.y + tLen);
          ctx.moveTo(cell.x, cell.y + DIE_H - tLen);
          ctx.lineTo(cell.x, cell.y + DIE_H);
          ctx.lineTo(cell.x + tLen, cell.y + DIE_H);
          ctx.moveTo(cell.x + DIE_W - tLen, cell.y + DIE_H);
          ctx.lineTo(cell.x + DIE_W, cell.y + DIE_H);
          ctx.lineTo(cell.x + DIE_W, cell.y + DIE_H - tLen);
          ctx.stroke();

          // 主显影裸片印出极细晶圆坐标丝印
          if (vis > 0.36) {
            ctx.fillStyle = `rgba(116, 92, 54, ${((vis - 0.3) * 0.95).toFixed(3)})`;
            ctx.fillText(cell.code, cell.x + DIE_W - 31, cell.y + DIE_H - 6);
          }
        }
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      window.removeEventListener('resize', rebuildWafer);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointerleave', onPointerLeave);
      document.documentElement.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('mouseout', onWindowMouseOut);
      window.removeEventListener('blur', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('scroll', onScrollCursor);
      cancelAnimationFrame(rafId);
    };
  }, []);

  const handleStart = () => {
    if (!isAuthenticated && !tipShownRef.current) {
      setShowTip(true);
      tipShownRef.current = true;
      setTimeout(() => setShowTip(false), 2500);
    }
    onEnterApp?.();
  };
  startHandlerRef.current = handleStart;

  const burnOptions = useMemo(() => ({
    launchOnly: true,
    theme: 'obsidian',
    height: 340,
    holdDuration: 1.5,
    burnDuration: 2.25,
    eyebrow: '',
    title: t.closingTitle,
    subtitle: t.closingDesc,
    buttonLabel: lang === 'en' ? 'Hold to Launch' : '长按进入工作区',
    hintLabel: lang === 'en' ? 'Hold 1.5s to ignite transition' : '长按 1.5 秒点燃火焰转场进入工作区',
    docsLabel: t.docs,
    ignitingLabel: lang === 'en' ? 'Launching Workspace…' : '正在进入工作区…',
    onPhaseChange: (phase) => {
      closingRef.current?.classList.toggle('is-burning-active', phase !== 'idle');
    },
    onDocs: () => docsHandlerRef.current?.(),
    onComplete: () => {
      startHandlerRef.current?.();
      if (!isAuthenticated) {
        setTimeout(() => {
          closingRef.current?.classList.remove('is-burning-active');
          setBurnResetKey(k => k + 1);
        }, 280);
      }
    },
  }), [lang, t.closingTitle, t.closingDesc, t.docs, isAuthenticated]);

  const copyCloneCommand = async () => {
    try {
      await navigator.clipboard?.writeText(activeClone.cmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <div className={`lp-root ${customCursor ? 'has-custom-cursor' : ''}`}>
      {/* 高定极光流体氛围背景 */}
      <div className="lp-aurora-layer" aria-hidden="true">
        <div className="lp-aurora-orb lp-aurora-orb-1" />
        <div className="lp-aurora-orb lp-aurora-orb-2" />
        <div className="lp-aurora-orb lp-aurora-orb-3" />
      </div>

      {/* 专属光刻精密磁吸光标 */}
      {customCursor && (
        <>
          <div ref={cursorRingRef} className="lp-cursor-ring" aria-hidden="true" />
          <div ref={cursorCoreRef} className="lp-cursor-core" aria-hidden="true" />
        </>
      )}

      {/* 极简大厂吸顶毛玻璃导航栏 */}
      <header className={`lp-nav ${scrolled ? 'is-scrolled' : ''}`}>
        <div className="lp-scroll-track" aria-hidden="true">
          <div className="lp-scroll-progress" style={{ width: `${(scrollProgress * 100).toFixed(2)}%` }} />
        </div>
        <div className="lp-nav-progress-pill hidden md:inline-flex" aria-hidden="true">
          <span>
            {scrollProgress < 0.28
              ? (lang === 'zh' ? '概览 · Overview' : '01 · Overview')
              : scrollProgress < 0.72
                ? (lang === 'zh' ? '核心架构 · Architecture' : '02 · Architecture')
                : (lang === 'zh' ? '设计闭环 · Workflow' : '03 · Workflow')}
          </span>
          <span className="lp-nav-progress-pct lp-mono">{Math.round(scrollProgress * 100)}%</span>
        </div>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex items-center bg-transparent border-0 p-0"
          aria-label="NexusRTL Home"
        >
          <img
            src="/LOGO4.png"
            alt="NexusRTL Logo"
            className="h-8 w-auto select-none"
            draggable={false}
            onDragStart={e => e.preventDefault()}
            onMouseDown={e => e.preventDefault()}
          />
        </button>

        {/* 右侧极简操作导航（悬停下划线离开即自动收回，不残留） */}
        <div className="hidden md:flex items-center gap-7">
          <a
            href="#changelog"
            onClick={(e) => { e.preventDefault(); e.currentTarget.blur(); setChangelogOpen(true); }}
            className="lp-nav-link"
          >
            {t.changelog}
          </a>
          <a
            href="#config"
            onClick={(e) => { e.preventDefault(); e.currentTarget.blur(); onConfigAPI?.(); }}
            className="lp-nav-link"
          >
            {t.configAPI}
          </a>
          <a
            href="#contact"
            onClick={(e) => { e.preventDefault(); e.currentTarget.blur(); onContact?.(); }}
            className="lp-nav-link"
          >
            {t.contact}
          </a>
          <button
            type="button"
            onClick={(e) => { e.currentTarget.blur(); toggleLang(); }}
            className="lp-nav-link inline-flex items-center gap-1.5"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{t.langLabel}</span>
          </button>
          <ThemeToggle theme={isDark ? 'dark' : 'light'} onThemeChange={next => onThemeChange?.(next)} />
        </div>

        {/* 移动端菜单按钮 */}
        <button
          type="button"
          className="md:hidden p-2 text-[#575651] hover:text-[#141413] transition-colors"
          onClick={() => setMobileMenuOpen(v => !v)}
          aria-label="Toggle menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* 移动端下拉菜单 */}
      {mobileMenuOpen && (
        <div className="fixed top-[70px] right-5 z-50 md:hidden bg-white/95 backdrop-blur-xl border border-black/10 rounded-2xl shadow-xl py-4 px-6 flex flex-col gap-3.5 min-w-[164px]">
          <a href="#changelog" onClick={(e) => { e.preventDefault(); setMobileMenuOpen(false); setChangelogOpen(true); }} className="text-sm text-[#575651] hover:text-[#141413]">{t.changelog}</a>
          <a href="#config" onClick={(e) => { e.preventDefault(); setMobileMenuOpen(false); onConfigAPI?.(); }} className="text-sm text-[#575651] hover:text-[#141413]">{t.configAPI}</a>
          <a href="#contact" onClick={(e) => { e.preventDefault(); setMobileMenuOpen(false); onContact?.(); }} className="text-sm text-[#575651] hover:text-[#141413]">{t.contact}</a>
          <button type="button" onClick={() => { toggleLang(); setMobileMenuOpen(false); }} className="flex items-center gap-1.5 text-sm text-[#575651] hover:text-[#141413]">
            <Globe className="w-4 h-4" />
            <span>{t.langLabel}</span>
          </button>
        </div>
      )}

      {/* ── Section 0: 首屏 Hero（芯片版图仅停留在首屏，向下滑动自然淡出滚走） ── */}
      <section ref={heroRef} className="lp-hero">
        <div className="lp-hero-canvas-wrap" aria-hidden="true">
          <canvas ref={fieldCanvasRef} className="w-full h-full pointer-events-none" />
        </div>
        <div
          className="flex flex-col items-center w-full"
          style={{
            transform: `translate3d(0, ${(-heroParallax * 38).toFixed(1)}px, 0)`,
            opacity: Math.max(0.12, 1 - heroParallax * 0.92),
          }}
        >
        <button
          type="button"
          className="lp-release-pill"
          onClick={() => setChangelogOpen(true)}
          aria-label={`${t.releasePillVersion} ${t.releasePillText}`}
        >
          <span className="lp-release-dot" aria-hidden="true" />
          <span className="lp-release-ver lp-mono">{t.releasePillVersion}</span>
          <span className="lp-release-sep" aria-hidden="true" />
          <span className="lp-release-text">{t.releasePillText}</span>
          <ArrowRight className="w-3.5 h-3.5 lp-release-arrow" aria-hidden="true" />
        </button>

        <h1
          className="lp-hero-title"
          aria-label="NexusRTL Studio"
          onMouseLeave={() => setHoverCharIdx(null)}
        >
          <span className="lp-hero-title-inner" aria-hidden="true">
            <span className="lp-hero-brand">
              {'NexusRTL'.split('').map((ch, idx) => {
                const dist = hoverCharIdx === null ? 99 : Math.abs(hoverCharIdx - idx);
                const lift = dist === 0 ? -7 : dist === 1 ? -3.5 : dist === 2 ? -1.2 : 0;
                const scale = dist === 0 ? 1.07 : dist === 1 ? 1.025 : 1;
                return (
                  <span
                    key={`b-${idx}`}
                    className={`lp-title-char ${dist === 0 ? 'is-peak' : dist === 1 ? 'is-near' : ''}`}
                    style={{ transform: `translateY(${lift}px) scale(${scale})` }}
                    onMouseEnter={() => setHoverCharIdx(idx)}
                  >
                    {ch}
                  </span>
                );
              })}
            </span>
            <span className="lp-hero-copilot lp-hero-studio">
              {'Studio'.split('').map((ch, idx) => {
                const globalIdx = idx + 9;
                const dist = hoverCharIdx === null ? 99 : Math.abs(hoverCharIdx - globalIdx);
                const lift = dist === 0 ? -7 : dist === 1 ? -3.5 : dist === 2 ? -1.2 : 0;
                const scale = dist === 0 ? 1.07 : dist === 1 ? 1.025 : 1;
                return (
                  <span
                    key={`c-${idx}`}
                    className={`lp-title-char ${dist === 0 ? 'is-peak' : dist === 1 ? 'is-near' : ''}`}
                    style={{ transform: `translateY(${lift}px) scale(${scale})` }}
                    onMouseEnter={() => setHoverCharIdx(globalIdx)}
                  >
                    {ch}
                  </span>
                );
              })}
            </span>
          </span>
        </h1>

        <p className="lp-hero-subtitle lp-serif">{t.subtitle}</p>

        {/* GitHub Clone 快捷命令栏（LeiBox 液态玻璃分段标签 + 一键复制） */}
        <div className="lp-command-wrap">
          <GlassTabs
            aria-label="GitHub clone protocol"
            size="md"
            value={activeClone.id}
            onValueChange={nextId => {
              const nextIdx = CLONE_TABS.findIndex(item => item.id === nextId);
              if (nextIdx >= 0) { setCloneIdx(nextIdx); setCopiedCmd(false); }
            }}
            options={CLONE_TABS.map(item => ({ value: item.id, label: item.label }))}
            className="shadow-sm backdrop-blur-md border border-black/[0.08] dark:border-white/[0.12]"
          />

          <div className="lp-command-bar">
            <span className="lp-command-prefix lp-mono">&gt;_</span>
            <code className="lp-command-text lp-mono">{activeClone.cmd}</code>
            <button
              type="button"
              className={`lp-copy-pill ${copiedCmd ? 'is-copied' : ''}`}
              onClick={copyCloneCommand}
              aria-label={copiedCmd ? t.copied : t.copy}
              title={copiedCmd ? t.copied : t.copy}
            >
              {copiedCmd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCmd ? t.copied : t.copy}</span>
            </button>
          </div>
        </div>

        {/* 核心高定动效按钮组：透明边框→液态黑涌动+滑出箭头 & 流光金属描边主按钮 */}
        <div className="lp-cta-row">
          <a
            href="https://github.com/zowie10/NexusRTL"
            target="_blank"
            rel="noopener noreferrer"
            className="lp-btn-kinetic"
            onMouseMove={handleMagneticMove}
            onMouseLeave={handleMagneticLeave}
          >
            <span className="lp-btn-kinetic-inner">
              <GitBranch className="w-4 h-4" />
              <span>GitHub</span>
              <span className="lp-btn-kinetic-arrow" aria-hidden="true">
                <ArrowUpRight className="w-4 h-4" />
              </span>
            </span>
          </a>

          <a
            href="#docs"
            onClick={(e) => { e.preventDefault(); onDocs?.(); }}
            className="lp-btn-kinetic"
            onMouseMove={handleMagneticMove}
            onMouseLeave={handleMagneticLeave}
          >
            <span className="lp-btn-kinetic-inner">
              <BookOpen className="w-4 h-4" />
              <span>{t.docs}</span>
              <span className="lp-btn-kinetic-arrow" aria-hidden="true">
                <ArrowRight className="w-4 h-4" />
              </span>
            </span>
          </a>

          <button
            type="button"
            onClick={handleStart}
            className="lp-btn-prime"
            onMouseMove={handleMagneticMove}
            onMouseLeave={handleMagneticLeave}
          >
            <span className="lp-btn-prime-face">
              <Rocket className="w-4 h-4" />
              <span>{t.start}</span>
              <span className="lp-arrow-slot" aria-hidden="true">
                <ArrowRight className="w-4 h-4" />
                <ArrowRight className="w-4 h-4" />
              </span>
            </span>
          </button>
        </div>
        </div>

        {/* 向下滚动引导 */}
        <a href="#features" className="lp-scroll-cue">
          <span>{t.scrollHint}</span>
          <ChevronDown className="w-4 h-4 lp-scroll-chevron" />
        </a>
      </section>

      {/* 精密芯片规格无尽跑马灯过渡带 */}
      <div className="lp-marquee-wrap" aria-hidden="true">
        <div className="lp-marquee-track">
          {[...SPEC_TICKER, ...SPEC_TICKER].map((item, idx) => (
            <span key={`${item}-${idx}`} className="lp-marquee-item lp-mono">
              <span className="lp-marquee-diamond" />
              <span>{item}</span>
            </span>
          ))}
        </div>
      </div>

      {/* ── Section 1: Why Choose NexusRTL — Sticky Card Stack ── */}
      <section id="features" className="lp-section lp-bento-section">
        <div className="lp-ed-header lp-reveal">
          <div className="lp-ed-header-main">
            <span className="lp-ed-header-index" aria-hidden="true">01</span>
            <div className="lp-ed-header-text">
              <span className="lp-eyebrow">{t.whyEyebrow}</span>
              <h2 className="lp-section-title">{t.whyTitle}</h2>
              <p className="lp-section-desc">{t.whyDesc}</p>
            </div>
          </div>
          <div className="lp-bento-metrics lp-mono" aria-label="Core architecture highlights">
            <div className="lp-bento-metric">
              <span className="lp-bento-metric-val">4D</span>
              <span className="lp-bento-metric-label">{lang === 'zh' ? '结构化硬件 IR' : 'Structured IR'}</span>
            </div>
            <div className="lp-bento-metric">
              <span className="lp-bento-metric-val">0</span>
              <span className="lp-bento-metric-label">{lang === 'zh' ? '锁存器零容忍' : 'Latch Tolerance'}</span>
            </div>
            <div className="lp-bento-metric">
              <span className="lp-bento-metric-val">100%</span>
              <span className="lp-bento-metric-label">{lang === 'zh' ? '写码前静态门控' : 'Pre-RTL Gate'}</span>
            </div>
          </div>
        </div>

        <div className="lp-card-stack">
          {/* Card 01: Structured 4D Hardware IR — Porcelain Sapphire */}
          <div className="lp-stack-slot" style={{ '--stack-idx': 0 }}>
            <article
              ref={el => { stackCardRefs.current[0] = el; }}
              className="lp-bento-card lp-stack-card lp-stack-card-1 lp-showcase-card"
              onMouseMove={handleShowcaseMove}
              onMouseLeave={handleShowcaseLeave}
            >
              <div className="lp-bento-hero-copy">
                <span className="lp-stack-watermark" aria-hidden="true">01</span>
                <div className="lp-bento-index-row lp-mono">
                  <span className="lp-bento-index">01</span>
                  <span className="lp-showcase-tag">
                    <Layers className="w-3.5 h-3.5 text-[#007aff]" />
                    {t.card1Tag}
                  </span>
                </div>
                <h3 className="lp-showcase-title lp-bento-title">{t.card1Title}</h3>
                <p className="lp-showcase-text">{t.card1Text}</p>
                <div className="lp-stack-specs lp-mono">
                  {t.card1Chips.map((chip) => (
                    <span key={chip} className="lp-stack-spec-pill">{chip}</span>
                  ))}
                </div>
              </div>

              <div className="lp-showcase-visual lp-stage-ir lp-bento-stage">
              <div className="lp-stage-glow lp-stage-glow-blue" aria-hidden="true" />
              {/* 芯片光刻底图与晶圆坐标标尺 SVG */}
              <svg className="lp-stage-schematic" viewBox="0 0 600 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                  <pattern id="lp-die-grid-1" width="32" height="32" patternUnits="userSpaceOnUse">
                    <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(148,163,184,0.09)" strokeWidth="0.7" />
                  </pattern>
                </defs>
                <rect width="600" height="420" fill="url(#lp-die-grid-1)" />
                <g fill="none" stroke="rgba(56,189,248,0.22)" strokeWidth="1.1">
                  <path d="M 18 68 H 84 L 116 100 H 152" />
                  <path d="M 18 78 H 76 L 108 110 H 152" stroke="rgba(56,189,248,0.12)" />
                  <path d="M 456 320 H 504 L 536 288 H 584" />
                  <path d="M 456 332 H 512 L 544 300 H 584" stroke="rgba(217,119,6,0.20)" />
                  <path d="M 36 356 H 124 L 154 326" stroke="rgba(16,185,129,0.22)" />
                  <path d="M 468 58 H 542 L 570 86" stroke="rgba(148,163,184,0.18)" />
                </g>
                <g fill="#0c111b" stroke="rgba(56,189,248,0.45)" strokeWidth="1.2">
                  <circle cx="84" cy="68" r="3" />
                  <circle cx="504" cy="320" r="3" />
                  <circle cx="124" cy="356" r="3" stroke="rgba(16,185,129,0.5)" />
                </g>
                <text x="28" y="30" fill="rgba(148,163,184,0.45)" fontSize="9" fontFamily="JetBrains Mono, monospace">DIE_REV // IR_SPEC_V4</text>
                <text x="444" y="392" fill="rgba(148,163,184,0.42)" fontSize="9" fontFamily="JetBrains Mono, monospace">SYNTH · 4D_SCHEMA</text>
              </svg>

              <div className="lp-mac-window lp-mac-dark">
                <div className="lp-mac-bar">
                  <span className="lp-mac-dot" style={{ background: '#ff5f56' }} />
                  <span className="lp-mac-dot" style={{ background: '#ffbd2e' }} />
                  <span className="lp-mac-dot" style={{ background: '#27c93f' }} />
                  <span className="lp-mac-title lp-mono">uart_tx · 4D Hardware IR</span>
                  <div className="ml-auto flex items-center gap-1.5">
                    <span className="lp-mini-pill lp-mono">PNG</span>
                    <span className="lp-mini-pill lp-mono">.ir.json</span>
                  </div>
                </div>
                <div className="lp-mac-body">
                  <div className="lp-ir-tabs lp-mono" role="tablist" aria-label="Hardware IR dimensions">
                    {[
                      ['interface', lang === 'zh' ? '接口 Interface' : 'Interface'],
                      ['fsm', lang === 'zh' ? '状态机 FSM' : 'Timing FSM'],
                      ['dataflow', lang === 'zh' ? '数据流 DataFlow' : 'DataFlow'],
                    ].map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={irDimTab === id}
                        onClick={() => setIrDimTab(id)}
                        className={`lp-ir-tab ${irDimTab === id ? 'is-active' : ''}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {irDimTab === 'interface' && (
                    <div className="lp-dark-table lp-mono">
                      <div className="lp-dark-thead grid grid-cols-[1.15fr_0.7fr_0.85fr_1fr]">
                        <span>Signal</span><span>Width</span><span>Dir</span><span>Domain</span>
                      </div>
                      {[
                        ['clk', '1', 'input', 'sys_clk'],
                        ['rst_n', '1', 'input', 'async_low'],
                        ['tx_valid', '1', 'input', 'sys_clk'],
                        ['tx_data', '[7:0]', 'input', 'unsigned'],
                      ].map(([sig, w, dir, dom], rowIdx) => (
                        <div key={sig} className={`lp-dark-row grid grid-cols-[1.15fr_0.7fr_0.85fr_1fr] ${scanRow === rowIdx ? 'is-scanning' : ''}`}>
                          <span className="font-semibold text-sky-400">{sig}</span>
                          <span className="text-slate-200">{w}</span>
                          <span className="text-emerald-400">{dir}</span>
                          <span className="text-slate-400">{dom}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {irDimTab === 'fsm' && (
                    <div className="lp-dark-table lp-mono">
                      <div className="lp-dark-thead grid grid-cols-[0.9fr_1.1fr_1.3fr]">
                        <span>State</span><span>Next</span><span>Condition</span>
                      </div>
                      {[
                        ['IDLE', 'START', 'tx_valid == 1'],
                        ['START', 'SHIFT', 'baud_tick'],
                        ['SHIFT', 'STOP', 'bit_cnt == 7'],
                        ['STOP', 'IDLE', 'baud_tick'],
                      ].map(([st, nx, cond], rowIdx) => (
                        <div key={st} className={`lp-dark-row grid grid-cols-[0.9fr_1.1fr_1.3fr] ${scanRow === rowIdx ? 'is-scanning' : ''}`}>
                          <span className="font-semibold text-amber-300">{st}</span>
                          <span className="text-sky-400">→ {nx}</span>
                          <span className="text-slate-300">{cond}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {irDimTab === 'dataflow' && (
                    <div className="lp-dark-table lp-mono">
                      <div className="lp-dark-thead grid grid-cols-[0.95fr_1.65fr]">
                        <span>Target</span><span>RTL Expression</span>
                      </div>
                      {[
                        ['shift_reg', "{1'b1, tx_data, 1'b0}"],
                        ['tx_out', 'state == IDLE ? 1 : shift_reg[0]'],
                        ['tx_busy', 'state != IDLE'],
                        ['baud_cnt', '(baud_cnt == DIV-1) ? 0 : +1'],
                      ].map(([sig, expr], rowIdx) => (
                        <div key={sig} className={`lp-dark-row grid grid-cols-[0.95fr_1.65fr] ${scanRow === rowIdx ? 'is-scanning' : ''}`}>
                          <span className="font-semibold text-emerald-400">{sig}</span>
                          <span className="text-slate-300 truncate">{expr}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="lp-window-foot lp-mono">
                    <span className="flex items-center gap-1.5 text-sky-400">
                      <span className="lp-live-dot is-blue" />
                      4D IR · Synced
                    </span>
                    <span className="text-slate-400">clk: posedge · 0 latches</span>
                  </div>
                </div>
              </div>
              </div>
            </article>
          </div>

          {/* Card 02: Static Check & Self-Healing — Warm Champagne Atelier (Reversed Composition) */}
          <div className="lp-stack-slot" style={{ '--stack-idx': 1 }}>
            <article
              ref={el => { stackCardRefs.current[1] = el; }}
              className="lp-bento-card lp-stack-card lp-stack-card-2 is-flipped lp-showcase-card"
              onMouseMove={handleShowcaseMove}
              onMouseLeave={handleShowcaseLeave}
            >
              <div className="lp-bento-hero-copy">
                <span className="lp-stack-watermark" aria-hidden="true">02</span>
                <div className="lp-bento-index-row lp-mono">
                  <span className="lp-bento-index">02</span>
                  <span className="lp-showcase-tag">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                    {t.card2Tag}
                  </span>
                </div>
                <h3 className="lp-showcase-title lp-bento-title">{t.card2Title}</h3>
                <p className="lp-showcase-text">{t.card2Text}</p>
                <div className="lp-stack-specs lp-mono">
                  {t.card2Chips.map((chip) => (
                    <span key={chip} className="lp-stack-spec-pill">{chip}</span>
                  ))}
                </div>
              </div>

              <div className="lp-showcase-visual lp-stage-check lp-bento-stage">
              <div className="lp-stage-glow lp-stage-glow-amber" aria-hidden="true" />
              <div className="lp-mac-window lp-mac-dark">
                <div className="lp-mac-bar">
                  <span className="lp-mac-dot" style={{ background: '#ff5f56' }} />
                  <span className="lp-mac-dot" style={{ background: '#ffbd2e' }} />
                  <span className="lp-mac-dot" style={{ background: '#27c93f' }} />
                  <span className="lp-mac-title lp-mono">Static Checker · Pre-RTL Gate</span>
                  <button
                    type="button"
                    onClick={() => setHealFixed(v => !v)}
                    className={`ml-auto lp-heal-toggle lp-mono ${healFixed ? 'is-healed' : ''}`}
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>{healFixed ? (lang === 'zh' ? '已自愈 ✓' : 'Healed ✓') : (lang === 'zh' ? '一键自愈' : 'Auto-Fix')}</span>
                  </button>
                </div>
                <div className="lp-mac-body space-y-2.5">
                  <div className={`lp-check-alert ${healFixed ? 'is-resolved' : ''}`}>
                    <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold">
                      <span className="flex items-center gap-1.5 text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'zh' ? '位宽溢出风险 · Width Mismatch' : 'Warning · Width Mismatch'}</span>
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 lp-mono">IR-CHK-04</span>
                    </div>
                    <p className="text-[11px] text-slate-300/90 mt-1 mb-0 leading-relaxed lp-mono">
                      sum[7:0] cannot hold 9-bit carry from a[7:0] + b[7:0]
                    </p>
                  </div>

                  <div className={`lp-diff-card lp-mono ${healFixed ? 'is-active' : ''}`}>
                    <div className="lp-diff-head">
                      <span className="flex items-center gap-1.5 text-emerald-300 font-semibold">
                        <Sparkles className="w-3 h-3" />
                        <span>{lang === 'zh' ? 'AI 自动修复方案' : 'AI Auto-Heal Patch'}</span>
                      </span>
                      <span className="text-[10px] text-emerald-400 font-bold">
                        {healFixed ? '0 FATAL · PASS' : '1 DEFECT'}
                      </span>
                    </div>
                    <div className="lp-diff-line is-del">
                      <span>-</span>
                      <span>output logic [7:0] sum  // overflow risk</span>
                    </div>
                    <div className="lp-diff-line is-add">
                      <span>+</span>
                      <span>output logic [8:0] sum  // 9-bit carry safe</span>
                    </div>
                  </div>

                  <div className="lp-window-foot lp-mono">
                    <span className="flex items-center gap-2 text-slate-300">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>FSM Reachability · CDC · Latch-Free</span>
                    </span>
                    <span className="text-emerald-400 font-semibold">Verified ✓</span>
                  </div>
                </div>
              </div>
              </div>
            </article>
          </div>

          {/* Card 03: RTL to Simulation Loop — Obsidian Flagship Finale */}
          <div className="lp-stack-slot" style={{ '--stack-idx': 2 }}>
            <article
              ref={el => { stackCardRefs.current[2] = el; }}
              className="lp-bento-card lp-stack-card lp-stack-card-3 lp-showcase-card"
              onMouseMove={handleShowcaseMove}
              onMouseLeave={handleShowcaseLeave}
            >
              <div className="lp-bento-hero-copy">
                <span className="lp-stack-watermark" aria-hidden="true">03</span>
                <div className="lp-bento-index-row lp-mono">
                  <span className="lp-bento-index">03</span>
                  <span className="lp-showcase-tag">
                    <Cpu className="w-3.5 h-3.5 text-emerald-600" />
                    {t.card3Tag}
                  </span>
                </div>
                <h3 className="lp-showcase-title lp-bento-title">{t.card3Title}</h3>
                <p className="lp-showcase-text">{t.card3Text}</p>
                <div className="lp-stack-specs lp-mono">
                  {t.card3Chips.map((chip) => (
                    <span key={chip} className="lp-stack-spec-pill">{chip}</span>
                  ))}
                </div>
              </div>

              <div className="lp-showcase-visual lp-stage-sim lp-bento-stage">
              <div className="lp-stage-glow lp-stage-glow-emerald" aria-hidden="true" />
              <div className="lp-mac-window lp-mac-dark">
                <div className="lp-mac-bar">
                  <span className="lp-mac-dot" style={{ background: '#ff5f56' }} />
                  <span className="lp-mac-dot" style={{ background: '#ffbd2e' }} />
                  <span className="lp-mac-dot" style={{ background: '#27c93f' }} />
                  <div className="ml-2 flex items-center gap-1 lp-mono" role="tablist" aria-label="RTL and Testbench files">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={rtlPreviewTab === 'rtl'}
                      onClick={() => setRtlPreviewTab('rtl')}
                      className={`lp-file-tab ${rtlPreviewTab === 'rtl' ? 'is-active' : ''}`}
                    >
                      <FileCode2 className="w-3 h-3" />
                      <span>uart_tx.sv</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={rtlPreviewTab === 'tb'}
                      onClick={() => setRtlPreviewTab('tb')}
                      className={`lp-file-tab ${rtlPreviewTab === 'tb' ? 'is-active' : ''}`}
                    >
                      <Terminal className="w-3 h-3" />
                      <span>uart_tx_tb.sv</span>
                    </button>
                  </div>
                  <span className="ml-auto lp-pass-pill lp-mono">PASS · 0 ERR</span>
                </div>

                <div className="lp-mac-body space-y-2.5">
                  {rtlPreviewTab === 'rtl' ? (
                    <pre className="lp-code-pane lp-mono">
                      <code>
                        <span className="lp-ln">01</span><span className="text-sky-400">module</span> <span className="text-emerald-400">uart_tx</span> #(CLK_FREQ = <span className="text-amber-300">50_000_000</span>) ({'\n'}
                        <span className="lp-ln">02</span>  <span className="text-sky-400">input  logic</span>       clk, rst_n, tx_valid,{'\n'}
                        <span className="lp-ln">03</span>  <span className="text-sky-400">input  logic</span> [<span className="text-amber-300">7</span>:<span className="text-amber-300">0</span>] tx_data,{'\n'}
                        <span className="lp-ln">04</span>  <span className="text-sky-400">output logic</span>       tx_out, tx_busy{'\n'}
                        <span className="lp-ln">05</span>); <span className="text-slate-500">{'// Synthesizable SV-2017'}</span>
                      </code>
                    </pre>
                  ) : (
                    <pre className="lp-code-pane lp-mono">
                      <code>
                        <span className="lp-ln">01</span><span className="text-sky-400">initial begin</span> <span className="text-slate-500">{'// Self-Checking TB'}</span>{'\n'}
                        <span className="lp-ln">02</span>  tx_data = <span className="text-amber-300">8&apos;hA5</span>; tx_valid = <span className="text-amber-300">1&apos;b1</span>;{'\n'}
                        <span className="lp-ln">03</span>  @(<span className="text-sky-400">posedge</span> clk) <span className="text-sky-400">assert</span>(tx_busy == <span className="text-amber-300">1&apos;b1</span>);{'\n'}
                        <span className="lp-ln">04</span>  <span className="text-emerald-400">$display</span>(<span className="text-amber-200">&quot;[PASS] UART Frame Verified&quot;</span>);{'\n'}
                        <span className="lp-ln">05</span><span className="text-sky-400">end</span>
                      </code>
                    </pre>
                  )}

                  <div className="lp-wave-box">
                    <div className="flex items-center justify-between text-[10.5px] text-slate-300 mb-1.5 lp-mono">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <Activity className="w-3 h-3 text-emerald-400" />
                        <span>Logic Analyzer</span>
                      </span>
                      <span className="text-emerald-400 font-semibold">115200 baud · 100% PASS</span>
                    </div>
                    <svg viewBox="0 0 368 74" className="w-full h-[68px]" aria-hidden="true">
                      <g stroke="rgba(148,163,184,0.12)" strokeWidth="0.7" strokeDasharray="2 3">
                        <line x1="92" y1="2" x2="92" y2="72" />
                        <line x1="176" y1="2" x2="176" y2="72" />
                        <line x1="260" y1="2" x2="260" y2="72" />
                      </g>
                      <text x="2" y="13" fontSize="8.5" fill="#94a3b8" fontFamily="JetBrains Mono, monospace">clk</text>
                      <path className="lp-wave-path" d="M44 14 H58 V4 H72 V14 H86 V4 H100 V14 H114 V4 H128 V14 H142 V4 H156 V14 H170 V4 H184 V14 H198 V4 H212 V14 H226 V4 H240 V14 H254 V4 H268 V14 H282 V4 H296 V14 H310 V4 H324 V14 H358" fill="none" stroke="#38bdf8" strokeWidth="1.4" />
                      <text x="2" y="31" fontSize="8.5" fill="#94a3b8" fontFamily="JetBrains Mono, monospace">valid</text>
                      <path className="lp-wave-path" d="M44 32 H80 V22 H122 V32 H224 V22 H260 V32 H358" fill="none" stroke="#34d399" strokeWidth="1.5" />
                      <text x="2" y="50" fontSize="8.5" fill="#94a3b8" fontFamily="JetBrains Mono, monospace">data</text>
                      <path d="M44 47 H76 L82 41 H196 L202 47 L196 53 H82 L76 47 Z" fill="rgba(251,191,36,0.13)" stroke="#fbbf24" strokeWidth="1.2" />
                      <text x="122" y="50" fontSize="8.5" fill="#fde68a" fontFamily="JetBrains Mono, monospace">8&apos;hA5</text>
                      <path d="M202 47 L208 41 H322 L328 47 L322 53 H208 L202 47 Z" fill="rgba(56,189,248,0.13)" stroke="#38bdf8" strokeWidth="1.2" />
                      <text x="248" y="50" fontSize="8.5" fill="#bae6fd" fontFamily="JetBrains Mono, monospace">8&apos;h3C</text>
                      <line x1="328" y1="47" x2="358" y2="47" stroke="#64748b" strokeWidth="1.1" />
                      <text x="2" y="69" fontSize="8.5" fill="#94a3b8" fontFamily="JetBrains Mono, monospace">tx</text>
                      <path className="lp-wave-path" d="M44 61 H94 V70 H126 V61 H158 V70 H198 V61 H238 V70 H276 V61 H358" fill="none" stroke="#a78bfa" strokeWidth="1.5" />
                      <line className="lp-wave-cursor" x1="46" y1="2" x2="46" y2="72" stroke="#34d399" strokeWidth="1.3" strokeDasharray="3 2" />
                    </svg>
                  </div>
                </div>
                </div>
              </div>
            </article>
          </div>

          {/* Card 04: One-Click Export, Copy & Local Vault — Deep Obsidian Flagship Finale */}
          <div className="lp-stack-slot" style={{ '--stack-idx': 3 }}>
            <article
              ref={el => { stackCardRefs.current[3] = el; }}
              className="lp-bento-card lp-stack-card lp-stack-card-4 is-flipped lp-showcase-card"
              onMouseMove={handleShowcaseMove}
              onMouseLeave={handleShowcaseLeave}
            >
              <div className="lp-bento-hero-copy">
                <span className="lp-stack-watermark" aria-hidden="true">04</span>
                <div className="lp-bento-index-row lp-mono">
                  <span className="lp-bento-index">04</span>
                  <span className="lp-showcase-tag">
                    <Download className="w-3.5 h-3.5 text-[#8a6a35]" />
                    {t.card4Tag}
                  </span>
                </div>
                <h3 className="lp-showcase-title lp-bento-title">{t.card4Title}</h3>
                <p className="lp-showcase-text">{t.card4Text}</p>
                <div className="lp-stack-specs lp-mono">
                  {t.card4Chips.map((chip) => (
                    <span key={chip} className="lp-stack-spec-pill">{chip}</span>
                  ))}
                </div>
              </div>

              <div className="lp-showcase-visual lp-stage-export lp-bento-stage">
                <div className="lp-stage-glow lp-stage-glow-violet" aria-hidden="true" />
                <div className="lp-mac-window lp-mac-dark">
                  <div className="lp-mac-bar">
                    <span className="lp-mac-dot" style={{ background: '#ff5f56' }} />
                    <span className="lp-mac-dot" style={{ background: '#ffbd2e' }} />
                    <span className="lp-mac-dot" style={{ background: '#27c93f' }} />
                    <span className="lp-mac-title lp-mono">uart_tx · Export &amp; Local Vault</span>
                    <span className="ml-auto lp-pass-pill lp-mono">SYNCED ✓</span>
                  </div>
                  <div className="lp-mac-body space-y-2.5">
                    <div className="lp-export-tree lp-mono">
                      {[
                        { path: 'src/uart_tx.sv', meta: 'SystemVerilog · 1.8 KB', badge: 'RTL' },
                        { path: 'tb/uart_tx_tb.sv', meta: 'Self-Checking TB · 2.4 KB', badge: 'TB' },
                        { path: 'ir/uart_tx.ir.json', meta: 'Canonical 4D IR · 4.1 KB', badge: 'JSON' },
                        { path: 'docs/uart_tx_ir.png', meta: 'Full-Height 2× Spec Sheet', badge: 'PNG' },
                      ].map((f) => (
                        <div key={f.path} className="lp-export-row">
                          <span className="flex items-center gap-2 min-w-0">
                            <FolderOpen className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                            <span className="text-slate-100 font-semibold truncate">{f.path}</span>
                          </span>
                          <span className="text-[10px] text-slate-400 hidden sm:inline">{f.meta}</span>
                          <span className="lp-export-badge">{f.badge}</span>
                        </div>
                      ))}
                    </div>

                    <div className="lp-export-actions lp-mono">
                      {[
                        { id: 'copy-rtl', label: lang === 'zh' ? '一键复制 RTL' : 'Copy RTL', done: lang === 'zh' ? '已复制 ✓' : 'Copied ✓', icon: Copy },
                        { id: 'png', label: lang === 'zh' ? '导出 IR 长图' : 'Export PNG', done: lang === 'zh' ? '已导出 PNG ✓' : 'PNG Ready ✓', icon: Download },
                        { id: 'json', label: lang === 'zh' ? '导出 .ir.json' : 'Export JSON', done: lang === 'zh' ? '已导出 JSON ✓' : 'JSON Ready ✓', icon: FileCode2 },
                      ].map((act) => {
                        const Icon = exportHit === act.id ? Check : act.icon;
                        const active = exportHit === act.id;
                        return (
                          <button
                            key={act.id}
                            type="button"
                            className={`lp-export-btn ${active ? 'is-done' : ''}`}
                            onClick={() => {
                              setExportHit(act.id);
                              setTimeout(() => setExportHit((cur) => (cur === act.id ? null : cur)), 1600);
                            }}
                          >
                            <Icon className="w-3 h-3" />
                            <span>{active ? act.done : act.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="lp-window-foot lp-mono">
                      <span className="flex items-center gap-1.5 text-sky-300">
                        <span className="lp-live-dot is-blue" />
                        File System Access API
                      </span>
                      <span className="text-emerald-400">Auto-Save · Ready</span>
                    </div>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ── Section 2: 4-Step Agile Hardware Pipeline (Right-Aligned Editorial Header) ── */}
      <section id="pipeline" className="lp-section lp-pipeline-section">
        <div className="lp-ed-header is-mirrored lp-reveal">
          <div className="lp-ed-header-aside">
            <span className="lp-ed-header-pill lp-mono">4-STAGE DETERMINISTIC FLOW</span>
          </div>
          <div className="lp-ed-header-main">
            <div className="lp-ed-header-text">
              <span className="lp-eyebrow">{t.pipeEyebrow}</span>
              <h2 className="lp-section-title">{t.pipeTitle}</h2>
              <p className="lp-section-desc">{t.pipeDesc}</p>
            </div>
            <span className="lp-ed-header-index" aria-hidden="true">02</span>
          </div>
        </div>

        <div className="lp-ed-pipeline lp-reveal">
          <div className="lp-ed-beam" aria-hidden="true" />
          {t.steps.map((step, idx) => {
            const activeIdx = hoverStep ?? pipelineBeat;
            const isBeat = activeIdx === idx;
            const isPassed = idx < activeIdx;
            return (
              <div
                key={step.no}
                style={{ '--step-accent': step.accent }}
                className={`lp-ed-step ${isBeat ? 'is-beat' : ''} ${isPassed ? 'is-passed' : ''}`}
                onMouseEnter={() => setHoverStep(idx)}
                onMouseLeave={() => setHoverStep(null)}
              >
                <div className="lp-ed-step-aura" aria-hidden="true" />
                <div className="lp-ed-step-rule" aria-hidden="true">
                  <span className="lp-ed-step-rule-fill" />
                </div>
                <div className="lp-ed-step-top">
                  <span className="lp-ed-step-num">{step.no}</span>
                  <span className="lp-ed-step-dot" aria-hidden="true" />
                </div>
                <h3 className="lp-ed-step-title">{step.title}</h3>
                <p className="lp-ed-step-desc">{step.desc}</p>
                <div className="lp-ed-step-meta lp-mono">{step.badge}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Section 2.5: 03 · Engineered for Real Silicon (Left-Aligned Editorial Header) ── */}
      <section className="lp-section lp-highlights-section">
        <div className="lp-ed-header lp-reveal">
          <div className="lp-ed-header-main">
            <span className="lp-ed-header-index" aria-hidden="true">03</span>
            <div className="lp-ed-header-text">
              <span className="lp-eyebrow">{t.highlightsEyebrow}</span>
              <h2 className="lp-section-title">{t.highlightsTitle}</h2>
              <p className="lp-section-desc">{t.highlightsDesc}</p>
            </div>
          </div>
          <div className="lp-ed-header-aside">
            <span className="lp-ed-header-pill lp-mono">↻ {t.flipHint}</span>
          </div>
        </div>

        <div className="lp-highlights-grid lp-reveal">
          {t.highlights.map((item, idx) => {
            const Icon = idx === 0 ? KeyRound : idx === 1 ? History : Sliders;
            return (
              <div key={item.tag} className={`lp-flip-card is-tone-${idx + 1}`} tabIndex={0}>
                <div className="lp-flip-inner">
                  {/* 正面：实景截图 + 温润瓷白工程名片 */}
                  <div className="lp-flip-face lp-flip-front">
                    <div className="lp-flip-thumb">
                      <img src={item.image} alt={item.title} loading="lazy" draggable={false} />
                    </div>
                    <div className="lp-highlight-head">
                      <span className="lp-highlight-icon">
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <span className="lp-highlight-tag lp-mono">{item.tag}</span>
                      <span className="lp-highlight-num lp-mono">0{idx + 1}</span>
                    </div>
                    <h4>{item.title}</h4>
                    <p>{item.desc}</p>
                    <div className="lp-highlight-pills lp-mono">
                      {item.pills.map((pill) => (
                        <span key={pill} className="lp-highlight-pill">{pill}</span>
                      ))}
                    </div>
                  </div>

                  {/* 背面：深空黑曜石硬核规格卡（悬停 3D Y 轴翻转显影） */}
                  <div className="lp-flip-face lp-flip-back">
                    <div className="lp-flip-back-head">
                      <span className="lp-flip-back-tag lp-mono">0{idx + 1} · {item.tag}</span>
                      <Icon className="w-4 h-4 opacity-80" />
                    </div>
                    <h4 className="lp-flip-back-title">{item.backTitle}</h4>
                    <ul className="lp-flip-back-list">
                      {item.backPoints.map((pt) => (
                        <li key={pt}>
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="lp-flip-back-foot lp-mono">
                      <span>{item.backFoot}</span>
                      <span>✓</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Section 3: Closing CTA Banner (黑白反色光学 X-Ray 透视芯片底层架构 + LeiBox 长按燃烧转场融合) ── */}
      <section className="lp-section lp-closing-section">
        <div
          ref={closingRef}
          className="lp-closing lp-closing-burn lp-reveal"
        >
          {/* 悬停时在黑白反色光学透镜圆孔内显影的隐藏芯片版图 UI（开始长按点火后自动淡出，让位于 WebGL2 流体火焰） */}
          <div className="lp-closing-xray" aria-hidden="true">
            {/* 仅覆盖上方文案区的无痕底遮罩（位于芯片 SVG 之下，既完全遮住底层中文又不截断网格线，且底部留空不遮挡按钮） */}
            <div className="lp-closing-xray-backdrop" />
            <svg viewBox="0 0 1120 320" preserveAspectRatio="xMidYMid slice" className="lp-closing-xray-svg w-full h-full">
              <defs>
                <pattern id="lp-xray-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="0.7" />
                </pattern>
              </defs>
              <rect width="1120" height="320" fill="url(#lp-xray-grid)" />

              {/* 四角光刻十字对准标记与晶圆坐标 */}
              <g stroke="rgba(255,255,255,0.68)" strokeWidth="1.2">
                <path d="M 28 32 H 48 M 38 22 V 42" />
                <path d="M 1072 32 H 1092 M 1082 22 V 42" />
                <path d="M 28 288 H 48 M 38 278 V 298" />
                <path d="M 1072 288 H 1092 M 1082 278 V 298" />
              </g>
              <g fill="rgba(255,255,255,0.82)" fontFamily="JetBrains Mono, monospace" fontSize="10" fontWeight="600">
                <text x="58" y="36">NEXUS_DIE // REV 2.6 · 3nm EUV</text>
                <text x="876" y="36">PRE-RTL GATE · 0 FATAL</text>
                <text x="58" y="292">4D_IR → STATIC_CHK → SV_2017 → SIM_PASS</text>
                <text x="894" y="292">CLK 500MHz · AXI4-LITE</text>
              </g>

              {/* 左侧隐藏硅片封装宏模块：NEXUS_IR_CORE */}
              <g transform="translate(54, 72)">
                <rect x="0" y="0" width="224" height="174" rx="12" fill="none" stroke="#ffffff" strokeWidth="1.6" />
                <rect x="10" y="10" width="204" height="154" rx="7" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1" strokeDasharray="4 3" />
                {[28, 52, 76, 100, 124, 148, 172, 196].map(px => (
                  <g key={px} stroke="#ffffff" strokeWidth="1.5">
                    <line x1={px} y1="-10" x2={px} y2="0" />
                    <line x1={px} y1="174" x2={px} y2="184" />
                  </g>
                ))}
                {[34, 62, 90, 118, 146].map(py => (
                  <g key={py} stroke="#ffffff" strokeWidth="1.5">
                    <line x1="-10" y1={py} x2="0" y2={py} />
                    <line x1="224" y1={py} x2="234" y2={py} />
                  </g>
                ))}
                <text x="22" y="32" fill="#ffffff" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700">IC_01 · 4D_IR_CORE</text>
                <rect x="22" y="44" width="180" height="24" rx="4" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="1.1" />
                <text x="30" y="60" fill="rgba(255,255,255,0.9)" fontFamily="JetBrains Mono, monospace" fontSize="9.5">IFACE [31:0] · CLK / RST</text>
                <rect x="22" y="76" width="180" height="24" rx="4" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="1.1" />
                <text x="30" y="92" fill="rgba(255,255,255,0.9)" fontFamily="JetBrains Mono, monospace" fontSize="9.5">FSM_STATE · 4 STATES</text>
                <rect x="22" y="108" width="180" height="24" rx="4" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="1.1" />
                <text x="30" y="124" fill="rgba(255,255,255,0.9)" fontFamily="JetBrains Mono, monospace" fontSize="9.5">DATAFLOW · LATCH_FREE</text>
                <text x="22" y="152" fill="rgba(255,255,255,0.72)" fontFamily="JetBrains Mono, monospace" fontSize="9">SYNC: OK · EXPORT: PNG/JSON</text>
              </g>

              {/* 中央隐藏晶圆微刻光刻环与总线分支 */}
              <g transform="translate(560, 160)" fill="none" stroke="rgba(255,255,255,0.34)">
                <circle r="118" strokeWidth="1" strokeDasharray="16 10 4 10" />
                <circle r="86" strokeWidth="0.9" strokeDasharray="3 7" />
                <circle r="146" strokeWidth="0.8" stroke="rgba(255,255,255,0.22)" />
                <line x1="-164" y1="0" x2="-126" y2="0" strokeWidth="1.2" stroke="rgba(255,255,255,0.55)" />
                <line x1="126" y1="0" x2="164" y2="0" strokeWidth="1.2" stroke="rgba(255,255,255,0.55)" />
                <line x1="0" y1="-132" x2="0" y2="-104" strokeWidth="1.1" stroke="rgba(255,255,255,0.45)" />
                <line x1="0" y1="104" x2="0" y2="132" strokeWidth="1.1" stroke="rgba(255,255,255,0.45)" />
              </g>

              {/* 横贯中部的 45° 多通道芯片金属互连总线与过孔焊盘 */}
              <g fill="none" stroke="rgba(255,255,255,0.58)" strokeWidth="1.25">
                <path d="M 288 106 H 352 L 386 72 H 734 L 768 106 H 832" />
                <path d="M 288 122 H 342 L 376 88 H 744 L 778 122 H 832" stroke="rgba(255,255,255,0.36)" />
                <path d="M 288 214 H 352 L 386 248 H 734 L 768 214 H 832" />
                <path d="M 288 198 H 342 L 376 232 H 744 L 778 198 H 832" stroke="rgba(255,255,255,0.36)" />
              </g>
              <g fill="#111112" stroke="#ffffff" strokeWidth="1.5">
                <circle cx="352" cy="106" r="3.5" />
                <circle cx="386" cy="72" r="3.5" />
                <circle cx="734" cy="72" r="3.5" />
                <circle cx="768" cy="106" r="3.5" />
                <circle cx="352" cy="214" r="3.5" />
                <circle cx="386" cy="248" r="3.5" />
                <circle cx="734" cy="248" r="3.5" />
                <circle cx="768" cy="214" r="3.5" />
              </g>

              {/* 右侧隐藏硅片封装宏模块：SV_SYNTH & WAVE_SIM */}
              <g transform="translate(842, 72)">
                <rect x="0" y="0" width="224" height="174" rx="12" fill="none" stroke="#ffffff" strokeWidth="1.6" />
                <rect x="10" y="10" width="204" height="154" rx="7" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="1" strokeDasharray="4 3" />
                {[28, 52, 76, 100, 124, 148, 172, 196].map(px => (
                  <g key={px} stroke="#ffffff" strokeWidth="1.5">
                    <line x1={px} y1="-10" x2={px} y2="0" />
                    <line x1={px} y1="174" x2={px} y2="184" />
                  </g>
                ))}
                {[34, 62, 90, 118, 146].map(py => (
                  <g key={py} stroke="#ffffff" strokeWidth="1.5">
                    <line x1="-10" y1={py} x2="0" y2={py} />
                    <line x1="224" y1={py} x2="234" y2={py} />
                  </g>
                ))}
                <text x="22" y="32" fill="#ffffff" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700">IC_02 · SV_SIM_LOOP</text>
                <g fill="none" stroke="#ffffff" strokeWidth="1.35">
                  <path d="M 22 64 H 38 V 48 H 54 V 64 H 70 V 48 H 86 V 64 H 102 V 48 H 118 V 64 H 134 V 48 H 150 V 64 H 166 V 48 H 182 V 64 H 200" />
                  <path d="M 22 92 H 58 L 66 80 H 146 L 154 92 L 146 104 H 66 L 58 92 Z" strokeWidth="1.2" />
                  <path d="M 22 126 H 78 V 114 H 138 V 126 H 200" stroke="rgba(255,255,255,0.78)" />
                </g>
                <text x="86" y="95" fill="#ffffff" fontFamily="JetBrains Mono, monospace" fontSize="9.5" fontWeight="700">8&apos;hA5 · OK</text>
                <text x="22" y="152" fill="#ffffff" fontFamily="JetBrains Mono, monospace" fontSize="9.5" fontWeight="600">IVERILOG · PASS 100%</text>
              </g>
            </svg>

            {/* 白圈 X-Ray 光学透视镜内双语反转文字层（中文滑过变英文，英文滑过变中文；底部留空不遮挡按钮） */}
            <div className="lp-closing-xray-copy">
              <div className="lp-closing-xray-inner">
                <div className="lp-closing-xray-text-mask">
                  <div className="lp-closing-xray-title">
                    {lang === 'zh' ? i18n.en.closingTitle : i18n.zh.closingTitle}
                  </div>
                  <div className="lp-closing-xray-sub">
                    {lang === 'zh' ? i18n.en.closingDesc : i18n.zh.closingDesc}
                  </div>
                </div>
                <div className="lp-closing-xray-spacer" />
              </div>
            </div>
          </div>

          <AccountBurn
            key={burnResetKey}
            className="lp-closing-burn-frame"
            options={burnOptions}
          />
        </div>
      </section>

      {/* ── Footer: Hand-Drawn Interactive Doodle Crew Footer ── */}
      <DoodleCrewFooter
        wordmark="NEXUSRTL"
        brand="NexusRTL"
        preset={isDark ? 'night' : 'paper'}
        blurb={
          lang === 'zh'
            ? '以四维结构化硬件 IR 为核心，把芯片前端设计的严谨性带入 AI 时代。'
            : 'Structured 4D Hardware IR at the core—bringing formal front-end rigor to AI-assisted chip design.'
        }
        copyright={t.footerCopy}
        backToTopLabel={lang === 'zh' ? '回到顶部' : 'Back to top'}
        columns={
          lang === 'zh'
            ? [
                {
                  title: '产品',
                  links: [
                    { label: '进入工作区', onClick: () => handleStart() },
                    { label: '核心架构', href: '#features' },
                    { label: '设计流程', href: '#pipeline' },
                  ],
                },
                {
                  title: '资源',
                  links: [
                    { label: '使用文档', onClick: () => onDocs?.() },
                    { label: '配置 API', onClick: () => onConfigAPI?.() },
                    { label: 'GitHub', href: 'https://github.com/zowie10/NexusRTL', external: true },
                  ],
                },
                {
                  title: '关于',
                  links: [
                    { label: '更新日志', onClick: () => setChangelogOpen(true) },
                    { label: '联系我们', onClick: () => onContact?.() },
                  ],
                },
              ]
            : [
                {
                  title: 'Product',
                  links: [
                    { label: 'Workspace', onClick: () => handleStart() },
                    { label: 'Architecture', href: '#features' },
                    { label: 'Workflow', href: '#pipeline' },
                  ],
                },
                {
                  title: 'Resources',
                  links: [
                    { label: 'Docs', onClick: () => onDocs?.() },
                    { label: 'Config API', onClick: () => onConfigAPI?.() },
                    { label: 'GitHub', href: 'https://github.com/zowie10/NexusRTL', external: true },
                  ],
                },
                {
                  title: 'Studio',
                  links: [
                    { label: 'Changelog', onClick: () => setChangelogOpen(true) },
                    { label: 'Contact', onClick: () => onContact?.() },
                  ],
                },
              ]
        }
      />

      {changelogOpen && (
        <div
          className="lp-changelog-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={t.releaseModalTitle}
          onClick={(e) => { if (e.target === e.currentTarget) setChangelogOpen(false); }}
        >
          <div className="lp-changelog-sheet">
            <div className="lp-changelog-head">
              <h3>{t.releaseModalTitle}</h3>
              <button
                type="button"
                className="lp-changelog-close"
                onClick={() => setChangelogOpen(false)}
                aria-label="Close release notes"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="lp-changelog-body">
              {t.releases.map((rel) => (
                <article key={rel.version} className="lp-changelog-entry">
                  <div className="lp-changelog-meta lp-mono">
                    <span className="lp-changelog-ver">{rel.version}</span>
                    <span className={`lp-changelog-tag ${rel.badge === 'LATEST' ? 'is-latest' : ''}`}>{rel.badge}</span>
                    <span className="lp-changelog-date">{rel.date}</span>
                  </div>
                  <h4 className="lp-changelog-title">{rel.headline}</h4>
                  <ul className="lp-changelog-list">
                    {rel.items.map((item, idx) => (
                      <li key={idx}>
                        <span className={`lp-changelog-kind lp-mono is-${item.kind.toLowerCase()}`}>{item.kind}</span>
                        <span>{item.text}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}

      {showTip && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 bg-white/85 backdrop-blur-xl border border-black/10 rounded-full shadow-lg text-sm text-[#141413] font-medium">
          {t.tipConfig}
        </div>
      )}
    </div>
  );
}
