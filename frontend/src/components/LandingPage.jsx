import { useState, useEffect, useRef } from 'react';
import {
  GitBranch, BookOpen, Rocket, Menu, X, Globe, Copy, Check,
  ChevronDown, ArrowRight, ArrowUpRight, Layers, ShieldCheck, Cpu, Activity, Sparkles
} from 'lucide-react';
import ModelStatus from './ModelStatus';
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
    card1Chips: ['四维结构化 IR', '双向可视编辑', '可导出 JSON'],
    card2Tag: 'Static Check & Self-Healing',
    card2Title: '缺陷前置拦截与自愈',
    card2Text: '在生成第一行 RTL 代码之前，静态检查引擎自动扫描未驱动端口、位宽失配、锁存器隐患与异常逻辑漏洞，并通过交互式追问一键修复。',
    card2Chips: ['零幻觉门控', 'AI 追问澄清', '一键自动修复'],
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
    card1Chips: ['4D Hardware IR', 'Live Inspector', 'Exportable JSON'],
    card2Tag: 'Static Check & Self-Healing',
    card2Title: 'Pre-RTL Defect Interception',
    card2Text: 'Catch undriven ports, bit-width mismatches, latch risks, and CDC gaps before emitting a single line of RTL, with guided AI clarification and one-click auto-fix.',
    card2Chips: ['Strict Check Gate', 'Guided Q&A', 'One-Click Fix'],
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

