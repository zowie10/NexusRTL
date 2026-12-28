#!/usr/bin/env bash
# ==============================================================================
# NexusRTL 重建后健康检查脚本（附件 3：healthcheck.sh）
# 适用系统：Rocky Linux 9.x（systemd + firewalld + Redis + Nginx）
# 运行方式：chmod +x healthcheck.sh && sudo ./healthcheck.sh
#          可选参数：--expect-sessions N   校验 Redis 会话数量（用于恢复验证）
# 退出码：0 = 全部检查通过；1 = 至少一项失败；2 = 参数错误
# 设计原则：只读检查、不改动任何服务与数据、逐项输出 PASS/FAIL 与中文说明
# ==============================================================================

set -uo pipefail

# ── 全局变量集中定义 ──────────────────────────────────────────────────────────
SCRIPT_VERSION="1.0"
PUBLIC_PORT="${PUBLIC_PORT:-8080}"
API_PORT="${API_PORT:-8000}"
REDIS_PORT="${REDIS_PORT:-6379}"
REDIS_HOST="127.0.0.1"
SERVICE_LIST=(nginx nexusrtl-api redis fail2ban firewalld)
SESSION_KEY="nexusrtl:sessions"
EXPECT_SESSIONS=""

# ── 输出与计数辅助函数 ────────────────────────────────────────────────────────
if [[ -t 1 ]]; then
    C_GREEN=$'\033[32m'; C_RED=$'\033[31m'; C_YELLOW=$'\033[33m'; C_RESET=$'\033[0m'
else
    C_GREEN=""; C_RED=""; C_YELLOW=""; C_RESET=""
fi
PASS_COUNT=0
FAIL_COUNT=0
WARN_COUNT=0

usage() {
    cat << EOF
用法: $0 [--expect-sessions N]

  --expect-sessions N   断言 Redis 中的会话数量等于 N（重建后恢复校验用）
  -h, --help            显示本帮助

可通过环境变量覆盖端口: PUBLIC_PORT=${PUBLIC_PORT} API_PORT=${API_PORT} REDIS_PORT=${REDIS_PORT}
EOF
}

pass() { PASS_COUNT=$((PASS_COUNT + 1)); echo "${C_GREEN}[PASS]${C_RESET} $*"; }
fail() { FAIL_COUNT=$((FAIL_COUNT + 1)); echo "${C_RED}[FAIL]${C_RESET} $*"; }
warn() { WARN_COUNT=$((WARN_COUNT + 1)); echo "${C_YELLOW}[WARN]${C_RESET} $*"; }
section() { echo; echo "===== $* ====="; }

# 返回某个端口的所有本地监听地址（例如 0.0.0.0:8080、127.0.0.1:8000、[::1]:8000）
port_bindings() {
    local port="$1"
    ss -ltnH 2>/dev/null | awk -v p=":$port" '$4 ~ (p "$") {print $4}' | sort -u
}

