# NexusRTL — 结构化硬件自动化设计平台

基于 AI Agent 的硬件设计需求转换平台，支持自然语言 → 硬件中间表示(IR) → 可综合 Verilog RTL 代码的完整流水线。

## ✨ 功能

- **NL→IR→RTL 三阶段流水线**：自然语言输入 → AI 提取四维度硬件 IR → 静态缺陷检查 → 生成 Verilog
- **静态缺陷检查引擎**：14 条规则自动检测接口悬空、复位遗漏、CDC 风险等问题
- **AI 自动修复**：一键自动修复缺陷，支持撤销
- **双模主题**：夜间/白天模式无缝切换，动态极光背景
- **BYOK 模式**：自带 API Key，支持 OpenAI / DeepSeek / 硅基流动等任意兼容接口
- **演示模式**：无需 API Key 即可体验完整流程动画
- **AI 对话助手**：内置硬件设计问答助手

## 🚀 快速开始

### 方式一：Docker（推荐，无需安装任何环境）

```bash
git clone https://github.com/zowie10/NexusRTL.git
cd NexusRTL
docker compose up
```

浏览器打开 `http://localhost:8080`。

### 方式二：手动运行

需要 Python 3.10+ 和 Node.js 18+。

**后端：**
```bash
cd backend
pip install -r requirements.txt
python main.py
```

**前端（新开终端）：**
```bash
cd frontend
npm install
npm run dev
```

浏览器打开 `http://localhost:5173`。

> Windows 用户可直接双击 `start.bat` 一键启动前后端。

## 📁 项目结构

```
NexusRTL/
├── backend/
│   ├── main.py              # FastAPI 路由 + 三阶段处理
│   ├── models.py             # Pydantic 数据模型 + Prompt
│   ├── static_checker.py     # 静态缺陷检查引擎 (14 条规则)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/       # React 组件
│   │   ├── context/          # 状态管理
│   │   └── data/             # 数据转换
│   └── package.json
├── docker-compose.yml
├── Dockerfile
└── start.bat                 # Windows 一键启动
```

## 🔑 使用说明

1. 打开平台后填写 LLM API 配置（API 地址、Key、模型名），或点击 **观看演示** 体验完整流程
2. 在左侧输入框描述硬件需求（如"设计一个 8 位计数器，带使能信号"）
3. 右侧自动生成四维度 IR，点击 **执行静态检查**
4. 如有缺陷，可选择 **AI 自动修复** 或 **手动修改**
5. 检查通过后点击 **生成 RTL**，获得 Verilog 代码

## 🛠 技术栈

- 后端：Python / FastAPI / OpenAI SDK / Pydantic
- 前端：React 19 / Vite / Tailwind CSS / Lucide Icons
- 部署：Docker / docker-compose

## 📄 License

MIT


## 🔬 波形可视化调试历程

以下是 VCD 波形渲染从针状脉冲到完美阶梯波的修复过程：

| 阶段 | 截图 | 问题描述 | 修复 |
|---|---|---|---|
| 1 | ![针状脉冲](docs/waveform-step1-needle-pulses.png) | 8位信号被当作1位标量，只画LSB方波 | 修正 VCD 解析位宽识别 |
| 2 | ![基底重叠](docs/waveform-step2-overlapping-baseline.png) | 多比特和单比特数据混在一起，底部叠方波 | 加 `width==1` 过滤 |
| 3 | ![位截断](docs/waveform-step3-bit-truncation.png) | 纵坐标 0-1，8位数据被截断 | 修正 `$var` 解析索引 |
| 4 | ![阶梯有缺口](docs/waveform-step4-staircase-with-droops.png) | 阶梯波出现但每个台阶掉回0 | 移除冗余零值点 |
| 5 | ![阶梯进展](docs/waveform-step5-staircase-progress.png) | 顶部阶梯正确，但下降沿仍有污染 | 简化清洗逻辑 |
| 6 | ![回归针状](docs/waveform-step6-regression.png) | 修复回滚，波形退化成针状 | 最终方案待完成 |
