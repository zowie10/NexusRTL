# NexusRTL 项目技术文档

> 基于 AI Agent 的硬件敏捷设计平台 · 自然语言 → 结构化 IR → 静态检查 → RTL → 仿真验证

---

## 一、系统架构

```
用户自然语言输入
      │
      ▼
┌─────────────┐    ┌──────────────┐    ┌───────────────┐
│ ① 意图判断   │───▶│ ② NL → IR    │───▶│ ③ 静态检查    │
│ check-intent │    │ 两阶段提取    │    │ 14条规则引擎   │
└─────────────┘    └──────────────┘    └───────┬───────┘
                                                │
                                    ┌───────────▼───────────┐
                                    │ ④ AI 自动修复 (可选)    │
                                    │ auto-fix / analyze-fix │
                                    └───────────┬───────────┘
                                                │
┌─────────────┐    ┌──────────────┐    ┌───────▼───────┐
│ ⑥ 仿真验证   │◀───│ ⑤ RTL 生成   │◀───│ IR 验证通过    │
│ TB生成+波形  │    │ SSE 流式输出  │    │               │
└─────────────┘    └──────────────┘    └───────────────┘
```

---

## 二、后端核心（backend/）

### 2.1 main.py — FastAPI 路由

| 端点 | 功能 | 备注 |
|---|---|---|
| `POST /api/check-intent` | LLM 判断输入是否硬件需求 | XML result 正则提取 |
| `POST /api/nl-to-ir` | 两阶段串行 Agent 提取 IR | Phase1 接口+约束 → Phase2 FSM+数据流 |
| `POST /api/static-check` | 14 条规则静态检查 | 纯本地，不调 LLM |
| `POST /api/auto-fix` | AI 自动修复 IR | notes 继承规范 |
| `POST /api/analyze-fix` | AI 分析自定义方案 | good/risky/wrong |
| `POST /api/generate-rtl` | RTL 生成 (SSE 流式) | 强制 SystemVerilog |
| `POST /api/generate-tb` | Testbench 生成 | 含 VCD dump |
| `POST /api/run-simulation` | 仿真运行 | 自动检测 Icarus/Questa/Verilator |
| `POST /api/chat` | 通用 AI 对话 (SSE) | AI 助手面板 |
| `GET /api/sim-check` | 检测可用仿真器 | |

### 2.2 两阶段串行提取（核心重构）

```
单次大一统提取（旧）→ 复杂需求 90s 卡死空输出
                    ↓
两阶段串行（新）
  Phase 1: 只提取 interface_def + constraints（减压，允许 CoT 先分析后 JSON）
  Phase 2: 端口列表作为强约束 → 只推导 timing_fsm + control_data_flow
  合并 → normalize → sanitize → HardwareIR
```

**关键函数**：
- `_extract_json_block()` — 支持 CoT 输出的 JSON 块提取（先 ```json 块，再最大 {} 块）
- `_nl_to_ir_two_phase()` — 串行两阶段，Phase2 失败空数据流兜底
- `_parse_ir_with_retry()` — 自动纠错（保留原始上下文重试）
- `_sanitize_ir_data()` — 语法清洗 + 兜底

### 2.3 后端硬校验（sanitize）

```python
def _sanitize_ir_data(data):
    # 1. 过滤非 dict 的 interface_def 项
    # 2. 修复 C 语法: posedge(clk) → posedge clk, || → or
    # 3. notes 为空 → 注入默认频率声明
    # 4. clock_frequency_mhz null/0 → 50.0
    # 5. reset_value "None"/"null" → 清空
