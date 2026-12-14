import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BookOpen, Check, Copy, Cpu, Download,
  FolderOpen, Globe, Info, Layers, Menu, Play, Rocket, Search, Settings,
  ShieldCheck, Sparkles, Terminal, Trash2, Wand2, X
} from 'lucide-react';
import './DocsPage.css';

const NAV_GROUPS = [
  {
    group: '起步与配置',
    items: [
      { id: 'quickstart', num: '01', title: '快速上手与 API 配置', keywords: 'api key byok deepseek openai anthropic 模型 协议 配置 隐私' },
      { id: 'workspace', num: '02', title: '工作区总览与模式', keywords: '步骤条 阶段 nexus 流程 直接生成 rtl 语言 verilog systemverilog' },
    ],
  },
  {
    group: '核心设计流水线',
    items: [
      { id: 'nl-spec', num: '03', title: '自然语言需求输入', keywords: '提示词 txt 导入 语音 暂停 继续 换一批 示例' },
      { id: 'ir-panel', num: '04', title: '四维 Hardware IR 与导出', keywords: 'ir 面板 接口 fsm 时序 数据流 约束 导出 长图片 png json 问号' },
      { id: 'static-check', num: '05', title: '静态缺陷检查与自愈', keywords: '静态检查 致命错误 警告 一键修复 撤销 跳转 复制全部 忽略' },
      { id: 'rtl-sim', num: '06', title: 'RTL、Testbench 与仿真', keywords: '代码生成 流式 testbench iverilog 仿真 波形 vcd 下载' },
    ],
  },
  {
    group: '工程管理与技巧',
    items: [
      { id: 'projects', num: '07', title: '项目文件夹与最近删除', keywords: '侧边栏 项目 文件夹 多对话 临时对话 资源管理器 搜索 置顶 恢复 回收站' },
      { id: 'assistant', num: '08', title: 'AI 硬件助手与快捷键', keywords: 'ai 助手 问答 快捷键 键盘' },
      { id: 'tips', num: '09', title: '设置与高质量 Prompt 技巧', keywords: '主题 深色 浅色 双语 存储目录 prompt 技巧 最佳实践' },
    ],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap(g => g.items);

const EXAMPLE_PROMPT = `设计一个 UART 发送模块 uart_tx：
- 系统时钟 clk（50MHz，上升沿触发），低电平异步复位 rst_n
- 输入 8 位无符号数据 tx_data[7:0] 与发送使能 tx_valid，输出串行脚 tx_out 与忙信号 tx_busy
- 波特率固定 115200（1 位起始位、8 位数据位 LSB 先发、1 位停止位、无校验）
- 空闲态 tx_out 保持高电平，发送期间忽略新的 tx_valid 请求`;

export default function DocsPage({ onBack, onEnterWorkspace, onConfigAPI, onContact, lang = 'zh', onLanguage }) {
  const [activeId, setActiveId] = useState('quickstart');
  const [query, setQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return NAV_GROUPS;
    return NAV_GROUPS.map(g => ({
      ...g,
      items: g.items.filter(item =>
        item.title.toLowerCase().includes(q) || item.keywords.toLowerCase().includes(q)
      ),
    })).filter(g => g.items.length > 0);
  }, [query]);

  // 滚动自动高亮当前阅读章节（Scroll-Spy）
  useEffect(() => {
    const sections = ALL_ITEMS.map(item => document.getElementById(item.id)).filter(Boolean);
    if (!sections.length || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver(
      entries => {
        const visible = entries
          .filter(entry => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-84px 0px -62% 0px', threshold: 0.05 }
    );
    sections.forEach(sec => observer.observe(sec));
    return () => observer.disconnect();
  }, []);

  const jumpTo = (id) => {
    setActiveId(id);
    setMobileNavOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard?.writeText(EXAMPLE_PROMPT);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="docs-root">
      {/* 顶部毛玻璃导航栏 */}
      <header className="docs-header">
        <div className="docs-header-left">
          <button
            type="button"
            className="docs-mobile-nav-btn"
            aria-label="打开文档目录"
            onClick={() => setMobileNavOpen(v => !v)}
          >
            {mobileNavOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
          <button type="button" onClick={onBack} className="docs-back-btn">
            <ArrowLeft size={14} />
            <span>返回首页</span>
          </button>
          <span className="docs-brand-sep hidden sm:inline-block" aria-hidden="true" />
          <span className="docs-brand-mark hidden sm:inline-flex">
            <span>NexusRTL</span>
            <span className="docs-badge-pill">DOCS</span>
          </span>
        </div>

        <div className="docs-search-wrap">
          <Search size={14} className="docs-search-icon" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="搜索功能、导出、仿真、快捷键…"
            className="docs-search-input"
            aria-label="搜索文档目录"
          />
          {query && (
            <button type="button" className="docs-search-clear" onClick={() => setQuery('')} aria-label="清空搜索">
              <X size={12} />
            </button>
          )}
        </div>

        <div className="docs-header-actions">
          {onLanguage && (
            <button
              type="button"
              className="docs-ghost-btn hidden sm:inline-flex"
              onClick={() => onLanguage(lang === 'zh' ? 'en' : 'zh')}
              title="切换界面语言"
            >
              <Globe size={14} />
              <span>{lang === 'zh' ? 'EN' : '中文'}</span>
            </button>
          )}
          {onConfigAPI && (
            <button type="button" className="docs-ghost-btn hidden md:inline-flex" onClick={onConfigAPI}>
              <Settings size={14} />
              <span>配置 API</span>
            </button>
          )}
          {onEnterWorkspace && (
            <button type="button" className="docs-primary-btn" onClick={onEnterWorkspace}>
              <Rocket size={13.5} />
              <span>进入工作区</span>
            </button>
          )}
        </div>
      </header>

      <div className="docs-shell">
        {/* 左侧章节导航 */}
        <aside className={`docs-sidebar ${mobileNavOpen ? 'is-mobile-open' : ''}`} aria-label="文档目录">
          {filteredGroups.length > 0 ? filteredGroups.map(group => (
            <div key={group.group} className="docs-nav-group">
              <div className="docs-nav-group-title">{group.group}</div>
              <div className="docs-nav-list">
                {group.items.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className={`docs-nav-item ${activeId === item.id ? 'is-active' : ''}`}
                    onClick={() => jumpTo(item.id)}
                  >
                    <span className="docs-nav-num">{item.num}</span>
                    <span className="truncate">{item.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )) : (
            <p className="text-xs px-3 text-slate-400">未找到匹配章节，请尝试其他关键词。</p>
          )}
        </aside>

        {/* 中央正文阅读区 */}
        <main className="docs-main">
          <div className="docs-hero">
            <div className="docs-hero-eyebrow">
              <BookOpen size={13} />
              <span>NEXUSRTL DOCUMENTATION · V2.6</span>
            </div>
            <h1 className="docs-hero-title docs-serif">NexusRTL Copilot 使用文档</h1>
            <p className="docs-hero-desc">
              以四维结构化硬件中间表示（Hardware IR）为核心的芯片前端自动化设计平台完整指南——涵盖模型配置、IR 建模与导出、静态门控自愈、RTL / Testbench 生成与仿真闭环。
            </p>
            <div className="docs-meta-row docs-mono">
              <span className="docs-meta-chip">作者：Zowie Zhang</span>
              <span>·</span>
              <span className="docs-meta-chip">更新日期：2026-12-07</span>
              <span>·</span>
              <span className="docs-meta-chip">Web / Docker / Render 全端适用</span>
            </div>

            {/* 四步核心流程速览 */}
            <div className="docs-flow-strip">
              {[
                ['01', '需求输入', '自然语言 / TXT / 语音', 'nl-spec'],
                ['02', '四维 IR 建模', '表格精编 · PNG/JSON 导出', 'ir-panel'],
                ['03', '静态门控自愈', '零 Token 检错 · AI 修复', 'static-check'],
                ['04', 'RTL 与仿真', 'SV 代码 · TB 自检波形', 'rtl-sim'],
              ].map(([no, title, desc, target]) => (
                <button key={no} type="button" className="docs-flow-step" onClick={() => jumpTo(target)}>
                  <div className="docs-flow-no">STEP {no}</div>
                  <strong>{title}</strong>
                  <span>{desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* ── 01 快速上手与 API 配置 ── */}
          <section id="quickstart" className="docs-section">
            <div className="docs-section-kicker"><Settings size={13} /><span>01 · GETTING STARTED</span></div>
            <h2>快速上手与 API 配置</h2>
            <p>
              NexusRTL 采用 <strong>BYOK（Bring Your Own Key）</strong> 架构：你可以自由接入任何兼容 OpenAI、OpenAI Responses 或 Anthropic Messages 协议的大模型服务商，平台不绑定特定厂商。
            </p>

            <ol className="docs-steps">
              <li>
                <span className="docs-step-idx">1</span>
                <div>
                  <strong>打开模型设置</strong>：在首页右上角点击 <strong>「配置 API」</strong>，或在工作区按快捷键 <kbd className="docs-kbd">Ctrl / ⌘ + ,</kbd> 打开设置并切至「模型与 API」标签。
                </div>
              </li>
              <li>
                <span className="docs-step-idx">2</span>
                <div>
                  <strong>选择预设或自定义端点</strong>：顶部提供主流服务商快捷预设（DeepSeek、OpenAI、硅基流动、阿里百炼、智谱、Moonshot、OpenRouter、Ollama 等），也可填入任意兼容接口的 <code>Base URL</code> 与 API 协议类型。
                </div>
              </li>
              <li>
                <span className="docs-step-idx">3</span>
                <div>
                  <strong>填写 Key 并验证模型</strong>：输入你的 <code>API Key</code> 后可自动拉取或手动输入模型名称；点击 <strong>「验证并保存」</strong>，通过连接检测后即可进入工作区开始设计。
                </div>
              </li>
            </ol>

            <div className="docs-callout is-tip">
              <Info size={16} className="docs-callout-icon" />
              <div>
                <strong>隐私与密钥安全</strong>：你的 <code>API Key</code> 与本地会话历史仅保存在当前浏览器的 <code>localStorage</code> 中，后端不落盘、不建库，公网访问者彼此完全隔离。
              </div>
            </div>
          </section>

          {/* ── 02 工作区总览与模式 ── */}
          <section id="workspace" className="docs-section">
            <div className="docs-section-kicker"><Cpu size={13} /><span>02 · WORKSPACE OVERVIEW</span></div>
            <h2>工作区总览与生成模式</h2>
            <p>
              进入工作区后，界面由三大协同区域构成：<strong>左侧项目文件夹树边栏</strong>、<strong>中央工程对话与流水线时间轴</strong>，以及可按需展开的 <strong>右侧四维 Hardware IR 检查器</strong>。
            </p>

            <div className="docs-card-grid">
              <div className="docs-info-card">
                <div className="docs-info-card-head"><Layers size={15} className="text-[#007aff]" /><span>Nexus 流程（推荐）</span></div>
                <p>遵循 <code>NL Spec → 四维 IR 建模 → 静态检查门控 → RTL &amp; TB 生成</code> 完整闭环，先审后写，大幅降低大模型硬件幻觉与隐性 Bug。</p>
              </div>
              <div className="docs-info-card">
                <div className="docs-info-card-head"><Sparkles size={15} className="text-[#b48d49]" /><span>直接生成 RTL</span></div>
                <p>适合快速原型验证或简单组合逻辑：跳过 IR 与静态检查阶段，直接流式输出 Verilog 或 SystemVerilog 代码，并支持一键生成 Testbench。</p>
              </div>
            </div>

            <p>
              工作区顶栏中央实时显示四阶段胶囊进度条（<code>NL Spec → IR 建模 → 静态检查 → RTL 生成</code>），右上角 <strong>IR 按钮</strong> 可随时展开或折叠右侧 Hardware IR 面板。
            </p>
          </section>

          {/* ── 03 自然语言需求输入 ── */}
          <section id="nl-spec" className="docs-section">
            <div className="docs-section-kicker"><Terminal size={13} /><span>03 · NL SPECIFICATION</span></div>
            <h2>自然语言需求输入</h2>
            <p>
              在中央悬浮输入框中用自然语言描述目标数字电路的功能、接口位宽、时钟复位与协议要求即可启动建模。输入框工具栏支持多种高效交互：
            </p>

            <div className="docs-table-wrap">
              <table className="docs-table">
                <thead>
                  <tr>
                    <th style={{ width: '26%' }}>控件</th>
                    <th>功能说明</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong><code>+</code> 导入 TXT 提示词</strong></td>
                    <td>选择本地纯文本 <code>.txt</code> 规格文档（上限 1 MB，自动校验 UTF-8 编码），导入后可在输入框内二次微调再发送。</td>
                  </tr>
                  <tr>
                    <td><strong>模型与流程切换器</strong></td>
                    <td>无需离开工作区即可切换当前对话使用的服务商 / 模型，或在「Nexus 流程」与「直接生成」间切换。</td>
                  </tr>
                  <tr>
                    <td><strong>语音输入</strong></td>
                    <td>点击麦克风图标使用浏览器语音识别口述硬件需求，实时转文字填入输入框。</td>
                  </tr>
                  <tr>
                    <td><strong>示例蓝图 &amp; 换一批</strong></td>
                    <td>空状态下提供精选数字电路示例，点击即载入；点击右下角「换一批」随机刷新新示例。</td>
                  </tr>
                  <tr>
                    <td><strong>暂停 / 继续运行</strong></td>
                    <td>AI 推导、静态检查或代码生成期间，可点击停止按钮随时中断，稍后点击消息卡片上的「继续运行」无缝恢复。</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ── 04 四维 Hardware IR 与导出 ── */}
          <section id="ir-panel" className="docs-section">
            <div className="docs-section-kicker"><Layers size={13} /><span>04 · 4D HARDWARE IR</span></div>
            <h2>四维 Hardware IR 面板与双格式导出</h2>
            <p>
              自然语言解析完成后，右侧自动展开 <strong>Hardware IR</strong> 检查器。IR 是你与模型之间的精确设计契约——你可以直接点击任意单元格编辑数值，修改即时生效并同步影响后续检查与代码生成。
            </p>

            <div className="docs-table-wrap">
              <table className="docs-table">
                <thead>
                  <tr>
                    <th style={{ width: '24%' }}>维度 / 模块</th>
                    <th>可编辑内容说明</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>模块名</strong></td>
                    <td>顶层 Verilog / SystemVerilog 模块标识符（如 <code>uart_tx</code>、<code>fifo_async</code>）。</td>
                  </tr>
                  <tr>
                    <td><strong>① 接口定义</strong></td>
                    <td>所有端口的信号名、位宽、方向（<code>input / output / inout</code>）、符号类型（有符号 / 无符号 / 未指定）与跨时钟域（CDC）属性。</td>
                  </tr>
                  <tr>
                    <td><strong>② 时序与状态迁移</strong></td>
                    <td>流水线级数、时钟信号与边沿、复位信号与极性、FSM 初始态、各状态输出动作与完整状态转移条件表。</td>
                  </tr>
                  <tr>
                    <td><strong>③ 控制与数据流</strong></td>
                    <td>每个输出与内部信号的触发源、纯语义逻辑表达式与数据通路描述。</td>
                  </tr>
                  <tr>
                    <td><strong>④ 边界约束与注释</strong></td>
                    <td>溢出处理策略、复位初值、极限情况、通用设计注释（Notes）及异常备选逻辑（Exception Logic）。</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h3><Download size={16} className="text-[#007aff]" />双格式导出与快捷提示</h3>
            <div className="docs-card-grid">
              <div className="docs-info-card">
                <div className="docs-info-card-head"><span>导出长图片（PNG）</span></div>
                <p>点击 IR 顶栏 <strong>「导出 → 导出长图片 (PNG)」</strong>，系统以 920px 宽版 2× Retina 高清渲染完整规格长图，<strong>彻底避免窄屏文字截断</strong>，并自动适配当前浅/深色主题与语言。</p>
              </div>
              <div className="docs-info-card">
                <div className="docs-info-card-head"><span>导出结构化 JSON</span></div>
                <p>点击 <strong>「导出 → 导出 JSON (.ir.json)」</strong> 将完整 IR 保存至当前项目 <code>ir/</code> 目录或后端默认目录；此外每个维度卡片右上角的 <code>?</code> 按钮悬停或点击均可查看悬浮说明，支持单表与全量一键复制。</p>
              </div>
            </div>
          </section>

          {/* ── 05 静态缺陷检查与自愈 ── */}
          <section id="static-check" className="docs-section">
            <div className="docs-section-kicker"><ShieldCheck size={13} /><span>05 · STATIC CHECK &amp; SELF-HEALING</span></div>
            <h2>静态缺陷检查与一键自愈</h2>
            <p>
              点击 <strong>「检查」</strong> 后，后端纯 Python 规则引擎 <code>StaticChecker</code> 会以 <strong>零 Token 消耗</strong> 在 IR 层执行 10+ 类确定性硬件规则审计，将隐患拦截在代码生成之前：
            </p>

            <div className="docs-card-grid">
              <div className="docs-info-card">
                <div className="docs-info-card-head"><span className="text-rose-600 dark:text-rose-400">● 致命错误（Fatal）</span></div>
                <p>如输出端口悬空无驱动、关键寄存器缺少复位、非法位宽等。存在致命错误时系统自动锁定「生成 RTL」按钮，必须修复并复检通过后方可继续。</p>
              </div>
              <div className="docs-info-card">
                <div className="docs-info-card-head"><span className="text-amber-600 dark:text-amber-400">● 工程警告（Warning）</span></div>
                <p>如 FSM 不可达状态、未声明有符号性、CDC 缺少同步说明或默认参数确认。你可以选择 AI 修复、手动修改，或标记忽略（生成 RTL 前仍会弹出二次确认）。</p>
              </div>
            </div>

            <h3><Wand2 size={16} className="text-[#b48d49]" />缺陷闭环操作</h3>
            <ol className="docs-steps">
              <li>
                <span className="docs-step-idx">1</span>
                <div>
                  <strong>一键复制全部 / 独立复制</strong>：检查结果标题行右侧新增 <strong>「复制全部」</strong> 按钮，一键按编号汇总所有致命错误与警告（含状态与关联字段）；每张缺陷卡片展开后亦保留各自独立的 <strong>「复制」</strong> 按钮。
                </div>
              </li>
              <li>
                <span className="docs-step-idx">2</span>
                <div>
                  <strong>AI 自动修复与可行性评估</strong>：勾选预设建议或在自定义输入框填写你的设计意图（可先点「分析」让 AI 评估方案可行性），点击提交即可自动更新 IR 并以高亮摘要展示变更项。
                </div>
              </li>
              <li>
                <span className="docs-step-idx">3</span>
                <div>
                  <strong>精准定位与快照撤销</strong>：点击缺陷卡片右上角 <code>→</code> 箭头自动展开并滚动高亮右侧 IR 对应单元格；对 AI 修复结果不满意时，可点击变更卡片上的 <strong>「撤销」</strong> 一键回滚至修复前快照。
                </div>
              </li>
            </ol>
          </section>

          {/* ── 06 RTL、Testbench 与仿真 ── */}
          <section id="rtl-sim" className="docs-section">
            <div className="docs-section-kicker"><Play size={13} /><span>06 · RTL &amp; SIMULATION LOOP</span></div>
            <h2>RTL 生成、Testbench 与仿真闭环</h2>
            <p>
              静态检查通过后，即可一键进入代码生成与仿真验证阶段：
            </p>
            <ol className="docs-steps">
              <li>
                <span className="docs-step-idx">1</span>
                <div>
                  <strong>生成可综合 RTL</strong>：支持选择 <strong>Verilog</strong> 或 <strong>SystemVerilog</strong>，通过 SSE 流式实时输出代码卡片；支持一键复制、折叠预览与下载保存至 <code>src/</code> 目录。
                </div>
              </li>
              <li>
                <span className="docs-step-idx">2</span>
                <div>
                  <strong>生成自检 Testbench</strong>：点击 <strong>「生成 TB」</strong> 自动产出覆盖复位、激励与断言检查的 Testbench（保存至 <code>tb/</code> 目录）。
                </div>
              </li>
              <li>
                <span className="docs-step-idx">3</span>
                <div>
                  <strong>编译仿真与波形预览</strong>：点击 <strong>「运行仿真」</strong>，后端自动调用 <strong>Icarus Verilog（<code>iverilog</code> / <code>vvp</code>）</strong>（Docker / Render 云端镜像已内置）或本地 Questa/ModelSim 执行编译与自检，展示编译日志、<code>NEXUSRTL_PASS</code> 验证结论及 VCD 波形预览。
                </div>
              </li>
            </ol>

            <div className="docs-callout is-warn">
              <ShieldCheck size={16} className="docs-callout-icon" />
              <div>
                <strong>仿真安全过滤</strong>：仿真沙箱会自动拦截 <code>$system</code>、<code>$fopen</code>、<code>$fwrite</code>、<code>$readmemh</code>、<code>DPI-C</code> 等危险系统/文件调用，并配置 30 秒执行超时保护。
              </div>
            </div>
          </section>

          {/* ── 07 项目文件夹与最近删除 ── */}
          <section id="projects" className="docs-section">
            <div className="docs-section-kicker"><FolderOpen size={13} /><span>07 · PROJECT MANAGEMENT</span></div>
            <h2>项目文件夹树与最近删除</h2>
            <p>
              左侧毛玻璃边栏采用 <strong>项目文件夹 → 多对话</strong> 的工程级树形结构，并支持一键折叠为极简图标导轨：
            </p>
            <div className="docs-card-grid">
              <div className="docs-info-card">
                <div className="docs-info-card-head"><FolderOpen size={15} className="text-[#007aff]" /><span>标准工程归档</span></div>
                <p>新建或打开本地项目文件夹（Chrome / Edge 支持浏览器目录授权）后，生成的 RTL、IR、TB 会自动按 <code>src / ir / tb</code> 归档；支持在项目菜单中一键 <strong>在文件资源管理器中打开</strong>。</p>
              </div>
              <div className="docs-info-card">
                <div className="docs-info-card-head"><Trash2 size={15} className="text-[#b48d49]" /><span>最近删除与恢复</span></div>
                <p>从侧边栏删除对话或项目分组仅移除记录、<strong>绝不删除本地磁盘文件</strong>；误删的会话可在 <strong>「设置 → 最近删除」</strong> 中随时一键还原或彻底清除。</p>
              </div>
            </div>
            <p>
              未绑定本地目录的设计会自动归入下方的 <strong>「临时对话」</strong> 分组，导出时可自由选择「后端默认目录」或「临时授权本地文件夹」。边栏同时支持 <strong>置顶、重命名与全局关键词搜索</strong>。
            </p>
          </section>

          {/* ── 08 AI 硬件助手与快捷键 ── */}
          <section id="assistant" className="docs-section">
            <div className="docs-section-kicker"><Sparkles size={13} /><span>08 · AI ASSISTANT &amp; SHORTCUTS</span></div>
            <h2>AI 硬件助手与快捷键</h2>
            <p>
              点击输入框工具栏中的 <strong>「AI 助手」</strong>，从右侧滑出独立的硬件问答抽屉。你可以在不打断、不污染主设计流水线的前提下，随时咨询 Verilog 语法、时序收敛、亚稳态处理或协议细节。
            </p>

            <div className="docs-table-wrap">
              <table className="docs-table">
                <thead>
                  <tr>
                    <th style={{ width: '32%' }}>快捷键</th>
                    <th>操作说明</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><kbd className="docs-kbd">Enter</kbd></td>
                    <td>发送硬件需求（或在 AI 助手中发送问题）</td>
                  </tr>
                  <tr>
                    <td><kbd className="docs-kbd">Shift</kbd> + <kbd className="docs-kbd">Enter</kbd></td>
                    <td>在输入框中换行，编写多行结构化规格</td>
                  </tr>
                  <tr>
                    <td><kbd className="docs-kbd">Ctrl / ⌘</kbd> + <kbd className="docs-kbd">,</kbd></td>
                    <td>快速打开或关闭全局设置弹窗</td>
                  </tr>
                  <tr>
                    <td><kbd className="docs-kbd">Esc</kbd></td>
                    <td>关闭当前弹窗、下拉菜单或搜索面板</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* ── 09 设置与高质量 Prompt 技巧 ── */}
          <section id="tips" className="docs-section">
            <div className="docs-section-kicker"><Sparkles size={13} /><span>09 · SETTINGS &amp; BEST PRACTICES</span></div>
            <h2>设置与高质量 Prompt 技巧</h2>
            <p>
              点击左侧边栏底部 <strong>「设置」</strong> 可集中管理：<strong>通用设置</strong>（浅色 / 深色 / 跟随系统主题、中英双语切换）、<strong>模型与 API</strong>、<strong>存储位置</strong>（查看或修改后端默认保存路径）以及 <strong>最近删除</strong>。
            </p>

            <h3>写好硬件需求 Prompt 的 4 条黄金法则</h3>
            <ol className="docs-steps">
              <li>
                <span className="docs-step-idx">1</span>
                <div><strong>明确端口位宽与符号性</strong>：尽量标出关键信号的位宽（如 <code>[7:0]</code>）与有符号/无符号属性，减少静态检查阶段的二次确认。</div>
              </li>
              <li>
                <span className="docs-step-idx">2</span>
                <div><strong>说明时钟与复位策略</strong>：写清同步/异步复位、高/低有效以及复位后各输出端口的初始电平。</div>
              </li>
              <li>
                <span className="docs-step-idx">3</span>
                <div><strong>描述协议与状态流转</strong>：涉及 FSM 或 <code>valid/ready</code> 握手时，给出状态名与切换边界条件可使推导准确率显著提升。</div>
              </li>
              <li>
                <span className="docs-step-idx">4</span>
                <div><strong>善用分步精修</strong>：先让 AI 提取初版四维 IR，再在右侧表格中像审 Datasheet 一样微调细节，比反复重写整段 Prompt 更高效可靠。</div>
              </li>
            </ol>

            {/* 可一键复制的示范 Prompt */}
            <div className="docs-prompt-box">
              <div className="docs-prompt-box-head">
                <span>RECOMMENDED SPEC TEMPLATE · UART_TX</span>
                <button type="button" className="docs-prompt-copy" onClick={copyPrompt}>
                  {copiedPrompt ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedPrompt ? '已复制示范需求' : '复制示范需求'}</span>
                </button>
              </div>
              <pre>{EXAMPLE_PROMPT}</pre>
            </div>
          </section>

          {/* 底部行动引导卡片 */}
          <div className="docs-footer-cta">
            <div>
              <h3>准备开启你的下一个芯片设计了吗？</h3>
              <p>配置任意兼容大模型 API Key，立即体验四维 IR 建模到仿真验证的完整闭环。</p>
            </div>
            <div className="flex items-center gap-2.5">
              {onEnterWorkspace && (
                <button type="button" className="docs-footer-cta-btn" onClick={onEnterWorkspace}>
                  <Rocket size={14} />
                  <span>立即进入工作区</span>
                  <ArrowRight size={14} />
                </button>
              )}
            </div>
          </div>
        </main>

        {/* 右侧快捷入口与快捷键栏（宽屏显示） */}
        <aside className="docs-aside" aria-label="快捷入口">
          <div className="docs-aside-card">
            <div className="docs-aside-title">快捷操作</div>
            {onEnterWorkspace && (
              <button type="button" className="docs-aside-action" onClick={onEnterWorkspace}>
                <span>打开工作区</span>
                <ArrowRight size={13} />
              </button>
            )}
            {onConfigAPI && (
              <button type="button" className="docs-aside-action" onClick={onConfigAPI}>
                <span>配置模型 API</span>
                <Settings size={13} />
              </button>
            )}
            <a
              href="https://github.com/zowie10/NexusRTL"
              target="_blank"
              rel="noopener noreferrer"
              className="docs-aside-action"
            >
              <span>GitHub 仓库</span>
              <ArrowUpRight size={13} />
            </a>
            {onContact && (
              <button type="button" className="docs-aside-action" onClick={onContact}>
                <span>联系与反馈</span>
                <ArrowUpRight size={13} />
              </button>
            )}
          </div>

          <div className="docs-aside-card">
            <div className="docs-aside-title">常用快捷键</div>
            <div className="docs-shortcut-row">
              <span>发送需求</span>
              <kbd className="docs-kbd">Enter</kbd>
            </div>
            <div className="docs-shortcut-row">
              <span>多行换行</span>
              <kbd className="docs-kbd">⇧ Enter</kbd>
            </div>
            <div className="docs-shortcut-row">
              <span>全局设置</span>
              <kbd className="docs-kbd">⌘ ,</kbd>
            </div>
            <div className="docs-shortcut-row">
              <span>关闭浮窗</span>
              <kbd className="docs-kbd">Esc</kbd>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
