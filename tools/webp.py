#!/usr/bin/env python3
"""Convert baked hero atlases (public/art/heroes/*.png) to lossless WebP (~55% smaller, pixel-exact).
Run after `npm run bake`:  python3 tools/webp.py"""
import os, sys
from PIL import Image
d = os.path.join(os.path.dirname(__file__), '..', 'public', 'art', 'heroes')
for f in sorted(os.listdir(d)):
    if not f.endswith('.png'):
        continue
    p = os.path.join(d, f)
    Image.open(p).save(p[:-4] + '.webp', 'WEBP', lossless=True, quality=100, method=5, exact=True)
    os.remove(p)
    print('webp', f, file=sys.stderr)
