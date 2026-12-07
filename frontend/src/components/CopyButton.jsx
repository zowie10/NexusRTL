import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

export default function CopyButton({ getText, className, iconClassName, lang = 'zh', title = lang === 'en' ? 'Copy' : '复制', children, copiedLabel = null, icon = 'copy' }) {
  const [status, setStatus] = useState('');
  const [attempt, setAttempt] = useState(0);
  const sequence = useRef(0);
  const timer = useRef();
  useEffect(() => () => { sequence.current += 1; clearTimeout(timer.current); }, []);

  const copy = async () => {
    const current = ++sequence.current;
    clearTimeout(timer.current);
    setStatus('');
    try {
      await navigator.clipboard.writeText(getText());
      if (current !== sequence.current) return;
      setAttempt(current);
      setStatus('success');
    } catch {
      if (current !== sequence.current) return;
      setStatus('error');
    }
    timer.current = setTimeout(() => setStatus(''), 2000);
  };

  const failed = lang === 'en' ? 'Copy failed. Check browser clipboard permissions.' : '复制失败，请检查浏览器剪贴板权限';
  const copied = lang === 'en' ? 'Copied' : '已复制';
  return <button type="button" onClick={copy} className={`${className || ''}${status === 'success' ? ' is-copied' : ''}`} title={status === 'error' ? failed : status === 'success' ? copied : title} aria-label={title}>
    {status === 'success' ? <Check key={attempt} aria-hidden="true" className={`${iconClassName || 'w-3 h-3'} copy-draw-check`} /> : icon === 'copy' ? <Copy aria-hidden="true" className={iconClassName} /> : icon === 'emoji' ? '📋 ' : null}
    {status === 'error' ? (lang === 'en' ? 'Copy failed' : '复制失败') : status === 'success' && copiedLabel ? copiedLabel : children}
    <span className="sr-only" aria-live="polite">{status === 'success' ? copied : status === 'error' ? failed : ''}</span>
  </button>;
}