```

---

## 三、前端核心（frontend/src/）

### 3.1 组件

| 组件 | 功能 |
|---|---|
| `LeftPanel.jsx` | 交互澄清区、缺陷卡片、重新开始 |
| `RightPanel.jsx` | IR/RTL 双 Tab |
| `IREditor.jsx` | 四维度 IR 表格 + 复制/导出 + tooltip |
| `CodePreview.jsx` | RTL + TB + 仿真 + 波形图 Tab |
| `DefectCard.jsx` | 定向澄清问答 + AI修复/手动修改分区 |
| `AuthModal.jsx` | BYOK 配置弹窗（主题色卡片 + 关闭叉） |
| `DemoBanner.jsx` | 演示模式全自动动画 |
| `AIChatPanel.jsx` | AI 助手侧边抽屉 |
| `SplashScreen.jsx` | 开机动画 |
| `ThemeToggle.jsx` | 双模切换 |
| `ResizeHandle.jsx` | 面板拖拽 |

### 3.2 关键交互状态（NexusContext）

- `currentStage`: 1输入 → 2IR → 3检查 → 4RTL
- `APPLY_IR_FIX`: 修复后计算 diff → **修改字段橙色文字永久保留** + 区块框 4s 渐隐
- `RESET_ALL`: 一键重新开始
- 生成 IR 后输入框锁定（stage≥2）

---

## 四、静态检查 14 条规则

| 级别 | 规则 | 澄清问题示例 |
|---|---|---|
| Fatal | 模块名缺失 | 请问这个模块应该起什么名字？ |
| Fatal | 接口定义为空 | 请问这个模块需要哪些输入/输出信号？ |
| Fatal | 接口悬空 | 请问输出信号 X 应该由什么逻辑驱动？ |
| Fatal | FSM 复位遗漏 | 请问复位后应该进入哪个状态？ |
| Fatal | 寄存器复位遗漏 | 请问复位时该寄存器的初始值？ |
| Warning | CDC 风险 | 请问信号 X 跨时钟域采用什么同步方案？ |
| Warning | 未使用输入 | 请问输入信号 X 的作用是什么？ |
| Warning | FSM 死锁 | 请问该状态完成后跳转到哪？ |
| Warning | FSM 不可达 | 请问该状态在什么条件下被进入？ |
| Warning | 信号引用错误 | 请问信号 X 是真实存在的吗？ |
| Warning | 位宽未指定 | 请问信号 X 的位宽是多少？ |
| Warning | 信息缺失 | 请问参数默认值是否全部接受？（多参数列表） |

---

## 五、Prompt 体系（backend/prompts.py）

| Prompt | 用途 |
|---|---|
| `INTENT_CHECK_SYSTEM` | 意图判断（XML result） |
| `NL2IR_PHASE1_SYSTEM` | 阶段1：接口+约束（允许 CoT） |
| `NL2IR_PHASE2_SYSTEM` | 阶段2：FSM+数据流（端口强约束） |
| `GENERATE_RTL_SYSTEM` | RTL 生成（SystemVerilog + 禁系统任务 + markdown 强制） |
| `GENERATE_TB_SYSTEM` | Testbench 生成 |
| `AUTO_FIX_SYSTEM` | 自动修复（notes 继承规范：⚠️→📌） |
| `ANALYZE_FIX_SYSTEM` | 方案分析 |
| `JSON_REPAIR_SYSTEM` | JSON 纠错 |

### 隐式默认策略（Default Policy）

```
高频强制（8条）：复位方式/时钟边沿/频率/极性/溢出/输出类型/位宽/参数化
条件触发（7条）：数值符号/FSM编码/CDC/RAM/FIFO/截断/握手
兜底原则：任何推断默认值必须 ⚠️ 声明
用户确认：⚠️ → 📌 用户已确认
```

---

## 六、当前问题与瓶颈

### 🔴 模型能力瓶颈（未解决）

**症状**：`deepseek-v4-flash` 对复杂需求（多信号+握手+FSM，如 16 位累加核）**稳定返回空内容**（~90s，`len=0`）。

**性质**：模型能力边界，非代码缺陷。简单需求（16位加法器）正常。

**当前兜底**：超时 60s + 重试 1 次 + 残缺 JSON 拦截 + 友好报错。两阶段重构已实现但需验证对 v4-flash 是否有效。

**建议**：换 `deepseek-chat` 验证；或接受模型限制。

### 🟡 待完成功能

| 功能 | 状态 |
|---|---|
| VCD 波形图阶梯波清零问题 | 修复中（6 轮迭代未完全收敛） |
| 会话持久化（IR 保存/加载） | 未实现 |
| RTL 代码质量检查 | 未实现 |
| 多模型 fallback | 未实现 |

---

## 七、启动方式

```bash
# Docker
docker compose up           # http://localhost:8080

# 手动
cd backend && python main.py      # 后端 :8080
cd frontend && npm run dev        # 前端 :5173

# Windows 一键
start.bat
```

---

## 八、技术栈

| 层 | 技术 |
|---|---|
| 后端 | FastAPI / Pydantic v2 / OpenAI SDK / matplotlib |
| 前端 | React 19 / Vite / Tailwind CSS / Lucide |
| 仿真 | Icarus / Questa / Verilator |
| 部署 | Docker / docker-compose |

---

*文档生成时间：2026-08-05*
