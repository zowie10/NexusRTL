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
# 阶段2: 后端 + 前端静态文件
# ============================================================
FROM python:3.12-slim
WORKDIR /app

# 安装后端依赖
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# 复制后端代码
COPY backend/*.py ./

# 复制前端构建产物
COPY --from=frontend-build /frontend/dist ./static

EXPOSE 8080
CMD ["python", "main.py"]
