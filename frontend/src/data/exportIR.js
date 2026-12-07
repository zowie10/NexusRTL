import { frontendToBackendIR } from './irConverter.js';
import { safeModuleName } from './sessionStorage.js';

export async function exportIRFile(ir, name, browser = window) {
  const blob = new Blob([JSON.stringify(ir, null, 2) + '\n'], { type: 'application/json' });
  if (browser.showSaveFilePicker) {
    let handle;
    try { handle = await browser.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Hardware IR (JSON)', accept: { 'application/json': ['.json'] } }] }); }
    catch (error) { if (error.name === 'AbortError') return false; throw error; }
    const writer = await handle.createWritable();
    try { await writer.write(blob); await writer.close(); }
    catch (error) { await writer.abort().catch(() => {}); throw error; }
  } else {
    const url = browser.URL.createObjectURL(blob);
    const anchor = browser.document.createElement('a');
    anchor.href = url; anchor.download = name;
    browser.document.body.appendChild(anchor); anchor.click(); anchor.remove();
    browser.setTimeout(() => browser.URL.revokeObjectURL(url), 1000);
  }
  return true;
}

function wrapText(ctx, text, maxWidth) {
  const raw = String(text ?? '').replace(/\r\n/g, '\n');
  if (!raw.trim()) return ['—'];
  const lines = [];
  for (const para of raw.split('\n')) {
    if (!para) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const ch of para) {
      const next = current + ch;
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current);
        current = ch;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : ['—'];
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function formatSigned(val, zh) {
  if (val === true) return zh ? '有符号' : 'Signed';
  if (val === false) return zh ? '无符号' : 'Unsigned';
  return zh ? '未指定' : 'Unspecified';
}

function buildIRRenderPlan(state, lang = 'zh') {
  const zh = lang === 'zh';
  const normalizedState = {
    interfaceDefs: [],
    timingFSM: [],
    controlDataFlow: [],
    constraints: [],
    ...state,
  };
  const currentIR = frontendToBackendIR(normalizedState);
  const moduleName = state.moduleName || currentIR?.module_name || 'unnamed_module';
  const iface = state.interfaceDefs || [];
  const fsm = state.fsmDetails ?? state.backendIR?.timing_fsm ?? {};
  const hasDetailedFSM = Boolean(fsm.fsm_states?.length || fsm.fsm_transitions?.length);
  const legacyFSM = state.timingFSM || [];
  const cdf = state.controlDataFlow || [];
  const constraints = state.constraints || [];
  const notes = (state.notes || '').trim();
  const exceptionLogic = (state.exceptionLogic || '').trim();

  const sections = [];

  // 1. 接口定义
  sections.push({
    kind: 'table',
    dot: '#007AFF',
    title: zh ? '接口定义 · Interface' : 'Interface Definition',
    badge: zh ? `${iface.length} 条` : `${iface.length} signals`,
    columns: zh ? ['信号名', '位宽', '方向', '符号类型', 'CDC / 跨时钟域'] : ['Signal', 'Width', 'Direction', 'Signedness', 'CDC'],
    ratios: [0.24, 0.14, 0.16, 0.20, 0.26],
    monoCols: new Set([0, 1, 2]),
    accentCol: 0,
    rows: iface.map(r => [
      r.signalName || '—',
      r.bitWidth ?? '—',
      r.direction || '—',
      formatSigned(r.signed, zh),
      r.cdc || '—',
    ]),
    empty: zh ? '暂无接口定义' : 'No interface definitions',
  });

  // 2. 时序与状态迁移
  if (hasDetailedFSM) {
    const unknown = zh ? '未知 / 未指定' : 'Unknown';
    const meta = [
      [zh ? '流水线级数' : 'Pipeline stages', String(fsm.pipeline_stages ?? 0)],
      [zh ? 'FSM 初始状态' : 'Initial state', fsm.initial_state || unknown],
      [zh ? '时钟信号 / 边沿' : 'Clock / Edge', `${fsm.clock_name || unknown} (${fsm.clock_edge || unknown})`],
      [zh ? '复位信号 / 方式' : 'Reset / Mode', `${fsm.reset_name || unknown} · ${currentIR.constraints?.reset_behavior || 'unspecified'}`],
    ];
    const stateItems = (fsm.fsm_states || []).map(s => {
      const outs = (s.outputs || []).map(o => `${o.signal_name || '?'} = ${o.value ?? '?'}`).join('  |  ');
      return {
        name: s.name || 'STATE',
        desc: s.description || (zh ? '无描述' : 'No description'),
        outputs: outs,
        defaultNext: s.default_transition || '',
      };
    });
    const transRows = (fsm.fsm_transitions || []).map(t => [
      t.from_state || '—',
      t.to_state || '—',
      t.condition || '—',
    ]);
    sections.push({
      kind: 'fsm',
      dot: '#10B981',
      title: zh ? '时序与状态迁移 · FSM 详细规格' : 'Timing & FSM · Detailed Spec',
      badge: zh ? `${stateItems.length} 状态 · ${transRows.length} 转移` : `${stateItems.length} states · ${transRows.length} transitions`,
      meta,
      stateItems,
      transColumns: zh ? ['源状态', '目标状态', '转移条件'] : ['From', 'To', 'Condition'],
      transRows,
    });
  } else {
    sections.push({
      kind: 'table',
      dot: '#10B981',
      title: zh ? '时序与状态迁移 · Timing & FSM' : 'Timing & FSM',
      badge: zh ? `${legacyFSM.length} 条` : `${legacyFSM.length} rows`,
      columns: zh ? ['流水线级数', '状态转移', '转移条件'] : ['Pipeline stages', 'Transition', 'Condition'],
      ratios: [0.22, 0.36, 0.42],
      monoCols: new Set([0, 1]),
      accentCol: -1,
      rows: legacyFSM.map(r => [r.pipelineStages || '—', r.stateTransition || '—', r.condition || '—']),
      empty: zh ? '无需状态机' : 'No FSM needed',
    });
  }

  // 3. 控制与数据流
  sections.push({
    kind: 'table',
    dot: '#F59E0B',
    title: zh ? '控制与数据流 · Control & Data' : 'Control & Data Flow',
    badge: zh ? `${cdf.length} 条` : `${cdf.length} rows`,
    columns: zh ? ['触发源 / 信号', '逻辑表达式', '数据通路 / 条件'] : ['Trigger / Signal', 'Expression', 'Data path'],
    ratios: [0.24, 0.42, 0.34],
    monoCols: new Set([0, 1]),
    accentCol: 0,
    rows: cdf.map(r => (
      String(r.id || '').startsWith('ts-')
        ? [r.signalName || '—', r.logicExpr || '—', r.triggerCondition || '—']
        : [r.name || '—', r.expression || '—', r.description || '—']
    )),
    empty: zh ? '暂无数据通路定义' : 'No control/data entries',
  });

  // 4. 边界约束
  sections.push({
    kind: 'table',
    dot: '#EF4444',
    title: zh ? '边界约束 · Constraints' : 'Constraints',
    badge: zh ? `${constraints.length} 条` : `${constraints.length} rows`,
    columns: zh ? ['溢出处理', '复位初值', '极限情况'] : ['Overflow', 'Reset value', 'Edge cases'],
    ratios: [0.32, 0.32, 0.36],
    monoCols: new Set([1]),
    accentCol: -1,
    rows: constraints.map(r => [r.overflowHandling || '—', r.resetValue || '—', r.edgeCase || '—']),
    empty: zh ? '暂无边界约束' : 'No constraints',
  });

  // 5. 通用注释
  if (notes) {
    sections.push({
      kind: 'text',
      dot: '#8B5CF6',
      title: zh ? '通用注释 · Notes' : 'General Notes',
      text: notes,
      tone: 'normal',
    });
  }

  // 6. 异常备选逻辑
  if (exceptionLogic) {
    sections.push({
      kind: 'text',
      dot: '#F59E0B',
      title: zh ? '异常备选逻辑 · Exception Logic' : 'Exception Logic',
      text: exceptionLogic,
      tone: 'warn',
    });
  }

  const stats = [
    zh ? `接口 ${iface.length}` : `${iface.length} Ports`,
    hasDetailedFSM
      ? (zh ? `状态 ${fsm.fsm_states?.length || 0}` : `${fsm.fsm_states?.length || 0} States`)
      : (zh ? `时序 ${legacyFSM.length}` : `${legacyFSM.length} FSM`),
    zh ? `数据流 ${cdf.length}` : `${cdf.length} Flows`,
    zh ? `约束 ${constraints.length}` : `${constraints.length} Constraints`,
  ];

  return { moduleName, sections, stats, zh };
}

function layoutAndDraw(ctx, plan, width, dark, dryRun) {
  const palette = dark ? {
    bg: '#121214',
    card: '#1C1C1F',
    cardBorder: 'rgba(255, 255, 255, 0.09)',
    subBg: 'rgba(255, 255, 255, 0.04)',
    thBg: 'rgba(255, 255, 255, 0.05)',
    divider: 'rgba(255, 255, 255, 0.08)',
    text: '#F4F4F5',
    text2: '#A1A1AA',
    text3: '#71717A',
    accent: '#0A84FF',
    warn: '#FB7185',
    pillBg: 'rgba(255, 255, 255, 0.08)',
  } : {
    bg: '#F5F5F7',
    card: '#FFFFFF',
    cardBorder: 'rgba(15, 23, 42, 0.08)',
    subBg: '#F8FAFC',
    thBg: '#F8FAFC',
    divider: 'rgba(15, 23, 42, 0.07)',
    text: '#1D1D1F',
    text2: '#575651',
    text3: '#86868B',
    accent: '#007AFF',
    warn: '#DC2626',
    pillBg: 'rgba(15, 23, 42, 0.055)',
  };

  const SANS = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
  const MONO = '"JetBrains Mono", "SF Mono", Consolas, monospace';

  const padX = 36;
  const contentW = width - padX * 2;
  let y = 36;

  if (!dryRun) {
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, ctx.canvas?.height || 20000);
  }

  // ── 抬头卡片 ──
  const headerH = 122;
  if (!dryRun) {
    drawRoundedRect(ctx, padX, y, contentW, headerH, 20);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.strokeStyle = palette.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    // 左侧品牌色细条
    drawRoundedRect(ctx, padX + 18, y + 22, 4, 78, 2);
    ctx.fillStyle = palette.accent;
    ctx.fill();

    // 眉标
    ctx.font = `600 11px ${MONO}`;
    ctx.fillStyle = palette.accent;
    ctx.fillText('NEXUSRTL · HARDWARE IR SPECIFICATION', padX + 34, y + 34);

    // 模块名称
    ctx.font = `700 25px ${MONO}`;
    ctx.fillStyle = palette.text;
    ctx.fillText(plan.moduleName, padX + 34, y + 68);

    // 统计胶囊 + 导出时间
    let pillX = padX + 34;
    ctx.font = `500 11.5px ${SANS}`;
    for (const stat of plan.stats) {
      const tw = ctx.measureText(stat).width;
      const pw = tw + 18;
      drawRoundedRect(ctx, pillX, y + 82, pw, 23, 11.5);
      ctx.fillStyle = palette.pillBg;
      ctx.fill();
      ctx.fillStyle = palette.text2;
      ctx.fillText(stat, pillX + 9, y + 97.5);
      pillX += pw + 8;
    }

    const stamp = new Date().toLocaleString(plan.zh ? 'zh-CN' : 'en-US', { hour12: false });
    ctx.font = `400 11.5px ${MONO}`;
    ctx.fillStyle = palette.text3;
    const stampW = ctx.measureText(stamp).width;
    ctx.fillText(stamp, padX + contentW - 22 - stampW, y + 34);
  }
  y += headerH + 18;

  // ── 各维度卡片 ──
  const cardPadX = 20;
  const innerW = contentW - cardPadX * 2;
  const lineH = 20;

  for (const sec of plan.sections) {
    const startY = y;
    const cardHeadH = 46;
    let bodyH = 0;

    if (sec.kind === 'table') {
      const colWidths = sec.ratios.map(r => Math.floor(innerW * r));
      if (!sec.rows.length) {
        bodyH = 54;
      } else {
        const thH = 34;
        const measuredRows = sec.rows.map(row => {
          const cellLines = row.map((cell, ci) => {
            ctx.font = `${ci === sec.accentCol ? '600' : '400'} 12.5px ${sec.monoCols.has(ci) ? MONO : SANS}`;
            return wrapText(ctx, cell, colWidths[ci] - 20);
          });
          const maxLines = Math.max(1, ...cellLines.map(ls => ls.length));
          return { cellLines, h: Math.max(38, maxLines * lineH + 16) };
        });
        bodyH = thH + measuredRows.reduce((acc, r) => acc + r.h, 0) + 14;

        if (!dryRun) {
          const cardH = cardHeadH + bodyH;
          drawRoundedRect(ctx, padX, startY, contentW, cardH, 18);
          ctx.fillStyle = palette.card;
          ctx.fill();
          ctx.strokeStyle = palette.cardBorder;
          ctx.lineWidth = 1;
          ctx.stroke();

          // 表格外框
          const tblX = padX + cardPadX;
          const tblY = startY + cardHeadH;
          const tblH = bodyH - 14;
          drawRoundedRect(ctx, tblX, tblY, innerW, tblH, 12);
          ctx.strokeStyle = palette.divider;
          ctx.lineWidth = 1;
          ctx.stroke();

          // 表头底色
          ctx.save();
          drawRoundedRect(ctx, tblX, tblY, innerW, tblH, 12);
          ctx.clip();
          ctx.fillStyle = palette.thBg;
          ctx.fillRect(tblX, tblY, innerW, thH);

          let cx = tblX;
          ctx.font = `600 11.5px ${SANS}`;
          ctx.fillStyle = palette.text3;
          sec.columns.forEach((col, ci) => {
            ctx.fillText(col, cx + 10, tblY + 21);
            cx += colWidths[ci];
          });

          let ry = tblY + thH;
          measuredRows.forEach(mRow => {
            ctx.beginPath();
            ctx.moveTo(tblX, ry);
            ctx.lineTo(tblX + innerW, ry);
            ctx.strokeStyle = palette.divider;
            ctx.stroke();

            let cellX = tblX;
            mRow.cellLines.forEach((lines, ci) => {
              ctx.font = `${ci === sec.accentCol ? '600' : '400'} 12.5px ${sec.monoCols.has(ci) ? MONO : SANS}`;
              ctx.fillStyle = ci === sec.accentCol ? palette.accent : palette.text;
              lines.forEach((ln, li) => {
                ctx.fillText(ln, cellX + 10, ry + 22 + li * lineH);
              });
              cellX += colWidths[ci];
            });
            ry += mRow.h;
          });
          ctx.restore();
        }
      }

      if (!sec.rows.length && !dryRun) {
        const cardH = cardHeadH + bodyH;
        drawRoundedRect(ctx, padX, startY, contentW, cardH, 18);
        ctx.fillStyle = palette.card;
        ctx.fill();
        ctx.strokeStyle = palette.cardBorder;
        ctx.stroke();
        ctx.font = `400 12.5px ${SANS}`;
        ctx.fillStyle = palette.text3;
        ctx.fillText(sec.empty, padX + cardPadX, startY + cardHeadH + 26);
      }
    } else if (sec.kind === 'fsm') {
      // 1) 参数 2x2 栅格
      const metaGap = 10;
      const metaColW = (innerW - metaGap) / 2;
      const metaBoxH = 48;
      const metaGridH = Math.ceil(sec.meta.length / 2) * (metaBoxH + metaGap);

      // 2) 状态卡片列表
      const measuredStates = sec.stateItems.map(st => {
        ctx.font = `400 12.5px ${SANS}`;
        const descLines = wrapText(ctx, st.desc, innerW - 32);
        ctx.font = `500 12px ${MONO}`;
        const outLines = st.outputs ? wrapText(ctx, `${plan.zh ? '输出：' : 'Outputs: '}${st.outputs}`, innerW - 32) : [];
        const defLines = st.defaultNext ? wrapText(ctx, `${plan.zh ? '默认转移 → ' : 'Default → '}${st.defaultNext}`, innerW - 32) : [];
        const h = 36 + descLines.length * lineH + (outLines.length ? outLines.length * 19 + 6 : 0) + (defLines.length ? defLines.length * 19 + 4 : 0) + 12;
        return { st, descLines, outLines, defLines, h };
      });
      const statesH = measuredStates.reduce((acc, s) => acc + s.h + 10, 0);

      // 3) 转移条件表
      const tColW = [Math.floor(innerW * 0.22), Math.floor(innerW * 0.22), innerW - Math.floor(innerW * 0.44)];
      const measuredTrans = sec.transRows.map(row => {
        const cellLines = row.map((cell, ci) => {
          ctx.font = `${ci < 2 ? '600' : '400'} 12.5px ${ci < 2 ? MONO : SANS}`;
          return wrapText(ctx, cell, tColW[ci] - 20);
        });
        const maxL = Math.max(1, ...cellLines.map(ls => ls.length));
        return { cellLines, h: Math.max(36, maxL * lineH + 14) };
      });
      const transH = measuredTrans.length ? 34 + measuredTrans.reduce((acc, r) => acc + r.h, 0) + 12 : 0;

      bodyH = metaGridH + statesH + transH + 16;

      if (!dryRun) {
        const cardH = cardHeadH + bodyH;
        drawRoundedRect(ctx, padX, startY, contentW, cardH, 18);
        ctx.fillStyle = palette.card;
        ctx.fill();
        ctx.strokeStyle = palette.cardBorder;
        ctx.stroke();

        let curY = startY + cardHeadH;
        // 参数卡
        sec.meta.forEach(([k, v], idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const bx = padX + cardPadX + col * (metaColW + metaGap);
          const by = curY + row * (metaBoxH + metaGap);
          drawRoundedRect(ctx, bx, by, metaColW, metaBoxH, 11);
          ctx.fillStyle = palette.subBg;
          ctx.fill();
          ctx.strokeStyle = palette.divider;
          ctx.stroke();

          ctx.font = `500 11px ${SANS}`;
          ctx.fillStyle = palette.text3;
          ctx.fillText(k, bx + 12, by + 18);
          ctx.font = `600 12.5px ${MONO}`;
          ctx.fillStyle = palette.text;
          ctx.fillText(v, bx + 12, by + 37);
        });
        curY += metaGridH + 4;

        // 状态卡
        for (const ms of measuredStates) {
          drawRoundedRect(ctx, padX + cardPadX, curY, innerW, ms.h, 12);
          ctx.fillStyle = palette.subBg;
          ctx.fill();
          ctx.strokeStyle = palette.divider;
          ctx.stroke();

          ctx.font = `700 13px ${MONO}`;
          ctx.fillStyle = '#10B981';
          ctx.fillText(ms.st.name, padX + cardPadX + 14, curY + 24);

          let ly = curY + 46;
          ctx.font = `400 12.5px ${SANS}`;
          ctx.fillStyle = palette.text;
          for (const ln of ms.descLines) {
            ctx.fillText(ln, padX + cardPadX + 14, ly);
            ly += lineH;
          }
          if (ms.outLines.length) {
            ly += 4;
            ctx.font = `500 12px ${MONO}`;
            ctx.fillStyle = palette.accent;
            for (const ln of ms.outLines) {
              ctx.fillText(ln, padX + cardPadX + 14, ly);
              ly += 19;
            }
          }
          if (ms.defLines.length) {
            ly += 2;
            ctx.font = `500 11.5px ${MONO}`;
            ctx.fillStyle = palette.text2;
            for (const ln of ms.defLines) {
              ctx.fillText(ln, padX + cardPadX + 14, ly);
              ly += 19;
            }
          }
          curY += ms.h + 10;
        }

        // 转移表
        if (measuredTrans.length) {
          const tblX = padX + cardPadX;
          const tblH = transH - 12;
          drawRoundedRect(ctx, tblX, curY, innerW, tblH, 12);
          ctx.strokeStyle = palette.divider;
          ctx.stroke();
          ctx.save();
          drawRoundedRect(ctx, tblX, curY, innerW, tblH, 12);
          ctx.clip();
          ctx.fillStyle = palette.thBg;
          ctx.fillRect(tblX, curY, innerW, 34);
          let cx = tblX;
          ctx.font = `600 11.5px ${SANS}`;
          ctx.fillStyle = palette.text3;
          sec.transColumns.forEach((c, ci) => {
            ctx.fillText(c, cx + 10, curY + 21);
            cx += tColW[ci];
          });
          let ry = curY + 34;
          measuredTrans.forEach(mt => {
            ctx.beginPath();
            ctx.moveTo(tblX, ry);
            ctx.lineTo(tblX + innerW, ry);
            ctx.strokeStyle = palette.divider;
            ctx.stroke();
            let cellX = tblX;
            mt.cellLines.forEach((lines, ci) => {
              ctx.font = `${ci < 2 ? '600' : '400'} 12.5px ${ci < 2 ? MONO : SANS}`;
              ctx.fillStyle = ci < 2 ? palette.accent : palette.text;
              lines.forEach((ln, li) => {
                ctx.fillText(ln, cellX + 10, ry + 21 + li * lineH);
              });
              cellX += tColW[ci];
            });
            ry += mt.h;
          });
          ctx.restore();
        }
      }
    } else if (sec.kind === 'text') {
      ctx.font = `400 13px ${SANS}`;
      const lines = wrapText(ctx, sec.text, innerW - 24);
      bodyH = lines.length * 22 + 28;
      if (!dryRun) {
        const cardH = cardHeadH + bodyH;
        drawRoundedRect(ctx, padX, startY, contentW, cardH, 18);
        ctx.fillStyle = palette.card;
        ctx.fill();
        ctx.strokeStyle = palette.cardBorder;
        ctx.stroke();

        drawRoundedRect(ctx, padX + cardPadX, startY + cardHeadH, innerW, bodyH - 14, 12);
        ctx.fillStyle = palette.subBg;
        ctx.fill();
        ctx.font = `400 13px ${SANS}`;
        ctx.fillStyle = sec.tone === 'warn' ? palette.warn : palette.text;
        lines.forEach((ln, li) => {
          ctx.fillText(ln, padX + cardPadX + 12, startY + cardHeadH + 22 + li * 22);
        });
      }
    }

    // 绘制卡片统一头部
    if (!dryRun) {
      ctx.fillStyle = sec.dot;
      ctx.beginPath();
      ctx.arc(padX + cardPadX + 5, startY + 24, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = `600 14px ${SANS}`;
      ctx.fillStyle = palette.text;
      ctx.fillText(sec.title, padX + cardPadX + 18, startY + 29);

      if (sec.badge) {
        ctx.font = `500 11px ${SANS}`;
        const bw = ctx.measureText(sec.badge).width + 16;
        const bx = padX + contentW - cardPadX - bw;
        drawRoundedRect(ctx, bx, startY + 13, bw, 22, 11);
        ctx.fillStyle = palette.pillBg;
        ctx.fill();
        ctx.fillStyle = palette.text2;
        ctx.fillText(sec.badge, bx + 8, startY + 28);
      }
    }

    y += cardHeadH + bodyH + 16;
  }

  // ── 底部水印 ──
  const footerH = 38;
  if (!dryRun) {
    const footerText = 'Generated by NexusRTL Copilot · Structured Hardware IR Specification';
    ctx.font = `500 11px ${MONO}`;
    ctx.fillStyle = palette.text3;
    const fw = ctx.measureText(footerText).width;
    ctx.fillText(footerText, (width - fw) / 2, y + 18);
  }
  y += footerH + 14;

  return y;
}

export async function exportIRLongImage(state, { lang = 'zh', dark = false } = {}, browser = window) {
  const plan = buildIRRenderPlan(state, lang);
  const logicalW = 920;

  const measureCanvas = browser.document.createElement('canvas');
  measureCanvas.width = logicalW;
  measureCanvas.height = 100;
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) throw new Error('无法初始化图像画布');

  const logicalH = Math.ceil(layoutAndDraw(mCtx, plan, logicalW, dark, true));
  const maxCanvasPixels = 16000;
  const scale = Math.min(2, maxCanvasPixels / Math.max(logicalH, 1));

  const renderCanvas = browser.document.createElement('canvas');
  renderCanvas.width = Math.round(logicalW * scale);
  renderCanvas.height = Math.round(logicalH * scale);
  const ctx = renderCanvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化图像渲染上下文');
  ctx.scale(scale, scale);

  layoutAndDraw(ctx, plan, logicalW, dark, false);

  const blob = await new Promise((resolve, reject) => {
    renderCanvas.toBlob(result => (result ? resolve(result) : reject(new Error('生成 PNG 图片失败'))), 'image/png');
  });

  const filename = `${safeModuleName(plan.moduleName)}_ir.png`;
  const url = browser.URL.createObjectURL(blob);
  const anchor = browser.document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  browser.document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  browser.setTimeout(() => browser.URL.revokeObjectURL(url), 1500);
  return { filename };
}
