====================================================================================
🔬 LLM-RTL 课题文献深度研读与创新破局报告
====================================================================================
【1. 文献基本信息】
• 论文标题/主题：CPPL: A Circuit Prompt Programming Language
• 核心解决问题：LLM 直接生成 CIRCT IR 可靠性低，直接生成 Verilog 缺乏中间结构——用编译器前端 DSL 桥接 LLM 与硬件编译器基础设施

【2. 现有方法论拆解 (Architecture & Method)】
• 需求表达形态：Python DSL（CPPL）→ JSON-based Circuit IR → CIRCT IR → Verilog
• RTL 生成路径与 LLM 角色：
  - 用户用 CPPL（Python-like DSL）描述硬件接口和层次结构
  - LLM 生成 CPPL 代码（而非直接生成 Verilog 或 CIRCT IR）
  - CPPL 编译器负责：类型检查、位宽推断、层次展开、合法性检查
  - 编译器将 CPPL 降级到 CIRCT IR，再优化输出 Verilog
  - LLM 仅负责"高层意图表达"，编译器负责"底层正确性保证"
• 校验/验证机制：
  - 编译期：静态类型检查、位宽推断、接口合法性检查
  - 运行期：Functional simulation（RTLLM benchmark）
  - 综合质量：Post-ABC AIG map node counts

【3. 审稿人视角：致命痛点与漏洞 (Critical Weaknesses & Gaps)】
• IR / 需求表达痛点：
  - CPPL 是 Python DSL，本质是**代码**而非**结构化 IR**——对 LLM 来说，生成 Python 代码比生成 JSON IR 容易，但表达力受限于 CPPL 语法
  - 时序约束（clock/reset domain, timing paths）在 CPPL 中无显式表达
  - FSM 结构需用户手动编码为 CPPL 状态机语法，缺乏自动化 IR
  - 总线协议（AXI/AHB）需要用户手写 CPPL wrapper，未提供协议模板
• RTL 生成质量瓶颈：
  - CPPL 依赖 CIRCT 编译器降级，如果 LLM 生成的 CPPL 代码有语义错误，编译器只能检测类型/语法错误，无法检测**功能错误**
  - 实验仅在 RTLLM 上验证，均为小模块，未涉及多模块交互或复杂协议
  - CPPL 的 "constrained generation" 限制了 LLM 的表达自由度，可能无法覆盖所有设计空间
• 校验反馈回路缺陷：
  - 编译器仅提供类型/语法错误信息，无法提供**功能级诊断**
  - Simulation 失败后，错误信息无法直接映射回 CPPL 代码中的具体位置
  - 未引入形式验证，仅靠 simulation
  - 未实现自动修复闭环——simulation 失败后需人工介入

【4. 创新突破口脑暴 (Novel Insights for New Papers)】
💡 创新思路 1（IR 层面引入时序约束扩展）：
  - 拟解决痛点：CPPL 无时序约束表达
  - 引入的新机制：在 CPPL DSL 中扩展 `@timing` decorator，声明 clock domain、timing path constraints，编译器自动注入 SVA timing assertions
  - 预期提升：对多时钟域设计的 timing correctness 提升 20%+

💡 创新思路 2（Compiler-guided 自动修复闭环）：
  - 拟解决痛点：simulation 失败后缺乏自动修复
  - 引入的新机制：将 simulation 反例（counter-example）映射回 CPPL AST 节点，自动生成修复 Prompt 引导 LLM 修改
  - 预期提升：自动修复成功率从 0%（当前无闭环）提升至 50%+

💡 创新思路 3（协议模板库 + LLM 生成增强）：
  - 拟解决痛点：总线协议需用户手写 CPPL wrapper
  - 引入的新机制：预定义 AXI/AHB/I2C/SPI 等协议的 CPPL 模板库，LLM 生成时自动引用
  - 预期提升：协议相关设计的 pass@1 提升 30%+

【5. 本课题可落地的切入建议】
• 最推荐落地的创新点：**Compiler-guided 自动修复闭环**
• 核心实验方案设计建议：
  1. 在 CPPL 框架基础上，实现 simulation counter-example → CPPL AST 映射
  2. 设计 Prompt 模板，将错误定位信息注入 LLM 上下文
  3. 在 RTLLM + 自建复杂 benchmark 上对比：CPPL vs CPPL + auto-repair
  4. 评估指标：functional pass@1, repair convergence steps, human intervention rate
  5. 投稿目标：ICCAD/TCAD
====================================================================================
