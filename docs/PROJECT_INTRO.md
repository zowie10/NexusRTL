# NexusRTL — 让大模型写出可综合的 Verilog 代码

<p align="center">
  <img src="frontend/public/logo-new.png" alt="NexusRTL Logo" width="120" />
</p>

<p align="center">
  <b>自然语言 → 结构化 IR → 静态校验 → 可综合 RTL</b>
</p>

<p align="center">
  <a href="#license"><img src="https://img.shields.io/badge/license-MIT-blue.svg" /></a>
  <a href="#"><img src="https://img.shields.io/badge/python-3.10+-blue" /></a>
  <a href="#"><img src="https://img.shields.io/badge/FastAPI-0.100+-green" /></a>
  <a href="#"><img src="https://img.shields.io/badge/React-19-61dafb" /></a>
  <a href="#"><img src="https://img.shields.io/badge/LLM-OpenAI%20Compatible-purple" /></a>
</p>

---

## 🤔 为什么做 NexusRTL？

大模型写代码已经很强了，但在**硬件描述语言（Verilog/VHDL）**领域，直接让 LLM 生成 RTL 面临三个致命问题：

1. **幻觉不可控**：LLM 会凭空编造不存在的信号、时序关系、状态机
2. **无法验证**：生成的代码语法正确但逻辑错误，综合后才能发现
3. **不可迭代**：用户无法系统性地修改中间设计，只能反复 prompt 试错

**NexusRTL** 的解法：**不直接生成代码，而是先生成一个结构化的硬件中间表示（HardwareIR），在这个 IR 层做静态校验，确认无误后再生成 RTL。**

就像编译器有 AST → IR → 目标代码的流水线，NexusRTL 为硬件设计引入了同样的工程化思路。

---

## 💡 核心创新点

### 1. 结构化 IR：比 Prompt Engineering 更可靠

传统方法：

```
用户 Prompt → LLM → Verilog（一步到位，不可控）
```

NexusRTL 方法：

```
用户 Prompt → [Phase 1] 接口提取 → [Phase 2] 数据流推导
           → HardwareIR（四维度结构化描述）
           → [StaticChecker] 本地静态缺陷检查
           → LLM 基于 IR 生成 Verilog
```

**IR 是什么？** 一个 Pydantic 强类型模型，包含四个维度：

| 维度 | 内容 | 示例 |
|---|---|---|
| ① 接口定义 | 信号名、位宽、方向、signed、CDC | `clk: input, 1bit` / `data_out: output, 32bit, signed` |
| ② 时序 & FSM | 流水线级数、状态名、转移条件 | `IDLE → CALC: din_valid && din_ready` |
| ③ 控制 & 数据流 | 每个输出信号的触发条件 + 逻辑表达式 | `dout 触发于 posedge clk, 表达式: acc[31:0]` |
| ④ 边界约束 | 溢出处理、复位行为、极限情况 | `overflow: saturate, reset: async_active_low` |

IR 不是"LLM 的内部分析"——它是**你和 LLM 之间的契约**。你可以在表格中检查和修改每一项，确保所有设计意图都被精确捕获。

### 2. 静态缺陷引擎：把 Bug 挡在 RTL 生成之前

`StaticChecker` 是一套**纯 Python 规则引擎**（不调 LLM，零 Token 消耗），在 IR 层检查 10+ 类硬件设计缺陷：

```
🔴 接口悬空（output 信号无 trigger_source）
🔴 复位遗漏（FSM/寄存器缺少复位初值）
🟡 跨时钟域风险（CDC flag=true 但无同步机制说明）
🟡 位宽未指定（signal width=0 且需求未提及）
🟡 变量闭环断裂（FSM 条件引用未定义的中间变量）
🟡 握手信号不完整（只有 valid 没有 ready）
🟡 有符号属性缺失（算术运算未声明 signed）
🟡 溢出处理与约束声明不一致
```

检测到 Fatal 级错误 → **立即中断流程**，引导用户澄清需求。只有所有规范检查通过后，才进入代码生成阶段。

### 3. 缺陷闭环：发现 → 修复 → 验证

- **智能建议**：每条缺陷附带 2-4 个 LLM 生成的修复方案（可多选）
- **AI 自动修复**：选中方案，一键调用 LLM 根据方案修正 IR
- **手动微调**：点击 `→` 箭头跳转到 IR 表格对应行，直接编辑
- **撤销保护**：修复前自动保存快照，不满意可一键回退
- **变更可视化**：修复后的变更单元格以橙色高亮显示，一目了然

### 4. 渐进式推导（防幻觉机制）

在 Phase 2 数据流推导中，NexusRTL 强制 LLM 遵守严格的约束：

- **变量闭环原则**：每个 FSM 条件中出现的非接口变量，必须出现在 `data_path_logic` 中
- **trigger_condition 真实性原则**：用户没提时钟信号，trigger_condition 必须写"组合逻辑"而非 `posedge clk`
- **表达式中立性原则**：禁止在 `expression` 字段出现 `assign`、`<=`、`;` 等 Verilog 关键字，保持纯语义表达
- **握手完备原则**：出现 `valid` 则必须出现对应的 `ready`，且转移条件必须同时包含两者

### 5. 交付校验：不信任大模型

每次 LLM 返回后，NexusRTL 执行**交付校验**（delivery check）：

```python
# 校验规则
ts_count >= 1 且 dp_count >= 1 且至少一个 expression 含有效算式
```

不满足 → 拦截，返回结构化错误信息 + 建议引导用户换模型或重试。这一层防御确保不会把空白或无效的 IR 数据传给后续流程。

