# sheet.py frames out.jpg first last step across : a contact sheet, to look at before using the film
import sys
from PIL import Image
d, out, a, b, step, n = sys.argv[1], sys.argv[2], *map(int, sys.argv[3:7]); fs = list(range(a, b + 1, step)); w, h = Image.open(f'{d}/{a:04d}.png').size; W = 1920 // n; H = W * h // w
s = Image.new('RGB', (W * n, H * -(-len(fs) // n)))
for i, f in enumerate(fs): s.paste(Image.open(f'{d}/{f:04d}.png').resize((W, H), Image.LANCZOS), (i % n * W, i // n * H))
s.save(out, quality=88)
