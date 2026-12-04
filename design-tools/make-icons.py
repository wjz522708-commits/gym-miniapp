"""生成小程序用的图标 PNG：功能宫格线框图标、首页快捷入口彩色图标、底部标签栏图标。"""
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', 'gym-miniapp', 'assets', 'img')
OUT = os.path.abspath(OUT)
os.makedirs(OUT, exist_ok=True)

S = 120          # 画布边长
W = 7            # 线宽
PRIMARY = (26, 115, 255, 255)   # 品牌蓝 #1A73FF
DEEP = (21, 84, 192, 255)       # 深蓝 #1554C0
DARK = (18, 32, 58, 255)        # 墨蓝 #12203A
BLUE = (74, 144, 226, 255)
ORANGE = (245, 166, 35, 255)
TAB_OFF = (126, 138, 151, 255)
TAB_ON = (26, 115, 255, 255)


def canvas():
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img)


def rr(d, box, r, color, w=W):
    d.rounded_rectangle(box, radius=r, outline=color, width=w)


def ln(d, pts, color, w=W):
    d.line(pts, fill=color, width=w, joint='curve')
    # 圆头收尾
    for x, y in (pts[0], pts[-1]):
        d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=color)


def dot(d, cx, cy, r, color):
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=color)


# ---------- 功能宫格（线框） ----------

def icon_card(d, c):
    rr(d, (14, 30, 106, 92), 12, c)
    ln(d, [(14, 54), (106, 54)], c)
    ln(d, [(30, 74), (56, 74)], c, 6)


def icon_order(d, c):
    rr(d, (26, 16, 94, 104), 10, c)
    for y in (40, 60, 80):
        ln(d, [(42, y), (78, y)], c, 6)


def icon_door(d, c):
    rr(d, (20, 16, 76, 104), 10, c)
    dot(d, 64, 62, 4, c)
    ln(d, [(86, 60), (108, 60)], c, 6)
    ln(d, [(98, 50), (108, 60), (98, 70)], c, 6)


def icon_scale(d, c):
    # 体测趋势：坐标轴 + 三根柱
    ln(d, [(20, 16), (20, 100), (104, 100)], c)
    d.rounded_rectangle((34, 62, 48, 92), radius=4, fill=c)
    d.rounded_rectangle((56, 44, 70, 92), radius=4, fill=c)
    d.rounded_rectangle((78, 28, 92, 92), radius=4, fill=c)


def icon_person(d, c):
    d.ellipse((42, 16, 78, 52), outline=c, width=W)
    d.arc((26, 52, 94, 116), 180, 360, fill=c, width=W)


def icon_dumbbell(d, c):
    ln(d, [(40, 60), (80, 60)], c, 8)
    rr(d, (24, 36, 40, 84), 8, c)
    rr(d, (80, 36, 96, 84), 8, c)
    rr(d, (10, 48, 22, 72), 6, c, 6)
    rr(d, (98, 48, 110, 72), 6, c, 6)


def icon_grid(d, c):
    for x in (16, 64):
        for y in (16, 64):
            rr(d, (x, y, x + 40, y + 40), 10, c)


def icon_store(d, c):
    ln(d, [(16, 56), (60, 20), (104, 56)], c)
    ln(d, [(28, 56), (28, 100), (92, 100), (92, 56)], c)
    ln(d, [(50, 100), (50, 74), (70, 74), (70, 100)], c)


def icon_doc(d, c):
    ln(d, [(30, 14), (74, 14), (94, 34), (94, 106), (30, 106), (30, 14)], c)
    ln(d, [(74, 14), (74, 34), (94, 34)], c)
    for y in (56, 72, 88):
        ln(d, [(44, y), (80, y)], c, 6)


def icon_phone(d, c):
    # 客服耳机：头梁 + 两侧耳罩 + 麦克风
    d.arc((16, 16, 104, 104), 180, 360, fill=c, width=W)
    d.rounded_rectangle((12, 58, 34, 96), radius=8, fill=c)
    d.rounded_rectangle((86, 58, 108, 96), radius=8, fill=c)
    d.arc((62, 66, 106, 110), 270, 360, fill=c, width=6)
    dot(d, 70, 104, 7, c)


def icon_logout(d, c):
    ln(d, [(64, 16), (22, 16), (22, 104), (64, 104)], c)
    ln(d, [(60, 60), (104, 60)], c, 6)
    ln(d, [(92, 48), (104, 60), (92, 72)], c, 6)


def icon_star(d, c):
    import math
    pts = []
    for i in range(10):
        r = 46 if i % 2 == 0 else 20
        a = math.radians(-90 + i * 36)
        pts.append((60 + r * math.cos(a), 60 + r * math.sin(a)))
    d.polygon(pts, outline=c, width=W)