# 参数解析
while [[ $# -gt 0 ]]; do
    case "$1" in
        --expect-sessions)
            if [[ $# -lt 2 || ! "$2" =~ ^[0-9]+$ ]]; then
                echo "错误: --expect-sessions 需要一个非负整数" >&2
                exit 2
            fi
            EXPECT_SESSIONS="$2"
            shift 2
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "错误: 未知参数 $1" >&2
            usage
            exit 2
            ;;
    esac
done

TMP_DIR="$(mktemp -d)"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT

# ── 1. 主机与系统信息 ─────────────────────────────────────────────────────────
section "1. 主机与系统信息"
OS_PRETTY="$( . /etc/os-release 2>/dev/null && echo "${PRETTY_NAME:-unknown}" )"
echo "检查时间: $(date '+%F %T %Z')"
echo "主机名:   $(hostname 2>/dev/null || echo unknown)"
echo "操作系统: ${OS_PRETTY}"
echo "内核:     $(uname -r)"
echo "脚本版本: v${SCRIPT_VERSION}"

# ── 2. systemd 服务状态 ───────────────────────────────────────────────────────
section "2. systemd 服务状态"
for svc in "${SERVICE_LIST[@]}"; do
    state="$(systemctl is-active "$svc" 2>/dev/null || true)"
    enabled="$(systemctl is-enabled "$svc" 2>/dev/null || true)"
    if [[ "$state" == "active" ]]; then
        pass "服务 ${svc}: active (running) / $enabled"
    else
        fail "服务 ${svc}: ${state:-unknown}（应为 active）/ ${enabled:-unknown}"
    fi
done

# ── 3. 端口监听检查 ───────────────────────────────────────────────────────────
section "3. 端口监听检查"
# 3.1 公网入口 8080 必须监听在所有网卡（或至少非回环地址）
mapfile -t PUBLIC_BINDS < <(port_bindings "$PUBLIC_PORT")
if [[ "${#PUBLIC_BINDS[@]}" -eq 0 ]]; then
    fail "端口 ${PUBLIC_PORT}: 未监听"
else
    non_loopback=""
    for b in "${PUBLIC_BINDS[@]}"; do
        case "$b" in
            127.*|"[::1]:"*) ;;
            *) non_loopback="$b" ;;
        esac
    done
    if [[ -n "$non_loopback" ]]; then
        pass "端口 ${PUBLIC_PORT}: 已监听 (${PUBLIC_BINDS[*]})"
    else
        fail "端口 ${PUBLIC_PORT}: 仅监听回环地址 (${PUBLIC_BINDS[*]})，公网无法访问"
    fi
fi

# 3.2 内部端口 8000 / 6379 只能绑定在 127.0.0.1 或 ::1
check_loopback_only() {
    local port="$1" label="$2"
    local binds bad=""
    binds="$(port_bindings "$port")"
    if [[ -z "$binds" ]]; then
        fail "端口 ${port} (${label}): 未监听"
        return
    fi
    while IFS= read -r b; do
        [[ -z "$b" ]] && continue
        case "$b" in
            127.0.0.1:"${port}"|"[::1]:${port}") ;;
            *) bad="${bad} ${b}" ;;
        esac
    done <<< "$binds"
    if [[ -z "$bad" ]]; then
        pass "端口 ${port} (${label}): 仅本地回环监听 (${binds//$'\n'/ })"
    else
        fail "端口 ${port} (${label}): 暴露在非回环地址:${bad}"
    fi
}
check_loopback_only "$API_PORT" "nexusrtl-api/Uvicorn"
check_loopback_only "$REDIS_PORT" "Redis"

# 3.3 SSH 端口 22
if [[ -n "$(port_bindings 22)" ]]; then
    pass "端口 22 (sshd): 已监听 ($(port_bindings 22 | tr '\n' ' '))"
else
    fail "端口 22 (sshd): 未监听"
fi

# ── 4. HTTP 响应检查（经 Nginx 8080 反向代理）───────────────────────────────
section "4. HTTP 响应检查"
HEALTH_FILE="${TMP_DIR}/health.json"
HEALTH_CODE="$(curl -sS --max-time 8 -o "$HEALTH_FILE" -w '%{http_code}' \
    "http://127.0.0.1:${PUBLIC_PORT}/api/health" 2>/dev/null || true)"
if [[ "$HEALTH_CODE" == "200" ]]; then
    pass "GET /api/health  -> HTTP ${HEALTH_CODE}"
else
    fail "GET /api/health  -> HTTP ${HEALTH_CODE:-000}（期望 200）"
fi

if command -v python3 >/dev/null 2>&1 && [[ -s "$HEALTH_FILE" ]]; then
    HEALTH_PARSED="$(python3 - "$HEALTH_FILE" << 'PY' 2>/dev/null || true
import json, sys
try:
    d = json.load(open(sys.argv[1], encoding="utf-8"))
    r = d.get("redis") or {}
    print(d.get("status", ""), r.get("status", ""), r.get("session_count", ""), d.get("version", ""))
except Exception:
    pass
PY
)"
    read -r H_STATUS R_STATUS R_COUNT H_VERSION <<< "$HEALTH_PARSED"
    if [[ "$H_STATUS" == "ok" && "$R_STATUS" == "ok" ]]; then
        pass "健康接口 status=${H_STATUS} / redis=${R_STATUS} / session_count=${R_COUNT:-0} / version=${H_VERSION:-unknown}"
    else
        fail "健康接口异常: status=${H_STATUS:-unknown} redis=${R_STATUS:-unknown}"
    fi
else
    if grep -q '"status":"ok"' "$HEALTH_FILE" 2>/dev/null; then
        pass "健康接口返回 status=ok（未使用 python3 解析）"
    else
        fail "健康接口响应无法解析或 status 非 ok"
    fi
fi

INDEX_FILE="${TMP_DIR}/index.html"
INDEX_CODE="$(curl -sS --max-time 8 -o "$INDEX_FILE" -w '%{http_code}' \
    "http://127.0.0.1:${PUBLIC_PORT}/" 2>/dev/null || true)"
