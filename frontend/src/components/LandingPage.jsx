import { useState, useEffect, useRef, useMemo } from 'react';
import { GlassTabs } from './liquid-glass/glass-tabs';
import { AccountBurn } from './leibox/account-burn/AccountBurn';
import ThemeToggle from './ThemeToggle';
import {
  GitBranch, BookOpen, Rocket, Menu, X, Globe, Copy, Check,
  ChevronDown, ArrowRight, ArrowUpRight, Layers, ShieldCheck, Cpu, Activity, Sparkles,
  FileCode2, CheckCircle2, AlertTriangle, Terminal, Wand2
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
    contact: '联系我们',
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
    pipeEyebrow: 'ENGINEERING WORKFLOW',
    pipeTitle: '四步完成从想法到可验证硅片代码',
    pipeDesc: '每个阶段均可审查、微调与回溯，让 AI 成为值得信赖的数字电路协作者。',
    steps: [
      { no: '01', title: '自然语言规格', desc: '用中文或英文描述模块功能、协议、位宽与时序目标，也支持导入需求文档。' },
      { no: '02', title: '四维 IR 建模', desc: '自动提取接口、状态机、数据通路与边界约束，右侧检查器实时精细编辑。' },
      { no: '03', title: '静态检查门控', desc: '在写码前捕获致命逻辑与位宽冲突，支持交互式回答或一键 AI 自动修复。' },
      { no: '04', title: 'RTL 与仿真闭环', desc: '输出规范的 SystemVerilog 与 Testbench，自动归档至项目 src / ir / tb 目录。' },
    ],
    closingTitle: '准备好重塑你的 RTL 设计工作流了吗？',
    closingDesc: '支持自定义接入多家主流大模型 API，本地项目文件夹即时同步，零门槛开启敏捷芯片设计。',
    closingCta: '立即进入工作区',
    footerCopy: '© 2026 NexusRTL. 保留所有权利。',
    tipConfig: '请先配置 API',
  },
  en: {
    configAPI: 'Config API',
    contact: 'Contact',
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
    pipeEyebrow: 'ENGINEERING WORKFLOW',
    pipeTitle: 'Four Steps from Spec to Verifiable Silicon Code',
    pipeDesc: 'Inspect, refine, and trace every stage with full engineering control.',
    steps: [
      { no: '01', title: 'NL Specification', desc: 'Describe hardware behavior, protocols, bit widths, or import a spec file.' },
      { no: '02', title: '4D IR Modeling', desc: 'Extract interfaces, FSM states, data paths, and constraints into a live inspector.' },
      { no: '03', title: 'Static Check Gate', desc: 'Intercept fatal design defects prior to RTL emission with one-click AI fixes.' },
      { no: '04', title: 'RTL & Simulation', desc: 'Generate clean SystemVerilog & Testbench and save directly to project folders.' },
    ],
    closingTitle: 'Ready to Accelerate Your Next RTL Design?',
    closingDesc: 'Connect your preferred LLM providers, organize local project folders, and ship verified hardware faster.',
    closingCta: 'Launch Workspace',
    footerCopy: '© 2026 NexusRTL. All rights reserved.',
    tipConfig: 'Please configure API first',
  },
};

