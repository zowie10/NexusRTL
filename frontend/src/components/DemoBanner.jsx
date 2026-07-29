import { useEffect, useState } from 'react';
import { useNexus } from '../context/NexusContext';
import { Loader2, CheckCircle2 } from 'lucide-react';

const stepInfo = [
  null,
  { icon:'✍️', text:'正在输入自然语言需求...' },
  { icon:'🤖', text:'AI 正在提取结构化 IR 模型' },
  { icon:'🔍', text:'执行静态一致性检查' },
  { icon:'🔧', text:'AI 自动修复发现的缺陷' },
  { icon:'⚡', text:'生成可综合 Verilog RTL 代码' },
];

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

export default function DemoBanner() {
  const ctx = useNexus();
  const { isDemoMode, _dispatch, runStaticCheck, generateRTL } = ctx;
  const [step, setStep] = useState(-1);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!isDemoMode || step >= 0) return;
    setStep(0);
    let cancelled = false;

    const DEMO_IR = {
      interfaceDefs: [
        { id:'if-1',signalName:'clk',bitWidth:'1',direction:'input',cdc:'—' },
        { id:'if-2',signalName:'rst_n',bitWidth:'1',direction:'input',cdc:'—' },
        { id:'if-3',signalName:'enable',bitWidth:'1',direction:'input',cdc:'—' },
        { id:'if-4',signalName:'pause',bitWidth:'1',direction:'input',cdc:'—' },
        { id:'if-5',signalName:'count',bitWidth:'未定义',direction:'output',cdc:'—' },
      ], timingFSM: [], controlDataFlow: [
        { id:'cdf-1',triggerSource:'count',logicExpr:'enable&&!pause?count+1:count',dataPath:'clk上升沿' },
      ],
      constraints: [{ id:'con-1',overflowHandling:'wrap',resetValue:'count=0',edgeCase:'—' }],
      notes: '⚠️ 用户未指定计数器最大值\n⚠️ 用户未指定 count 信号位宽',
      exceptionLogic: '',
    };

    const DEMO_DEFECTS = [
      { id:'def-d1',type:'warning',title:'位宽未指定: 信号 count',description:'信号 count 的位宽未定义',ignored:false,resolved:false,options:['设定为 8 位','设定为 16 位','设定为 32 位'] },
      { id:'def-d2',type:'warning',title:'信息缺失: 未指定计数器最大值',description:'用户未说明计数到多少后回绕',ignored:false,resolved:false,options:['最大值 255 满量程回绕','自定义最大值'] },
    ];

    const FIXED_IR = {
      ...DEMO_IR,
      interfaceDefs: DEMO_IR.interfaceDefs.map(d => d.signalName==='count' ? {...d, bitWidth:'8'} : d),
      constraints: [{ ...DEMO_IR.constraints[0], edgeCase:'最大值255后回绕' }],
      notes: '⚠️ 用户未指定计数器最大值，假设满量程255回绕\n✅ 已修复 count 位宽为 8',
    };

    async function play() {
      await delay(1500); if (cancelled) return;
      setStep(1);
      await delay(2000); if (cancelled) return;
      setStep(2);
      _dispatch({ type: 'SET_IR_DATA', payload: DEMO_IR });
      _dispatch({ type: 'SET_STAGE', payload: 2 });
      _dispatch({ type: 'ADD_MESSAGE', payload: { id:'msg-d1',role:'user',content:'设计一个8位计数器模块，带使能信号和暂停功能，支持异步低电平复位，回绕到0，输出计数值。',timestamp:Date.now() }});
      await delay(2500); if (cancelled) return;
      _dispatch({ type: 'ADD_MESSAGE', payload: { id:'msg-d2',role:'assistant',content:'✅ [演示] IR 已提取，包含 5 个接口信号。注意到 count 位宽未指定、最大值未定义，已在 notes 中标记。',timestamp:Date.now() }});
      await delay(3500); if (cancelled) return;
      setStep(3);
      _dispatch({ type: 'SET_DEFECTS', payload: DEMO_DEFECTS });
      _dispatch({ type: 'SET_STAGE', payload: 3 });
      await delay(1500); if (cancelled) return;
      _dispatch({ type: 'ADD_MESSAGE', payload: { id:'msg-d3',role:'system',content:'🔍 [演示] 静态检查发现 2 个警告：位宽未指定、最大值未定义。',timestamp:Date.now() }});
      await delay(3500); if (cancelled) return;
      setStep(4);
      await delay(1200); if (cancelled) return;
      _dispatch({ type: 'APPLY_IR_FIX', payload: FIXED_IR });
      _dispatch({ type: 'SET_DEFECTS', payload: DEMO_DEFECTS.map(d=>({...d,resolved:true})) });
      _dispatch({ type: 'ADD_MESSAGE', payload: { id:'msg-d4',role:'system',content:'🔧 [演示] AI 已自动修复 2 个缺陷：count 位宽设为 8，最大值设为 255。查看右侧 IR 编辑器橙色标记。',timestamp:Date.now() }});
      await delay(300); if (cancelled) return;
      _dispatch({ type: 'HIDE_UNDO_BAR' });
      await delay(4000); if (cancelled) return;
      setStep(5);
      _dispatch({ type: 'SET_STAGE', payload: 4 });
      _dispatch({ type: 'SET_ACTIVE_TAB', payload: 'rtl' });
      const demoCode = `module counter_8bit (\n  input  wire       clk,\n  input  wire       rst_n,\n  input  wire       enable,\n  input  wire       pause,\n  output reg  [7:0] count\n);\n\n  always_ff @(posedge clk or negedge rst_n) begin\n    if (!rst_n) count <= 8'h00;\n    else if (enable && !pause) count <= count + 8'h01;\n  end\nendmodule`;
      for (let i = 0; i < demoCode.length; i += 5) {
        if (cancelled) return;
        _dispatch({ type: 'APPEND_RTL_CODE', payload: demoCode.slice(i,i+5) });
        await delay(30);
      }
      _dispatch({ type: 'SET_HAS_GENERATED_RTL', payload: true });
      await delay(2000); if (cancelled) return;
      setDone(true);
    }
    play();
    return () => { cancelled = true; };
  }, [isDemoMode]);

  if (!isDemoMode) return null;

  return (
    <>
      <div className={`px-4 py-2 border-b transition-colors ${done ? 'bg-accent-green/10 border-accent-green/20' : 'bg-gradient-to-r from-accent-blue/10 to-accent-purple/10 border-accent-blue/20'}`}>
        <div className="flex items-center gap-3">
          {done ? <CheckCircle2 className="w-4 h-4 text-accent-green" /> : <Loader2 className="w-4 h-4 text-accent-blue animate-spin" />}
          <span className="text-sm text-nexus-300">{done ? '✅ 演示完成！' : `演示中 — ${stepInfo[step]?.text || ''}`}</span>
          <div className="flex-1" />
          <span className="text-xs text-nexus-600">预设示例 · 无需 API Key</span>
        </div>
      </div>
      {stepInfo[step] && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center">
          <div className="glass-panel rounded-2xl px-6 py-4 border border-accent-blue/30 shadow-[0_0_30px_rgba(96,165,250,0.2)] animate-in zoom-in-95 fade-in duration-500">
            <div className="flex items-center gap-3">
              <span className="text-3xl animate-bounce">{stepInfo[step].icon}</span>
              <span className="text-base font-medium text-nexus-200">{stepInfo[step].text}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
