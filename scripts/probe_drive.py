from pathlib import Path
import numpy as np
from PIL import Image

SRC = Path(
    r"C:\Users\schit\.cursor\projects\c-Users-schit-OneDrive-Arizona-State-University-Desktop-pubg-pixel-world\assets\Pixel-Art_Convertible_Animation_Sprite_Sheet-ca5b277d-28e5-47f0-9754-6339d9b668cd.png"
)
arr = np.array(Image.open(SRC).convert("RGBA"))
y0, y1 = 125, 200
row = arr[y0 : y1 + 1]
r, g, b, a = row[:,:,0], row[:,:,1], row[:,:,2], row[:,:,3]
brightness = (r.astype(int)+g.astype(int)+b.astype(int))/3
navy = (b.astype(int) >= r.astype(int)+6) & (b.astype(int) >= g.astype(int)+3)
bg = ((brightness < 72) & navy) | (a < 25)
mask = ~bg
print("content ratio", mask.mean())
# column projection
col = mask.any(axis=0)
# find gaps
ranges=[]
inb=False
s=0
for i,v in enumerate(col):
    if v and not inb:
        inb=True; s=i
    elif not v and inb:
        inb=False; ranges.append((s,i-1))
if inb: ranges.append((s,len(col)-1))
print("x ranges", ranges)
for a0,b0 in ranges:
    sub = mask[:, a0:b0+1]
    ys = np.where(sub.any(axis=1))[0]
    print(f"  x={a0}-{b0} w={b0-a0+1} y={ys.min() if len(ys) else '-'}-{ys.max() if len(ys) else '-'} pixels={sub.sum()}")
