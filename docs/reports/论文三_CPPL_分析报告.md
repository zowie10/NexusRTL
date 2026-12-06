# 论文三：CPPL — 编译器中介的硬件生成框架
## 深度分析报告

---

## 一、项目内容与方法

### 核心观点
LLM 不直接生成 Verilog 或底层 CIRCT IR，而是生成**高层 Python DSL（CPPL）**，由编译器保证正确性。关键创新：**将 LLM 的生成目标从"底层实现"转移到"高层意图"，编译器负责底层正确性**。

### 方法架构
```
用户描述 → CPPL DSL → LLM 生成 CPPL 代码 → 编译器检查 → CIRCT IR → Verilog
                      ↑                      ↓
                      └──── 类型/位宽/合法性错误反馈 ────┘
```

**CPPL DSL 设计：**
- Python-like 语法，降低 LLM 生成难度
- 显式接口定义（module, port, wire）
- 类型系统（bit-width, signed/unsigned）
- 层次结构（instance, connection）

**编译器职责：**
- 类型检查（Type checking）
- 位宽推断（Width inference）
- 接口合法性检查（Port binding validation）
- CIRCT 降级（Deterministic lowering）

**LLM 职责：**
- 仅生成 CPPL 代码（高层意图）
- 不接触底层 CIRCT IR 或 Verilog
- 由编译器保证生成结果的正确性

### 关键数据
- 在 RTLLM 上 functional pass@1 优于直接 Verilog 生成和直接 CIRCT IR 生成
- 编译器可减少综合后电路面积（CIRCT 优化 passes）

---

## 二、与 NexusRTL 项目的对比

| 维度 | CPPL | NexusRTL |
|------|------|----------|
| **需求输入** | 用户手写 CPPL 描述 | 自然语言 → 结构化 IR |
| **LLM 生成目标** | CPPL DSL 代码 | 基于 IR 生成 Verilog |
| **正确性保证** | 编译器静态检查 | Simulation + 反例修复 |
| **位宽处理** | 编译器自动推断 | LLM 自行处理 |
| **层次结构** | CPPL 显式定义 | IR 中接口定义 |
| **时序约束** | 无 | 可扩展 |

### CPPL 的创新点
1. **编译器中介**：LLM 只写高层 DSL，编译器保证底层正确性
2. **类型安全**：编译器负责类型检查和位宽推断
3. **结构保持**：模块层次、端口绑定在编译期显式验证

### NexusRTL 的优势
1. **自然语言输入**：用户无需学习 DSL 语法
2. **IR 验证**：在生成前可审计 IR 的正确性
3. **端到端闭环**：从自然语言到 RTL 的完整流水线

---

## 三、当前领域局限性与瓶颈

### IR 表达力局限
- CPPL 是 Python DSL，本质是**代码**而非**结构化 IR**
- 对 LLM 来说，生成 Python 代码比生成 JSON IR 容易，但表达力受限于 CPPL 语法
- **时序约束**在 CPPL 中无显式表达
- FSM 结构需用户手动编码为 CPPL 状态机语法，缺乏自动化 IR
- **总线协议**（AXI/AHB）需要用户手写 CPPL wrapper，未提供协议模板

### RTL 生成质量瓶颈
- CPPL 依赖 CIRCT 编译器降级，如果 LLM 生成的 CPPL 代码有语义错误，编译器只能检测类型/语法错误，无法检测**功能错误**
- 实验仅在 RTLLM 上验证，均为小模块，未涉及多模块交互或复杂协议
- CPPL 的 "constrained generation" 限制了 LLM 的表达自由度

### 验证闭环缺陷
- 编译器仅提供类型/语法错误信息，无法提供**功能级诊断**
- Simulation 失败后，错误信息无法直接映射回 CPPL 代码中的具体位置
- 未引入形式验证，仅靠 simulation
- 未实现自动修复闭环——simulation 失败后需人工介入

---

## 四、今后方向

1. **时序约束扩展**：在 CPPL DSL 中加入 `@timing` decorator
2. **协议模板库**：预定义 AXI/AHB/I2C/SPI 的 CPPL 模板
3. **Compiler-guided 修复**：将 simulation 反例映射回 CPPL AST 节点
4. **形式验证集成**：在编译期集成 SVA assertion checking

---

## 五、NexusRTL 项目改进方案

### 推荐改进：Compiler-Mediated 生成 + 自动修复闭环

**改进内容：**
1. **在 IR → RTL 路径中引入编译器静态检查**
   - 类型检查（信号类型一致性）
   - 位宽推断（自动推断缺失位宽）
   - 接口合法性检查（端口绑定正确性）

2. **实现 Simulation counter-example → IR AST 映射**
   - 解析仿真失败的信号轨迹
   - 定位到 IR 中对应的功能描述
   - 自动生成修复 Prompt

3. **设计 Prompt 模板**
   - 将错误定位信息注入 LLM 上下文
   - 引导 LLM 修改 IR 中的特定部分

**实验方案：**
- Benchmark：RTLLM + 自建复杂 benchmark
- Baseline：NexusRTL vs NexusRTL + Compiler-Mediated
- 指标：functional pass@1, repair convergence steps, human intervention rate

**预期收益：**
- 自动修复成功率从 0% 提升至 50%+
- Human intervention rate 进一步降低 50%
- 投稿目标：ICCAD/TCAD