if [[ "$INDEX_CODE" == "200" ]] && grep -qi '<html' "$INDEX_FILE" 2>/dev/null; then
    pass "GET /（前端静态首页）-> HTTP ${INDEX_CODE}，返回 HTML"
else
    fail "GET /（前端静态首页）-> HTTP ${INDEX_CODE:-000} 或内容异常"
fi

# ── 5. Redis 数据连通性与持久化配置 ──────────────────────────────────────────
section "5. Redis 数据连通性检查"
REDIS_PING="$(redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" ping 2>/dev/null || true)"
if [[ "$REDIS_PING" == "PONG" ]]; then
    pass "redis-cli ping -> PONG（127.0.0.1:${REDIS_PORT} 可连通）"
else
    fail "redis-cli ping 失败（返回: ${REDIS_PING:-空}）"
fi

SESSION_COUNT="$(redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" --raw HLEN "$SESSION_KEY" 2>/dev/null || true)"
if [[ "$SESSION_COUNT" =~ ^[0-9]+$ ]]; then
    pass "Redis 会话哈希 ${SESSION_KEY} 存在，当前会话数 = ${SESSION_COUNT}"
else
    fail "读取 Redis 会话数失败（返回: ${SESSION_COUNT:-空}）"
fi

AOF_STATE="$(redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" --raw CONFIG GET appendonly 2>/dev/null | tail -n 1 || true)"
if [[ "$AOF_STATE" == "yes" ]]; then
    pass "Redis AOF 持久化已开启 (appendonly=yes)"
else
    fail "Redis AOF 持久化未开启 (appendonly=${AOF_STATE:-unknown})"
fi

# 可选的恢复校验：期望的会话数量
if [[ -n "$EXPECT_SESSIONS" ]]; then
    if [[ "$SESSION_COUNT" == "$EXPECT_SESSIONS" ]]; then
        pass "数据恢复校验：期望 ${EXPECT_SESSIONS} 条会话，实际 ${SESSION_COUNT} 条，一致"
    else
        fail "数据恢复校验：期望 ${EXPECT_SESSIONS} 条会话，实际 ${SESSION_COUNT:-unknown} 条，不一致"
    fi
fi

# ── 6. 应用层会话接口检查（经 Nginx -> nexusrtl-api -> Redis 全链路）──────────
section "6. 应用层会话接口检查"
CLOUD_FILE="${TMP_DIR}/cloud-sessions.json"
CLOUD_CODE="$(curl -sS --max-time 8 -o "$CLOUD_FILE" -w '%{http_code}' \
    "http://127.0.0.1:${PUBLIC_PORT}/api/cloud-sessions" 2>/dev/null || true)"
if [[ "$CLOUD_CODE" == "200" ]]; then
    if command -v python3 >/dev/null 2>&1 && [[ -s "$CLOUD_FILE" ]]; then
        CLOUD_PARSED="$(python3 - "$CLOUD_FILE" << 'PY' 2>/dev/null || true
import json, sys
try:
    d = json.load(open(sys.argv[1], encoding="utf-8"))
    print(str(bool(d.get("enabled"))).lower(), len(d.get("sessions") or []))
except Exception:
    pass
PY
)"
        read -r CLOUD_ENABLED CLOUD_COUNT <<< "$CLOUD_PARSED"
        if [[ "$CLOUD_ENABLED" == "true" ]]; then
            pass "GET /api/cloud-sessions -> HTTP 200，enabled=true，返回 ${CLOUD_COUNT:-0} 条会话"
        else
            fail "GET /api/cloud-sessions -> enabled=${CLOUD_ENABLED:-unknown}（Redis 会话存储未启用）"
        fi
    else
        fail "GET /api/cloud-sessions 响应无法解析（缺少 python3）"
    fi
else
    fail "GET /api/cloud-sessions -> HTTP ${CLOUD_CODE:-000}（期望 200）"
fi

# ── 7. 检查汇总 ───────────────────────────────────────────────────────────────
section "7. 检查汇总"
echo "通过: ${PASS_COUNT} 项   失败: ${FAIL_COUNT} 项   警告: ${WARN_COUNT} 项"
if [[ "$FAIL_COUNT" -eq 0 ]]; then
    echo "${C_GREEN}健康检查通过：NexusRTL 服务、端口、HTTP 响应与数据连通性均正常。${C_RESET}"
    echo "公网访问地址: http://<公网IP>:${PUBLIC_PORT}"
    exit 0
else
    echo "${C_RED}健康检查未通过：请根据上方 [FAIL] 项排查，并用 journalctl -u <服务名> -n 50 查看日志。${C_RESET}"
    exit 1
fi
