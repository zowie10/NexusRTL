#!/usr/bin/env bash
# ==============================================================================
# NexusRTL 一键自动化部署脚本（附件 1：deploy.sh 定稿）
# 适用系统：Rocky Linux 9.x（脚本内置 /etc/os-release 发行版检测，不混用 apt/dnf）
# 运行方式：chmod +x deploy.sh && sudo ./deploy.sh
# 设计原则：set -euo pipefail · 变量集中 · 函数化 · 幂等执行 · 零凭据硬编码
# ==============================================================================

set -euo pipefail

# ── 全局变量集中定义 ──────────────────────────────────────────────────────────
APP_USER="${APP_USER:-nexusrtl}"
OPS_USER="${OPS_USER:-ops}"
APP_DIR="${APP_DIR:-/opt/nexusrtl}"
ENV_DIR="${ENV_DIR:-/etc/nexusrtl}"
ENV_FILE="${ENV_DIR}/nexusrtl.env"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/nexusrtl}"
REPO_URL="${REPO_URL:-https://github.com/zowie10/NexusRTL.git}"
REPO_BRANCH="${REPO_BRANCH:-main}"
PUBLIC_PORT="${PUBLIC_PORT:-8080}"
API_HOST="${API_HOST:-127.0.0.1}"
API_PORT="${API_PORT:-8000}"
REDIS_MAXMEMORY="${REDIS_MAXMEMORY:-128mb}"
LOG_FILE="/var/log/nexusrtl-deploy.log"

# ── 日志与错误处理函数 ────────────────────────────────────────────────────────
log_info()  { echo "[$(date '+%F %T')] [INFO]  $*" | tee -a "$LOG_FILE"; }
log_warn()  { echo "[$(date '+%F %T')] [WARN]  $*" | tee -a "$LOG_FILE" >&2; }
log_error() { echo "[$(date '+%F %T')] [ERROR] $*" | tee -a "$LOG_FILE" >&2; }

on_error() {
    local exit_code=$?
    log_error "部署在第 ${BASH_LINENO[0]} 行失败（退出码: ${exit_code}），请检查日志: ${LOG_FILE}"
    exit "$exit_code"
}
trap on_error ERR

# ── 1. 权限与发行版检测（严禁混用包管理器）──────────────────────────────────
check_os_and_root() {
    if [[ "$(id -u)" -ne 0 ]]; then
        log_error "请使用 root 或 sudo 权限运行本脚本。"
        exit 1
    fi
    if [[ ! -f /etc/os-release ]]; then
        log_error "无法读取 /etc/os-release，终止部署。"
        exit 1
    fi
    # shellcheck source=/dev/null
    source /etc/os-release
    case "${ID:-}" in
        rocky|almalinux|rhel|ol|openeuler)
            PKG_MGR="dnf"
            log_info "检测到支持的发行版: ${PRETTY_NAME:-$ID}，使用包管理器: ${PKG_MGR}"
            ;;
        *)
            log_error "当前脚本专为 Rocky Linux / RHEL 系（dnf）编写，检测到不支持的系统: ${ID:-unknown}"
            exit 1
            ;;
    esac
}

# ── 2. 安装系统基础软件栈（幂等）──────────────────────────────────────────────
install_packages() {
    log_info "安装 EPEL 源与基础软件包（Nginx / Redis / Python 3.11 / Node.js 20 / Git / iverilog / fail2ban）..."
    "$PKG_MGR" install -y epel-release
    "$PKG_MGR" module enable -y nodejs:20
    "$PKG_MGR" install -y \
        git curl tar \
        python3.11 python3.11-pip \
        nodejs npm \
        nginx redis iverilog \
        fail2ban firewalld policycoreutils-python-utils
    "$PKG_MGR" distro-sync -y nodejs npm
}

