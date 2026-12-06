# 论文一：VeriRefine — 渐进式 RTL 生成框架
## 深度分析报告

---

## 一、项目内容与方法

### 核心观点
在自然语言规格和 Verilog 之间插入一个**可验证的中间表示（ASTF）**，并通过渐进式细化（Abstraction Refinement）提高生成质量。关键创新在于：**将 IR 视为可验证的设计制品，而非临时的提示步骤**。

### 方法架构
```
自然语言规格 → LLM 生成 ASTF → IR 审计 → LLM 生成 Verilog → 仿真验证
                                    ↑                              ↓
                                    └──── 错误反馈回 IR 层 ────────┘
```

**ASTF（Abstract Signal Transition Functions）：**
- 每个信号一个 IR 条目
- 显式捕获：信号行为、接口定义、时序语义、架构意图
- Schema-constrained：结构化约束，非自由文本

**IR 审计机制：**
- Specification coverage：检查所有规格要求是否被 IR 覆盖
- Internal consistency：检查 IR 内部是否有冲突假设
- Grounding check：每个 IR 条目是否可追溯到源规格

**渐进式细化策略：**
- 从抽象规格逐步细化到 RTL
- 错误定位在抽象层，而非实现层
- 减少下游 RTL 的迭代次数

### 关键数据
- RTLLMv2.0：functional pass@1 = 94.0%（比直接生成高 30%）
- VerilogEval-Human v2：pass@1 = 98.1%（比直接生成高 12.8%）
- Token 成本：仅为 VerilogCoder 的 1/4

---

## 二、与 NexusRTL 项目的对比

| 维度 | VeriRefine | NexusRTL |
|------|-----------|----------|
| **IR 设计** | ASTF（per-signal，线性表示） | 结构化需求 IR（接口+FSM+约束） |
| **IR 验证** | LLM 软检查（coverage + consistency） | 静态检查 + AI 审计 |
| **时序表达** | 信号级时序语义 | 未涉及时序约束 |
| **FSM 支持** | 无显式 FSM IR | 有 FSM 支持 |
| **协议支持** | 无 | 无 |
| **验证闭环** | Simulation → IR 反馈 | Simulation + 反例驱动修复 |

### VeriRefine 的创新点
1. **IR 作为可验证制品**：不是临时提示，而是可审计、可验证的设计资产
2. **渐进式细化**：从抽象到具体的分层生成策略
3. **错误定位在抽象层**：减少下游 RTL 迭代

### NexusRTL 的优势
1. **IR 表达力更强**：支持 FSM、接口定义、约束
2. **反例驱动修复**：更结构化的错误修复机制
3. **端到端闭环**：从自然语言到 RTL 的完整流水线

---

## 三、当前领域局限性与瓶颈

### IR 表达力局限
- ASTF 是 per-signal 的线性表示，缺乏**并行结构**建模（多模块并发、流水线）
- **时序约束**表达有限：仅覆盖信号级行为，无 Clock/Reset domain crossing
- 缺乏**总线协议**（AXI/AHB）和**状态机**（FSM）的结构化 IR
- IR 审计是 LLM 软检查，非形式化验证，无法保证完备性

### RTL 生成质量瓶颈
- 实验仅在中小规模模块（<100 行 Verilog）上验证
- 未涉及高位宽运算（128-bit MAC）、复杂 FSM、多时钟域设计
- Synthesizability 仅看能否综合，未深入 timing/area 优化

### 验证闭环缺陷
- 反馈循环单向：IR → RTL → simulation pass/fail
- 失败后仅靠 LLM 重新生成，缺乏**结构化错误定位与修复引导**
- 未引入形式验证（SVA assertion checking）
- 收敛迭代步数未分析

---

## 四、今后方向

1. **时序感知 IR**：扩展 ASTF 加入 Clock/Reset domain、timing path constraints
2. **FSM Graph IR**：状态转移图的结构化表示
3. **Formal-guided IR 验证**：将 ASTF 转换为 SVA，用形式验证工具验证
4. **Counter-example 驱动修复**：将仿真反例注入 Prompt 引导修复

---

## 五、NexusRTL 项目改进方案

### 推荐改进：时序感知 IR + FSM Graph IR

**改进内容：**
1. 在现有结构化 IR 基础上扩展 **Temporal Constraint Layer**
   - Clock/Reset domain 声明
   - Timing path constraints（setup/hold）
   - Clock domain crossing 规则
2. 引入 **FSM Graph IR**：状态转移图的结构化表示
   - 状态节点、转移条件、输出动作
   - 支持 Mealy/Moore 机自动识别

**实验方案：**
- Benchmark：traffic_light_controller, uart_rx, spi_master
- Baseline：NexusRTL vs NexusRTL + Temporal/FSM IR
- 指标：functional pass@1, FSM state coverage, timing violation rate

**预期收益：**
- 对含 FSM 和多时钟域设计的 pass@1 提升 15-25%
- 投稿目标：DAC/ICCAD/TCAD
