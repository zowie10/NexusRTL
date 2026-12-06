# 论文五：Spec2RTL-Agent — 多 Agent 端到端 RTL 生成
## 深度分析报告

---

## 一、项目内容与方法

### 核心观点
用多 Agent 系统模拟人类工程师的硬件设计流程，从**非结构化规格文档**（含表格、公式、图片的长文档）直接生成 RTL 代码。关键创新：**端到端自动化，减少人工预处理**。

### 方法架构
```
非结构化规格文档 → Understand → Coding → Reflection → RTL/HLS C++
                   (迭代理解)   (渐进生成)  (自适应调试)
```

**三阶段流水线：**

1. **Understand（理解）**
   - 迭代式文档理解与推理
   - 提取关键信息（表格、公式、图片）
   - 制定实现策略

2. **Coding（编码）**
   - 渐进式代码生成
   - 先生成结构化高层代码
   - 再转换为可综合 C++（HLS）

3. **Reflection（反思）**
   - 自适应调试、验证、迭代优化
   - 确保代码正确性

**多 Agent 协作：**
- 不同 Agent 负责不同任务
- 文档解析 Agent、代码生成 Agent、调试验证 Agent
- 协作完成端到端流程

### 关键数据
- Human intervention rate 降低 75%
- 在 NIST 真实规格文档上验证
- 3 个代表性规格文档 + 对应实现

---

## 二、与 NexusRTL 项目的对比

| 维度 | Spec2RTL-Agent | NexusRTL |
|------|----------------|----------|
| **需求输入** | 非结构化规格文档 | 自然语言 → 结构化 IR |
| **中间表示** | 无显式 IR（黑盒推理） | 显式结构化 IR |
| **生成目标** | HLS C++ → Verilog | 直接生成 Verilog |
| **验证方式** | Reflection 模块 | Simulation + 反例修复 |
| **Human intervention** | 降低 75% | 可进一步降低 |

### Spec2RTL-Agent 的创新点
1. **端到端自动化**：从非结构化文档直接生成 RTL
2. **多 Agent 协作**：模拟人类工程师的分工协作
3. **渐进式生成**：高层代码 → HLS C++ → Verilog
4. **Reflection 机制**：自适应调试和迭代优化

### NexusRTL 的优势
1. **显式 IR**：中间结果可审计、可验证
2. **直接 Verilog 生成**：不依赖 HLS 工具链
3. **结构化修复**：反例驱动的自动修复机制
4. **形式验证潜力**：可集成 SVA assertion checking

---

## 三、当前领域局限性与瓶颈

### IR 表达力局限
- **缺乏显式 IR**：从规格文档直接到 HLS C++，中间没有结构化 IR 层
- 文档理解依赖 LLM 的长上下文能力，对超长规格文档（>50 页）的理解质量可能下降
- 多模态信息（表格、公式、图片）的解析精度未量化评估
- 时序约束、总线协议等硬件特有信息的提取准确率未报告

### RTL 生成质量瓶颈
- 生成的是 **HLS C++** 而非直接 Verilog——依赖 HLS 工具链的质量
- HLS 生成的 Verilog 在 PPA（Performance, Power, Area）上通常劣于手写 RTL
- 仅在 3 个 NIST benchmark 上验证，样本量小，泛化性存疑
- 未与直接生成 Verilog 的方法（如 VeriRefine, CPPL）做横向对比

### 验证闭环缺陷
- Reflection 模块的验证机制未详细描述——是否使用 simulation？形式验证？Linting？
- "自适应调试"的具体策略不清晰
- 迭代收敛性未分析——需要多少轮 Reflection 才能达到正确结果？
- Human intervention rate 降低了 75%，但仍有 25% 需要人工介入

---

## 四、今后方向

1. **引入显式 IR 层**：Spec → IR → HLS/RTL，中间结果可验证
2. **Formal Verification 集成到 Reflection**：SVA assertion checking + 反例驱动修复
3. **直接 Verilog 生成**：多抽象层级渐进（Behavioral → RTL → Gate-level）
4. **多模态解析增强**：Vision-Language Model 解析表格、公式、图片

---

## 五、NexusRTL 项目改进方案

### 推荐改进：引入显式 IR 层 + Formal Verification 集成

**改进内容：**
1. **在 NexusRTL 系统中实现 Spec → IR → RTL 的三阶段流水线**
   - IR 层采用本课题已有的结构化需求 IR
   - 扩展时序约束和 FSM 支持

2. **在 Reflection 阶段集成形式验证**
   - SVA assertion checking
   - Simulation 反例驱动修复
   - 自动修复闭环

3. **设计多 Agent 协作机制**
   - 文档解析 Agent：提取规格中的关键信息
   - IR 生成 Agent：生成结构化 IR
   - RTL 生成 Agent：基于 IR 生成 Verilog
   - 验证 Agent：执行 Simulation + 形式验证

**实验方案：**
- Baseline：Spec2RTL-Agent vs NexusRTL（显式 IR + 形式验证闭环）
- Benchmark：NIST benchmark + 自建 benchmark
- 指标：functional pass@1, human intervention rate, PPA quality

**预期收益：**
- 中间结果可审计，减少下游错误传播
- Human intervention rate 进一步降低 50%
- PPA 质量与手写 RTL 对齐
- 投稿目标：DAC/DATE