---

## 🏗 技术架构

```
                          ┌─────────────────┐
                          │   User Browser   │
                          │  (Vite + React)  │
                          └────────┬────────┘
                                   │ HTTP / SSE
                          ┌────────▼────────┐
                          │  FastAPI Server  │
                          │   (Uvicorn)      │
                          └────────┬────────┘
                                   │
              ┌────────────────────┼────────────────────┐
              │                    │                    │
     ┌────────▼────────┐  ┌───────▼───────┐  ┌────────▼────────┐
     │  NL → IR 引擎    │  │ StaticChecker │  │  RTL 生成引擎    │
     │  (_nl_to_ir_two  │  │   (纯Python)  │  │  (SSE Stream)   │
     │   _phase)        │  │               │  │                 │
     │  ┌─────┐ ┌─────┐│  │ • 10+ 规则    │  │ • IR → Prompt   │
     │  │Phase│ │Phase││  │ • Fatal/Warn  │  │ • 流式输出      │
     │  │  1  │ │  2  ││  │ • 修复建议    │  │ • .v 下载       │
     │  └─────┘ └─────┘│  └───────────────┘  └─────────────────┘
     └─────────────────┘
              │
     ┌────────▼────────┐
     │   LLM API       │
     │ (OpenAI 兼容)    │
     │ DeepSeek/GPT/... │
     └─────────────────┘
```

### 关键技术选型

| 层 | 技术 | 选型理由 |
|---|---|---|
| 前端框架 | React 19 + Vite | 快速 HMR，rolldown 构建，Tailwind 3 |
| 状态管理 | useReducer + Context | 轻量无依赖，适合流水线式状态流转 |
| 后端框架 | FastAPI + Uvicorn | 原生 async/await，SSE 流式支持好 |
| LLM 客户端 | openai SDK | 动态 `base_url`，BYOK 模式即插即用 |
| 数据校验 | Pydantic v2 | IR 模型定义 + JSON Schema 自动生成 |
| CSS | Tailwind CSS 3 | 暗色模式 `dark:` 前缀，自研三级灰阶设计系统 |

---

## 🚀 5 分钟快速体验

### 前置条件

```bash
Python 3.10+ / Node.js 20+ / 一个 LLM API Key（推荐 DeepSeek）
```

### 一键启动（Windows）

```bash
# 后端
cd backend && pip install -r requirements.txt && python main.py

# 前端（新终端）
cd frontend && npm install && npm run dev
```

### 首次使用

1. 访问 `http://localhost:5173`
2. 点击 **开始使用** → 填入 API Key
3. 在 Hero 输入框输入：**"帮我写一个 8 位加法器"**
4. 点击发送 → 等待 IR 提取 → 点击 `∟ 开始静态检查`
5. 通过后点击 `∟ 生成 RTL 代码` → 流式输出 Verilog

> 已有 DeepSeek Key？直接点击预设按钮一键填充。

---

## 📊 与同类方案对比

| 特性 | NexusRTL | 直接 Prompt | ChatGPT 写 RTL | HLS 工具 |
|---|---|---|---|---|
| 结构化中间表示 | ✅ | ❌ | ❌ | ✅（C→RTL） |
| 静态缺陷检查 | ✅ 10+ 规则 | ❌ | ❌ | 部分 |
| 可编辑审计 | ✅ 四维表格 | ❌ | ❌ | ❌ |
| AI 自动修复 | ✅ | ❌ | ❌ | ❌ |
| BYOK 自托管 | ✅ | ✅ | ❌（Web 版需会员） | N/A |
| 流式 RTL 输出 | ✅ SSE | ❌ | ✅ | N/A |
| Testbench 生成 | ✅ | 需手动 | 需手动 | 部分 |
| 组合逻辑推导 | ✅ | ✅ | ✅ | N/A |
| FSM 状态机推导 | ✅ | 需细化 prompt | 需细化 prompt | N/A |
| 开源 | ✅ MIT | ✅ | ❌ | 部分 |

---

## 🗺 Roadmap

- [x] 双阶段 NL → IR 提取
- [x] 10+ 条静态检查规则
- [x] AI 缺陷自动修复 + 撤销
- [x] SSE 流式 RTL 生成
- [x] Testbench 自动生成
- [x] 中英文双语界面
- [x] 暗色/亮色双模主题
- [x] IR 可编辑表格 + 跳转高亮
- [x] 组合逻辑 / 时序逻辑自动识别
- [ ] 波形查看器集成
- [ ] 多文件项目管理
- [ ] 历史会话持久化
- [ ] AXI4 / Wishbone 总线模板库
- [ ] VHDL 支持
- [ ] VS Code 插件

---

## 🤝 贡献

欢迎提 Issue 和 PR！在提交前请：

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/amazing-feature`)
3. 提交更改 (`git commit -m 'Add amazing feature'`)
4. 推送到分支 (`git push origin feature/amazing-feature`)
5. 创建 Pull Request

### 添加新的静态检查规则

在 `backend/static_checker.py` 的 `run()` 中添加一行调用，然后实现你的检查方法：

```python
def check_my_rule(self):
    """[Warning] 检查xxx"""
    for sig in self.ir.interface_def:
        if should_warn(sig):
            self.ctx.warn(
                "信号 xxx 存在问题",
                "详细描述...",
                related_field=f"if-{idx}",
                suggestions=["修复方案1", "修复方案2"]
            )
```

---

## 📄 许可证

MIT License © 2025 NexusRTL

---

<p align="center">
  <sub>Built with ❤️ by hardware engineers, for hardware engineers.</sub>
</p>
