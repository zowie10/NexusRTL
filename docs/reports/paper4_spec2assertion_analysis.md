====================================================================================
🔬 LLM-RTL 课题文献深度研读与创新破局报告
====================================================================================
【1. 文献基本信息】
• 论文标题/主题：Spec2Assertion: Automatic Pre-RTL Assertion Generation by LLMs with Progressive Regularization
• 核心解决问题：SystemVerilog Assertion (SVA) 编写依赖人工、易出错、需要领域专业知识——用 LLM 从规格说明自动生成 Pre-RTL assertions

【2. 现有方法论拆解 (Architecture & Method)】
• 需求表达形态：设计规格说明（自然语言） → 结构化功能描述提取 → Chain-of-Thought Prompting → SVA assertions
• RTL 生成路径与 LLM 角色：
  - 本工作不生成 RTL，而是生成 Pre-RTL assertions（在 RTL 编写前生成）
  - LLM 角色：从规格说明中提取功能描述，通过 CoT 推理生成 SVA
  - 关键创新：Progressive Regularization——分阶段约束 LLM 输出，确保 assertion 的形式正确性和语义对齐
• 校验/验证机制：
  - Assertion 质量评估：覆盖率（coverage）、正确性（correctness）、冗余度（redundancy）
  - 与 GoldMine（传统 ML 方法）和 AssertLLM（近期 LLM 方法）对比
  - 形式验证：用 SVA 在仿真中验证 assertion 是否被正确触发

【3. 审稿人视角：致命痛点与漏洞 (Critical Weaknesses & Gaps)】
• IR / 需求表达痛点：
  - 功能描述提取依赖 LLM 对自然语言规格的理解，存在**语义歧义**风险
  - 缺乏对**时序关系**（如 "after 3 cycles", "before next rising edge"）的精确解析
  - 复杂控制流（如嵌套 if-else、多条件组合）的 assertion 生成质量下降
  - 未引入结构化 IR，直接从自然语言到 SVA——语义鸿沟仍然存在
• RTL 生成质量瓶颈：
  - 本工作不生成 RTL，但 assertions 的质量直接影响下游验证效率
  - 生成的 assertions 可能存在**假阳性**（误报）和**假阴性**（漏报）
  - 对复杂设计（如多模块交互、总线协议）的 assertion 覆盖率未评估
• 校验反馈回路缺陷：
  - Assertion 生成后未与 RTL 联动验证——仅在独立 benchmark 上评估
  - 未实现 "assertion → simulation → 反例 → assertion 修正" 的闭环
  - 未探索 assertions 作为 LLM 生成 RTL 的**约束条件**（即 assertion-guided RTL generation）

【4. 创新突破口脑暴 (Novel Insights for New Papers)】
💡 创新思路 1（Assertion-Guided RTL Generation 闭环）：
  - 拟解决痛点：assertions 和 RTL 生成脱节
  - 引入的新机制：先用 Spec2Assertion 生成 SVA，再将 SVA 作为 LLM 生成 RTL 的**约束 Prompt**，仿真时用 SVA 验证 RTL 正确性
  - 预期提升：RTL functional pass@1 提升 10-20%（assertion 约束减少歧义）

💡 创新思路 2（Counter-example 驱动的 Assertion 修正）：
  - 拟解决痛点：assertions 存在假阳性/假阴性
  - 引入的新机制：仿真发现 assertion 违规后，将反例注入 Prompt 引导 LLM 修正 assertion
  - 预期提升：assertion 正确率从 ~75% 提升至 >90%

💡 创新思路 3（IR 层面的 Assertion 与 RTL 联合生成）：
  - 拟解决痛点：assertion 和 RTL 分离生成，缺乏语义对齐
  - 引入的新机制：在结构化 IR 中同时包含功能描述和 assertion 规格，LLM 一次性生成 assertion + RTL
  - 预期提升：assertion-RTL 语义一致性从 ~60% 提升至 >85%

【5. 本课题可落地的切入建议】
• 最推荐落地的创新点：**Assertion-Guided RTL Generation 闭环**
• 核心实验方案设计建议：
  1. 在 NexusRTL 系统中集成 Spec2Assertion 模块，实现 Pre-RTL assertion 自动生成
  2. 将生成的 SVA 注入 LLM Prompt，作为 RTL 生成的约束条件
  3. 对比：NexusRTL vs NexusRTL + Assertion-Guided
  4. 在 RTLLM + 自建 benchmark 上评估 functional pass@1 和 assertion coverage
  5. 投稿目标：DATE/TVLSI
====================================================================================
