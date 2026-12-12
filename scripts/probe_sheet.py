from pathlib import Path
import numpy as np
from PIL import Image

SRC = Path(
    r"C:\Users\schit\.cursor\projects\c-Users-schit-OneDrive-Arizona-State-University-Desktop-pubg-pixel-world\assets\Pixel-Art_Convertible_Animation_Sprite_Sheet-ca5b277d-28e5-47f0-9754-6339d9b668cd.png"
)
im = Image.open(SRC).convert("RGBA")
arr = np.array(im)
print("size", im.size)
# sample grid
for y in [0, 10, 40, 80, 120, 200, 280, 360, 440, 520, 544]:
    for x in [0, 10, 50, 100, 200, 400, 700, 818]:
        if y < arr.shape[0] and x < arr.shape[1]:
            print(f"({x},{y})={tuple(arr[y,x])}")
# unique-ish dark colors
print("top-left 20x20 unique:", len({tuple(p) for p in arr[:20,:20].reshape(-1,4)}))
# row energy: how much differs from median bg
bg = np.median(arr.reshape(-1,4), axis=0)
print("median", bg)
diff = np.abs(arr.astype(int) - bg.astype(int)).sum(axis=2)
print("diff percentiles", np.percentile(diff, [10,25,50,75,90,95,99]))
# horizontal projection of high-diff
row_score = (diff > 80).mean(axis=1)
for y in range(0, len(row_score), 10):
    print(f"y={y:3d} score={row_score[y]:.3f} {'#'*int(row_score[y]*60)}")
