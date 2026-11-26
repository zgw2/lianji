#!/bin/bash
# 一键发布到 GitHub Pages（需要先 `gh auth login`）
# 用法：./tools/deploy-pages.sh [仓库名]，默认 lianji
set -e
cd "$(dirname "$0")/.."

REPO="${1:-lianji}"
USER=$(gh api user -q .login)
echo "账号：$USER   仓库：$REPO"

if [ ! -d .git ]; then
  git init -q
  git checkout -q -b main 2>/dev/null || true
fi

cat > .gitignore <<'EOF'
preview/
.DS_Store
node_modules/
dist/
EOF

git add -A
git -c user.name="$USER" -c user.email="$USER@users.noreply.github.com" \
    commit -qm "练记 · 训练日志" || echo "（没有新改动）"

if ! git remote get-url origin >/dev/null 2>&1; then
  gh repo create "$REPO" --public --source=. --remote=origin --push
else
  git push -u origin main
fi

# 开启 GitHub Pages（main 分支根目录）
gh api -X POST "repos/$USER/$REPO/pages" \
  -f "source[branch]=main" -f "source[path]=/" >/dev/null 2>&1 \
  || gh api -X PUT "repos/$USER/$REPO/pages" \
       -f "source[branch]=main" -f "source[path]=/" >/dev/null 2>&1 \
  || echo "（Pages 可能已开启）"

echo
echo "✅ 已发布： https://$USER.github.io/$REPO/"
echo "   首次生效需要 1~2 分钟，之后 iPhone Safari 打开这个地址 → 分享 → 添加到主屏幕"
