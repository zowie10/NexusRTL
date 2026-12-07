export function formatDefectText(defect, lang = 'zh', { repaired = false } = {}) {
  const zh = lang !== 'en';
  const severity = defect.type === 'fatal'
    ? (zh ? '致命错误' : 'Fatal error')
    : (zh ? '警告' : 'Warning');
  const statusTag = defect.ignored
    ? (zh ? ' [已忽略]' : ' [Ignored]')
    : repaired
      ? (zh ? ' [已修复]' : ' [Repaired]')
      : '';
  const title = String(defect.title || '').trim();
  const question = String(defect.clarificationQuestion || '').trim();
  const description = String(defect.description || '').trim();

  const lines = [`[${severity}]${statusTag}${title ? ` ${title}` : ''}`];
  if (question && question !== title) {
    lines.push(question);
  }
  if (description && description !== question && description !== title) {
    lines.push(description);
  }
  if (defect.relatedField) {
    lines.push(`${zh ? '关联字段' : 'Related field'}: ${defect.relatedField}`);
  }
  return lines.join('\n');
}

export function formatAllDefectsText(defects, { lang = 'zh', summary = '', repairedIds = new Set() } = {}) {
  const list = defects || [];
  if (!list.length) return summary || '';
  const zh = lang !== 'en';
  const header = summary
    ? summary
    : (zh ? `共 ${list.length} 条检查问题：` : `${list.length} check ${list.length === 1 ? 'issue' : 'issues'}:`);
  const items = list.map((defect, index) => {
    const formatted = formatDefectText(defect, lang, { repaired: repairedIds.has(defect.id) });
    return `${index + 1}. ${formatted}`;
  });
  return [header, ...items].join('\n\n');
}
