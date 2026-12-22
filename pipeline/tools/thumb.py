"""Thumbnail: a poster frame + a short caps hook in the top third -> thumbnail.jpg (1080x1920, <2 MB).
Usage: <lemo venv python> thumb.py poster.jpg "ТЕКСТ ОБЛОЖКИ" -o thumbnail.jpg [--accent "СЛОВО"]
The accent word (e.g. a number) is painted yellow, the rest white, thick black outline."""
import argparse, os, textwrap
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = os.path.join(HERE, 'template', 'fonts', 'Nunito.ttf')
ap = argparse.ArgumentParser(); ap.add_argument('poster'); ap.add_argument('text'); ap.add_argument('-o', default='thumbnail.jpg')
ap.add_argument('--accent', default=''); a = ap.parse_args()
im = Image.open(a.poster).convert('RGB').resize((1080, 1920))
# darken the top for legibility
grad = Image.new('L', (1, 1920)); [grad.putpixel((0, y), int(170 * max(0, 1 - y / 900))) for y in range(1920)]
im.paste(Image.new('RGB', im.size, (0, 0, 0)), (0, 0), grad.resize(im.size))
d = ImageDraw.Draw(im)
def F(sz):
    f = ImageFont.truetype(FONT, sz); f.set_variation_by_name('Black'); return f
lines = textwrap.wrap(a.text.upper(), 14)[:4]
size = 150
while size > 60 and max(d.textlength(l, font=F(size)) for l in lines) > 990: size -= 6
font = F(size)
y = 170
acc = {w.strip('!?.,') for w in a.accent.upper().split()}
for ln in lines:
    words = ln.split(); widths = [d.textlength(w + ' ', font=font) for w in words]; x = (1080 - sum(widths) + d.textlength(' ', font=font)) / 2
    for w, ww in zip(words, widths):
        col = (255, 214, 0) if w.strip('!?.,') in acc else (255, 255, 255)
        d.text((x, y), w, font=font, fill=col, stroke_width=12, stroke_fill=(0, 0, 0)); x += ww
    y += int(size * 1.15)
im.save(a.o, quality=90)
print(a.o, os.path.getsize(a.o) // 1024, 'KB')
