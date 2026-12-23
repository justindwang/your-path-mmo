# The shards' pictures, public/assets/shards: monster_shard.png in each of the colors the monsters come in (PALETTES in
# src/shared/art.js). Run it again when a color is added there: python3 scripts/shards.py (it needs Pillow and numpy)
import os, re
import numpy as np
from PIL import Image

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
art = open(os.path.join(HERE, 'src/shared/art.js')).read()
rgb = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)], float)
colors = {n: (rgb(m), rgb(e)) for n, m, e in re.findall(r"(\w+): \{ main: '(#\w{6})', extra: '(#\w{6})'", art)}

shard = np.asarray(Image.open(os.path.join(HERE, 'public/assets/monster_shard.png')).convert('RGBA').resize((256, 256), Image.LANCZOS)).astype(float)
r, g, b, alpha = [shard[..., i] for i in range(4)]
bright = (0.3 * r + 0.59 * g + 0.11 * b) / 255
pink = np.clip((r - b + 40) / 90, 0, 1)[..., None]   # the facets that face the light
sparkle = np.clip((g - 170) / 40, 0, 1)[..., None]   # these stay as they are
t = np.clip((bright - 0.16) / 0.55, 0, 1)[..., None]

out = os.path.join(HERE, 'public/assets/shards')
os.makedirs(out, exist_ok=True)
for name, (main, extra) in colors.items():
    deep = main * 0.42 + rgb('#2a2050') * 0.58
    pale = main * 0.35 + 255 * 0.65
    body = np.where(t < 0.5, deep + (main - deep) * t * 2, main + (pale - main) * (t * 2 - 1))
    facet = deep + (main * 0.45 + extra * 0.55 - deep) * np.clip(t * 1.7, 0, 1)
    body = body * (1 - pink) + facet * pink
    body = body * (1 - sparkle) + shard[..., :3] * sparkle
    Image.fromarray(np.dstack([body, alpha]).round().clip(0, 255).astype('uint8'), 'RGBA').save(os.path.join(out, f'{name}.png'), optimize=True)
