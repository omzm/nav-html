#!/usr/bin/env bash
# 每日壁纸更新：取必应今日壁纸（1366x768），覆盖仓库根目录的 wallpaper.jpg
# 与墨鱼 ddgksf2013.top 的 by.jpg 同一种做法：前端只引固定文件名，换图靠覆盖文件
set -euo pipefail
cd "$(dirname "$0")/.."

API="https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN"
json="$(curl -fsS --retry 3 "$API")"
path="$(printf '%s' "$json" | sed -n 's/.*"url"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)"
if [ -z "$path" ]; then
  echo "未能从必应接口解析出图片地址" >&2
  exit 1
fi

# 1366x768：清晰度与体积的折中（与 nav 一贯的取舍一致）
path="${path/_1920x1080/_1366x768}"
url="https://www.bing.com${path}"

tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
curl -fsS --retry 3 "$url" -o "$tmp"

# 基本校验：必须是 JPEG 且体积合理
if ! head -c 3 "$tmp" | od -An -tx1 | grep -qi 'ff d8 ff'; then
  echo "下载到的不是 JPEG 图片" >&2
  exit 1
fi
size="$(wc -c < "$tmp")"
if [ "$size" -lt 20000 ]; then
  echo "图片体积异常：${size} bytes" >&2
  exit 1
fi

if [ -f wallpaper.jpg ] && cmp -s "$tmp" wallpaper.jpg; then
  echo "壁纸无变化，跳过"
  exit 0
fi

cp "$tmp" wallpaper.jpg
echo "壁纸已更新：${url}（${size} bytes）"
