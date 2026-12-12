"""Gera imagem de prova (antes × depois) sem rosto, em WebP leve.
Uso: python3 scripts/proof.py <foto_lado_a_lado.jpg> <saida.webp> [topo] [base] [cx_antes] [cx_depois]
- Foto de entrada: ANTES à esquerda e DEPOIS à direita, na mesma imagem.
- topo/base: faixa vertical mantida (corta o rosto acima de 'topo').
- cx_*: centro horizontal do corpo em cada metade (px da imagem original).
"""
import sys
from PIL import Image, ImageDraw, ImageFont

src, out = sys.argv[1], sys.argv[2]
im = Image.open(src).convert('RGB')
W, H = im.size
top = int(sys.argv[3]) if len(sys.argv) > 3 else int(H * 0.26)
bot = int(sys.argv[4]) if len(sys.argv) > 4 else int(H * 0.95)
cxa = int(sys.argv[5]) if len(sys.argv) > 5 else W // 4
cxd = int(sys.argv[6]) if len(sys.argv) > 6 else 3 * W // 4
h = bot - top
w = int(h * 0.8)  # cada painel 4:5

def panel(cx):
    x0 = max(0, min(W - w, cx - w // 2))
    return im.crop((x0, top, x0 + w, bot))

a, d = panel(cxa), panel(cxd)
gap = 6
canvas = Image.new('RGB', (w * 2 + gap, h), (245, 239, 231))
canvas.paste(a, (0, 0)); canvas.paste(d, (w + gap, 0))

draw = ImageDraw.Draw(canvas)
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', max(16, h // 18))
except OSError:
    font = ImageFont.load_default()
for label, x, bg in (('ANTES', 10, (31, 58, 77)), ('DEPOIS', w + gap + 10, (47, 122, 74))):
    tw, th = draw.textbbox((0, 0), label, font=font)[2:]
    draw.rounded_rectangle((x, 10, x + tw + 20, 10 + th + 14), radius=8, fill=bg)
    draw.text((x + 10, 14), label, font=font, fill='white')

target_w = 800
if canvas.width > target_w:
    canvas = canvas.resize((target_w, round(canvas.height * target_w / canvas.width)), Image.LANCZOS)
canvas.save(out, 'WEBP', quality=78, method=6)
print(out, canvas.size)
