#!/bin/bash
# supervise.sh — Status Bridge 守护循环（本机 systemd --user 不可用时的常驻方式）。
# 用法：bash scripts/supervise.sh [start|stop|status|restart]
#   start: nohup 后台拉起守护循环（崩了自动 2 秒后重启），写 pidfile + 日志。
#   stop: 停守护循环与 Bridge 进程。status: 看是否在跑。
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PIDFILE="$ROOT/state/supervise.pid"
LOGFILE="$ROOT/state/bridge.log"
BRIDGE_PIDFILE="$ROOT/state/bridge.pid"

start() {
  if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
    echo "status-bridge supervisor already running (pid $(cat "$PIDFILE"))"
    exit 0
  fi
  mkdir -p "$ROOT/state"
  # 桥与它 spawn 的 runner 靠 config/secrets.env 里的令牌/适配器干活；
  # 不加载的话自动主持等功能静默空转（2026-12-17 辩论卡住教训）。
  if [ -f "$ROOT/config/secrets.env" ]; then set -a; . "$ROOT/config/secrets.env"; set +a; fi
  nohup bash -c "
    echo \$\$ > '$PIDFILE'
    while true; do
      node '$ROOT/src/server.js' >> '$LOGFILE' 2>&1 &
      BRIDGE_PID=\$!
      echo \$BRIDGE_PID > '$BRIDGE_PIDFILE'
      wait \$BRIDGE_PID
      echo \"[\$(date -Is)] status-bridge exited (\$?), restarting in 2s\" >> '$LOGFILE'
      sleep 2
    done
  " >> "$LOGFILE" 2>&1 &
  echo "status-bridge supervisor started (pid $!)"
}

stop() {
  for f in "$PIDFILE" "$BRIDGE_PIDFILE"; do
    if [ -f "$f" ]; then
      pid="$(cat "$f")"
      kill "$pid" 2>/dev/null || true
      rm -f "$f"
    fi
  done
  pkill -f "status-bridge/src/server.js" 2>/dev/null || true
  echo "status-bridge stopped"
}

status() {
  if [ -f "$BRIDGE_PIDFILE" ] && kill -0 "$(cat "$BRIDGE_PIDFILE")" 2>/dev/null; then
    echo "status-bridge running (bridge pid $(cat "$BRIDGE_PIDFILE"))"
    curl -s http://127.0.0.1:18790/health | head -c 500; echo
  else
    echo "status-bridge not running"
  fi
}

case "${1:-status}" in
  start) start ;;
  stop) stop ;;
  restart) stop; sleep 1; start ;;
  status) status ;;
  *) echo "usage: $0 [start|stop|status|restart]"; exit 2 ;;
esac
