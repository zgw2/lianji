#!/bin/bash
# 双击这个文件即可在本机启动「练记」，并打印手机可访问的局域网地址
cd "$(dirname "$0")" || exit 1
PORT=8123
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "127.0.0.1")

echo "──────────────────────────────────────────"
echo "  练记 · 训练日志"
echo ""
echo "  本机打开：  http://127.0.0.1:$PORT"
echo "  手机打开：  http://$IP:$PORT   （需和电脑连同一个 Wi-Fi）"
echo ""
echo "  手机上打开后：Safari → 分享 → 添加到主屏幕"
echo "  关掉这个终端窗口 = 停止服务（数据已存在浏览器里，不会丢）"
echo "──────────────────────────────────────────"

sleep 1
open "http://127.0.0.1:$PORT/index.html" 2>/dev/null
python3 "tools/serve.py" "$PORT"
