#!/bin/sh
# Build store tiles from real extension screenshots. No invented UI.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
FONT=/usr/share/fonts/truetype/wqy/wqy-microhei.ttc
ART=${ARTIFACT_DIR:-/opt/cursor/artifacts}
OUT=$ROOT/store/images
SITE=$ROOT/site/public/media
mkdir -p "$OUT" "$SITE"

frame() {
  src=$1
  dest=$2
  label=$3
  ffmpeg -y -loglevel error -i "$src" -vf \
    "scale=1180:640:force_original_aspect_ratio=decrease,pad=1280:800:(ow-iw)/2:130:0xFFFFFF,drawtext=fontfile=${FONT}:text='${label}':fontsize=34:fontcolor=0x111111:x=48:y=42" \
    -frames:v 1 "$dest"
}

frame "$ART/hover_menu_icons.png" "$OUT/screenshot-1-hover-menu.png" "悬停菜单 · Hover menu"
frame "$ART/context_menu_excel.png" "$OUT/screenshot-2-context-menu.png" "右键下载 Excel"
frame "$ART/wikipedia_zh_hover_menu.png" "$OUT/screenshot-3-wikipedia.png" "维基百科上的表格"
frame "$ART/popup_hover_toggles.png" "$OUT/screenshot-4-popup.png" "弹窗 · 同一套格式"

ffmpeg -y -loglevel error \
  -f lavfi -i "color=c=0xFFFFFF:s=440x280:d=1" \
  -i "$ART/hover_menu_icons.png" \
  -i "$ROOT/icons/icon128.png" \
  -filter_complex "[1:v]scale=340:-1,crop=270:230:30:20[s];[0:v][2:v]overlay=16:16[b];[b][s]overlay=156:24,drawtext=fontfile=${FONT}:text='表格助手':fontsize=28:fontcolor=0x111111:x=16:y=168,drawtext=fontfile=${FONT}:text='立刻复制':fontsize=16:fontcolor=0x111111:x=16:y=208" \
  -frames:v 1 "$OUT/promo-440x280.png"

ffmpeg -y -loglevel error \
  -f lavfi -i "color=c=0xFFFFFF:s=1400x560:d=1" \
  -i "$ART/hover_menu_icons.png" \
  -i "$ROOT/icons/icon128.png" \
  -filter_complex "[1:v]scale=820:-1,crop=820:480[s];[0:v][2:v]overlay=56:70[b];[b][s]overlay=520:40,drawtext=fontfile=${FONT}:text='表格助手':fontsize=72:fontcolor=0x111111:x=56:y=230,drawtext=fontfile=${FONT}:text='不跳转，无广告':fontsize=32:fontcolor=0x111111:x=56:y=330,drawtext=fontfile=${FONT}:text='在本机复制网页表格':fontsize=24:fontcolor=0x333333:x=56:y=390" \
  -frames:v 1 "$OUT/marquee-1400x560.png"

cp "$ROOT/icons/icon128.png" "$OUT/icon-128.png"

# Site media: real screenshots, context menu scaled so the page stays light.
cp "$ART/hover_menu_icons.png" "$SITE/hover-menu.png"
cp "$ART/wikipedia_zh_hover_menu.png" "$SITE/wikipedia.png"
cp "$ART/popup_hover_toggles.png" "$SITE/popup.png"
cp "$ROOT/icons/icon128.png" "$SITE/icon128.png"
ffmpeg -y -loglevel error -i "$ART/context_menu_excel.png" -vf "scale=1440:-1" -frames:v 1 "$SITE/context-menu.png"

python3 - << PY
import struct
from pathlib import Path
expected = {
    "screenshot-1-hover-menu.png": (1280, 800),
    "screenshot-2-context-menu.png": (1280, 800),
    "screenshot-3-wikipedia.png": (1280, 800),
    "screenshot-4-popup.png": (1280, 800),
    "promo-440x280.png": (440, 280),
    "marquee-1400x560.png": (1400, 560),
    "icon-128.png": (128, 128),
}
root = Path("$OUT")
for name, size in expected.items():
    data = (root / name).read_bytes()
    w, h = struct.unpack(">II", data[16:24])
    if (w, h) != size:
        raise SystemExit(f"{name} is {w}x{h}, want {size[0]}x{size[1]}")
    print(f"{name} {w}x{h}")
PY
