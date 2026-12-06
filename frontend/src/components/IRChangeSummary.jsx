import { ArrowRight, Undo2 } from 'lucide-react';
import WorkflowMessage from './WorkflowMessage';
import { workspaceCopy } from './workspaceCopy.js';

export default function IRChangeSummary({ report, currentRevision, onView, onUndo, busy, canUndo, lang = 'zh' }) {
  if (!report) return null;
  const copy = workspaceCopy(lang);
  const current = report.revision === currentRevision && !report.undone;
  const verified = report.verified;
  const n = report.changes.length;
  const changeCount = copy(`${n} 项变更`, `${n} ${n === 1 ? 'change' : 'changes'}`);
  const verifiedLabel = copy('上次修复·已验证', 'Last repair verified');
  const summary = report.undone ? copy('上次修复·已撤销', 'Last repair undone') : verified ? `${verifiedLabel} · ${changeCount}` : n ? copy(`AI 修复完成 · ${changeCount}，请复检确认。`, `AI repair complete · ${changeCount}. Run the check again to verify.`) : copy('AI 返回的 IR 没有实际变化', 'The AI returned unchanged IR');
  return <section aria-label={copy('AI 修复变更', 'AI repair changes')}><WorkflowMessage lang={lang} kind="fix" status={report.undone ? 'cancelled' : 'complete'} text={summary}>
    <details key={`${current}-${verified}-${report.undone}`} open={current && !verified && n > 0}>
      <summary className="cursor-pointer text-xs font-medium py-1">{verified ? verifiedLabel : copy('修复详情', 'Repair details')}{n > 0 ? ` · ${changeCount}` : ''}</summary>
      <p className="text-xs text-slate-500 my-2">{verified ? copy('已复检通过。以下为当时的修改记录。', 'The follow-up check passed. These are the changes from that repair.') : !current ? copy('历史修改记录，不代表当前 IR 状态。', 'These historical changes may differ from the current IR.') : copy('修改不代表缺陷已消除，请检查当前 IR。', 'Run the check on the current IR to verify that the defects were fixed.')}</p>
      <ul className="divide-y divide-slate-200 dark:divide-slate-700 max-h-72 overflow-auto">{report.changes.map(change => <li key={change.path} className="py-2">
        <p className="text-xs font-medium">{change.label}</p><div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs mt-1"><div><span className="text-slate-500">{copy('修改前', 'Before')}</span><pre className="whitespace-pre-wrap break-all text-slate-500">{change.before}</pre></div><div><span className="text-slate-500">{copy('修改后', 'After')}</span><pre className="whitespace-pre-wrap break-all">{change.after}</pre></div></div>
        {onView && current && change.rowId && <button type="button" onClick={() => onView(change.rowId)} className="text-xs mt-1 inline-flex items-center gap-1 hover:underline">{copy('查看此处 IR', 'View in IR')} <ArrowRight size={12}/></button>}
      </li>)}</ul>
    </details>
    {current && !verified && report.changes.length > 0 && canUndo && <button type="button" disabled={busy} onClick={onUndo} className="text-xs text-slate-500 hover:underline inline-flex items-center gap-1 mt-1"><Undo2 size={12}/>{copy('撤销这次修复', 'Undo this repair')}</button>}
  </WorkflowMessage></section>;
}
