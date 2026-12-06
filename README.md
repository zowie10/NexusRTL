<div align="center">

<img src="frontend\public\产品概念.jpg" width="550">

</div>

<div align="center">

​我们是一个微小的团队，试图用 AI 重新定义 Verilog 开发  
项目尚存拙劣，欢迎**探索、反馈与赐教**  
​感谢每一位在此驻足的前辈，请君试阅：  
</div>  
<div align="center">  
(❤ ω ❤)
</div>  

## 🚀快速开始

### 方式一：Docker 部署（推荐生产环境）

**前置条件**：已安装 Docker Desktop

**1. 使用 docker-compose（最简单）**

```bash
cd NexusRTL
docker-compose up -d --build
```

启动完成后，浏览器访问 `http://localhost:8080`，前后端一起托管，无需分别启动。

停止服务：

```bash
docker-compose down
```

**2. 使用 Docker 命令**

```bash
# 构建镜像
docker build -t nexusrtl .

# 运行容器
docker run -d -p 8080:8080 --name nexusrtl nexusrtl
```

访问 `http://localhost:8080`。

---

### 方式二：本地开发（前后端分离）

**环境要求**

| 依赖 | 版本 |
|---|---|
| Python | 3.10+ |
| Node.js | 20+ |
| npm / pnpm | 最新稳定版 |

**1. 克隆项目**

```bash
git clone https://github.com/your-org/NexusRTL.git
cd NexusRTL
```

**2. 启动后端**

```bash
cd backend
pip install -r requirements.txt
python main.py
```

后端运行在 `http://localhost:8080`（支持热重载）。

**3. 启动前端（另开一个终端）**

```bash
cd frontend
npm install
npm run dev
```

前端运行在 `http://localhost:5173`。

---

### 方式三：Windows 一键启动

Windows 用户可双击 `backend/start.bat`，脚本会自动：
1. 新开窗口启动后端（`python main.py`）
2. 新开窗口启动前端（`npm run dev`）
3. 自动打开浏览器访问 `http://localhost:5173`

> ⚠️ **注意**：`start.bat` 内硬编码了绝对路径 `D:\Project\NexusRTL`，如果项目不在这个路径，需要先修改脚本里的 `cd /d` 路径。另外首次使用前需先执行一次 `npm install` 和 `pip install -r requirements.txt`。

---

### 快速命令速查

| 场景 | 命令 |
|---|---|
| Docker 一键启动 | `docker-compose up -d --build` |
| Docker 停止 | `docker-compose down` |
| 本地后端 | `cd backend && python main.py` |
| 本地前端 | `cd frontend && npm run dev` |
| 前端生产构建 | `cd frontend && npm run build` |
| Windows 一键启动 | 双击 `backend/start.bat` |

<div align="center">  
U•ェ•*U
</div>  

## 🤔 为什么选择 NexusRTL

LLM写代码已经很强了，但在**硬件描述语言(Verilog/VHDL)领域**，生成 RTL 面临三个致命问题：

1. **幻觉不可控**：LLM 会凭空编造不存在的信号、时序关系、状态机
2. **无法验证**：生成的代码语法正确但逻辑错误，综合后才能发现
3. **不可迭代**：用户无法系统性地修改中间设计，只能反复 prompt 试错

**NexusRTL** 的解法：**不直接生成代码，而是先生成一个结构化的硬件中间表示（HardwareIR），在这个 IR 层做静态校验，用户针对性修正后确认无误再生成 RTL。**

就像编译器有 AST → IR → 目标代码的流水线，NexusRTL 为硬件设计引入了同样的工程化思路。

<div align="center">  
\(0^◇^0)/
</div> 

## ✨ 功能

<div align="center">

| | | |
|---|---|---|
| 🧠 **LLM 意图理解** | 🔍 **14 条规则检查** | 🔧 **一键自动修复** |
| 简短需求也认，缺参数自动标注 ⚠️ | 悬空、复位、CDC 一网打尽 | 选方案点采纳，IR 即时更新 |
| 🎨 **双模主题** | 💬 **AI 硬件助手** | ⚡ **仿真 + 波形** |
| 白天/夜间自由切换，极光背景 | 侧边栏对话，代码高亮复制 | 生成TB → 编译运行 → 出波形图 |

</div>  

<div align="center">  
~o( =∩ω∩= )m
</div>   

## 💡 亮点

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
......
```

检测到 Fatal 级错误 → **立即中断流程**，引导用户澄清需求。只有所有规范检查通过后，才进入代码生成阶段。

### 3. 缺陷闭环：发现 → 修复 → 验证

- **智能建议**：每条缺陷附带 2-4 个 LLM 生成的修复方案（可多选）
- **AI 自动修复**：选中方案，一键调用 LLM 根据方案修正 IR
- **手动微调**：点击 `→` 箭头跳转到 IR 表格对应行，高亮显示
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

<div align="center">  
o(=•ェ•=)m
</div>  

## 🏗 技术架构

<div align="center">
<img src="frontend\public\架构图.png" width="100%">
</div>

<div align="center">  
ε=ε=ε=(~￣▽￣)~
</div>  

## 📊 与同类方案对比

| 特性 | NexusRTL | 直接 Prompt | HLS 工具 |
|---|---|---|---|
| 结构化中间表示 | ✅ | ❌ | ✅（C→RTL） |
| 静态缺陷检查 | ✅ 10+ 规则 | ❌  | 部分 |
| 可编辑审计 | ✅ 四维表格 | ❌ | ❌ |
| AI 自动修复 | ✅ | ❌ | ❌ |
| BYOK 自托管 | ✅ | ✅ | N/A |
| 流式 RTL 输出 | ✅ SSE | ❌ | N/A |
| Testbench 生成 | ✅ | 需手动 |  部分 |
| 组合逻辑推导 | ✅ | ✅  | N/A |
| FSM 状态机推导 | ✅ | 需细化 prompt | N/A |
| 开源 | ✅ MIT | ✅ | 部分 |

*版本不断更新，不代表最终品质
<div align="center">  
(*≧︶≦))(￣▽￣* )ゞ
</div>  

## 🧩预览

<div align="center">

<img src="frontend\public\预览.png" width="100%">

</div>
更多预览内容，请关注微信公众号：NexusRTL  

<br>

<div align="center">  
O(∩_∩)O
</div>  

## 🤝 贡献

如果这个项目对你的开发或学习有所帮助，不妨点个[![GitHub stars](https://img.shields.io/github/stars/zowie10/NexusRTL?style=social)](https://github.com/zowie10/NexusRTL)支持我们。你的每一次反馈和使用，都是我们持续优化的最大动力！  
在提交前请：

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
感谢每一位开发者的关注与支持，让我们一起用 AI 重塑硬件设计的未来。
<div align="center">  
o(*////▽////*)q
</div>  

## 📄 许可证

MIT License © 2025 NexusRTL · [@zowie10](https://github.com/zowie10)

<div align="center">  
~~>_<~~
</div>  

## 🎇 终章
<div align="center">  

#### 改变世界的旅程，才刚刚开始

#### 把繁琐交给算法，把伟大的构想，留给人类

#### 一行 Verilog，开启芯片世界的星辰大海

### **NexusRTL** Copilot **·** **让硬件设计更简单**

<br>

<img src="frontend\public\LOGO4.png" width="200">

---
<p align="center">
  <sub>Built with ❤️ by hardware engineers, for hardware engineers.</sub>
</p>
</div>