GRID = {
    'g-card': icon_card,
    'g-order': icon_order,
    'g-door': icon_door,
    'g-scale': icon_scale,
    'g-person': icon_person,
    'g-dumbbell': icon_dumbbell,
    'g-grid': icon_grid,
    'g-store': icon_store,
    'g-doc': icon_doc,
    'g-phone': icon_phone,
    'g-logout': icon_logout,
    'g-star': icon_star,
}

# ---------- 首页快捷入口（彩色） ----------

def qa_book(d, c):
    d.rounded_rectangle((26, 16, 94, 106), radius=10, fill=BLUE)
    d.rounded_rectangle((38, 30, 82, 92), radius=4, fill=(255, 255, 255, 235))
    ln(d, [(50, 48), (70, 48)], BLUE, 5)
    ln(d, [(50, 62), (70, 62)], BLUE, 5)


def qa_face(d, c):
    for (x, y, sx, sy) in ((20, 16, 1, 1), (100, 16, -1, 1), (20, 104, 1, -1), (100, 104, -1, -1)):
        ln(d, [(x, y + 24 * sy), (x, y), (x + 24 * sx, y)], c, 9)
    d.ellipse((40, 30, 80, 70), outline=c, width=7)
    d.arc((50, 48, 70, 68), 20, 160, fill=c, width=6)
    dot(d, 51, 46, 4, c)
    dot(d, 69, 46, 4, c)


def qa_qr(d, c):
    rr(d, (14, 14, 106, 106), 14, c, 8)
    for (x, y) in ((28, 28), (74, 28), (28, 74)):
        d.rounded_rectangle((x, y, x + 18, y + 18), radius=4, fill=c)
    for (x, y, w, h) in ((74, 74, 8, 18), (88, 74, 18, 8), (74, 88, 18, 18)):
        d.rectangle((x, y, x + w, y + h), fill=c)


QUICK = {
    'qa-book': qa_book,
    'qa-face': qa_face,
    'qa-qr': qa_qr,
}

# ---------- 底部标签栏（实心） ----------

def tab_home(d, c):
    d.polygon([(60, 14), (108, 54), (96, 54), (96, 104), (24, 104), (24, 54), (12, 54)], fill=c)
    d.rounded_rectangle((50, 74, 70, 104), radius=4, fill=(0, 0, 0, 0))


def tab_move(d, c):
    d.rounded_rectangle((8, 46, 24, 74), radius=6, fill=c)
    d.rounded_rectangle((96, 46, 112, 74), radius=6, fill=c)
    d.rounded_rectangle((22, 34, 40, 86), radius=8, fill=c)
    d.rounded_rectangle((80, 34, 98, 86), radius=8, fill=c)
    d.rectangle((40, 54, 80, 66), fill=c)


def tab_me(d, c):
    d.ellipse((40, 14, 80, 54), fill=c)
    d.rounded_rectangle((22, 62, 98, 106), radius=22, fill=c)


def tab_card(d, c):
    # 会员卡：卡片轮廓 + 磁条 + 芯片
    d.rounded_rectangle((8, 28, 112, 92), radius=12, fill=c)
    d.rectangle((8, 44, 112, 56), fill=(0, 0, 0, 0))
    d.rounded_rectangle((22, 66, 46, 80), radius=4, fill=(255, 255, 255, 235))
    d.rounded_rectangle((56, 70, 100, 76), radius=3, fill=(255, 255, 255, 200))


TABS = {
    'tab-home-off': (tab_home, TAB_OFF),
    'tab-home-on': (tab_home, TAB_ON),
    'tab-move-off': (tab_move, TAB_OFF),
    'tab-move-on': (tab_move, TAB_ON),
    'tab-card-off': (tab_card, TAB_OFF),
    'tab-card-on': (tab_card, TAB_ON),
    'tab-me-off': (tab_me, TAB_OFF),
    'tab-me-on': (tab_me, TAB_ON),
}


def save(name, img, size):
    img = img.resize((size, size), Image.LANCZOS)
    img.save(os.path.join(OUT, name + '.png'), 'PNG', optimize=True)


for name, fn in GRID.items():
    img, d = canvas()
    fn(d, DEEP)
    save(name, img, 96)

for name, fn in QUICK.items():
    img, d = canvas()
    color = BLUE if name == 'qa-book' else (ORANGE if name == 'qa-face' else DARK)
    fn(d, color)
    save(name, img, 108)

for name, (fn, color) in TABS.items():
    img, d = canvas()
    fn(d, color)
    save(name, img, 96)

total = 0
for f in sorted(os.listdir(OUT)):
    if f.endswith('.png'):
        total += os.path.getsize(os.path.join(OUT, f))
print('icons:', len([f for f in os.listdir(OUT) if f.endswith('.png')]), 'total KB:', total // 1024)
