#!/usr/bin/env python3
"""开发/自用静态服务器：带 no-store，避免改完代码浏览器还拿旧缓存。

用法：python3 tools/serve.py [端口]
默认 8123，并打印手机可访问的局域网地址。
"""
import http.server
import socket
import socketserver
import sys
import os

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('8.8.8.8', 80))
        return s.getsockname()[0]
    except Exception:
        return '127.0.0.1'
    finally:
        s.close()


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True


if __name__ == '__main__':
    print('练记 · 本地服务')
    print(f'  电脑打开： http://127.0.0.1:{PORT}')
    print(f'  手机打开： http://{lan_ip()}:{PORT}   （同一 Wi-Fi）')
    print('  Ctrl+C 停止')
    with Server(('0.0.0.0', PORT), Handler) as httpd:
        httpd.serve_forever()
