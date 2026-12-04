"""生成微信登录按钮用的图标：绿色圆底 + 白色对话气泡。"""
from PIL import Image, ImageDraw

SIZE = 96
GREEN = (7, 193, 96, 255)
WHITE = (255, 255, 255, 255)

img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
draw = ImageDraw.Draw(img)

# 绿色圆底
draw.ellipse([1, 1, SIZE - 2, SIZE - 2], fill=GREEN)

# 大气泡（左）
draw.ellipse([16, 26, 62, 60], fill=WHITE)
draw.polygon([(26, 54), (20, 68), (40, 59)], fill=WHITE)

# 小气泡（右）
draw.ellipse([52, 40, 82, 64], fill=WHITE)
draw.polygon([(70, 59), (76, 70), (58, 62)], fill=WHITE)

# 气泡上的绿点（眼睛）
for x, y in [(28, 38), (42, 38)]:
    draw.ellipse([x, y, x + 7, y + 7], fill=GREEN)
for x, y in [(60, 48), (71, 48)]:
    draw.ellipse([x, y, x + 5, y + 5], fill=GREEN)

out = "C:/Users/温家正/WorkBuddy/2026-12-03-16-20-21/gym-miniapp/assets/img/wx-login.png"
img.save(out, optimize=True)
print("saved", out, img.size)
