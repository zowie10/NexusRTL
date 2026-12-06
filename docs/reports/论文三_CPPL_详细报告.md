# 论文三：CPPL — 编译器中介的硬件生成框架
## 深度分析报告（详细版）

---

## 论文概述

本文提出了 **CPPL（Circuit Prompt Programming Language）**，一种**编译器中介的硬件生成框架**，其核心思想是：**LLM 不直接生成 Verilog 或底层 CIRCT IR，而是生成高层 Python DSL 代码，由编译器负责类型检查、位宽推断、合法性验证和最终的 Verilog 输出**。

这一设计源于一个关键发现：LLM 直接生成 CIRCT IR（MLIR-based 编译器 IR）的可靠性显著低于直接生成 Verilog，主要错误类型包括 MLIR 语法错误、CIRCT 操作错误和类型系统不匹配。CPPL 通过"分离关注点"解决这一问题：LLM 只负责"高层意图表达"（用 Python-like 语法描述硬件行为），编译器负责"底层正确性保证"（类型检查、位宽推断、结构保持、CIRCT 降级）。

CPPL 的技术架构包含四个关键组件：**Python 前端 DSL**（用户和 LLM 的交互界面）、**JSON-based Circuit IR**（结构化的中间表示）、**静态检查系统**（类型检查、位宽推断）和 **CIRCT 后端**（确定性降级到 Verilog）。实验表明，CPPL 在 RTLLM benchmark 上的功能正确性优于直接 Verilog 生成和直接 CIRCT IR 生成，同时 CIRCT 优化 passes 可以减少综合后的电路面积。这项工作的核心贡献在于证明了**将编译器基础设施引入 LLM 生成流程**能够有效提升生成质量和可靠性。

---

## 一、项目研究内容

### 1.1 研究背景
LLM-based RTL 生成存在三个反复出现的问题：
1. **语法无效**：生成的 RTL 可能语法无效或与下游工具不兼容
2. **功能失败**：语法有效的 RTL 往往无法通过功能测试，因为模型必须同时推理行为、结构、位宽和边界情况
3. **缺乏中间结构**：端到端 RTL 生成暴露的中间结构很少，无法利用已有的硬件编译器基础设施

**关键洞察：** 硬件编译器基础设施（如 CIRCT）已经提供了类型表示、合法性检查、规范化和优化，但 LLM 无法直接利用。

### 1.2 研究目标
- 让 LLM 生成高层 DSL（而非底层 IR 或 Verilog）
- 由编译器负责类型检查、位宽推断、合法性验证
- 将 LLM 的生成目标从"底层实现"转移到"高层意图"

---

## 二、方法架构详解

### 2.1 整体流程
```
用户描述 → CPPL DSL → LLM 生成 CPPL 代码 → 编译器检查 → CIRCT IR → Verilog
                      ↑                      ↓
                      └──── 类型/位宽/合法性错误反馈 ────┘
```

### 2.2 CPPL DSL 设计

**设计原则：**
- Python-like 语法，降低 LLM 生成难度
- 显式接口定义（module, port, wire）
- 类型系统（bit-width, signed/unsigned）
- 层次结构（instance, connection）

**CPPL 代码示例：**
```python
@module
def ALU(a: UInt[8], b: UInt[8], op: UInt[2]) -> UInt[8]:
    """实现 8 位 ALU，支持加减乘除"""
    # LLM 在这里生成实现逻辑
    if op == 0:
        result = a + b
    elif op == 1:
        result = a - b
    # ...
    return result
```

**CPPL 的关键特性：**
- **函数签名即接口定义**：`a: UInt[8]` 自动转换为端口声明
- **Docstring 即实现意图**：LLM 在 docstring 中描述实现逻辑
- **类型系统**：`UInt[8]` 明确指定位宽

### 2.3 编译器职责

**编译器负责：**
1. **类型检查（Type Checking）**
   - 检查信号类型一致性
   - 检查操作符类型匹配

2. **位宽推断（Width Inference）**
   - 自动推断缺失的位宽信息
   - 确保位宽一致性

3. **接口合法性检查（Port Binding Validation）**
   - 检查端口绑定正确性
   - 检查模块层次结构

4. **CIRCT 降级（Deterministic Lowering）**
   - 将 CPPL 代码转换为 CIRCT IR
   - 应用 CIRCT 优化 passes
   - 输出 Verilog

### 2.4 JSON-based Circuit IR

**CPPL IR 设计原则：**
1. 将模型面对的表示与后端 IR 语法分离
2. 保留编译器相关信息：模块、端口、实例、操作标识符、操作数
3. 定义确定性的降级契约到 CIRCT

