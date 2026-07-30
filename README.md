# NexusRTL — 结构化硬件自动化设计平台

<p align="center">
  <img src="产品封面.png" alt="NexusRTL 封面" width="600">
</p>

<p align="center">
  <b>基于 LLM Agent 的硬件敏捷设计平台</b><br>
  自然语言 → 结构化 IR → 静态检查 → 自动修复 → 可综合 Verilog RTL → 仿真验证
</p>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License">
  <img src="https://img.shields.io/badge/python-3.10+-blue" alt="Python">
  <img src="https://img.shields.io/badge/react-19-blue" alt="React">
  <img src="https://img.shields.io/badge/fastapi-0.115-green" alt="FastAPI">
</p>

---

## 📸 产品预览

### 主工作台
<p align="center"><img src="主界面.png" width="800"></p>

### 双模主题 + 动态极光背景
<p align="center"><img src="白天夜间模式自由切换.png" width="800"></p>

### AI 硬件设计助手
<p align="center"><img src="界面自带AI助手.png" width="800"></p>

### 完整流程演示
<p align="center"><img src="运行图.png" width="800"></p>

---

## 🏗 系统架构

```
用户自然语言输入
      │
      ▼
┌─────────────┐    ┌──────────────┐    ┌───────────────┐
│ ① 意图判断   │───▶│ ② NL → IR    │───▶│ ③ 静态检查    │
│ check-intent │    │ NL2IR 端点    │    │ 14条规则引擎   │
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

## ✨ 功能详解

### 🔍 静态缺陷检查引擎 (14 条规则)

| 级别 | 规则 | 说明 |
|---|---|---|
| Fatal | 模块名缺失 | 未指定有意义的模块名称 |
| Fatal | 接口定义为空 | 至少需要 clk 和 rst_n |
| Fatal | 接口悬空 | output 信号缺少驱动逻辑 |
| Fatal | FSM 复位遗漏 | 状态机未指定复位初始状态 |
| Fatal | 寄存器复位遗漏 | 时序组件缺少复位定义 |
| Warning | CDC 风险 | 跨时钟域信号未指定同步机制 |
| Warning | 未使用输入 | 定义了输入信号但未在逻辑中使用 |
| Warning | FSM 死锁 | 状态无出边，进入后无法离开 |
| Warning | FSM 不可达 | 状态缺少入边，永远无法到达 |
| Warning | 信号引用错误 | 引用了未定义的信号 |
| Warning | 位宽未指定 | 信号位宽为 0（用户未指定） |
| Warning | 信息缺失 | AI 标记了 ⚠️ 的未知信息 |

### 🤖 AI 自动化

- **NL → IR 提取**：支持简短/隐式需求（如"3-8译码器"），自动补全默认值并标注 ⚠️ 警告
- **自动修复**：选建议或自定义方案，AI 修改 IR 后用橙色高亮标记被修改的字段
- **撤销回退**：修复后可一键撤销，IR 和缺陷全部恢复到修改前
- **Testbench 生成**：根据 IR + RTL 自动生成完整 Testbench（含 VCD dump）
- **仿真运行**：自动检测 Icarus/Questa/Verilator，编译运行并返回结果
- **波形可视化**：VCD 解析 → matplotlib 暗色阶梯图 → Base64 → 前端渲染

### 🎨 视觉设计

- 夜间/白天双模主题，全局 0.5s 丝滑过渡
- 动态极光背景 + 光球漂移动画
- 毛玻璃卡片（backdrop-blur + 半透明边框）
- 四维度 IR 卡片彩色微光边框
- Splash Screen 开机唤醒动画
- 表格行 hover 微光 + 按钮全局过渡

### 💬 AI 对话助手

- 侧边抽屉面板，关闭再打开对话不丢失
- SSE 流式响应，支持代码高亮 + 一键复制
- BYOK 认证，显示当前对话模型
- Enter 发送 / Shift+Enter 换行

---

## 🔑 使用指南

### 配置 LLM API

打开平台后填写：

<p align="center"><img src="API配置.png" width="450"></p>

| 字段 | 说明 | 示例 |
|---|---|---|
| API 地址 | LLM 服务商地址 | `https://api.deepseek.com/v1` |
| API Key | 你的密钥 | `sk-xxx` |
| 模型名称 | 选择模型 | `deepseek-chat` |

快捷预设：DeepSeek / OpenAI / 硅基流动 / 阿里百炼 / 智谱 / Moonshot / OpenRouter / Ollama

> 填完 Key 后自动拉取可用模型列表，支持下拉选择

### 操作流程

1. 输入硬件需求（如"设计一个带使能信号的 8 位计数器"）
2. AI 判断意图 → 提取四维度 IR → 右侧编辑器展示
3. 点击 **执行静态检查** → 查看缺陷报告
4. 选择 **AI 自动修复** 或 **手动修改** → 修复后文字橙色高亮
5. 检查通过 → **生成 RTL** → 查看 Verilog 代码
6. 可选：**生成 TB** → **运行仿真** → **查看波形图**

---

## 🚀 快速开始

### Docker（推荐）

```bash
git clone https://github.com/zowie10/NexusRTL.git
cd NexusRTL
docker compose up
```

浏览器打开 `http://localhost:8080`

### 手动运行

**环境要求：** Python 3.10+ / Node.js 18+

```bash
# 后端
cd backend
pip install -r requirements.txt
python main.py

# 前端（新终端）
cd frontend
npm install
npm run dev
```

浏览器打开 `http://localhost:5173`

> Windows 可直接双击 `start.bat` 一键启动

---

## 📁 项目结构

```
NexusRTL/
├── backend/
│   ├── main.py              # FastAPI 路由 + 全部处理端点
│   ├── models.py             # Pydantic 数据模型 + NL2IR Prompt
│   └── static_checker.py     # 14 条规则的静态检查引擎
├── frontend/
│   ├── src/
│   │   ├── components/       # React 组件 (20+)
│   │   ├── context/          # NexusContext 状态管理
│   │   └── data/             # IR 数据转换器
│   └── package.json
├── docs/                     # 截图和文档
├── Dockerfile
├── docker-compose.yml
├── start.bat                 # Windows 一键启动
└── README.md
```

---

## 🛠 技术栈

| 层 | 技术 |
|---|---|
| 后端框架 | FastAPI + Uvicorn |
| AI 集成 | OpenAI SDK (兼容多厂商) |
| 数据模型 | Pydantic v2 |
| 仿真引擎 | Icarus Verilog / Questa / Verilator |
| 波形绘图 | matplotlib (暗色主题) |
| 前端框架 | React 19 + Vite |
| 样式 | Tailwind CSS + CSS 变量双模主题 |
| 图标 | Lucide React |
| 部署 | Docker + docker-compose |

---

## 📄 License

MIT © 2026 zowie10
