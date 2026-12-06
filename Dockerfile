# ============================================================
# 阶段1: 构建前端
# ============================================================
FROM node:22-alpine AS frontend-build
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ============================================================
# 阶段2: 后端 + 前端静态文件（适配 Render 动态 PORT）
# ============================================================
FROM python:3.12-slim
WORKDIR /app

# 安装开源 Verilog 仿真工具 Icarus Verilog（支持云端仿真）
RUN apt-get update && apt-get install -y --no-install-recommends iverilog \
    && rm -rf /var/lib/apt/lists/*

# 安装后端依赖
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# 复制后端代码
COPY backend/*.py ./

# 复制前端构建产物
COPY --from=frontend-build /frontend/dist ./static

EXPOSE 8080
# 兼容 Render 注入的 PORT 环境变量（本地运行默认 8080）
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8080}"]