**CPPL IR 结构：**
```json
{
  "modules": [
    {
      "name": "ALU",
      "ports": [
        {"name": "a", "direction": "input", "width": 8},
        {"name": "b", "direction": "input", "width": 8},
        {"name": "result", "direction": "output", "width": 8}
      ],
      "body": [
        {"id": "add_1", "op": "add", "args": ["a", "b"]},
        {"id": "mux_1", "op": "mux", "args": ["op", "add_1", "sub_1"]}
      ]
    }
  ]
}
```

### 2.5 位宽推断系统

**推断规则：**
- 输入端口：位宽由用户指定
- 输出端口：位宽由推断得出
- 中间信号：位宽由操作类型决定

**示例：**
```python
a: UInt[8]  # 8 位输入
b: UInt[8]  # 8 位输入
result = a + b  # 推断为 9 位（溢出位）
```

---

## 三、论文创新点

### 创新点 1：编译器中介的生成范式
- LLM 只写高层 DSL，编译器保证底层正确性
- 将 LLM 的生成目标从"底层实现"转移到"高层意图"
- 利用已有的硬件编译器基础设施

### 创新点 2：类型安全的 DSL 设计
- CPPL DSL 具有明确的类型系统
- 位宽、符号性等信息在编译期显式验证
- 减少 LLM 的位宽推理负担

### 创新点 3：结构保持的编译流程
- 模块层次、端口绑定在编译期显式验证
- 结构信息从 DSL 传递到 IR 再到 Verilog
- 防止结构信息丢失

### 创新点 4：确定性降级到 CIRCT
- CPPL IR → CIRCT IR 的转换是确定性的
- 可以应用 CIRCT 的优化 passes
- 输出的 Verilog 质量更高

---

## 四、实验结果

### 4.1 评估指标
- **Syntax Correctness**：语法正确率
- **Functional Pass@1**：仿真通过率
- **AIG Node Count**：综合后的电路面积

### 4.2 关键数据

**功能正确性对比：**
| 方法 | RTLLM Pass@1 |
|------|-------------|
| 直接 Verilog 生成 | 较高语法正确率，但功能差距大 |
| 直接 CIRCT IR 生成 | 显著更低的可靠性 |
| **CPPL** | 优于两者 |

**综合质量对比：**
| 设计 | 参考设计 AIG 节点 | CPPL 生成（无优化） | CPPL 生成（有优化） |
|------|------------------|-------------------|-------------------|
| 平均 | 基准 | 略高 | 接近或低于参考 |

### 4.3 错误类型分析

**CIRCT IR 生成的主要错误：**
1. **MLIR Syntax Error**：违反 MLIR 格式语义
2. **CIRCT Operation Error**：使用不支持或错误的 CIRCT 操作
3. **Type Error**：类型系统不匹配

**最大错误类别是 CIRCT Operation Error**，表明 LLM 难以理解 CIRCT 的操作语义。

---

## 五、局限性分析

### 5.1 IR 表达力局限
- CPPL 是 Python DSL，本质是**代码**而非**结构化 IR**
- **时序约束**在 CPPL 中无显式表达
- FSM 结构需用户手动编码
- **总线协议**需要用户手写 wrapper

### 5.2 RTL 生成质量瓶颈
- 依赖 CIRCT 编译器降级，语义错误无法在编译期检测
- 实验仅在 RTLLM 上验证，均为小模块
- CPPL 的 "constrained generation" 限制了 LLM 的表达自由度

### 5.3 验证闭环缺陷
- 编译器仅提供类型/语法错误信息，无法提供功能级诊断
- Simulation 失败后，错误信息无法直接映射回 CPPL 代码
- 未引入形式验证

---

## 六、与 NexusRTL 项目对比

| 维度 | CPPL | NexusRTL |
|------|------|----------|
| **需求输入** | 用户手写 CPPL 描述 | 自然语言 → 结构化 IR |
| **LLM 生成目标** | CPPL DSL 代码 | 基于 IR 生成 Verilog |
| **正确性保证** | 编译器静态检查 | Simulation + 反例修复 |
| **位宽处理** | 编译器自动推断 | LLM 自行处理 |
| **时序约束** | 无 | 可扩展 |

---

## 七、NexusRTL 改进方案

### 推荐改进：Compiler-Mediated 生成 + 自动修复闭环

**改进内容：**
1. 在 IR → RTL 路径中引入编译器静态检查
2. 实现 Simulation counter-example → IR AST 映射
3. 设计修复 Prompt 模板

**预期收益：**
- 自动修复成功率从 0% 提升至 50%+