export default function LandingPage({ onEnterApp, onConfigAPI, onContact, onDocs, isAuthenticated, modelName, lang = 'zh', onLanguage, theme = 'system', onThemeChange }) {
  const isDark = theme === 'dark' || (theme === 'system' && typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
      cursorCoreRef.current?.classList.remove('is-visible');
      cursorRingRef.current?.classList.remove('is-visible');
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

      // 洁净室慢速 EUV 巡检光带（无需移动鼠标，首屏也有从容高级的硅片光泽流过）
      const sweepCycle = (time * 0.14) % 2.4; // 0..1.35 扫过屏幕，1.35..2.4 静谧留白
      const sweepPos = sweepCycle < 1.35 ? sweepCycle * (width + height * 0.45) - height * 0.2 : -9999;

      // 当前鼠标命中的硅晶圆 Die 坐标
      const hoverC = pointer.active ? Math.floor((pointer.x - originX) / STEP_X) : -99;
      const hoverR = pointer.active ? Math.floor((pointer.y - originY) / STEP_Y) : -99;

      // ── ASML 光刻步进机划片道微米对准轴（仅沿当前聚焦裸片的行列划片道轻柔显影，克制精准）──
      if (pointer.active && hoverC >= 0 && hoverC < cols && hoverR >= 0 && hoverR < rows) {
        const laneX = originX + hoverC * STEP_X - GAP * 0.5;
        const laneY = originY + hoverR * STEP_Y - GAP * 0.5;
        const focusX = originX + hoverC * STEP_X + DIE_W * 0.5;
        const focusY = originY + hoverR * STEP_Y + DIE_H * 0.5;
        const span = 240;

        const hGrad = ctx.createLinearGradient(focusX - span, laneY, focusX + span, laneY);
        hGrad.addColorStop(0, 'rgba(176, 132, 62, 0)');
        hGrad.addColorStop(0.5, 'rgba(176, 132, 62, 0.24)');
        hGrad.addColorStop(1, 'rgba(176, 132, 62, 0)');
        ctx.strokeStyle = hGrad;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(focusX - span, laneY);
        ctx.lineTo(focusX + span, laneY);
        ctx.moveTo(focusX - span, laneY + STEP_Y);
        ctx.lineTo(focusX + span, laneY + STEP_Y);
        ctx.stroke();

        const vGrad = ctx.createLinearGradient(laneX, focusY - span, laneX, focusY + span);
        vGrad.addColorStop(0, 'rgba(176, 132, 62, 0)');
        vGrad.addColorStop(0.5, 'rgba(176, 132, 62, 0.24)');
        vGrad.addColorStop(1, 'rgba(176, 132, 62, 0)');
        ctx.strokeStyle = vGrad;
        ctx.beginPath();
        ctx.moveTo(laneX, focusY - span);
        ctx.lineTo(laneX, focusY + span);
        ctx.moveTo(laneX + STEP_X, focusY - span);
        ctx.lineTo(laneX + STEP_X, focusY + span);
        ctx.stroke();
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

        // 标题正中适度退让，保证文字与按钮永远绝对清晰
        const centerDist = Math.hypot((cx - halfW) / Math.max(260, width * 0.28), (cy - halfH * 0.96) / Math.max(180, height * 0.3));
        const safeZone = Math.min(1, 0.34 + Math.max(0, centerDist - 0.55) * 0.92);

        // 1. 洁净室自动斜向 EUV 巡检微显影
        let sweepGlow = 0;
        if (sweepPos > -5000) {
          const diagDist = Math.abs((cx + cy * 0.36) - sweepPos);
          if (diagDist < 120) {
            const s = Math.cos((diagDist / 120) * Math.PI * 0.5);
            sweepGlow = s * s * 0.36;
          }
        }

        // 2. 鼠标 EUV 光刻曝光激励（主命中的 Die 满幅显影，十字相邻柔和伴随，移开后丝滑余晖缓退）
        let hoverTarget = 0;
        if (pointer.active) {
          const dc = Math.abs(cell.c - hoverC);
          const dr = Math.abs(cell.r - hoverR);
          if (dc === 0 && dr === 0) hoverTarget = 1;
          else if (dc + dr === 1) hoverTarget = 0.42;
          else if (dc === 1 && dr === 1) hoverTarget = 0.2;
        }
        const combinedTarget = Math.max(hoverTarget, sweepGlow);
        if (combinedTarget > cell.energy) {
          cell.energy += (combinedTarget - cell.energy) * 0.24;
        } else {
          cell.energy *= 0.94;
          if (cell.energy < 0.006) cell.energy = 0;
        }

        // 3. 点击时钟树曼哈顿级联（|dc| + |dr| 精确正交菱形波步进）
        let clockTarget = 0;
        for (let k = 0; k < cascades.length; k++) {
          const cs = cascades[k];
          const manhattan = Math.abs(cell.c - cs.c0) + Math.abs(cell.r - cs.r0);
          const diff = Math.abs(manhattan - cs.step);
          if (diff < 1.15) {
            const fade = Math.max(0, 1 - cs.step / cs.maxStep);
            const pulse = (1 - diff / 1.15) * fade;
            clockTarget = Math.max(clockTarget, pulse);
          }
        }
        if (clockTarget > cell.clockFlash) {
          cell.clockFlash += (clockTarget - cell.clockFlash) * 0.38;
        } else {
          cell.clockFlash *= 0.90;
          if (cell.clockFlash < 0.006) cell.clockFlash = 0;
        }

        const dark = document.documentElement.classList.contains('dark');
        const active = Math.min(1, Math.max(cell.energy, cell.clockFlash));
        const isClock = cell.clockFlash > cell.energy * 0.85;
        const breath = (Math.sin(cell.c * 0.42 + cell.r * 0.31 - time * 0.9) + 1) * 0.5;
        const baseAlpha = ((dark ? 0.045 : 0.03) + breath * 0.025) * edgeMask * safeZone;

        // 裸片外框（极克制建筑线 → 显影后精准浮现）
        const borderAlpha = baseAlpha + active * (dark ? 0.3 : 0.25) * edgeMask * (0.52 + safeZone * 0.48);
        ctx.strokeStyle = isClock
          ? `rgba(${dark ? '217, 169, 92' : '176, 132, 62'}, ${borderAlpha.toFixed(3)})`
          : `rgba(${dark ? '226, 232, 240' : '20, 20, 19'}, ${borderAlpha.toFixed(3)})`;
        ctx.lineWidth = active > 0.25 ? 0.95 : 0.65;
        ctx.strokeRect(cell.x + 0.5, cell.y + 0.5, DIE_W - 1, DIE_H - 1);

        // 显影态：硅片氧化膜光学珍珠渐变反射 + 微蚀刻结构 + 四角香槟金对准角标 + 晶圆坐标
        if (active > 0.04) {
          const vis = active * edgeMask * (0.48 + safeZone * 0.52);

          // 硅片表面随指针角度流动的薄膜干涉高光（Thin-Film Silicon Specular）
          const sheenOffset = pointer.active
            ? Math.max(-1, Math.min(1, (pointer.x - cx) / 140)) * 0.25
            : 0;
          const sheen = ctx.createLinearGradient(cell.x, cell.y, cell.x + DIE_W, cell.y + DIE_H);
          const stopMid = Math.max(0.15, Math.min(0.85, 0.5 + sheenOffset));
          if (dark) {
            if (isClock) {
              sheen.addColorStop(0, `rgba(251, 191, 36, ${(vis * 0.16).toFixed(3)})`);
              sheen.addColorStop(stopMid, `rgba(212, 174, 106, ${(vis * 0.1).toFixed(3)})`);
              sheen.addColorStop(1, `rgba(56, 189, 248, ${(vis * 0.08).toFixed(3)})`);
            } else {
              sheen.addColorStop(0, `rgba(255, 255, 255, ${(vis * 0.11).toFixed(3)})`);
              sheen.addColorStop(stopMid, `rgba(56, 189, 248, ${(vis * 0.12).toFixed(3)})`);
              sheen.addColorStop(1, `rgba(148, 163, 184, ${(vis * 0.06).toFixed(3)})`);
            }
          } else if (isClock) {
            sheen.addColorStop(0, `rgba(255, 252, 244, ${(vis * 0.68).toFixed(3)})`);
            sheen.addColorStop(stopMid, `rgba(212, 174, 106, ${(vis * 0.16).toFixed(3)})`);
            sheen.addColorStop(1, `rgba(255, 255, 255, ${(vis * 0.35).toFixed(3)})`);
          } else {
            sheen.addColorStop(0, `rgba(255, 255, 255, ${(vis * 0.72).toFixed(3)})`);
            sheen.addColorStop(stopMid, `rgba(190, 214, 245, ${(vis * 0.15).toFixed(3)})`);
            sheen.addColorStop(1, `rgba(232, 214, 184, ${(vis * 0.14).toFixed(3)})`);
          }
          ctx.fillStyle = sheen;
          ctx.fillRect(cell.x + 1, cell.y + 1, DIE_W - 2, DIE_H - 2);

          // 内部架构微蚀刻与 FinFET 栅格纹理
          drawDieEtching(cell, vis, isClock, dark);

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
        <h1
          className="lp-hero-title"
          aria-label="NexusRTL Copilot"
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
            <span className="lp-hero-copilot">
              {'Copilot'.split('').map((ch, idx) => {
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

      {/* ── Section 1: Why Choose NexusRTL + 3 张大画幅图文交替 Showcase ── */}
      <section id="features" className="lp-section">
        <div className="lp-section-head lp-reveal">
          <span className="lp-eyebrow">{t.whyEyebrow}</span>
          <h2 className="lp-section-title">{t.whyTitle}</h2>
          <p className="lp-section-desc">{t.whyDesc}</p>
        </div>

        <div className="lp-showcase-stack">
          {/* Card 1: 左图右文 — 4D Hardware IR */}
          <article className="lp-showcase-card lp-reveal" onMouseMove={handleShowcaseMove} onMouseLeave={handleShowcaseLeave}>
            <div className="lp-showcase-visual lp-stage-ir">
              <div className="lp-stage-glow lp-stage-glow-blue" aria-hidden="true" />
              {/* 芯片光刻底图与晶圆坐标标尺 SVG */}
              <svg className="lp-stage-schematic" viewBox="0 0 600 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                  <pattern id="lp-die-grid-1" width="32" height="32" patternUnits="userSpaceOnUse">
                    <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(148,163,184,0.09)" strokeWidth="0.7" />
                  </pattern>
                </defs>
                <rect width="600" height="420" fill="url(#lp-die-grid-1)" />
                {/* 45° 金属互连走线 */}
                <g fill="none" stroke="rgba(56,189,248,0.22)" strokeWidth="1.1">
                  <path d="M 18 68 H 84 L 116 100 H 152" />
                  <path d="M 18 78 H 76 L 108 110 H 152" stroke="rgba(56,189,248,0.12)" />
                  <path d="M 456 320 H 504 L 536 288 H 584" />
                  <path d="M 456 332 H 512 L 544 300 H 584" stroke="rgba(217,119,6,0.20)" />
                  <path d="M 36 356 H 124 L 154 326" stroke="rgba(16,185,129,0.22)" />
                  <path d="M 468 58 H 542 L 570 86" stroke="rgba(148,163,184,0.18)" />
                </g>
                {/* 过孔焊盘与光刻十字对准标记 */}
                <g fill="#0c111b" stroke="rgba(56,189,248,0.45)" strokeWidth="1.2">
                  <circle cx="84" cy="68" r="3" />
                  <circle cx="504" cy="320" r="3" />
                  <circle cx="124" cy="356" r="3" stroke="rgba(16,185,129,0.5)" />
                </g>
                <g stroke="rgba(255,255,255,0.2)" strokeWidth="0.9">
                  <path d="M 28 28 H 42 M 35 21 V 35" />
                  <path d="M 558 386 H 572 M 565 379 V 393" />
                </g>
                <text x="48" y="32" fill="rgba(148,163,184,0.45)" fontSize="9" fontFamily="JetBrains Mono, monospace">DIE_REV // IR_SPEC_V4</text>
                <text x="434" y="390" fill="rgba(148,163,184,0.42)" fontSize="9" fontFamily="JetBrains Mono, monospace">SYNTH · 4D_SCHEMA</text>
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
                  {/* 可交互四维 IR 维度切换器 */}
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

            <div className="lp-showcase-copy">
              <span className="lp-showcase-tag">
                <Layers className="w-3.5 h-3.5 text-[#007aff]" />
                {t.card1Tag}
              </span>
              <h3 className="lp-showcase-title lp-serif">{t.card1Title}</h3>
              <p className="lp-showcase-text">{t.card1Text}</p>
              <div className="lp-showcase-bullets">
                {t.card1Chips.map(chip => <span key={chip} className="lp-showcase-chip">{chip}</span>)}
              </div>
            </div>
          </article>

          {/* Card 2: 左文右图 — Static Check & Self-Healing */}
          <article className="lp-showcase-card is-reversed lp-reveal" onMouseMove={handleShowcaseMove} onMouseLeave={handleShowcaseLeave}>
            <div className="lp-showcase-copy">
              <span className="lp-showcase-tag">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                {t.card2Tag}
              </span>
              <h3 className="lp-showcase-title lp-serif">{t.card2Title}</h3>
              <p className="lp-showcase-text">{t.card2Text}</p>
              <div className="lp-showcase-bullets">
                {t.card2Chips.map(chip => <span key={chip} className="lp-showcase-chip">{chip}</span>)}
              </div>
            </div>

            <div className="lp-showcase-visual lp-stage-check">
              <div className="lp-stage-glow lp-stage-glow-amber" aria-hidden="true" />
              {/* FSM 状态可达性拓扑与静态审计底图 SVG */}
              <svg className="lp-stage-schematic" viewBox="0 0 600 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                  <pattern id="lp-die-grid-2" width="32" height="32" patternUnits="userSpaceOnUse">
                    <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(251,191,36,0.06)" strokeWidth="0.7" />
                  </pattern>
                </defs>
                <rect width="600" height="420" fill="url(#lp-die-grid-2)" />
                {/* 左侧/右侧外围状态拓扑节点 */}
                <g fill="none" stroke="rgba(251,191,36,0.22)" strokeWidth="1.1">
                  <circle cx="52" cy="96" r="18" />
                  <circle cx="52" cy="210" r="18" stroke="rgba(52,211,153,0.28)" />
                  <path d="M 52 114 V 192" strokeDasharray="3 3" />
                  <circle cx="548" cy="112" r="18" stroke="rgba(52,211,153,0.26)" />
                  <circle cx="548" cy="296" r="18" stroke="rgba(251,191,36,0.22)" />
                  <path d="M 548 130 V 278" stroke="rgba(52,211,153,0.18)" />
                </g>
                <g fill="rgba(148,163,184,0.45)" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
                  <text x="41" y="99">S0</text>
                  <text x="41" y="213">S1</text>
                  <text x="537" y="115">OK</text>
                  <text x="536" y="299">CHK</text>
                  <text x="28" y="388">PRE-RTL GATE // FORMAL_LINT</text>
                </g>
              </svg>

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
                  {/* 诊断条目卡片（零遮挡） */}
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

                  {/* 结构化 IR 自愈 Diff 区块 */}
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

                  {/* 底部检查项清单 */}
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

          {/* Card 3: 左图右文 — RTL to Simulation Loop */}
          <article className="lp-showcase-card lp-reveal" onMouseMove={handleShowcaseMove} onMouseLeave={handleShowcaseLeave}>
            <div className="lp-showcase-visual lp-stage-sim">
              <div className="lp-stage-glow lp-stage-glow-emerald" aria-hidden="true" />
              {/* 示波器纳秒刻度与逻辑分析仪底图 SVG */}
              <svg className="lp-stage-schematic" viewBox="0 0 600 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                  <pattern id="lp-die-grid-3" width="40" height="40" patternUnits="userSpaceOnUse">
                    <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(16,185,129,0.075)" strokeWidth="0.7" />
                  </pattern>
                </defs>
                <rect width="600" height="420" fill="url(#lp-die-grid-3)" />
                <g fill="rgba(148,163,184,0.4)" fontSize="9" fontFamily="JetBrains Mono, monospace">
                  <text x="36" y="34">0ns</text>
                  <text x="156" y="34">20ns</text>
                  <text x="276" y="34">40ns</text>
                  <text x="396" y="34">60ns</text>
                  <text x="516" y="34">80ns</text>
                  <text x="32" y="390">IVERILOG // SELF-CHECK LOOP</text>
                </g>
                <g stroke="rgba(16,185,129,0.14)" strokeWidth="1" strokeDasharray="4 6">
                  <line x1="166" y1="44" x2="166" y2="372" />
                  <line x1="406" y1="44" x2="406" y2="372" />
                </g>
              </svg>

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

                  {/* 逻辑分析仪多通道数字波形（含真实总线菱形包 + 扫描游标） */}
                  <div className="lp-wave-box">
                    <div className="flex items-center justify-between text-[10.5px] text-slate-300 mb-1.5 lp-mono">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <Activity className="w-3 h-3 text-emerald-400" />
                        <span>Logic Analyzer</span>
                      </span>
                      <span className="text-emerald-400 font-semibold">115200 baud · 100% PASS</span>
                    </div>
                    <svg viewBox="0 0 368 74" className="w-full h-[68px]" aria-hidden="true">
                      {/* 网格底线 */}
                      <g stroke="rgba(148,163,184,0.12)" strokeWidth="0.7" strokeDasharray="2 3">
                        <line x1="92" y1="2" x2="92" y2="72" />
                        <line x1="176" y1="2" x2="176" y2="72" />
                        <line x1="260" y1="2" x2="260" y2="72" />
                      </g>
                      {/* clk */}
                      <text x="2" y="13" fontSize="8.5" fill="#94a3b8" fontFamily="JetBrains Mono, monospace">clk</text>
                      <path className="lp-wave-path" d="M44 14 H58 V4 H72 V14 H86 V4 H100 V14 H114 V4 H128 V14 H142 V4 H156 V14 H170 V4 H184 V14 H198 V4 H212 V14 H226 V4 H240 V14 H254 V4 H268 V14 H282 V4 H296 V14 H310 V4 H324 V14 H358" fill="none" stroke="#38bdf8" strokeWidth="1.4" />
                      {/* valid */}
                      <text x="2" y="31" fontSize="8.5" fill="#94a3b8" fontFamily="JetBrains Mono, monospace">valid</text>
                      <path className="lp-wave-path" d="M44 32 H80 V22 H122 V32 H224 V22 H260 V32 H358" fill="none" stroke="#34d399" strokeWidth="1.5" />
                      {/* tx_data[7:0] 真实 EDA 总线六边形数据包 */}
                      <text x="2" y="50" fontSize="8.5" fill="#94a3b8" fontFamily="JetBrains Mono, monospace">data</text>
                      <path d="M44 47 H76 L82 41 H196 L202 47 L196 53 H82 L76 47 Z" fill="rgba(251,191,36,0.13)" stroke="#fbbf24" strokeWidth="1.2" />
                      <text x="122" y="50" fontSize="8.5" fill="#fde68a" fontFamily="JetBrains Mono, monospace">8&apos;hA5</text>
                      <path d="M202 47 L208 41 H322 L328 47 L322 53 H208 L202 47 Z" fill="rgba(56,189,248,0.13)" stroke="#38bdf8" strokeWidth="1.2" />
                      <text x="248" y="50" fontSize="8.5" fill="#bae6fd" fontFamily="JetBrains Mono, monospace">8&apos;h3C</text>
                      <line x1="328" y1="47" x2="358" y2="47" stroke="#64748b" strokeWidth="1.1" />
                      {/* tx_out */}
                      <text x="2" y="69" fontSize="8.5" fill="#94a3b8" fontFamily="JetBrains Mono, monospace">tx</text>
                      <path className="lp-wave-path" d="M44 61 H94 V70 H126 V61 H158 V70 H198 V61 H238 V70 H276 V61 H358" fill="none" stroke="#a78bfa" strokeWidth="1.5" />
                      {/* 示波器扫描游标线 */}
                      <line className="lp-wave-cursor" x1="46" y1="2" x2="46" y2="72" stroke="#34d399" strokeWidth="1.3" strokeDasharray="3 2" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            <div className="lp-showcase-copy">
              <span className="lp-showcase-tag">
                <Cpu className="w-3.5 h-3.5 text-emerald-600" />
                {t.card3Tag}
              </span>
              <h3 className="lp-showcase-title lp-serif">{t.card3Title}</h3>
              <p className="lp-showcase-text">{t.card3Text}</p>
              <div className="lp-showcase-bullets">
                {t.card3Chips.map(chip => <span key={chip} className="lp-showcase-chip">{chip}</span>)}
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* ── Section 2: 4-Step Agile Hardware Pipeline ── */}
      <section id="pipeline" className="lp-section">
        <div className="lp-section-head lp-reveal">
          <span className="lp-eyebrow">{t.pipeEyebrow}</span>
          <h2 className="lp-section-title">{t.pipeTitle}</h2>
          <p className="lp-section-desc">{t.pipeDesc}</p>
        </div>

        <div className="lp-pipeline-grid lp-reveal">
          {t.steps.map((step, idx) => {
            const isBeat = (hoverStep ?? pipelineBeat) === idx;
            return (
              <div
                key={step.no}
                className={`lp-pipeline-card ${isBeat ? 'is-beat' : ''}`}
                onMouseEnter={() => setHoverStep(idx)}
                onMouseLeave={() => setHoverStep(null)}
              >
                <div className="lp-pipeline-step lp-mono">STEP {step.no}</div>
                <h3>{step.title}</h3>
                <p>{step.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Section 3: Closing CTA Banner (黑白反色光学 X-Ray 透视芯片底层架构 + LeiBox 长按燃烧转场融合) ── */}
      <section className="lp-section pt-4 pb-20">
        <div
          ref={closingRef}
          className="lp-closing lp-closing-burn lp-reveal"
        >
          {/* 悬停时在黑白反色光学透镜圆孔内显影的隐藏芯片版图 UI（开始长按点火后自动淡出，让位于 WebGL2 流体火焰） */}
          <div className="lp-closing-xray" aria-hidden="true">
            <svg viewBox="0 0 1120 320" preserveAspectRatio="xMidYMid slice" className="w-full h-full">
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
          </div>

          <AccountBurn
            key={burnResetKey}
            className="lp-closing-burn-frame"
            options={burnOptions}
          />
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="lp-footer">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-5">
          <span>{t.footerCopy}</span>
          <span className="hidden sm:inline opacity-30">|</span>
          <div className="lp-footer-links">
            <a href="https://github.com/zowie10/NexusRTL" target="_blank" rel="noopener noreferrer" className="lp-footer-link">GitHub</a>
            <a href="#docs" onClick={(e) => { e.preventDefault(); onDocs?.(); }} className="lp-footer-link">{t.docs}</a>
            <a href="#contact" onClick={(e) => { e.preventDefault(); onContact?.(); }} className="lp-footer-link">{t.contact}</a>
          </div>
        </div>
      </footer>

      {showTip && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 bg-white/85 backdrop-blur-xl border border-black/10 rounded-full shadow-lg text-sm text-[#141413] font-medium">
          {t.tipConfig}
        </div>
      )}
    </div>
  );
}