export default function LandingPage({ onEnterApp, onConfigAPI, onContact, onDocs, isAuthenticated, modelName, lang = 'zh', onLanguage }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState(null);
  const [showTip, setShowTip] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [heroParallax, setHeroParallax] = useState(0);
  const [cloneIdx, setCloneIdx] = useState(0);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [scanRow, setScanRow] = useState(0);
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
  const fieldCanvasRef = useRef(null);
  const cursorCoreRef = useRef(null);
  const cursorRingRef = useRef(null);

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

  // 全屏交互式芯片版图（Silicon Die Floorplan & Bus Signal Mesh）+ 点击时钟同步脉冲波 + 专属光刻精密光标
  useEffect(() => {
    const canvas = fieldCanvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    const GRID = 40;
    let width = 0;
    let height = 0;
    let rafId;
    let scanPhase = -0.3;

    let macros = [];      // 芯片 IP 宏模块（ALU / FIFO / FSM / UART 等）
    let routes = [];      // 45°/90° 金属互连走线与平行总线
    let vias = [];        // 过孔焊盘（Via pads）
    let packets = [];     // 沿走线穿梭的时钟/数据信号光包
    const pulses = [];    // 点击触发的全局时钟同步波

    const viewPointer = { x: -999, y: -999 };
    const pointer = { x: -999, y: -999, active: false };
    const ringPos = { x: -999, y: -999, init: false };

    const SIGNAL_COLORS = [
      { r: 0, g: 122, b: 255 },    // Clock / Silicon Blue
      { r: 13, g: 148, b: 136 },   // Data Path Teal
      { r: 202, g: 138, b: 4 },    // Copper Gold Interconnect
      { r: 99, g: 102, b: 241 },   // Control Indigo
    ];

    const IP_LABELS = [
      'IR_CORE', 'FSM_CTRL', 'FIFO_16x8', 'UART_TX',
      'ALU_32B', 'PLL_CLK', 'AXI_BUS', 'CDC_SYNC',
      'SPI_M0', 'SRAM_4K', 'CHK_GATE', 'TB_DRV',
    ];

    // 确定性伪随机，保证缩放/重绘时芯片版图构图稳定美观
    const mulberry32 = (seed) => {
      let a = seed;
      return () => {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };

    // 生成真实 EDA 风格的 45° 切角 + 90° 曼哈顿走线折点
    const buildOctilinearPoints = (x1, y1, x2, y2, flip = false) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      if (adx < 4 || ady < 4) return [{ x: x1, y: y1 }, { x: x2, y: y2 }];
      const diag = Math.min(adx, ady, 44);
      const sx = Math.sign(dx);
      const sy = Math.sign(dy);
      if (!flip) {
        const mx = x2 - sx * diag;
        return [
          { x: x1, y: y1 },
          { x: mx, y: y1 },
          { x: x2, y: y1 + sy * diag },
          { x: x2, y: y2 },
        ];
      }
      const my = y2 - sy * diag;
      return [
        { x: x1, y: y1 },
        { x: x1, y: my },
        { x: x1 + sx * diag, y: y2 },
        { x: x2, y: y2 },
      ];
    };

    const measurePolyline = (pts) => {
      const segs = [];
      let total = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
        segs.push(len);
        total += len;
      }
      return { segs, total: Math.max(1, total) };
    };

    const samplePolyline = (route, tNorm) => {
      let target = Math.max(0, Math.min(1, tNorm)) * route.total;
      for (let i = 0; i < route.segs.length; i++) {
        const len = route.segs[i];
        if (target <= len || i === route.segs.length - 1) {
          const r = len > 0 ? target / len : 0;
          const a = route.pts[i];
          const b = route.pts[i + 1];
          return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r };
        }
        target -= len;
      }
      return route.pts[0];
    };

    const spawnPacketOnRoute = (routeIdx, dir = 1, boost = false) => {
      const route = routes[routeIdx];
      if (!route || packets.length > 52) return;
      packets.push({
        routeIdx,
        t: dir > 0 ? 0 : 1,
        dir,
        speed: (boost ? 0.016 : 0.0055) + Math.random() * (boost ? 0.01 : 0.004),
        color: route.color,
        boost,
      });
    };

    const buildFloorplan = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = heroRef.current?.getBoundingClientRect();
      width = Math.round(rect?.width || window.innerWidth);
      height = Math.round(rect?.height || window.innerHeight);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const rand = mulberry32(20261206);
      macros = [];
      routes = [];
      vias = [];
      packets = [];

      // 在左右外围和上下边缘布置芯片 IP 宏模块（避开中间 Hero 标题视觉焦点，保持高级留白）
      const slots = [
        { rx: 0.04, ry: 0.14, rw: 0.14, rh: 0.16 },
        { rx: 0.03, ry: 0.44, rw: 0.15, rh: 0.18 },
        { rx: 0.05, ry: 0.74, rw: 0.16, rh: 0.15 },
        { rx: 0.22, ry: 0.09, rw: 0.13, rh: 0.10 },
        { rx: 0.65, ry: 0.09, rw: 0.13, rh: 0.10 },
        { rx: 0.81, ry: 0.16, rw: 0.15, rh: 0.17 },
        { rx: 0.82, ry: 0.46, rw: 0.14, rh: 0.19 },
        { rx: 0.79, ry: 0.74, rw: 0.16, rh: 0.15 },
        { rx: 0.24, ry: 0.82, rw: 0.14, rh: 0.10 },
        { rx: 0.62, ry: 0.82, rw: 0.14, rh: 0.10 },
      ];

      slots.forEach((s, idx) => {
        const x = Math.round((s.rx * width) / GRID) * GRID;
        const y = Math.round((s.ry * height) / GRID) * GRID;
        const w = Math.max(GRID * 2, Math.round((s.rw * width) / GRID) * GRID);
        const h = Math.max(GRID * 1.5, Math.round((s.rh * height) / GRID) * GRID);
        const pins = [
          { x: x + w, y: y + Math.round(h * 0.35) },
          { x: x + w, y: y + Math.round(h * 0.65) },
          { x, y: y + Math.round(h * 0.35) },
          { x, y: y + Math.round(h * 0.65) },
          { x: x + Math.round(w * 0.5), y },
          { x: x + Math.round(w * 0.5), y: y + h },
        ];
        macros.push({
          id: idx,
          x, y, w, h,
          label: IP_LABELS[idx % IP_LABELS.length],
          glow: 0,
          pins,
          color: SIGNAL_COLORS[idx % SIGNAL_COLORS.length],
        });
      });

      // 连接相邻与跨区 IP 模块的 45°/90° 平行金属总线
      const pairs = [
        [0, 1, 2], [1, 2, 2], [0, 3, 2], [3, 4, 3],
        [4, 5, 2], [5, 6, 2], [6, 7, 2], [2, 8, 2],
        [8, 9, 3], [9, 7, 2], [1, 8, 1], [6, 9, 1],
        [3, 5, 1], [0, 2, 1], [5, 7, 1],
      ];

      pairs.forEach(([aIdx, bIdx, lanes], pairNo) => {
        const ma = macros[aIdx];
        const mb = macros[bIdx];
        if (!ma || !mb) return;
        const color = SIGNAL_COLORS[pairNo % SIGNAL_COLORS.length];
        const aRight = ma.x + ma.w < mb.x;
        const aLeft = mb.x + mb.w < ma.x;
        for (let lane = 0; lane < lanes; lane++) {
          const offset = (lane - (lanes - 1) / 2) * 8;
          let x1, y1, x2, y2;
          if (aRight) {
            x1 = ma.x + ma.w;
            y1 = ma.y + ma.h * 0.5 + offset;
            x2 = mb.x;
            y2 = mb.y + mb.h * 0.5 + offset;
          } else if (aLeft) {
            x1 = ma.x;
            y1 = ma.y + ma.h * 0.5 + offset;
            x2 = mb.x + mb.w;
            y2 = mb.y + mb.h * 0.5 + offset;
          } else {
            const aAbove = ma.y < mb.y;
            x1 = ma.x + ma.w * 0.5 + offset;
            y1 = aAbove ? ma.y + ma.h : ma.y;
            x2 = mb.x + mb.w * 0.5 + offset;
            y2 = aAbove ? mb.y : mb.y + mb.h;
          }
          const pts = buildOctilinearPoints(x1, y1, x2, y2, (pairNo + lane) % 2 === 1);
          const { segs, total } = measurePolyline(pts);
          const routeIndex = routes.length;
          routes.push({
            pts, segs, total, color,
            fromMacro: aIdx, toMacro: bIdx,
            glow: 0,
            lastInject: 0,
          });
          // 在折点与端点放置过孔焊盘（Via pads）
          for (let k = 0; k < pts.length; k++) {
            vias.push({ x: pts[k].x, y: pts[k].y, color, glow: 0, routeIdx: routeIndex });
          }
        }
      });

      // 初始自主游走的总线信号包
      if (!reducedMotion) {
        const initialCount = Math.min(14, routes.length);
        for (let i = 0; i < initialCount; i++) {
          const rIdx = Math.floor(rand() * routes.length);
          packets.push({
            routeIdx: rIdx,
            t: rand(),
            dir: rand() > 0.5 ? 1 : -1,
            speed: 0.0045 + rand() * 0.0045,
            color: routes[rIdx].color,
            boost: false,
          });
        }
      }
    };

    buildFloorplan();
    window.addEventListener('resize', buildFloorplan);

    const setCursorMode = (mode) => {
      const isAction = mode === 'action';
      const isCard = mode === 'card';
      cursorCoreRef.current?.classList.toggle('is-action', isAction);
      cursorRingRef.current?.classList.toggle('is-action', isAction);
      cursorCoreRef.current?.classList.toggle('is-card', isCard);
      cursorRingRef.current?.classList.toggle('is-card', isCard);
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
        if (e.target?.closest?.('a, button, [role="tab"], .lp-command-bar')) {
          setCursorMode('action');
        } else if (e.target?.closest?.('.lp-showcase-card, .lp-pipeline-card')) {
          setCursorMode('card');
        } else {
          setCursorMode('idle');
        }
      }

      const heroRect = heroRef.current?.getBoundingClientRect();
      if (!heroRect || vy < heroRect.top || vy > heroRect.bottom) {
        pointer.active = false;
        return;
      }
      const x = vx - heroRect.left;
      const y = vy - heroRect.top;
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;

      // 电子束探针扫过过孔时实时向对应金属总线注入信号光包
      if (!reducedMotion) {
        const now = performance.now();
        for (let i = 0; i < vias.length; i++) {
          const v = vias[i];
          const d = Math.hypot(v.x - x, v.y - y);
          if (d < 54) {
            v.glow = Math.max(v.glow, 1 - d / 54);
            const route = routes[v.routeIdx];
            if (route && now - route.lastInject > 420) {
              route.lastInject = now;
              route.glow = Math.max(route.glow, 0.9);
              spawnPacketOnRoute(v.routeIdx, Math.random() > 0.5 ? 1 : -1, true);
            }
          }
        }
      }
    };

    const onPointerDown = (e) => {
      const heroRect = heroRef.current?.getBoundingClientRect();
      if (heroRect && e.clientY >= heroRect.top && e.clientY <= heroRect.bottom) {
        const x = e.clientX - heroRect.left;
        const y = e.clientY - heroRect.top;
        pulses.push({
          x, y,
          r: 8,
          maxR: Math.hypot(width, height) * 0.78,
          speed: 13,
          strength: 1,
        });
        if (pulses.length > 4) pulses.shift();
        if (!reducedMotion && routes.length) {
          for (let k = 0; k < 5; k++) {
            const rIdx = Math.floor(Math.random() * routes.length);
            spawnPacketOnRoute(rIdx, Math.random() > 0.5 ? 1 : -1, true);
          }
        }
      }
      cursorCoreRef.current?.classList.add('is-down');
      cursorRingRef.current?.classList.add('is-down');
    };

    const onPointerUp = () => {
      cursorCoreRef.current?.classList.remove('is-down');
      cursorRingRef.current?.classList.remove('is-down');
    };

    const onPointerLeave = () => {
      pointer.active = false;
      cursorCoreRef.current?.classList.remove('is-visible');
      cursorRingRef.current?.classList.remove('is-visible');
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave);

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      // 弹簧阻尼更新光刻外环位置（使用视口坐标，整页流畅跟随）
      if (finePointer && !reducedMotion && ringPos.init && cursorRingRef.current) {
        ringPos.x += (viewPointer.x - ringPos.x) * 0.19;
        ringPos.y += (viewPointer.y - ringPos.y) * 0.19;
        cursorRingRef.current.style.transform = `translate3d(${ringPos.x.toFixed(1)}px, ${ringPos.y.toFixed(1)}px, 0)`;
      }

      // EUV 斜向光刻曝光扫描光束（每周期轻柔掠过整张芯片版图）
      scanPhase += 0.0042;
      if (scanPhase > 1.75) scanPhase = -0.35;
      const scanX = scanPhase * (width + height * 0.45);
      if (scanPhase > -0.2 && scanPhase < 1.25) {
        const beamGrad = ctx.createLinearGradient(scanX - 110, 0, scanX + 110, height * 0.35);
        beamGrad.addColorStop(0, 'rgba(0, 122, 255, 0)');
        beamGrad.addColorStop(0.5, 'rgba(0, 122, 255, 0.045)');
        beamGrad.addColorStop(1, 'rgba(202, 138, 4, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(scanX - 90, 0);
        ctx.lineTo(scanX + 90, 0);
        ctx.lineTo(scanX - height * 0.35 + 90, height);
        ctx.lineTo(scanX - height * 0.35 - 90, height);
        ctx.closePath();
        ctx.fill();
      }

      // 更新全局时钟脉冲波
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        p.r += p.speed;
        p.strength = Math.max(0, 1 - p.r / p.maxR);
        if (p.r >= p.maxR) pulses.splice(i, 1);
      }

      // ── 1. 极淡微米光刻坐标系十字栅格（仅在光标附近柔和显影）──
      if (pointer.active) {
        const probeR = 230;
        const sx = Math.max(0, Math.floor((pointer.x - probeR) / GRID) * GRID);
        const ex = Math.min(width, Math.ceil((pointer.x + probeR) / GRID) * GRID);
        const sy = Math.max(0, Math.floor((pointer.y - probeR) / GRID) * GRID);
        const ey = Math.min(height, Math.ceil((pointer.y + probeR) / GRID) * GRID);
        ctx.lineWidth = 0.75;
        for (let x = sx; x <= ex; x += GRID) {
          for (let y = sy; y <= ey; y += GRID) {
            const d = Math.hypot(x - pointer.x, y - pointer.y);
            if (d < probeR) {
              const s = 1 - d / probeR;
              ctx.strokeStyle = `rgba(0, 122, 255, ${s * s * 0.24})`;
              ctx.beginPath();
              ctx.moveTo(x - 3, y);
              ctx.lineTo(x + 3, y);
              ctx.moveTo(x, y - 3);
              ctx.lineTo(x, y + 3);
              ctx.stroke();
            }
          }
        }
      }

      // ── 2. 绘制芯片 IP 宏模块（Die Floorplan Blocks）──
      ctx.font = '600 9.5px "JetBrains Mono", ui-monospace, Menlo, monospace';
      for (let i = 0; i < macros.length; i++) {
        const m = macros[i];
        const cx = m.x + m.w * 0.5;
        const cy = m.y + m.h * 0.5;
        let hoverBoost = 0;
        if (pointer.active) {
          const d = Math.hypot(cx - pointer.x, cy - pointer.y);
          if (d < 260) hoverBoost = (1 - d / 260) * 0.9;
        }
        for (let p = 0; p < pulses.length; p++) {
          const pl = pulses[p];
          const band = Math.abs(Math.hypot(cx - pl.x, cy - pl.y) - pl.r);
          if (band < 70) hoverBoost = Math.max(hoverBoost, (1 - band / 70) * pl.strength);
        }
        // EUV 光刻扫描束掠过宏模块时柔和泛亮
        const diagX = scanX - cy * 0.35;
        const beamDist = Math.abs(cx - diagX);
        if (beamDist < 95) hoverBoost = Math.max(hoverBoost, (1 - beamDist / 95) * 0.48);
        m.glow += (hoverBoost - m.glow) * 0.14;

        const { r, g, b } = m.color;
        const gAlpha = m.glow;

        // 宏模块微填充与精细虚实描边
        ctx.fillStyle = gAlpha > 0.04
          ? `rgba(${r}, ${g}, ${b}, ${0.015 + gAlpha * 0.055})`
          : 'rgba(20, 20, 19, 0.014)';
        ctx.strokeStyle = gAlpha > 0.04
          ? `rgba(${r}, ${g}, ${b}, ${0.12 + gAlpha * 0.36})`
          : 'rgba(20, 20, 19, 0.075)';
        ctx.lineWidth = gAlpha > 0.15 ? 1.15 : 0.85;
        ctx.beginPath();
        ctx.roundRect(m.x, m.y, m.w, m.h, 8);
        ctx.fill();
        ctx.stroke();

        // 内部微电路门阵列纹理线（极细）
        ctx.strokeStyle = gAlpha > 0.08
          ? `rgba(${r}, ${g}, ${b}, ${0.06 + gAlpha * 0.12})`
          : 'rgba(20, 20, 19, 0.032)';
        ctx.lineWidth = 0.6;
        const stripeStep = 14;
        for (let sx = m.x + 14; sx < m.x + m.w - 10; sx += stripeStep) {
          ctx.beginPath();
          ctx.moveTo(sx, m.y + 22);
          ctx.lineTo(sx, m.y + m.h - 10);
          ctx.stroke();
        }

        // 模块左上角光刻丝印标签（如 IR_CORE / FIFO_16x8）与右上角状态 LED 心跳灯
        ctx.fillStyle = gAlpha > 0.08
          ? `rgba(${r}, ${g}, ${b}, ${0.42 + gAlpha * 0.52})`
          : 'rgba(20, 20, 19, 0.24)';
        ctx.fillText(m.label, m.x + 10, m.y + 15);

        ctx.fillStyle = gAlpha > 0.12
          ? `rgba(${r}, ${g}, ${b}, ${0.55 + gAlpha * 0.45})`
          : 'rgba(20, 20, 19, 0.16)';
        ctx.beginPath();
        ctx.arc(m.x + m.w - 11, m.y + 12, gAlpha > 0.15 ? 2.6 : 1.7, 0, Math.PI * 2);
        ctx.fill();
      }

      // ── 3. 绘制 45°/90° 芯片金属互连走线（Metal Interconnects）──
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < routes.length; i++) {
        const rt = routes[i];
        rt.glow *= 0.94;
        const { r, g, b } = rt.color;
        ctx.strokeStyle = rt.glow > 0.04
          ? `rgba(${r}, ${g}, ${b}, ${0.12 + rt.glow * 0.44})`
          : 'rgba(20, 20, 19, 0.068)';
        ctx.lineWidth = rt.glow > 0.1 ? 1.35 : 0.9;
        ctx.beginPath();
        ctx.moveTo(rt.pts[0].x, rt.pts[0].y);
        for (let k = 1; k < rt.pts.length; k++) {
          ctx.lineTo(rt.pts[k].x, rt.pts[k].y);
        }
        ctx.stroke();
      }

      // ── 4. 绘制过孔焊盘（Via Pads）──
      for (let i = 0; i < vias.length; i++) {
        const v = vias[i];
        let pGlow = 0;
        if (pointer.active) {
          const d = Math.hypot(v.x - pointer.x, v.y - pointer.y);
          if (d < 160) pGlow = (1 - d / 160) * 0.85;
        }
        for (let p = 0; p < pulses.length; p++) {
          const pl = pulses[p];
          const band = Math.abs(Math.hypot(v.x - pl.x, v.y - pl.y) - pl.r);
          if (band < 48) pGlow = Math.max(pGlow, (1 - band / 48) * pl.strength);
        }
        v.glow = Math.max(v.glow * 0.92, pGlow);
        const { r, g, b } = v.color;
        ctx.fillStyle = '#f7f6f2';
        ctx.strokeStyle = v.glow > 0.06
          ? `rgba(${r}, ${g}, ${b}, ${0.28 + v.glow * 0.7})`
          : 'rgba(20, 20, 19, 0.14)';
        ctx.lineWidth = v.glow > 0.2 ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.arc(v.x, v.y, 2.3 + v.glow * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // ── 5. 沿芯片总线高速游走的时钟/数据信号光包 ──
      if (!reducedMotion) {
        if (packets.length < 14 && routes.length && Math.random() < 0.08) {
          const rIdx = Math.floor(Math.random() * routes.length);
          spawnPacketOnRoute(rIdx, Math.random() > 0.5 ? 1 : -1, false);
        }

        for (let i = packets.length - 1; i >= 0; i--) {
          const pk = packets[i];
          const rt = routes[pk.routeIdx];
          if (!rt) {
            packets.splice(i, 1);
            continue;
          }
          pk.t += pk.speed * pk.dir;
          if (pk.t > 1 || pk.t < 0) {
            // 信号抵达目标 IP 模块时，微微点亮该模块
            const destIdx = pk.dir > 0 ? rt.toMacro : rt.fromMacro;
            if (macros[destIdx]) macros[destIdx].glow = Math.max(macros[destIdx].glow, pk.boost ? 0.95 : 0.45);
            packets.splice(i, 1);
            continue;
          }
          const head = samplePolyline(rt, pk.t);
          const tail = samplePolyline(rt, pk.t - pk.dir * (pk.boost ? 0.14 : 0.09));
          const { r, g, b } = pk.color;

          // 信号尾迹渐变光束
          const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
          grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
          grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${pk.boost ? 0.9 : 0.62})`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = pk.boost ? 2.4 : 1.7;
          ctx.beginPath();
          ctx.moveTo(tail.x, tail.y);
          ctx.lineTo(head.x, head.y);
          ctx.stroke();

          // 信号光点头部
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${pk.boost ? 0.95 : 0.78})`;
          ctx.beginPath();
          ctx.arc(head.x, head.y, pk.boost ? 2.8 : 2.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // ── 6. 点击时钟同步脉冲环（八角形晶圆轮廓波）──
      for (let p = 0; p < pulses.length; p++) {
        const pl = pulses[p];
        ctx.strokeStyle = `rgba(0, 122, 255, ${pl.strength * 0.28})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(202, 138, 4, ${pl.strength * 0.18})`;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(pl.x, pl.y, Math.max(0, pl.r - 14), 0, Math.PI * 2);
        ctx.stroke();
      }

      if (!reducedMotion) {
        rafId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      window.removeEventListener('resize', buildFloorplan);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointerleave', onPointerLeave);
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

        {/* 右侧极简操作导航（严格保留原有 link 名称与行为） */}
        <div className="hidden md:flex items-center gap-7">
          <a
            href="#config"
            onClick={(e) => { e.preventDefault(); setActiveNav('config'); onConfigAPI?.(); }}
            className={`lp-nav-link ${activeNav === 'config' ? 'is-active' : ''}`}
          >
            {t.configAPI}
          </a>
          <a
            href="#contact"
            onClick={(e) => { e.preventDefault(); setActiveNav('contact'); onContact?.(); }}
            className={`lp-nav-link ${activeNav === 'contact' ? 'is-active' : ''}`}
          >
            {t.contact}
          </a>
          <button
            type="button"
            onClick={() => { toggleLang(); setActiveNav('lang'); }}
            className={`lp-nav-link inline-flex items-center gap-1.5 ${activeNav === 'lang' ? 'is-active' : ''}`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{t.langLabel}</span>
          </button>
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
        <h1 className="lp-hero-title">
          <span className="lp-hero-title-inner">
            <span className="lp-hero-brand">NexusRTL</span>
            <span className="lp-hero-copilot">Copilot</span>
          </span>
        </h1>

        <p className="lp-hero-subtitle lp-serif">{t.subtitle}</p>

        {/* GitHub Clone 快捷命令栏（滑动胶囊滑块 + 一键复制） */}
        <div className="lp-command-wrap">
          <div className="lp-segment" role="tablist" aria-label="GitHub clone protocol">
            <span
              className="lp-segment-thumb"
              style={{ transform: `translateX(${cloneIdx * 100}%)` }}
              aria-hidden="true"
            />
            {CLONE_TABS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={cloneIdx === idx}
                className={`lp-segment-btn ${cloneIdx === idx ? 'is-active' : ''}`}
                onClick={() => { setCloneIdx(idx); setCopiedCmd(false); }}
              >
                {item.label}
              </button>
            ))}
          </div>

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
            <div className="lp-showcase-visual">
              <div className="lp-art-backdrop lp-art-celadon" />
              <img src="/背景.jpg" alt="" className="lp-art-ink-img" draggable={false} />
              <div className="lp-art-grid" />

              <div className="lp-mac-window">
                <div className="lp-mac-bar">
                  <span className="lp-mac-dot" style={{ background: '#ff5f56' }} />
                  <span className="lp-mac-dot" style={{ background: '#ffbd2e' }} />
                  <span className="lp-mac-dot" style={{ background: '#27c93f' }} />
                  <span className="lp-mac-title lp-mono">uart_tx · Hardware IR Inspector</span>
                </div>
                <div className="lp-mac-body">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-[11.5px] font-semibold text-[#181816] flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-[#007aff]" />
                      Interface Definition
                    </span>
                    <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-blue-50 text-[#007aff] font-medium">4 signals</span>
                  </div>
                  <div className="rounded-xl border border-black/5 overflow-hidden text-[11px] lp-mono">
                    <div className="grid grid-cols-4 bg-[#f7f7f5] px-2.5 py-1.5 text-[#8c8a82] font-medium">
                      <span>Signal</span><span>Width</span><span>Dir</span><span>Domain</span>
                    </div>
                    {[
                      ['clk', '1', 'input', 'sys_clk'],
                      ['rst_n', '1', 'input', 'async_low'],
                      ['tx_valid', '1', 'input', 'sys_clk'],
                      ['tx_data', '[7:0]', 'input', 'unsigned'],
                    ].map(([sig, w, dir, dom], rowIdx) => (
                      <div key={sig} className={`lp-ir-row grid grid-cols-4 px-2.5 py-1.5 border-t border-black/5 text-[#181816] ${scanRow === rowIdx ? 'is-scanning' : ''}`}>
                        <span className="font-semibold text-[#007aff]">{sig}</span>
                        <span>{w}</span>
                        <span className="text-emerald-700">{dir}</span>
                        <span className="text-[#575651]">{dom}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lp-callout-float lp-callout-blue">4D Hardware IR</div>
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

          {/* Card 2: 左文右图 — Static Check & Auto-Fix */}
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

            <div className="lp-showcase-visual">
              <div className="lp-art-backdrop lp-art-ochre" />
              <img src="/背景.jpg" alt="" className="lp-art-ink-img" draggable={false} />
              <div className="lp-art-grid" />

              <div className="lp-mac-window">
                <div className="lp-mac-bar">
                  <span className="lp-mac-dot" style={{ background: '#ff5f56' }} />
                  <span className="lp-mac-dot" style={{ background: '#ffbd2e' }} />
                  <span className="lp-mac-dot" style={{ background: '#27c93f' }} />
                  <span className="lp-mac-title lp-mono">Static Checker · Pre-RTL Gate</span>
                </div>
                <div className="lp-mac-body space-y-2.5">
                  <div className="rounded-xl p-2.5 bg-amber-50/90 border border-amber-200/80">
                    <div className="flex items-center justify-between text-[11.5px] font-semibold text-amber-900">
                      <span>Warning · Width Mismatch</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-200/70">IR-CHK-04</span>
                    </div>
                    <p className="text-[11px] text-amber-800/90 mt-1 mb-0 leading-relaxed">
                      Output `sum` is 8-bit while `a[7:0] + b[7:0]` requires 9-bit carry bit.
                    </p>
                  </div>
                  <div className="lp-heal-badge rounded-xl p-2.5 bg-emerald-50/90 border border-emerald-200/80 flex items-center justify-between">
                    <div className="text-[11.5px] text-emerald-900 font-medium flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Updated `sum` width to `[8:0]` · Check Passed</span>
                    </div>
                    <span className="text-[10.5px] font-bold text-emerald-700 lp-mono">0 FATAL</span>
                  </div>
                  <div className="text-[11px] lp-mono text-[#6e6d68] pt-1 flex items-center justify-between">
                    <span>FSM Reachability · CDC · Latch</span>
                    <span className="text-emerald-600 font-semibold">Verified ✓</span>
                  </div>
                </div>
              </div>

              <div className="lp-callout-float lp-callout-amber lp-mono">auto-fix defects</div>
            </div>
          </article>

          {/* Card 3: 左图右文 — RTL to Simulation Loop */}
          <article className="lp-showcase-card lp-reveal" onMouseMove={handleShowcaseMove} onMouseLeave={handleShowcaseLeave}>
            <div className="lp-showcase-visual">
              <div className="lp-art-backdrop lp-art-indigo" />
              <img src="/背景.jpg" alt="" className="lp-art-ink-img" draggable={false} />
              <div className="lp-art-grid" />

              <div className="lp-mac-window">
                <div className="lp-mac-bar">
                  <span className="lp-mac-dot" style={{ background: '#ff5f56' }} />
                  <span className="lp-mac-dot" style={{ background: '#ffbd2e' }} />
                  <span className="lp-mac-dot" style={{ background: '#27c93f' }} />
                  <span className="lp-mac-title lp-mono">src/uart_tx.sv · Waveform Preview</span>
                </div>
                <div className="lp-mac-body space-y-3">
                  <pre className="m-0 p-2.5 rounded-xl bg-[#18181b] text-[#e4e4e7] text-[10.5px] leading-relaxed lp-mono overflow-hidden">
                    <span className="text-sky-400">module</span> <span className="text-emerald-400">uart_tx</span> #(parameter CLK_FREQ = 50_000_000) ({'\n'}
                    {'  '}<span className="text-sky-400">input  logic</span>       clk, rst_n, tx_valid,{'\n'}
                    {'  '}<span className="text-sky-400">input  logic</span> [7:0] tx_data,{'\n'}
                    {'  '}<span className="text-sky-400">output logic</span>       tx_out, tx_busy{'\n'}
                    );
                  </pre>

                  {/* 动态数字逻辑波形展示 + 示波器扫描游标线 */}
                  <div className="rounded-xl bg-[#f7f7f5] border border-black/5 p-2.5">
                    <div className="flex items-center justify-between text-[10.5px] text-[#575651] mb-1.5 lp-mono">
                      <span className="flex items-center gap-1.5 font-semibold"><Activity className="w-3 h-3 text-emerald-600" />Simulation Waveform</span>
                      <span className="text-emerald-700 font-semibold">115200 baud · PASS</span>
                    </div>
                    <svg viewBox="0 0 360 54" className="w-full h-[50px]" aria-hidden="true">
                      <text x="2" y="13" fontSize="8.5" fill="#6e6d68" fontFamily="monospace">clk</text>
                      <path className="lp-wave-path" d="M36 14 H52 V4 H68 V14 H84 V4 H100 V14 H116 V4 H132 V14 H148 V4 H164 V14 H180 V4 H196 V14 H212 V4 H228 V14 H244 V4 H260 V14 H276 V4 H292 V14 H308 V4 H324 V14 H348" fill="none" stroke="#007aff" strokeWidth="1.5" />
                      <text x="2" y="31" fontSize="8.5" fill="#6e6d68" fontFamily="monospace">valid</text>
                      <path className="lp-wave-path" d="M36 32 H76 V22 H124 V32 H348" fill="none" stroke="#059669" strokeWidth="1.6" />
                      <text x="2" y="49" fontSize="8.5" fill="#6e6d68" fontFamily="monospace">tx</text>
                      <path className="lp-wave-path" d="M36 40 H92 V50 H128 V40 H164 V50 H218 V40 H266 V50 H302 V40 H348" fill="none" stroke="#d97706" strokeWidth="1.6" />
                      <line className="lp-wave-cursor" x1="38" y1="2" x2="38" y2="52" stroke="#007aff" strokeWidth="1.2" strokeDasharray="3 2" />
                    </svg>
                  </div>
                </div>
              </div>

              <div className="lp-callout-float lp-callout-emerald lp-mono">PASS · 0 Errors</div>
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

      {/* ── Section 3: Closing CTA Banner ── */}
      <section className="lp-section pt-4 pb-20">
        <div className="lp-closing lp-reveal">
          <h2 className="text-2xl md:text-4xl font-semibold tracking-tight mb-3 relative z-10">{t.closingTitle}</h2>
          <p className="text-sm md:text-base text-white/70 max-w-xl mx-auto mb-8 leading-relaxed relative z-10">{t.closingDesc}</p>
          <div className="flex flex-wrap items-center justify-center gap-3.5 relative z-10">
            <button
              type="button"
              onClick={handleStart}
              className="lp-closing-btn"
              onMouseMove={handleMagneticMove}
              onMouseLeave={handleMagneticLeave}
            >
              <Rocket className="w-4 h-4" />
              <span>{t.closingCta}</span>
            </button>
            <button
              type="button"
              onClick={() => onDocs?.()}
              className="inline-flex items-center justify-center gap-2 h-[46px] px-6 rounded-full border border-white/20 text-white/90 text-sm font-medium hover:bg-white/10 transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              <span>{t.docs}</span>
            </button>
          </div>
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

      <ModelStatus isAuthenticated={isAuthenticated} modelName={modelName} />

      {showTip && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 bg-white/85 backdrop-blur-xl border border-black/10 rounded-full shadow-lg text-sm text-[#141413] font-medium">
          {t.tipConfig}
        </div>
      )}
    </div>
  );
}
