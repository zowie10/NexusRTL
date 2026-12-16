import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Pure helper verification mirroring DiagnosticMatrix's parseDefectRule & groupDefects
function parseDefectRule(defect) {
  const raw = String(defect?.title || '').trim();
  const match = raw.match(/^([^:：]{2,42})\s*[:：]\s*(.+)$/);
  if (match) return { ruleKey: match[1].trim(), chip: match[2].trim() };
  return { ruleKey: raw, chip: '' };
}

function groupDefects(defects = []) {
  const buckets = new Map();
  const order = [];
  for (const defect of defects) {
    const { ruleKey, chip } = parseDefectRule(defect);
    const key = chip ? `${defect.type}::${ruleKey}` : `__single__::${defect.id}`;
    if (!buckets.has(key)) {
      const entry = { key, type: defect.type, ruleKey, items: [], chips: [] };
      buckets.set(key, entry);
      order.push(entry);
    }
    const bucket = buckets.get(key);
    bucket.items.push(defect);
    if (chip) bucket.chips.push({ id: defect.id, label: chip, defect });
  }
  return order.map(entry => ({ ...entry, isGroup: entry.items.length > 1, primary: entry.items[0] }));
}

test('groupDefects aggregates multiple same-rule warnings into one compact group card', () => {
  const defects = [
    { id: 'd1', type: 'warning', title: 'FSM 状态缺少 source 映射: S_IDLE' },
    { id: 'd2', type: 'warning', title: 'FSM 状态缺少 source 映射: S_RUN' },
    { id: 'd3', type: 'warning', title: 'FSM 状态缺少 source 映射: S_DONE' },
    { id: 'd4', type: 'fatal', title: '时序逻辑缺少复位定义', options: ['异步低电平 rst_n', '同步高电平 rst'] },
  ];

  const grouped = groupDefects(defects);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].isGroup, true);
  assert.equal(grouped[0].ruleKey, 'FSM 状态缺少 source 映射');
  assert.deepEqual(grouped[0].chips.map(c => c.label), ['S_IDLE', 'S_RUN', 'S_DONE']);
  assert.equal(grouped[1].isGroup, false);
  assert.equal(grouped[1].primary.id, 'd4');
});

test('uiSurface defaults to solid engineering mode', () => {
  const src = readFileSync(resolve('src/lib/uiSurface.js'), 'utf8');
  assert.match(src, /return 'solid'/);
  assert.match(src, /dataset\.uiSurface/);
});

test('cleanDefectOptions deduplicates repeated pills and trims broken unclosed parentheticals', () => {
  function cleanDefectOptions(rawOptions = []) {
    const seen = new Set();
    const result = [];
    for (const raw of rawOptions) {
      let opt = String(raw || '').trim();
      if (!opt) continue;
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

  const dirty = [
    '✅ 全盘接受所有默认值并确认',
    '接受默认：时钟信号与时钟边沿（4 级流水线通常需要时钟 并确认',
    '接受默认：FSM 时钟未指定，请明确时钟信号与边沿 并确认',
    '接受默认：FSM 时钟未指定，请明确时钟信号与边沿 并确认',
    '接受默认：FSM 时钟未指定，请明确时钟信号与边沿 并确认',
  ];
  assert.deepEqual(cleanDefectOptions(dirty), [
    '✅ 全盘接受所有默认值并确认',
    '接受默认：时钟信号与时钟边沿 并确认',
    '接受默认：FSM 时钟未指定，请明确时钟信号与边沿 并确认',
  ]);
});

test('AIChatPanel send uses live contextQuote ref & deps so first click includes quote', () => {
  const src = readFileSync(resolve('src/components/AIChatPanel.jsx'), 'utf8');
  assert.match(src, /contextQuoteRef\.current/);
  assert.match(src, /contextQuote,\s*onClearQuote,\s*state\.apiUrl,\s*state\.moduleName/);
});

test('DiagnosticMatrix removes duplicate standalone Ask button and WorkflowMessage constrains grid overflow', () => {
  const dmSrc = readFileSync(resolve('src/components/DiagnosticMatrix.jsx'), 'utf8');
  const wmCss = readFileSync(resolve('src/components/WorkflowMessage.css'), 'utf8');
  const wsSrc = readFileSync(resolve('src/components/Workspace.jsx'), 'utf8');
  // Standalone Row-1 "问助手" removed (kept only inside CustomAdvicePopover as "不懂？问助手")
  assert.doesNotMatch(dmSrc, /copy\('问助手',\s*'Ask'\)/);
  assert.match(dmSrc, /copy\('不懂？问助手',\s*'Ask AI Chat'\)/);
  // Batch repair button no longer says "并复检" and Workspace does not auto-trigger runStaticCheck
  assert.doesNotMatch(dmSrc, /批量修复并复检/);
  assert.doesNotMatch(wsSrc, /triggerRecheck:\s*true/);
  assert.doesNotMatch(wsSrc, /localRepairedIds/);
  // Grid details track constrained to minmax(0, 1fr) so cards never overflow outside bubble
  assert.match(wmCss, /\.workflow-message-details\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
});
