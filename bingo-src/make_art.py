"""把 coaches/*.png 教練立繪做成 bingo/coach-art.js。

每張圖：去掉白底 → 裁切 → 縮小 → 把持拍手（圖上左邊那隻）切成獨立一塊，
揮拍時以肩膀為軸轉動。雙擊開檔 (file://) 時 3D 只能用嵌入的圖，所以輸出成 data URI。

立繪要求：白底、正面、A 字站姿（雙手斜放兩側、手不碰身體）。
用法：python bingo-src/make_art.py            （另輸出 bingo-src/preview.png 檢查切割）
"""
import base64, io, json, pathlib
import numpy as np
from PIL import Image
from scipy import ndimage

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent / "bingo" / "coach-art.js"
HEIGHT = 560                                  # 輸出高度 (px)


def cut_background(rgb):
    """白色、且和圖片邊緣相連的區域當背景。輪廓線是深色，填色不會漏進人物裡。"""
    near_white = rgb.min(axis=2) > 232
    labels, _ = ndimage.label(near_white)
    edge = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    bg = np.isin(labels, edge[edge > 0])
    return ~bg


def split_arm(fg):
    """從最左邊的手往上一列列看：手臂和身體還分開時左半邊有兩段，接起來那一列就是腋下。"""
    h, w = fg.shape
    mid = w // 2
    ys, xs = np.nonzero(fg[:, :mid])
    y = int(ys[xs.argmin()])
    ay = ax = None
    for y in range(y, 0, -1):
        runs = np.flatnonzero(np.diff(np.concatenate([[0], fg[y, :mid].astype(int), [0]])))
        if len(runs) >= 4:
            ay, ax = y, int(runs[2])        # 第二段的起點＝身體左緣
        elif ay is not None:
            break
    if ay is None:
        raise ValueError("找不到腋下，立繪的手需要和身體分開")
    top = ay - int(h * 0.085)
    region = fg.copy()
    region[:top] = False
    region[:, ax:] = False
    labels, _ = ndimage.label(region)
    ys, xs = np.nonzero(region)
    hand = labels[ys[xs.argmin()], xs.min()]  # 最左邊的像素一定是手
    arm = labels == hand
    pivot = (int(ax - w * 0.03), int(ay - h * 0.05))
    ys, xs = np.nonzero(arm)
    far = ((xs - pivot[0]) ** 2 + (ys - pivot[1]) ** 2).argmax()
    return arm, pivot, (int(xs[far]), int(ys[far]))


def webp(rgb, mask):
    rgba = np.dstack([rgb, np.where(mask, 255, 0).astype(np.uint8)])
    buf = io.BytesIO()
    Image.fromarray(rgba).save(buf, "WEBP", quality=88, method=6)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


art, previews = {}, []
for path in sorted((HERE / "coaches").glob("*.png")):
    rgb = np.asarray(Image.open(path).convert("RGB"))
    fg = cut_background(rgb)
    ys, xs = np.nonzero(fg)
    pad = 4
    box = (max(xs.min() - pad, 0), max(ys.min() - pad, 0), xs.max() + pad + 1, ys.max() + pad + 1)
    k = HEIGHT / (box[3] - box[1])
    size = (round((box[2] - box[0]) * k), HEIGHT)
    rgb = np.asarray(Image.fromarray(rgb).crop(box).resize(size, Image.LANCZOS))
    fg = np.asarray(Image.fromarray(fg).crop(box).resize(size, Image.NEAREST))
    arm, pivot, hand = split_arm(fg)
    name = path.stem
    art[name] = {
        "w": size[0], "h": size[1], "pivot": pivot, "hand": hand,
        "body": webp(rgb, fg & ~arm), "arm": webp(rgb, arm),
    }
    tint = rgb.copy()
    tint[arm] = (tint[arm] * 0.5 + np.array([255, 80, 40]) * 0.5).astype(np.uint8)
    tint[~fg] = 200
    tile = Image.fromarray(tint)
    from PIL import ImageDraw
    d = ImageDraw.Draw(tile)
    for (x, y), c in ((pivot, "lime"), (hand, "blue")):
        d.ellipse((x - 7, y - 7, x + 7, y + 7), fill=c)
    previews.append(tile)
    print(name, size, "pivot", pivot, "hand", hand)

OUT.write_text("/* 由 bingo-src/make_art.py 產生，勿手改 */\nvar COACH_ART = "
               + json.dumps(art, ensure_ascii=False) + ";\n", encoding="utf-8")
print(OUT, OUT.stat().st_size // 1024, "KB")
sheet = Image.new("RGB", (sum(p.width for p in previews), HEIGHT), "white")
x = 0
for p in previews:
    sheet.paste(p, (x, 0)); x += p.width
sheet.save(HERE / "preview.png")
