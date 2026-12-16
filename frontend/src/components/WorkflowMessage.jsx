import { AlertTriangle, CheckCircle2, Circle, Loader2, PauseCircle, Play, XCircle } from 'lucide-react';
import './WorkflowMessage.css';

export default function WorkflowMessage({ kind, status, text, roundBadge = null, headingAction, children, onRetry, busy, failedCheck, warningCheck, lang = 'zh' }) {
  const pending = status === 'pending' || status === 'streaming';
  const paused = status === 'cancelled';
  const Icon = pending ? Loader2 : status === 'error' || failedCheck ? XCircle : warningCheck ? AlertTriangle : status === 'complete' ? CheckCircle2 : paused ? PauseCircle : Circle;
  return <section data-event={kind} data-status={status} className={`workflow-message ${failedCheck ? 'has-defects' : warningCheck ? 'has-warnings' : ''}`} aria-busy={pending}>
    <div className="workflow-message-heading" role={status === 'error' ? 'alert' : 'status'}>
      <Icon size={16} aria-hidden="true" className={`workflow-message-icon ${pending ? 'is-pending' : ''}`}/>
      {roundBadge}
      <p key={pending ? 'pending' : text} className={pending ? '' : 'workflow-message-result'}>{text}</p>
      {headingAction && <div className="workflow-message-heading-action">{headingAction}</div>}
    </div>
    <div className={`workflow-message-track ${pending ? 'is-running' : status === 'complete' ? 'is-complete' : 'is-idle'}`} aria-hidden="true"><span/></div>
    {status === 'error' && onRetry && <button type="button" disabled={busy} onClick={onRetry} className="workflow-message-retry">{lang === 'en' ? 'Retry' : '重试'}</button>}
    {paused && onRetry && <button type="button" disabled={busy} onClick={onRetry} className="workflow-message-resume"><Play size={11} fill="currentColor" /><span>{lang === 'en' ? 'Continue' : '继续运行'}</span></button>}
    {children && <div className="workflow-message-details">{children}</div>}
  </section>;
}