# ── 3. 用户、目录规划与最小权限配置 ──────────────────────────────────────────
setup_users_and_dirs() {
    log_info "配置专用运行用户 ${APP_USER} 与目录权限..."
    if ! id "$APP_USER" >/dev/null 2>&1; then
        useradd --system --no-create-home --shell /sbin/nologin "$APP_USER"
        log_info "已创建系统服务用户: ${APP_USER}"
    fi

    install -d -m 0755 -o "$APP_USER" -g "$APP_USER" "$APP_DIR"
    install -d -m 0750 -o root -g "$APP_USER" "$ENV_DIR"
    install -d -m 0750 -o root -g root "$BACKUP_DIR"

    # 若尚无真实 .env，则从同目录 .env.example 生成占位模板（权限 600）
    if [[ ! -f "$ENV_FILE" ]]; then
        local script_dir
        script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
        if [[ -f "${script_dir}/.env.example" ]]; then
            cp "${script_dir}/.env.example" "$ENV_FILE"
        else
            cat > "$ENV_FILE" << 'EOF'
NEXUSRTL_API_KEY=REPLACE_WITH_YOUR_LLM_API_KEY
NEXUSRTL_API_URL=https://api.deepseek.com/v1
NEXUSRTL_MODEL_NAME=deepseek-flash
NEXUSRTL_API_PROTOCOL=chat_completions
NEXUSRTL_PROVIDER_NAME=试用
REDIS_URL=redis://127.0.0.1:6379/0
EOF
        fi
        chown "$APP_USER:$APP_USER" "$ENV_FILE"
        chmod 0600 "$ENV_FILE"
        log_warn "已生成初始环境文件 ${ENV_FILE}（权限 600），请填入真实 API Key 后重启 nexusrtl-api。"
    else
        chown "$APP_USER:$APP_USER" "$ENV_FILE"
        chmod 0600 "$ENV_FILE"
        log_info "检测到已有环境文件 ${ENV_FILE}，保留原配置（幂等跳过覆盖）。"
    fi
}

# ── 4. 配置 Redis（仅本地回环 + AOF 持久化 + 内存上限）───────────────────────
configure_redis() {
    log_info "配置 Redis AOF 持久化与内存上限 (${REDIS_MAXMEMORY})..."
    local conf="/etc/redis/redis.conf"
    [[ -f "$conf" ]] || conf="/etc/redis.conf"

    sed -i -E 's/^#?\s*bind .*/bind 127.0.0.1 -::1/' "$conf"
    sed -i -E 's/^#?\s*appendonly .*/appendonly yes/' "$conf"
    if grep -qE '^#?\s*maxmemory ' "$conf"; then
        sed -i -E "s/^#?\s*maxmemory .*/maxmemory ${REDIS_MAXMEMORY}/" "$conf"
    else
        echo "maxmemory ${REDIS_MAXMEMORY}" >> "$conf"
    fi
    if grep -qE '^#?\s*maxmemory-policy ' "$conf"; then
        sed -i -E 's/^#?\s*maxmemory-policy .*/maxmemory-policy allkeys-lru/' "$conf"
    else
        echo "maxmemory-policy allkeys-lru" >> "$conf"
    fi

    systemctl enable --now redis
    redis-cli ping | grep -q PONG
    log_info "Redis 服务已就绪（AOF 已开启）。"
}

# ── 5. 拉取代码、构建前端与安装 Python 虚拟环境 ───────────────────────────────
deploy_application() {
    log_info "同步 NexusRTL 代码仓库 (${REPO_BRANCH})..."
    if ! git config --global --get-all safe.directory 2>/dev/null | grep -Fxq "$APP_DIR"; then
        git config --global --add safe.directory "$APP_DIR"
    fi
    if [[ -d "${APP_DIR}/.git" ]]; then
        git -C "$APP_DIR" fetch origin "$REPO_BRANCH"
        git -C "$APP_DIR" reset --hard "origin/${REPO_BRANCH}"
    else
        rm -rf "${APP_DIR:?}/"*
        git clone --branch "$REPO_BRANCH" --depth 1 "$REPO_URL" "$APP_DIR"
    fi

    log_info "配置 Python 3.11 虚拟环境并安装后端依赖..."
    if [[ ! -d "${APP_DIR}/backend/.venv" ]]; then
        python3.11 -m venv "${APP_DIR}/backend/.venv"
    fi
    "${APP_DIR}/backend/.venv/bin/pip" install --upgrade pip -q
    "${APP_DIR}/backend/.venv/bin/pip" install -r "${APP_DIR}/backend/requirements.txt" -q

    log_info "构建前端静态产物 (frontend/dist)..."
    pushd "${APP_DIR}/frontend" >/dev/null
    npm ci --no-audit --no-fund
    npm run build
    popd >/dev/null

    chown -R "${APP_USER}:${APP_USER}" "$APP_DIR"
    chmod 0755 "$APP_DIR" "${APP_DIR}/frontend" "${APP_DIR}/frontend/dist"
    chmod -R a+rX "${APP_DIR}/frontend/dist"
}

