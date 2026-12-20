import { Undo2, Redo2 } from 'lucide-react';
import WorkflowMessage from './WorkflowMessage';
import { workspaceCopy } from './workspaceCopy.js';

export default function IRChangeSummary({
  report,
  roundReports = null,
  isLatestRound = true,
  currentRevision,
  onUndo,
  onUndoAll,
  onRedo,
  busy,
  canUndo,
  canRedo,
  lang = 'zh',
}) {
  const reports = Array.isArray(roundReports) && roundReports.length > 0
    ? roundReports
    : (report ? [report] : []);
  if (!reports.length) return null;

  const copy = workspaceCopy(lang);
  const activeReports = reports.filter(r => !r.undone && (r.changes?.length || 0) > 0);
  const repairedCount = new Set(
    activeReports.flatMap(r => r.defectIds?.length ? r.defectIds : (r.defectId ? [r.defectId] : []))
  ).size;
  const anyUndone = reports.some(r => r.undone);
  const allVerified = activeReports.length > 0 && activeReports.every(r => r.verified);
  const latestActive = activeReports.at(-1) || null;
  const hasActiveFixes = activeReports.length > 0;
  const isCurrentActive = Boolean(latestActive && (latestActive.revision === currentRevision || isLatestRound));

  const summary = !hasActiveFixes
    ? (anyUndone
        ? copy('已撤回修复，IR 已恢复。', 'Repair undone — IR restored.')
        : copy('AI 返回的 IR 没有实际变化。', 'The AI returned unchanged IR.'))
    : allVerified
      ? copy('本轮修复已通过复检。', 'Repairs verified by static check.')
      : copy('本次修复完成，请再次检查！', 'Repair complete. Please run static check again!');

  const countBadge = hasActiveFixes && repairedCount > 0 ? (
    <span className={`ws-check-round-badge ${isCurrentActive && !allVerified ? 'is-latest' : 'is-past'}`}>
      {copy(`本轮已修 ${repairedCount} 项`, `${repairedCount} fixed`)}
    </span>
  ) : null;

  const showUndo = hasActiveFixes && !allVerified && canUndo;
  const showRedo = !allVerified && canRedo && Boolean(onRedo);

  return (
    <section aria-label={copy('AI 修复变更', 'AI repair changes')}>
      <WorkflowMessage
        lang={lang}
        kind="fix"
        status={!hasActiveFixes && anyUndone ? 'cancelled' : 'complete'}
        roundBadge={countBadge}
        text={summary}
      >
        {!allVerified && (hasActiveFixes || showRedo) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="text-[11.5px] text-slate-500 dark:text-slate-400">
              {hasActiveFixes
                ? copy('点击上方绿色「已 AI 修复」项可查看详情或逐项撤回', 'Click any green "AI Fixed" item above to view diff or undo individually')
                : copy('误点了撤回？可一键恢复刚才撤回的修复', 'Undid by mistake? Restore it in one click')}
            </span>
            <div className="inline-flex items-center gap-1.5 shrink-0">
              {showRedo && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRedo?.()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-blue-600 dark:text-sky-400 bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 border border-blue-200/80 dark:border-blue-500/30 transition-colors shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Redo2 size={12} />
                  <span>{copy('恢复撤回', 'Redo')}</span>
                </button>
              )}
              {showUndo && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUndo?.(latestActive?.revision)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-slate-700 transition-colors shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Undo2 size={12} />
                    <span>{copy('撤销最近一项', 'Undo latest')}</span>
                  </button>
                  {onUndoAll && activeReports.length > 1 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onUndoAll?.()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-amber-200/80 dark:border-amber-500/30 transition-colors shrink-0 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Undo2 size={12} />
                      <span>{copy('一键撤回全部', 'Undo all')}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </WorkflowMessage>
    </section>
  );
}
