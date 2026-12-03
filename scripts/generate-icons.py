"""Rasterize the original four-square app mark without external images."""
from pathlib import Path
from PIL import Image, ImageDraw

for size in (192, 512):
    scale = size / 512
    image = Image.new("RGB", (size, size), "#f5f7f4")
    draw = ImageDraw.Draw(image)
    for x, y, color in ((132, 132, "#246a5f"), (272, 132, "#87ada3"), (132, 272, "#608f81"), (272, 272, "#cc784b")):
        draw.rounded_rectangle(tuple(round(v * scale) for v in (x, y, x+108, y+108)), radius=round(20 * scale), fill=color)
    image.save(Path("public/icons") / f"icon-{size}.png", optimize=True)
