import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  ArrowUpRight,
  CheckCircle2,
  Check,
  X,
  Loader2,
  ChevronDown,
  ChevronRight,
  Wand2,
  RotateCcw,
  Lightbulb,
  HelpCircle,
  Send,
  Pencil,
  Zap,
  MessageCircleQuestion,
  Undo2,
  AlertTriangle,
} from 'lucide-react';
import { workspaceCopy } from './workspaceCopy.js';
import { planLinkedUndo } from '../data/irUndo.js';
import './DiagnosticMatrix.css';

/**
 * Extract rule prefix and short target chip label from a defect title.
 */
export function parseDefectRule(defect) {
  const raw = String(defect?.title || '').trim();
  const match = raw.match(/^([^:：]{2,42})\s*[:：]\s*(.+)$/);
  if (match) {
    return { ruleKey: match[1].trim(), chip: match[2].trim() };
  }
  return { ruleKey: raw, chip: '' };
}

/**
 * Deduplicate options and repair legacy half-sliced unclosed parentheticals
 * (e.g. "接受默认：时钟信号与时钟边沿（4 级流水线通常需要时钟 并确认" -> "接受默认：时钟信号与时钟边沿 并确认").
 */
export function cleanDefectOptions(rawOptions = []) {
  if (!Array.isArray(rawOptions)) return [];
  const seen = new Set();
  const result = [];
  for (const raw of rawOptions) {
    let opt = String(raw || '').trim();
    if (!opt) continue;
    // Strip unclosed Chinese/ASCII opening parenthesis left by legacy 20-char slice
    if ((opt.includes('（') && !opt.includes('）')) || (opt.includes('(') && !opt.includes(')'))) {
      opt = opt
        .replace(/（[^）]*?(?=\s*并确认$|$)/g, '')
        .replace(/\([^)]*?(?=\s*并确认$|$)/g, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }
    if (opt && !seen.has(opt)) {
      seen.add(opt);
      result.push(opt);
    }
  }
  return result;
}

/**
 * Determine whether a defect's preset pills support multi-select
 * (e.g., "信息缺失提醒" where option 0 is "全盘接受所有默认值并确认" and options 1..N are individual defaults).
 */
export function isMultiSelectDefect(defect, options = []) {
  if (!Array.isArray(options) || options.length < 3) return false;
  const firstIsAcceptAll = /全盘接受/.test(options[0] || '');
  const individualDefaults = options.filter(opt => /^接受默认[：:]/.test(opt)).length;
  return firstIsAcceptAll && individualDefaults >= 2;
}

function getSelectedList(stagedValue) {
  if (!stagedValue) return [];
  if (Array.isArray(stagedValue)) return stagedValue.filter(Boolean);
  return [stagedValue];
}

function formatStagedSolution(stagedValue) {
  const list = getSelectedList(stagedValue);
  return list.join('；');
}

/**
 * Group multiple defects sharing the same rule prefix + severity into a single compact card.
 */
export function groupDefects(defects = []) {
  const buckets = new Map();
  const order = [];

  for (const defect of defects) {
    const { ruleKey, chip } = parseDefectRule(defect);
    // Do NOT merge multi-signal comma titles like "操作数符号类型未定义: a, b" that already have preset options
    const hasOwnOptions = Array.isArray(defect.options) && defect.options.length > 0 && chip.includes(',');
    const groupable = Boolean(chip) && !hasOwnOptions;
    const key = groupable ? `${defect.type}::${ruleKey}` : `__single__::${defect.id}`;
    if (!buckets.has(key)) {
      const entry = {
        key,
        type: defect.type,
        ruleKey,
        items: [],
        chips: [],
      };
      buckets.set(key, entry);
      order.push(entry);
    }
    const bucket = buckets.get(key);
    bucket.items.push(defect);
    if (chip) bucket.chips.push({ id: defect.id, label: chip, defect });
  }

  return order.map(entry => ({
    ...entry,
    isGroup: entry.items.length > 1,
    primary: entry.items[0],
  }));
}

/**
 * Filter a repair report's IR field changes to the ones most relevant to a specific defect
 * (useful when multiple defects were repaired in a single batch).
 */
export function getRelevantChangesForDefect(defect, report) {
  const all = Array.isArray(report?.changes) ? report.changes : [];
  if (!all.length) return { matched: [], all: [], isBatchFallback: false };
  const isBatch = (report?.defectIds?.length || 1) > 1;
  if (!isBatch || !defect) return { matched: all, all, isBatchFallback: false };

  const title = String(defect.title || '');
  const desc = String(defect.description || '');
  const text = `${title} ${desc}`;

  // Extract explicit quoted / colon-listed signal or identifier names from title
  const sigNames = new Set();
  for (const m of title.matchAll(/['"`]([a-zA-Z_][a-zA-Z0-9_]*)['"`]/g)) {
    sigNames.add(m[1].toLowerCase());
  }
  const colonIdx = Math.max(title.indexOf(':'), title.indexOf('：'));
  if (colonIdx >= 0) {
    const tail = title.slice(colonIdx + 1);
    for (const part of tail.split(/[,，、/\s]+/)) {
      const clean = part.replace(/^['"`]+|['"`]+$/g, '').trim();
      if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(clean) && clean.length <= 32) {
        sigNames.add(clean.toLowerCase());
      }
    }
  }

  const wantsModule = /模块名|module_name/i.test(text);
  const wantsSigned = /符号|signed/i.test(text);
  const wantsWidth = /位宽|width/i.test(text);
  const wantsOverflow = /溢出|overflow/i.test(text);
  const wantsReset = /复位|reset/i.test(text);
  const wantsClock = /时钟|clock|clk/i.test(text);
  const wantsNotes = /信息缺失|设计备注|notes/i.test(text);
  const wantsFsm = /状态|fsm|转移/i.test(text);

  const matched = all.filter(ch => {
    const label = String(ch.label || '');
    const path = String(ch.path || '');
    const combined = `${label} ${path}`.toLowerCase();

    if (wantsModule && (path === 'module_name' || label.includes('模块名'))) return true;
    if (wantsOverflow && (combined.includes('overflow') || label.includes('溢出') || label.includes('备注'))) return true;
    if (wantsReset && (combined.includes('reset') || label.includes('复位') || combined.includes('rst'))) return true;
    if (wantsClock && (combined.includes('clock') || label.includes('时钟') || combined.includes('clk'))) return true;
    if (wantsNotes && (path === 'notes' || label.includes('设计备注'))) return true;
    if (wantsFsm && (combined.includes('fsm') || combined.includes('state') || label.includes('状态'))) return true;

    if (sigNames.size > 0) {
      const hitsSignal = [...sigNames].some(sig =>
        label.toLowerCase().includes(`· ${sig} ·`) ||
        label.toLowerCase().includes(`· ${sig}`) ||
        path.toLowerCase().includes(`.${sig}`) ||
        path.toLowerCase().includes(`[${sig}]`)
      );
      if (hitsSignal) {
        if (wantsSigned && !wantsWidth) return combined.includes('signed') || label.includes('符号');
        if (wantsWidth && !wantsSigned) return combined.includes('width') || label.includes('位宽');
        return true;
      }
    }

    if (wantsSigned && sigNames.size === 0 && (combined.includes('signed') || label.includes('符号'))) return true;
    if (wantsWidth && sigNames.size === 0 && (combined.includes('width') || label.includes('位宽'))) return true;
    return false;
  });

  if (matched.length > 0) {
    return { matched, all, isBatchFallback: false };
  }
  return { matched: all, all, isBatchFallback: true };
}

/**
 * Dedicated Custom Instruction Popover — ONLY for typing custom repair requirements
 * (completely distinct from 1-click AI auto-fix, zero duplicate default-fix clutter).
 */
function CustomAdvicePopover({
  anchorRect,
  group,
  busy,
  repairing,
  lang,
  onApplyCustom,
  onAnalyze,
  onAskAssistant,
  onClose,
}) {
  const copy = workspaceCopy(lang);
  const popRef = useRef(null);
  const inputRef = useRef(null);
  const [customAdvice, setCustomAdvice] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 25);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKeyDown = e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const onPointerDown = e => {
      if (popRef.current && !popRef.current.contains(e.target)) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [onClose]);

  const pos = useMemo(() => {
    if (!anchorRect || typeof window === 'undefined') return { left: 24, top: 80 };
    const popW = 372;
    const popH = 260;
    const pad = 14;
    const left = Math.max(pad, Math.min(window.innerWidth - popW - pad, anchorRect.right - popW));
    const spaceBelow = window.innerHeight - anchorRect.bottom;
    const top = spaceBelow >= popH + 12
      ? anchorRect.bottom + 8
      : Math.max(pad, anchorRect.top - popH - 8);
    return { left, top };
  }, [anchorRect]);

  const defect = group.primary;
  const hasCustom = Boolean(customAdvice.trim());

  const handleAnalyzeAdvice = async () => {
    const advice = customAdvice.trim();
    if (!advice || analyzing || busy || !onAnalyze) return;
    setAnalyzing(true);
    setAnalysis(null);
    try {
      const result = await onAnalyze(defect, advice);
      setAnalysis(result);
    } finally {
      setAnalyzing(false);
    }
  };

  return createPortal(
    <div
      ref={popRef}
      role="dialog"
      aria-label={copy('输入自定义修改要求', 'Custom repair instructions')}
      className="dm-popover"
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
    >
      <div className="dm-popover-head">
        <span className="dm-popover-badge">
          <Pencil className="w-3.5 h-3.5 shrink-0" />
          <span>{copy('自定义修改要求（AI 按你的话改 IR）', 'Custom Repair Instruction')}</span>
        </span>
        <button
          type="button"
          className="dm-popover-close"
          onClick={onClose}
          aria-label={copy('关闭 (Esc)', 'Close (Esc)')}
          title="Esc"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="dm-popover-body">
        <div className="dm-popover-title">
          {group.isGroup
            ? `${group.ruleKey}（${group.items.length} ${copy('项', 'items')}）`
            : defect.title}
        </div>
        {(defect.clarificationQuestion || defect.description) && (
          <p className="dm-popover-desc">
            {defect.clarificationQuestion || defect.description}
          </p>
        )}

        <div className="dm-popover-custom">
          <label className="dm-popover-rec-label" htmlFor="dm-custom-advice">
            {copy('输入具体修改方案（必填）', 'Your repair instruction (required)')}
          </label>
          <div className="dm-popover-custom-row">
            <input
              ref={inputRef}
              id="dm-custom-advice"
              type="text"
              value={customAdvice}
              onChange={e => { setCustomAdvice(e.target.value); if (analysis) setAnalysis(null); }}
              onKeyDown={e => {
                if (e.key === 'Enter' && hasCustom && !busy && !repairing) {
                  e.preventDefault();
                  onApplyCustom(group, customAdvice.trim());
                }
              }}
              placeholder={copy('例：a、b 设为 8 位，product 设为 16 位…', 'e.g. set a, b to 8-bit and product to 16-bit…')}
              disabled={busy || repairing}
              className="dm-popover-input"
            />
            {onAnalyze && (
              <button
                type="button"
                disabled={!hasCustom || busy || repairing || analyzing}
                onClick={() => void handleAnalyzeAdvice()}
                className="dm-popover-eval-btn"
                title={copy('先让 AI 评估你的方案是否可行', 'Ask AI to evaluate feasibility first')}
              >
                {analyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <span>{copy('评估', 'Eval')}</span>}
              </button>
            )}
          </div>
          {analysis && (
            <div className={`dm-popover-analysis is-${analysis.verdict || 'info'}`}>
              {analysis.analysis}
            </div>
          )}
        </div>
      </div>

      <div className="dm-popover-actions">
        <button
          type="button"
          disabled={busy || repairing || !hasCustom}
          onClick={() => {
            if (!hasCustom) return;
            onApplyCustom(group, customAdvice.trim());
          }}
          className="dm-popover-btn is-primary"
        >
          {repairing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span>{repairing ? copy('正在修改 IR…', 'Updating IR…') : copy('按此要求修改 IR', 'Update IR with this')}</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onAskAssistant(group)}
          className="dm-popover-btn is-secondary"
          title={copy('在右侧 AI 助手问答面板中咨询，不会修改 IR', 'Ask in right AI Assistant Q&A panel without modifying IR')}
        >
          <MessageCircleQuestion className="w-3.5 h-3.5" />
          <span>{copy('不懂？问助手', 'Ask AI Chat')}</span>
        </button>
      </div>
    </div>,
    document.body
  );
}

export default function DiagnosticMatrix({
  defects = [],
  repairedIds = new Set(),
  repairReportsByDefectId = null,
  irFixHistory = [],
  historical = false,
  rtlGenerated = false,
  roundNumber = null,
  busy = false,
  lang = 'zh',
  onJump,
  onViewIRChange,
  onUndoFix,
  onIgnore,
  onAdoptFix,
  onAnalyzeAdvice,
  onAskAssistant,
  onCommitDecisions,
}) {
  const copy = workspaceCopy(lang);
  const [staged, setStaged] = useState({});
  const [manualMarks, setManualMarks] = useState({});
  const [expandedRepaired, setExpandedRepaired] = useState({});
  const [showAllBatchChanges, setShowAllBatchChanges] = useState({});
  const [pendingUndoGroupKey, setPendingUndoGroupKey] = useState(null);
  const [popoverState, setPopoverState] = useState(null);
  const [repairingKey, setRepairingKey] = useState(null);
  const [committing, setCommitting] = useState(false);
  const [fixError, setFixError] = useState('');
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(() => {
    if (typeof window === 'undefined') return true;
    try { return window.localStorage.getItem('nexus_dm_guide_dismissed') !== '1'; } catch { return true; }
  });
  const dismissGuide = () => {
    setGuideOpen(false);
    try { window.localStorage.setItem('nexus_dm_guide_dismissed', '1'); } catch { /* ignore */ }
  };

  const groups = useMemo(() => groupDefects(defects), [defects]);

  const allHandled = useMemo(() => {
    if (!defects.length) return true;
    return groups.every(g => {
      if (manualMarks[g.key] === 'done') return true;
      return g.items.every(d => d.ignored || d.resolved || repairedIds.has(d.id));
    });
  }, [defects, groups, manualMarks, repairedIds]);

  const shouldCollapse = historical;

  const activeStagedEntries = useMemo(() => {
    const manualDoneIds = new Set();
    for (const g of groups) {
      if (manualMarks[g.key] === 'done') {
        for (const item of g.items) manualDoneIds.add(item.id);
      }
    }
    return Object.entries(staged)
      .map(([id, val]) => [id, formatStagedSolution(val)])
      .filter(([id, solution]) => {
        if (!solution) return false;
        const d = defects.find(item => item.id === id);
        return d && !d.ignored && !repairedIds.has(d.id) && !manualDoneIds.has(d.id);
      });
  }, [staged, defects, repairedIds, groups, manualMarks]);

  const stagedCount = activeStagedEntries.length;

  const toggleOption = (defectId, option, multiSelect = false, acceptAllOption = '') => {
    if (busy || historical) return;
    setFixError('');
    setStaged(prev => {
      if (!multiSelect) {
        return {
          ...prev,
          [defectId]: prev[defectId] === option ? '' : option,
        };
      }
      const current = getSelectedList(prev[defectId]);
      // Clicking "全盘接受所有默认值并确认" toggles exclusive full-accept
      if (acceptAllOption && option === acceptAllOption) {
        const alreadyAll = current.length === 1 && current[0] === acceptAllOption;
        return { ...prev, [defectId]: alreadyAll ? [] : [acceptAllOption] };
      }
      // Clicking an individual default item removes "全盘接受" and toggles that item in/out
      const withoutAll = current.filter(item => item !== acceptAllOption);
      const exists = withoutAll.includes(option);
      const nextList = exists
        ? withoutAll.filter(item => item !== option)
        : [...withoutAll, option];
      return { ...prev, [defectId]: nextList };
    });
  };

  const handleOpenCustomPopover = (event, group) => {
    if (historical) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPopoverState(prev => (prev?.group.key === group.key ? null : { group, rect }));
  };

  // Direct 1-click single-item (or single-group) repair
  const handleDirectRepair = async (group, explicitSolution) => {
    if (busy || repairingKey) return;
    setRepairingKey(group.key);
    setFixError('');
    try {
      const targetItems = group.items.filter(d => !d.ignored && !repairedIds.has(d.id));
      const itemsToFix = targetItems.length ? targetItems : group.items;
      const groupTitle = group.isGroup ? `${group.ruleKey}（${itemsToFix.length} 项）` : group.primary.title;
      const res = await onAdoptFix?.(itemsToFix, explicitSolution, { targetTitle: groupTitle });
      const ok = typeof res === 'object' && res !== null ? res.ok !== false : res !== false;
      if (ok) {
        setPopoverState(null);
        setStaged(prev => {
          const next = { ...prev };
          for (const item of group.items) delete next[item.id];
          return next;
        });
      } else {
        const detail = typeof res === 'object' && res?.error ? `（${res.error}）` : '';
        setFixError(copy(`该项修复请求未成功${detail}，已保留你的选择，请直接重试。`, `Repair failed${detail}. Your selection was preserved — please retry.`));
      }
    } finally {
      setRepairingKey(null);
    }
  };

  const handleAsk = group => {
    setPopoverState(null);
    onAskAssistant?.(group);
  };

  const handleCommit = async () => {
    if (!stagedCount || busy || committing || historical) return;
    const decisions = activeStagedEntries.map(([id, solution]) => ({
      defect: defects.find(d => d.id === id),
      solution,
    })).filter(entry => entry.defect);
    if (!decisions.length) return;
    setCommitting(true);
    setFixError('');
    try {
      const res = await onCommitDecisions?.(decisions);
      const ok = typeof res === 'object' && res !== null ? res.ok !== false : res !== false;
      if (ok) {
        setStaged({});
      } else {
        const detail = typeof res === 'object' && res?.error ? `（${res.error}）` : '';
        setFixError(copy(`批量修复请求未成功${detail}，已保留你已选的方案，请直接重试。`, `Batch repair failed${detail}. Your selected options were kept — please retry.`));
      }
    } finally {
      setCommitting(false);
    }
  };

  useEffect(() => {
    if (!stagedCount || busy || committing || historical || popoverState) return undefined;
    const onKeyDown = e => {
      if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
      const activeEl = document.activeElement;
      const tag = activeEl?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A' || activeEl?.isContentEditable) return;
      if (document.querySelector('dialog:modal')) return;
      e.preventDefault();
      void handleCommit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!defects.length) return null;

  if (shouldCollapse && !snapshotOpen) {
    return (
      <div className="dm-collapsed-bar">
        <span className="dm-collapsed-left">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="truncate">
            {roundNumber
              ? copy(
                  `已完成第 ${roundNumber} 轮静态检查（共 ${defects.length} 项）`,
                  `Completed check round #${roundNumber} (${defects.length} ${defects.length === 1 ? 'item' : 'items'})`
                )
              : copy(
                  `已完成本轮静态检查修复（共 ${defects.length} 项）`,
                  `Completed static check round (${defects.length} ${defects.length === 1 ? 'item' : 'items'})`
                )}
          </span>
        </span>
        <button
          type="button"
          className="dm-snapshot-toggle"
          onClick={() => setSnapshotOpen(true)}
        >
          <span>{copy('查看快照', 'View snapshot')}</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className={`dm-matrix ${historical ? 'is-historical' : ''}`}>
      {/* 新手操作引导条 */}
      {!historical && !allHandled && (
        guideOpen ? (
          <div className="dm-guide-banner" role="note">
            <span className="dm-guide-body">
              <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>
                {copy(
                  '操作说明：① 点选胶囊后，可点该行右侧「⚡ 修复此项」单条应用，或多选后点底部「批量修复已选」；② 不想用预设或看不懂警告？点「自定义」手写要求或问助手；③ 点击绿色「已 AI 修复」项可查看具体改了什么。',
                  'Guide: ① Pick a pill, then click "Apply" on that row or "Batch fix selected" below; ② Click "Custom" to write your own rule or Ask AI Chat; ③ Click any green "AI Fixed" row to view exact changes.'
                )}
              </span>
            </span>
            <button type="button" className="dm-guide-close" onClick={dismissGuide} aria-label={copy('隐藏引导', 'Dismiss guide')} title={copy('知道了', 'Got it')}>
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <div className="dm-guide-mini-row">
            <button type="button" className="dm-guide-reopen" onClick={() => setGuideOpen(true)}>
              <HelpCircle className="w-3 h-3" />
              <span>{copy('操作说明', 'How to fix?')}</span>
            </button>
          </div>
        )
      )}

      {shouldCollapse && snapshotOpen && (
        <div className="dm-collapsed-bar is-open">
          <span className="dm-collapsed-left">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{copy(`历史检查快照（共 ${defects.length} 项）`, `Check snapshot (${defects.length} items)`)}</span>
          </span>
          <button
            type="button"
            className="dm-snapshot-toggle"
            onClick={() => setSnapshotOpen(false)}
          >
            <span>{copy('收起快照', 'Hide snapshot')}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="dm-list" role="list">
        {groups.map(group => {
          const defect = group.primary;
          const isFatal = group.type === 'fatal';
          const isManualDone = manualMarks[group.key] === 'done';
          const allRepaired = group.items.every(d => repairedIds.has(d.id) && !d.ignored);
          const isResolved = allRepaired || isManualDone;
          const allIgnored = group.items.every(d => d.ignored);
          const isGroupRepairing = repairingKey === group.key;
          const options = !group.isGroup ? cleanDefectOptions(defect.options) : [];
          const multiSelect = !group.isGroup && isMultiSelectDefect(defect, options);
          const acceptAllOption = multiSelect ? options[0] : '';
          const hasRow2 = !isResolved && !allIgnored && (options.length > 0 || group.isGroup);
          const selectedList = !group.isGroup ? getSelectedList(staged[defect.id]) : [];
          const selectedOpt = formatStagedSolution(selectedList);
          const defaultAutoSolution = selectedOpt
            || options[0]
            || (group.isGroup
              ? copy(`一键自动补齐本组全部 ${group.items.length} 项：${group.ruleKey}`, `Batch auto-complete all ${group.items.length} items: ${group.ruleKey}`)
              : copy(`自动修复：${defect.title}`, `Auto-fix: ${defect.title}`));

          const repairReport = allRepaired && repairReportsByDefectId
            ? (group.items.map(item => (repairReportsByDefectId instanceof Map ? repairReportsByDefectId.get(item.id) : repairReportsByDefectId[item.id])).find(Boolean) || null)
            : null;
          const canInspectRepair = Boolean(allRepaired && repairReport);
          const isRepairExpanded = Boolean(canInspectRepair && expandedRepaired[group.key]);
          const toggleRepairInspect = () => {
            if (!canInspectRepair) return;
            setExpandedRepaired(prev => ({ ...prev, [group.key]: !prev[group.key] }));
          };
          const { matched: matchedChanges, all: allReportChanges, isBatchFallback } = canInspectRepair
            ? getRelevantChangesForDefect(defect, repairReport)
            : { matched: [], all: [], isBatchFallback: false };
          const visibleChanges = showAllBatchChanges[group.key] ? allReportChanges : matchedChanges;
          const itemSolution = repairReport?.solutionByDefectId?.[defect.id]
            || (group.isGroup ? '' : repairReport?.appliedSolution)
            || '';

          const undoPlan = !historical && !rtlGenerated && canInspectRepair && onUndoFix && typeof repairReport?.revision === 'number'
            ? planLinkedUndo(irFixHistory, repairReport.revision)
            : null;
          const canUndoThisRow = Boolean(undoPlan?.entries?.length);
          const groupItemIds = new Set(group.items.map(item => item.id));
          const linkedDefectTitles = canUndoThisRow
            ? undoPlan.defectIds
              .filter(id => !groupItemIds.has(id))
              .map(id => defects.find(d => d.id === id)?.title || id)
            : [];
          const hasLinkedUndo = linkedDefectTitles.length > 0;
          const isConfirmingUndo = pendingUndoGroupKey === group.key && canUndoThisRow && hasLinkedUndo;

          const handleClickRowUndo = e => {
            e.stopPropagation();
            if (!canUndoThisRow || busy) return;
            if (hasLinkedUndo) {
              setPendingUndoGroupKey(prev => (prev === group.key ? null : group.key));
              return;
            }
            setPendingUndoGroupKey(null);
            onUndoFix(repairReport.revision);
          };

          const handleConfirmLinkedUndo = e => {
            e.stopPropagation();
            if (!canUndoThisRow || busy) return;
            setPendingUndoGroupKey(null);
            onUndoFix(repairReport.revision);
          };

          return (
            <div
              key={group.key}
              role="listitem"
              className={`dm-row ${isFatal ? 'is-fatal' : 'is-warning'} ${isResolved ? 'is-repaired' : ''} ${canInspectRepair ? 'is-inspectable' : ''} ${allIgnored ? 'is-ignored' : ''}`}
              onClick={canInspectRepair ? toggleRepairInspect : undefined}
              onKeyDown={canInspectRepair ? e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleRepairInspect();
                }
              } : undefined}
              tabIndex={canInspectRepair ? 0 : undefined}
              aria-expanded={canInspectRepair ? isRepairExpanded : undefined}
            >
              {/* Row 1: Badge + Title + Clear Non-Overlapping Actions */}
              <div className="dm-row-main">
                <div className="dm-row-info">
                  {allRepaired ? (
                    <span className="dm-badge is-repaired whitespace-nowrap shrink-0">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>{copy('已 AI 修复', 'AI Fixed')}</span>
                    </span>
                  ) : isManualDone ? (
                    <span className="dm-badge is-repaired whitespace-nowrap shrink-0">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>{copy('已手动解决', 'Manually Fixed')}</span>
                    </span>
                  ) : allIgnored ? (
                    <span className="dm-badge is-ignored whitespace-nowrap shrink-0">
                      {copy('已忽略', 'Ignored')}
                    </span>
                  ) : (
                    <span className={`dm-badge whitespace-nowrap shrink-0 ${isFatal ? 'is-fatal' : 'is-warning'}`}>
                      {isFatal ? copy('错误', 'Error') : copy('警告', 'Warn')}
                    </span>
                  )}
                  <span
                    className={`dm-title ${allIgnored || isManualDone ? 'line-through opacity-65' : ''}`}
                    title={group.isGroup ? `${group.ruleKey} (${group.items.length})` : `${defect.title}${defect.description ? ` — ${defect.description}` : ''}`}
                  >
                    {group.isGroup
                      ? `${group.ruleKey}（${group.items.length} ${copy('项', 'items')}）`
                      : defect.title}
                  </span>
                </div>

                {canInspectRepair && (
                  <div className="dm-repaired-actions" onClick={e => e.stopPropagation()}>
                    {canUndoThisRow && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleClickRowUndo}
                        className={`dm-repaired-undo-btn ${hasLinkedUndo ? 'is-linked' : ''} ${isConfirmingUndo ? 'is-active' : ''}`}
                        title={
                          hasLinkedUndo
                            ? copy(
                                `此项与「${linkedDefectTitles.join('、')}」存在关联修改，点击确认后将一起撤回`,
                                `Linked with: ${linkedDefectTitles.join(', ')}. Click to confirm rolling back together.`
                              )
                            : copy('撤回此项修改，恢复对应 IR 字段', 'Undo this repair and restore IR fields')
                        }
                      >
                        <Undo2 className="w-3 h-3 shrink-0" />
                        <span>
                          {hasLinkedUndo
                            ? copy(`撤回(关联${linkedDefectTitles.length + 1}项)`, `Undo (${linkedDefectTitles.length + 1})`)
                            : copy('撤回', 'Undo')}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={toggleRepairInspect}
                      className="dm-repaired-toggle"
                    >
                      <span>{isRepairExpanded ? copy('收起修改', 'Hide diff') : copy('查看修改', 'View diff')}</span>
                      {isRepairExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    </button>
                  </div>
                )}

                {!historical && !canInspectRepair && (
                  <div className="dm-row-actions">
                    {!isResolved && !allIgnored && (
                      <>
                        {/* 1. 单条一键立即修复：选中胶囊时高亮为「⚡ 修复此项」，未选时为「✨ AI 自动修」 */}
                        <button
                          type="button"
                          disabled={busy || Boolean(repairingKey)}
                          onClick={() => void handleDirectRepair(group, defaultAutoSolution)}
                          className={`dm-action-btn ${selectedOpt ? 'is-ai-ready' : 'is-ai'}`}
                          title={
                            selectedOpt
                              ? copy(`立即按所选「${selectedOpt}」单独修复此条`, `Immediately repair this item with "${selectedOpt}"`)
                              : copy(`一键使用推荐方案（${defaultAutoSolution}）单独修复此条`, `One-click repair using recommended: ${defaultAutoSolution}`)
                          }
                        >
                          {isGroupRepairing
                            ? <Loader2 className="w-3 h-3 animate-spin" />
                            : selectedOpt
                              ? <Zap className="w-3 h-3" />
                              : <Sparkles className="w-3 h-3" />}
                          <span>
                            {isGroupRepairing
                              ? copy('修复中…', 'Fixing…')
                              : selectedList.length > 1
                                ? copy(`修复已选(${selectedList.length})`, `Apply (${selectedList.length})`)
                                : selectedOpt
                                  ? copy('修复此项', 'Apply')
                                  : copy('AI 自动修', 'Auto-fix')}
                          </span>
                        </button>

                        {/* 2. 自定义修改建议（内置评估 + 不懂问助手） */}
                        <button
                          type="button"
                          disabled={busy || Boolean(repairingKey)}
                          onClick={e => handleOpenCustomPopover(e, group)}
                          className={`dm-action-btn ${popoverState?.group.key === group.key ? 'is-open' : ''}`}
                          title={copy('手写自定义修改要求，或点开后「不懂？问助手」', 'Write custom repair instructions or ask AI Assistant')}
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{copy('自定义', 'Custom')}</span>
                        </button>
                      </>
                    )}

                    {onJump && !isResolved && (
                      <button
                        type="button"
                        onClick={() => {
                          onJump(defect);
                          setManualMarks(prev => ({ ...prev, [group.key]: 'editing' }));
                        }}
                        className="dm-action-btn"
                        title={copy('在右侧 Hardware IR 表格中定位并手动修改', 'Locate & edit manually in Hardware IR table')}
                      >
                        <ArrowUpRight className="w-3 h-3" />
                        <span>{copy('定位', 'Locate')}</span>
                      </button>
                    )}
                    {manualMarks[group.key] === 'editing' && !allRepaired && !allIgnored && (
                      <button
                        type="button"
                        onClick={() => {
                          setManualMarks(prev => ({ ...prev, [group.key]: 'done' }));
                          setStaged(prev => {
                            const next = { ...prev };
                            for (const item of group.items) delete next[item.id];
                            return next;
                          });
                        }}
                        className="dm-action-btn is-manual-editing"
                        title={copy('右侧手动改完后点击，将该问题标记为已解决', 'Click after editing in IR panel to mark resolved')}
                      >
                        <Check className="w-3 h-3" />
                        <span>{copy('标记已改', 'Mark fixed')}</span>
                      </button>
                    )}
                    {isManualDone && !allRepaired && (
                      <button
                        type="button"
                        onClick={() => setManualMarks(prev => { const next = { ...prev }; delete next[group.key]; return next; })}
                        className="dm-action-btn is-muted"
                        title={copy('撤销手动已改标记', 'Undo manual-fixed mark')}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{copy('撤销', 'Undo')}</span>
                      </button>
                    )}
                    {!isFatal && !isResolved && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          for (const item of group.items) onIgnore?.(item.id);
                        }}
                        className="dm-action-btn is-muted"
                        title={allIgnored ? copy('撤销忽略', 'Undo ignore') : copy('忽略此警告', 'Ignore warning')}
                      >
                        {allIgnored ? <RotateCcw className="w-3 h-3" /> : null}
                        <span>{allIgnored ? copy('撤销', 'Undo') : copy('忽略', 'Ignore')}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Inline linked-undo confirmation bar when undoing an item affects coupled repairs */}
              {isConfirmingUndo && (
                <div className="dm-linked-undo-bar" onClick={e => e.stopPropagation()} role="alert">
                  <div className="dm-linked-undo-text">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="dm-linked-undo-title">
                        {copy(
                          `存在关联修改，将一起撤回共 ${linkedDefectTitles.length + 1} 项：`,
                          `Coupled changes detected — will roll back ${linkedDefectTitles.length + 1} items together:`
                        )}
                      </div>
                      <div className="dm-linked-undo-items">
                        {[group.isGroup ? group.ruleKey : defect.title, ...linkedDefectTitles].map((name, idx) => (
                          <span key={idx} className="dm-linked-undo-chip">{name}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="dm-linked-undo-actions">
                    <button
                      type="button"
                      className="dm-linked-undo-cancel"
                      onClick={() => setPendingUndoGroupKey(null)}
                    >
                      {copy('取消', 'Cancel')}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="dm-linked-undo-confirm"
                      onClick={handleConfirmLinkedUndo}
                    >
                      <Undo2 className="w-3 h-3" />
                      <span>{copy('确认一起撤回', 'Undo all together')}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Expanded per-item repair diff when clicking a green AI-Fixed row */}
              {isRepairExpanded && (
                <div className="dm-repaired-detail" onClick={e => e.stopPropagation()}>
                  {itemSolution && (
                    <div className="dm-repaired-solution">
                      {copy('采纳方案：', 'Applied: ')}
                      <strong>{itemSolution}</strong>
                    </div>
                  )}
                  {isBatchFallback && allReportChanges.length > 0 && (
                    <div className="dm-repaired-solution">
                      {copy(`本次批量修复共变更 ${allReportChanges.length} 项字段：`, `Batch repair modified ${allReportChanges.length} fields:`)}
                    </div>
                  )}
                  {visibleChanges.length > 0 ? (
                    <ul className="dm-repaired-changes">
                      {visibleChanges.map(ch => (
                        <li key={ch.path} className="dm-repaired-change">
                          <div className="dm-repaired-change-head">
                            <span className="dm-repaired-change-label">{ch.label}</span>
                            {onViewIRChange && ch.rowId && (
                              <button
                                type="button"
                                className="dm-repaired-change-locate"
                                onClick={() => onViewIRChange(ch.rowId)}
                              >
                                <ArrowUpRight className="w-3 h-3" />
                                <span>{copy('定位 IR', 'Locate')}</span>
                              </button>
                            )}
                          </div>
                          <div className="dm-repaired-diff-pair">
                            <span className="dm-diff-before">{String(ch.before ?? '')}</span>
                            <span className="dm-diff-arrow">→</span>
                            <span className="dm-diff-after">{String(ch.after ?? '')}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="dm-repaired-solution">
                      {copy('该项已通过 AI 修复处理。', 'Handled by AI repair.')}
                    </div>
                  )}
                  {!isBatchFallback && allReportChanges.length > matchedChanges.length && (
                    <button
                      type="button"
                      className="dm-repaired-more-btn"
                      onClick={() => setShowAllBatchChanges(prev => ({ ...prev, [group.key]: !prev[group.key] }))}
                    >
                      {showAllBatchChanges[group.key]
                        ? copy('仅看本项相关变更', 'Show only this item')
                        : copy(`查看同批次全部 ${allReportChanges.length} 项变更`, `View all ${allReportChanges.length} changes in this batch`)}
                    </button>
                  )}
                </div>
              )}

              {/* Row 2: Inline quick decision pills OR grouped chips + batch fill */}
              {hasRow2 && (
                <div className="dm-row-pills">
                  {group.isGroup ? (
                    <>
                      <div className="dm-group-chips">
                        {group.chips.map(ch => {
                          const chipRepaired = repairedIds.has(ch.id);
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => onJump?.(ch.defect)}
                              className={`dm-chip ${chipRepaired ? 'is-done' : ''}`}
                              title={copy(`点击定位 ${ch.label}`, `Locate ${ch.label}`)}
                            >
                              {chipRepaired && <Check className="w-2.5 h-2.5 shrink-0" />}
                              <span>{ch.label}</span>
                            </button>
                          );
                        })}
                      </div>
                      {!historical && (
                        <button
                          type="button"
                          disabled={busy || Boolean(repairingKey)}
                          onClick={() => void handleDirectRepair(group, defaultAutoSolution)}
                          className="dm-batch-btn"
                        >
                          {isGroupRepairing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                          <span>{copy('一键全补', 'Fix all')}</span>
                        </button>
                      )}
                    </>
                  ) : (
                    options.map((opt, idx) => {
                      const active = selectedList.includes(opt);
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={busy || historical}
                          onClick={e => {
                            e.currentTarget.blur();
                            toggleOption(defect.id, opt, multiSelect, acceptAllOption);
                          }}
                          className={`dm-pill ${active ? 'is-selected' : ''}`}
                          title={multiSelect && idx > 0 ? copy('支持多选，可勾选多个默认项一起确认', 'Multi-select supported') : undefined}
                        >
                          {active && <Check className="w-3 h-3 shrink-0" />}
                          <span>{opt}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Inline error feedback when repair fails (keeps selections intact so user can retry immediately) */}
      {!historical && fixError && (
        <div role="alert" className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-500/35 bg-rose-50/90 dark:bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
          <span>{fixError}</span>
          <button
            type="button"
            onClick={() => setFixError('')}
            className="p-0.5 rounded hover:bg-rose-200/50 dark:hover:bg-rose-500/20 shrink-0"
            aria-label={copy('关闭提示', 'Dismiss')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bottom Batch Decision Staging Bar (apply selected pills without auto-recheck) */}
      {!historical && stagedCount > 0 && (
        <div className="dm-staging-bar" role="region" aria-label={copy('待批量提交的硬件规格决策', 'Staged hardware decisions')}>
          <span className="dm-staging-count">
            {copy(
              stagedCount === 1
                ? '已选 1 项（可点该行右侧「⚡ 修复此项」单独修，或点右侧批量修复）'
                : `已选 ${stagedCount} 项决策`,
              stagedCount === 1
                ? '1 selected (click "Apply" on the row or batch-fix on the right)'
                : `${stagedCount} decisions selected`
            )}
          </span>
          <div className="dm-staging-actions shrink-0">
            <button
              type="button"
              disabled={busy || committing}
              onClick={() => setStaged({})}
              className="dm-staging-clear"
            >
              {copy('清空', 'Clear')}
            </button>
            <button
              type="button"
              disabled={busy || committing}
              onClick={() => void handleCommit()}
              className="dm-staging-submit"
            >
              {committing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{copy(`批量修复已选 (Enter)`, `Batch fix selected (Enter)`)}</span>
            </button>
          </div>
        </div>
      )}

      {/* Dedicated Custom Repair Instruction Popover */}
      {popoverState && !historical && (
        <CustomAdvicePopover
          anchorRect={popoverState.rect}
          group={popoverState.group}
          busy={busy}
          repairing={repairingKey === popoverState.group.key}
          lang={lang}
          onApplyCustom={handleDirectRepair}
          onAnalyze={onAnalyzeAdvice}
          onAskAssistant={handleAsk}
          onClose={() => setPopoverState(null)}
        />
      )}
    </div>
  );
}
