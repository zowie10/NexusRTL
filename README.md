# NexusRTL — 结构化硬件自动化设计平台

<p align="center">
  <img src="产品封面.png" alt="NexusRTL 产品封面" width="600">
</p>

<p align="center">
  <b>基于 AI Agent 的硬件设计需求转换平台</b><br>
  自然语言 → 结构化 IR → 静态检查 → 可综合 Verilog RTL
</p>

---

## 📸 产品预览

<p align="center">
  <img src="主界面.png" alt="NexusRTL 主界面" width="800">
</p>

<p align="center">
  <b>四维度 IR 编辑器 + 实时缺陷检测 + RTL 代码预览</b>
</p>

<p align="center">
  <img src="白天夜间模式自由切换.png" alt="白天/夜间模式" width="800">
</p>

<p align="center">
  <b>夜间/白天双模主题，动态极光背景，毛玻璃卡片</b>
</p>

<p align="center">
  <img src="界面自带AI助手.png" alt="AI 助手面板" width="800">
</p>

<p align="center">
  <b>内置 AI 硬件设计助手，支持多轮对话、代码高亮、SSE 流式输出</b>
</p>

<p align="center">
  <img src="运行图.png" alt="运行流程" width="800">
</p>

<p align="center">
  <b>输入需求 → AI 提取 IR → 静态检查 → AI 修复 → 生成 RTL → 仿真验证</b>
</p>

---

## ✨ 核心功能

- **NL → IR → RTL 三阶段流水线**：自然语言输入 → LLM 提取四维度硬件中间表示 → 14 条规则静态缺陷检查 → 可综合 Verilog 代码生成
- **静态缺陷检查引擎**：自动检测接口悬空、复位遗漏、CDC 风险、FSM 不可达等 14 类硬件设计问题
- **AI 自动修复**：一键修复缺陷 + 撤销回退，修复后 IR 橙色高亮
- **自动化验证闭环**：AI 生成 Testbench → Questa/Icarus 编译仿真 → matplotlib 波形图渲染
- **双模主题**：夜间/白天模式 + 动态极光背景 + 毛玻璃卡片
- **BYOK 模式**：自带 Key，支持 OpenAI / DeepSeek / 硅基流动 / 阿里百炼等
- **演示模式**：无需 API Key 即可体验完整流程动画
- **AI 对话助手**：侧边栏硬件设计问答，SSE 流式 + 代码高亮 + 一键复制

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

需要 Python 3.10+ 和 Node.js 18+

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

## 🛠 技术栈

| 层 | 技术 |
|---|---|
| 后端 | Python / FastAPI / OpenAI SDK / Pydantic / matplotlib |
| 前端 | React 19 / Vite / Tailwind CSS / Lucide Icons |
| AI | LLM (BYOK) / System Prompt / JSON Mode |
| 仿真 | Icarus Verilog / Questa / Verilator |
| 部署 | Docker / docker-compose |

---

## 📄 License

MIT