# ── 6. 配置 systemd 托管后端进程 ─────────────────────────────────────────────
configure_systemd_api() {
    log_info "写入并启用 nexusrtl-api.service..."
    cat > /etc/systemd/system/nexusrtl-api.service << EOF
[Unit]
Description=NexusRTL FastAPI Backend Service
After=network.target redis.service
Requires=redis.service

[Service]
Type=simple
User=${APP_USER}
Group=${APP_USER}
WorkingDirectory=${APP_DIR}/backend
EnvironmentFile=${ENV_FILE}
ExecStart=${APP_DIR}/backend/.venv/bin/uvicorn main:app --host ${API_HOST} --port ${API_PORT} --workers 1
Restart=always
RestartSec=3
MemoryMax=1G
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
EOF

    systemctl daemon-reload
    systemctl enable --now nexusrtl-api
    systemctl restart nexusrtl-api
}

# ── 7. 配置 Nginx 反向代理与 SELinux 协同策略 ────────────────────────────────
configure_nginx() {
    log_info "写入 Nginx 反向代理配置 (端口 ${PUBLIC_PORT})..."
    cat > /etc/nginx/conf.d/nexusrtl.conf << EOF
server {
    listen ${PUBLIC_PORT};
    server_name _;

    root ${APP_DIR}/frontend/dist;
    index index.html;

    location /api/ {
        proxy_pass http://${API_HOST}:${API_PORT}/api/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
    }

    location / {
        try_files \$uri \$uri/ /index.html;
    }
}
EOF

    # Rocky Linux SELinux 规范放行：允许 Nginx 反代本地端口并读取静态目录
    if command -v getenforce >/dev/null 2>&1 && [[ "$(getenforce)" != "Disabled" ]]; then
        setsebool -P httpd_can_network_connect 1
        chcon -R -t httpd_sys_content_t "${APP_DIR}/frontend/dist" || true
    fi

    nginx -t
    systemctl enable --now nginx
    systemctl reload-or-restart nginx
}

# ── 8. 配置系统防火墙 firewalld 与 fail2ban ──────────────────────────────────
configure_security() {
    log_info "配置 firewalld 最小端口放行 (22/tcp, ${PUBLIC_PORT}/tcp) 与 fail2ban..."
    systemctl enable --now firewalld
    firewall-cmd --permanent --add-service=ssh >/dev/null
    firewall-cmd --permanent --add-port="${PUBLIC_PORT}/tcp" >/dev/null
    firewall-cmd --reload

    cat > /etc/fail2ban/jail.local << 'EOF'
[DEFAULT]
bantime   = 10m
findtime  = 10m
maxretry  = 5
backend   = systemd
banaction = firewallcmd-rich-rules

[sshd]
enabled = true
port    = ssh
EOF
    systemctl enable --now fail2ban
    systemctl restart fail2ban
}

# ── 9. 内置数据备份与恢复辅助函数（供运维与重置验证调用）────────────────────
backup_redis_data() {
    local ts archive
    ts="$(date '+%Y%m%d_%H%M%S')"
    archive="${BACKUP_DIR}/nexusrtl_redis_backup_${ts}.tar.gz"
    redis-cli BGSAVE >/dev/null
    sleep 2
    tar -czf "$archive" -C /var/lib redis
    log_info "Redis 数据备份已完成: ${archive}"
}

restore_redis_data() {
    local archive="${1:-}"
    if [[ -z "$archive" || ! -f "$archive" ]]; then
        log_error "请指定有效的备份压缩包路径，例如: restore_redis_data /path/to/backup.tar.gz"
        exit 1
    fi
    systemctl stop redis
    tar -xzf "$archive" -C /var/lib
    chown -R redis:redis /var/lib/redis
    systemctl start redis
    systemctl restart nexusrtl-api
    log_info "Redis 数据已从 ${archive} 恢复并重启服务。"
}

# ── 10. 部署后内置健康检查函数 ───────────────────────────────────────────────
run_healthcheck() {
    log_info "执行部署后健康检查..."
    for svc in nginx nexusrtl-api redis fail2ban firewalld; do
        systemctl is-active --quiet "$svc" || { log_error "服务未运行: ${svc}"; exit 1; }
    done
    sleep 2
    curl -fsS "http://127.0.0.1:${PUBLIC_PORT}/api/health" | grep -q '"status":"ok"'
    log_info "全部服务健康检查通过！访问地址: http://<公网IP>:${PUBLIC_PORT}"
}

# ── 主入口 ───────────────────────────────────────────────────────────────────
main() {
    check_os_and_root
    log_info "========== 开始执行 NexusRTL 一键部署 =========="
    install_packages
    setup_users_and_dirs
    configure_redis
    deploy_application
    configure_systemd_api
    configure_nginx
    configure_security
    run_healthcheck
    log_info "========== NexusRTL 部署完成 =========="
}

main "$@"
