import { Search, CheckCircle2, Clock, AlertTriangle, XCircle, Lightbulb, Settings, Bot, Undo2, FileCode2, FolderOpen, Info, Play, Download, Wrench } from 'lucide-react';

const icons = { '🔍': Search, '✅': CheckCircle2, '⏳': Clock, '⚠': AlertTriangle, '❌': XCircle, '💡': Lightbulb,
  '⚙': Settings, '🤖': Bot, '↩': Undo2, '🎉': CheckCircle2, '📄': FileCode2, '📁': FolderOpen, '📂': FolderOpen,
  'ℹ': Info, '▶': Play, '📥': Download, '🔧': Wrench, '⏱': Clock };

export default function StatusMessage({ text }) {
  return <p className="whitespace-pre-wrap">{text.split(/(🔍|✅|⏳|⚠\uFE0F?|❌|💡|⚙\uFE0F?|🤖|↩\uFE0F?|🎉|📄|📁|📂|ℹ\uFE0F?|▶\uFE0F?|📥|🔧|⏱\uFE0F?)/u).map((part, index) => {
    const Icon = icons[part.replace(/\uFE0F/g, '')];
    return Icon ? <Icon key={index} size={16} strokeWidth={1.7} aria-hidden="true" style={{ display: 'inline-block', verticalAlign: '-3px', marginRight: 3 }} /> : part;
  })}</p>;
}
