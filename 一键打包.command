#!/bin/bash
# Markdown 转换器 — 一键打包成 macOS .app
# 用法：在 Finder 里双击本文件，或在终端执行 bash 一键打包.command

set -e
cd "$(dirname "$0")"

# 清掉可能导致 electron 异常的环境变量
unset ELECTRON_RUN_AS_NODE
export ELECTRON_DISABLE_SANDBOX=1

echo "========================================"
echo "  Markdown 转换器 — 打包 macOS 应用"
echo "========================================"
echo

echo "[1/3] 检查依赖..."
if [ ! -d "node_modules/electron" ] || [ ! -d "node_modules/html-to-docx" ] || [ ! -d "node_modules/electron-builder" ]; then
  echo "正在安装依赖（首次运行较慢）..."
  npm install --no-audit --no-fund
else
  echo "依赖已就绪。"
fi
echo

echo "[2/3] 语法自检..."
node --check main.js
node --check preload.js
node --check renderer.js
echo "语法检查通过。"
echo

echo "[3/3] 打包 .app..."
npm run build
echo

APP_PATH="$(pwd)/dist/MD转换器.app"
if [ -d "$APP_PATH" ]; then
  echo "========================================"
  echo "  ✅ 打包成功！"
  echo "  $APP_PATH"
  echo "========================================"
  echo
  echo "正在打开 dist 目录..."
  open "$(pwd)/dist"
else
  echo "⚠️ 未在预期位置找到 .app，请查看上方输出。"
  ls -la "$(pwd)/dist" 2>/dev/null || true
fi
