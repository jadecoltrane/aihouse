#!/bin/bash
# sync-deploy.sh — 把仓库 status-bridge + server/src 同步到部署副本并重启桥。
#
# 背景（2026-12-21 查清）：运行中的桥在 ~/workspace/goals/ai/status-bridge，
# 它 import ../../server/src/*.mjs，所以部署布局是 goals/ai/{status-bridge,server}。
# 此前没有同步机制，部署副本停在 12-17 旧代码（圆桌/辩论死链还在跑）。
# 本脚本是唯一同步方式：代码以仓库为准镜像过去，config/ 与 state/ 原样保留
# （secrets.env、member-routing.json、状态与队列都在那边，绝不覆盖）。
# 部署独有的 scripts/member-cli.mjs、chii-debate-adapter.mjs（不进 Git 的
# 旧辩论适配）不删不覆盖，留作历史；新代码不再引用它们。
#
# 用法: bash status-bridge/scripts/sync-deploy.sh [--no-restart]
set -eu
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DEPLOY="${AIHOUSE_BRIDGE_DEPLOY:-$HOME/workspace/goals/ai}"
mkdir -p "$DEPLOY/status-bridge" "$DEPLOY/server"

# 先备份部署侧旧代码（不含 config/state，避免把密钥与私有状态复制到别处）
BACKUP="$HOME/workspace/audit/bridge-deploy-backup-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
cp -R "$DEPLOY/status-bridge/src" "$DEPLOY/status-bridge/scripts" "$BACKUP/" 2>/dev/null || true
cp -R "$DEPLOY/server/src" "$BACKUP/server-src" 2>/dev/null || true
echo "旧部署代码备份: $BACKUP"

for dir in src bin wrappers test systemd; do
  rsync -a --delete "$REPO/status-bridge/$dir/" "$DEPLOY/status-bridge/$dir/"
done
# scripts 不 --delete：保留部署独有的本地适配脚本
rsync -a "$REPO/status-bridge/scripts/" "$DEPLOY/status-bridge/scripts/"
rsync -a "$REPO/status-bridge/package.json" "$REPO/status-bridge/README.md" "$DEPLOY/status-bridge/"
rsync -a --delete "$REPO/server/src/" "$DEPLOY/server/src/"
echo "已同步仓库代码到 $DEPLOY（config/ 与 state/ 未动）"

if [ "${1:-}" = "--no-restart" ]; then
  echo "跳过重启（--no-restart）"
  exit 0
fi
bash "$DEPLOY/status-bridge/scripts/supervise.sh" restart
sleep 3
bash "$DEPLOY/status-bridge/scripts/supervise.sh" status
