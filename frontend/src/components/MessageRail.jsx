import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './MessageRail.css';
import { workspaceCopy, workspaceMessageText } from './workspaceCopy.js';

export default function MessageRail({ messages, sessionId, lang = 'zh' }) {
  const copy = workspaceCopy(lang);
  const messageLabel = message => message.role === 'user' ? copy('用户消息', 'User message') : message.kind === 'fix' ? copy('IR 修改记录', 'IR change history') : copy('助手消息', 'Assistant message');
  const messageText = message => workspaceMessageText(message, lang) || messageLabel(message);
  const [activeId, setActiveId] = useState(null);
  const rail = useRef(null);
  const spotlightRef = useRef({ el: null, timer: null });
  const [preview, setPreview] = useState(null);

  useEffect(() => () => {
    clearTimeout(spotlightRef.current.timer);
    spotlightRef.current.el?.classList.remove('ws-rail-spotlight');
  }, []);

  const triggerSpotlight = target => {
    if (!target) return;
    clearTimeout(spotlightRef.current.timer);
    if (spotlightRef.current.el) {
      spotlightRef.current.el.classList.remove('ws-rail-spotlight');
    }
    const card = target.querySelector('.workflow-message, .ws-msg-user, .workspace-assistant-bubble') || target;
    card.classList.remove('ws-rail-spotlight');
    void card.offsetWidth;
    card.classList.add('ws-rail-spotlight');
    spotlightRef.current = {
      el: card,
      timer: setTimeout(() => {
        card.classList.remove('ws-rail-spotlight');
      }, 1350),
    };
  };
  const showPreview = (event, message, index) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    setPreview({ sessionId, id: message.id, index, left: Math.max(12, Math.min(bounds.right + 10, window.innerWidth - Math.min(360, window.innerWidth - 24) - 12)), top: Math.max(12, Math.min(bounds.top - 18, window.innerHeight - 180)) });
  };
  const previewMessage = preview?.sessionId === sessionId ? messages.find(message => message.id === preview.id) : null;
  const suppressedFixes = new Set();
  let pendingSegment = [];
  const flushSeg = () => {
    if (pendingSegment.length > 1) {
      for (let i = 0; i < pendingSegment.length - 1; i += 1) suppressedFixes.add(pendingSegment[i].id);
    }
    pendingSegment = [];
  };
  for (const m of messages) {
    if (m.kind === 'fix') pendingSegment.push(m);
    else if (m.kind === 'check' || m.kind === 'rtl' || m.kind === 'tb') flushSeg();
  }
  flushSeg();
  const visible = messages.filter(message => message.id && !(message.operation === 'card-fix' && message.kind !== 'fix') && !suppressedFixes.has(message.id));
  const ids = visible.map(message => message.id).join('|');

  useEffect(() => {
    const scroller = document.getElementById('workspace-message-scroll');
    if (!scroller) return undefined;
    const update = () => {
      const top = scroller.getBoundingClientRect().top + 48;
      const nodes = [...scroller.querySelectorAll('[data-message-id]')];
      const current = nodes.find(node => node.getBoundingClientRect().bottom > top);
      setActiveId(current?.dataset.messageId || null);
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    return () => { scroller.removeEventListener('scroll', update); observer.disconnect(); };
  }, [sessionId, ids]);

  useEffect(() => {
    const button = [...(rail.current?.querySelectorAll('button') || [])].find(node => node.dataset.target === activeId);
    if (button) {
      const parent = rail.current;
      if (button.offsetTop < parent.scrollTop || button.offsetTop + button.offsetHeight > parent.scrollTop + parent.clientHeight) parent.scrollTop = button.offsetTop - parent.clientHeight / 2;
    }
  }, [activeId]);

  if (!visible.length) return null;
  return <><nav className="message-rail" ref={rail} aria-label={copy('对话消息导航', 'Conversation navigation')} onMouseLeave={() => setPreview(null)} onScroll={() => setPreview(null)}>
    {visible.map((message, index) => {
      const text = messageText(message);
      return <button type="button" key={message.id} data-target={message.id} className={message.id === activeId ? 'is-active' : ''} aria-current={message.id === activeId ? 'location' : undefined} aria-label={copy(`第 ${index + 1} 条：${text.slice(0, 100)}`, `Message ${index + 1}: ${text.slice(0, 100)}`)} onMouseEnter={event => showPreview(event, message, index)} onFocus={event => showPreview(event, message, index)} onBlur={() => setPreview(null)} aria-describedby={previewMessage?.id === message.id ? 'message-rail-preview' : undefined} onClick={() => {
        const scroller = document.getElementById('workspace-message-scroll');
        const target = [...(scroller?.querySelectorAll('[data-message-id]') || [])].find(node => node.dataset.messageId === message.id);
        if (!target) return;
        scroller.scrollTo({ top: scroller.scrollTop + target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        setActiveId(message.id);
        triggerSpotlight(target);
      }}><span /></button>;
    })}
  </nav>{previewMessage && createPortal(<div id="message-rail-preview" className="message-rail-preview" role="tooltip" style={{ left: preview.left, top: preview.top }}><strong>{messageLabel(previewMessage)} · {preview.index + 1}</strong><p>{messageText(previewMessage).slice(0, 600)}</p></div>, document.body)}</>;
}
