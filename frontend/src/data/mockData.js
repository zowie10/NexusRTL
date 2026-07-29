/**
 * NexusRTL Mock 数据层
 * 提供初始的四维度 IR 数据、缺陷报告样例、以及 RTL 代码范例。
 */

// ============ 四维度结构化 IR 初始数据 ============

/** ① 接口定义 */
export const initialInterfaceDefs = [
  {
    id: 'if-1',
    signalName: 'clk',
    bitWidth: '1',
    direction: 'input',
    cdc: '同步域 A',
  },
  {
    id: 'if-2',
    signalName: 'rst_n',
    bitWidth: '1',
    direction: 'input',
    cdc: '同步域 A',
  },
  {
    id: 'if-3',
    signalName: 'data_in',
    bitWidth: '32',
    direction: 'input',
    cdc: '同步域 A',
  },
  {
    id: 'if-4',
    signalName: 'data_out',
    bitWidth: '32',
    direction: 'output',
    cdc: '同步域 A',
  },
  {
    id: 'if-5',
    signalName: 'valid_in',
    bitWidth: '1',
    direction: 'input',
    cdc: '同步域 A',
  },
  {
    id: 'if-6',
    signalName: 'valid_out',
    bitWidth: '1',
    direction: 'output',
    cdc: '同步域 A',
  },
];

/** ② 时序与状态迁移 */
export const initialTimingFSM = [
  {
    id: 'fsm-1',
    pipelineStages: '3',
    stateTransition: 'IDLE → CALC → DONE',
    condition: 'valid_in 上升沿触发',
  },
  {
    id: 'fsm-2',
    pipelineStages: '—',
    stateTransition: 'DONE → IDLE',
    condition: '输出握手完成后自动返回',
  },
];

/** ③ 控制与数据流逻辑 */
export const initialControlDataFlow = [
  {
    id: 'cdf-1',
    triggerSource: 'valid_in == 1',
    logicExpr: 'data_buf <= data_in',
    dataPath: 'data_in → 流水线寄存器 → data_out',
  },
  {
    id: 'cdf-2',
    triggerSource: '流水线第 2 级',
    logicExpr: 'data_processed = data_buf * coeff',
    dataPath: '寄存器 → 乘法器 → 下一级',
  },
];

/** ④ 边界约束条件 */
export const initialConstraints = [
  {
    id: 'con-1',
    overflowHandling: '饱和截断（32bit → 32bit 不溢出）',
    resetValue: 'data_out = 32\'h0',
    edgeCase: 'valid_in 持续高电平期间数据逐周期采样',
  },
  {
    id: 'con-2',
    overflowHandling: '—',
    resetValue: 'valid_out = 1\'b0',
    edgeCase: '复位解除后首个有效数据延迟 3 周期',
  },
];

/** 通用注释 */
export const initialNotes = '本模块实现 3 级流水线乘法累加通路，适用于 200MHz 时序收敛场景。';

/** 异常备选逻辑 */
export const initialExceptionLogic = '若乘法器不可用，可降级为移位加法实现（需增加 2 级流水线）。';

// ============ 缺陷报告样例 ============

export const sampleDefects = [
  {
    id: 'def-1',
    type: 'fatal', // 'fatal' | 'warning'
    title: 'CDC 跨时钟域缺乏同步器',
    description:
      '信号 "async_flag" 从时钟域 B 直接扇入到时钟域 A 的 FSM 状态逻辑中，未经过双触发器同步器，存在亚稳态风险。',
    clarificationQuestion: '请选择同步策略：',
    options: [
      '添加双触发器同步器 (2-FF synchronizer)',
      '添加握手同步协议 (handshake)',
      '改为异步 FIFO 传输',
    ],
    multiSelect: false,
    relatedField: 'if-5', // 关联的接口定义 ID
  },
  {
    id: 'def-2',
    type: 'warning',
    title: '端口 data_aux 悬空未连接',
    description:
      '输出端口 "data_aux" 在当前设计中未被驱动，综合后将产生网表悬空警告。若该端口确非必需，建议从接口定义中移除。',
    clarificationQuestion: '如何处理此端口？',
    options: [
      '移除该端口定义',
      '添加默认驱动逻辑（赋值 0）',
      '保留悬空，忽略警告',
    ],
    multiSelect: false,
    relatedField: null,
  },
  {
    id: 'def-3',
    type: 'warning',
    title: '复位行为未完全定义',
    description:
      'FSM 状态 "CALC" 和 "DONE" 在 rst_n 复位时未显式指定回归状态。综合工具可能生成意外锁存器。',
    clarificationQuestion: '复位时 FSM 应回到哪个状态？',
    options: ['IDLE', '保持当前状态', '自定义状态（请在下方填写）'],
    multiSelect: false,
    relatedField: 'fsm-1',
  },
];

// ============ RTL 代码范例 ============

export const sampleRTLCode = `// ============================================
// NexusRTL 自动生成 — 3 级流水线 MAC 模块
// 生成时间: 2026-07-24 08:32:00 UTC
// ============================================

module mac_pipeline #(
  parameter DATA_WIDTH = 32
) (
  input  wire                   clk,
  input  wire                   rst_n,
  input  wire [DATA_WIDTH-1:0]  data_in,
  input  wire                   valid_in,
  output reg  [DATA_WIDTH-1:0]  data_out,
  output reg                    valid_out
);

  // ---- 流水线寄存器 ----
  reg [DATA_WIDTH-1:0] pipe_stage1;
  reg [DATA_WIDTH-1:0] pipe_stage2;
  reg                  valid_stage1;
  reg                  valid_stage2;

  // ---- FSM 状态编码 ----
  localparam IDLE = 2'b00;
  localparam CALC = 2'b01;
  localparam DONE = 2'b10;

  reg [1:0] state, state_next;

  // ---- 状态迁移 ----
  always @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      state <= IDLE;
    end else begin
      state <= state_next;
    end
  end

  // ---- 下一状态逻辑 ----
  always @(*) begin
    state_next = state;
    case (state)
      IDLE: if (valid_in) state_next = CALC;
      CALC: state_next = DONE;
      DONE: state_next = IDLE;
      default: state_next = IDLE;
    endcase
  end

  // ---- 数据通路 ----
  always @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      pipe_stage1  <= {DATA_WIDTH{1'b0}};
      pipe_stage2  <= {DATA_WIDTH{1'b0}};
      valid_stage1 <= 1'b0;
      valid_stage2 <= 1'b0;
      data_out     <= {DATA_WIDTH{1'b0}};
      valid_out    <= 1'b0;
    end else begin
      // 第 1 级：采样输入
      pipe_stage1  <= data_in;
      valid_stage1 <= valid_in;
      // 第 2 级：处理
      pipe_stage2  <= pipe_stage1;
      valid_stage2 <= valid_stage1;
      // 第 3 级：输出
      data_out     <= pipe_stage2;
      valid_out    <= valid_stage2;
    end
  end

endmodule`;

// ============ 流水线阶段定义 ============

export const pipelineStages = [
  { step: 1, label: '自然语言输入', icon: 'MessageSquare', desc: '描述设计意图' },
  { step: 2, label: '结构化 IR 建模', icon: 'Layers', desc: '四维度建模' },
  { step: 3, label: '一致性静态检查', icon: 'ShieldCheck', desc: '缺陷检测' },
  { step: 4, label: 'RTL 代码生成', icon: 'Code2', desc: '输出 Verilog' },
];
