import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDefectText, formatAllDefectsText } from '../src/data/defectFormat.js';

test('formats a single defect without duplicate lines', () => {
  const text = formatDefectText({
    id: 'def-1',
    type: 'warning',
    title: "FSM 不可达: '010' 缺少入边",
    clarificationQuestion: "FSM 不可达: '010' 缺少入边",
    description: "状态 '010' 缺少从其他状态进入的转移条件。",
    relatedField: 'timing_fsm.fsm_states',
  }, 'zh');
  assert.equal(text, [
    "[警告] FSM 不可达: '010' 缺少入边",
    "状态 '010' 缺少从其他状态进入的转移条件。",
    '关联字段: timing_fsm.fsm_states',
  ].join('\n'));
});

test('formats all defects with summary, numbering, severity, and status tags', () => {
  const defects = [
    { id: 'd1', type: 'fatal', title: '缺少时钟信号', clarificationQuestion: '请指定主时钟端口名称', description: '时序逻辑未声明时钟输入。' },
    { id: 'd2', type: 'warning', title: '未指定复位极性', description: 'reset_behavior=unspecified', ignored: true },
    { id: 'd3', type: 'warning', title: '位宽不匹配', description: '已由 AI 修正' },
  ];
  const all = formatAllDefectsText(defects, {
    lang: 'zh',
    summary: '检查发现 1 个致命错误 · 2 个警告。',
    repairedIds: new Set(['d3']),
  });
  assert.match(all, /^检查发现 1 个致命错误 · 2 个警告。/);
  assert.match(all, /1\. \[致命错误\] 缺少时钟信号\n请指定主时钟端口名称\n时序逻辑未声明时钟输入。/);
  assert.match(all, /2\. \[警告\] \[已忽略\] 未指定复位极性/);
  assert.match(all, /3\. \[警告\] \[已修复\] 位宽不匹配/);
});

test('formats defects in English when lang is en', () => {
  const all = formatAllDefectsText([
    { id: 'd1', type: 'fatal', title: 'Missing clock', description: 'No clock declared', relatedField: 'timing_fsm.clock_name' },
  ], { lang: 'en', summary: 'Found 1 fatal error.' });
  assert.equal(all, [
    'Found 1 fatal error.',
    '',
    '1. [Fatal error] Missing clock',
    'No clock declared',
    'Related field: timing_fsm.clock_name',
  ].join('\n'));
});
