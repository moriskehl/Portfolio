"""Computes the panorama in the footer: the Allgäu Alps seen from Sonthofen.

Usage: python scripts/skyline.py client/src/assets/skyline.json   (needs numpy and pillow)
Elevation data: Terrain Tiles on AWS (Mapzen and others), see README.
"""
import io, json, math, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

ZOOM, WORLD = 11, 2**11 * 256
LAT, LON, ABOVE_GROUND = 47.555, 10.27, 150
AZIMUTH = np.radians(np.linspace(138, 232, 400))
BANDS = [3500, 8000, 15000, 24000, 42000]  # distances in m, one ridge line per band
ROUNDING = [6, 4, 9, 3]  # how far each ridge is smoothed, from near to far
TEXT = 1  # the band drawn in characters
ROWS, TOP = 64, 0.0925  # rows of the shading, slope of the highest row
SUN = np.array([-0.62, 0.42, 0.66])  # east, north, up


def pixel(lat, lon):
    return (lon + 180) / 360 * WORLD, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * WORLD


def tile(xy):
    url = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png" % (ZOOM, *xy)
    a = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(url, timeout=30).read())).convert("RGB")).astype(float)
    return xy, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


x0, y0 = (int(v) // 256 for v in pixel(47.62, 9.85))
x1, y1 = (int(v) // 256 for v in pixel(47.05, 10.75))
height = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
with ThreadPoolExecutor(8) as pool:
    for (x, y), data in pool.map(tile, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]):
        height[(y - y0) * 256 :, (x - x0) * 256 :][:256, :256] = data

metres = 40075016.7 * math.cos(math.radians(LAT)) / WORLD
eye_x, eye_y = pixel(LAT, LON)
eye_x, eye_y = eye_x - x0 * 256, eye_y - y0 * 256
eye = height[int(eye_y), int(eye_x)] + ABOVE_GROUND

south, east = np.gradient(height, metres)
normal = np.stack([-east, south, np.ones_like(height)], -1)
light = (normal @ SUN / np.linalg.norm(normal, axis=-1) / np.linalg.norm(SUN)).clip(0, 1)


def sample(grid, x, y):
    c, r = x.astype(int), y.astype(int)
    fx, fy = x - c, y - r
    upper = grid[r, c] * (1 - fx) + grid[r, c + 1] * fx
    lower = grid[r + 1, c] * (1 - fx) + grid[r + 1, c + 1] * fx
    return upper * (1 - fy) + lower * fy


distance = np.arange(BANDS[0], BANDS[-1], metres / 2)[:, None]
x = eye_x + np.sin(AZIMUTH) * distance / metres
y = eye_y - np.cos(AZIMUTH) * distance / metres
drop = distance**2 * 0.87 / 12742000  # curvature of the earth and refraction
slope = (sample(height, x, y) - eye - drop) / distance
lit = sample(light, x, y)



def rounded(ridge, sigma):
    k = np.arange(-60, 61)
    k = np.exp(-(k**2) / (2 * sigma**2))
    return np.convolve(np.pad(ridge, 60, "edge"), k / k.sum(), "valid")


def band(n):
    return (distance[:, 0] >= BANDS[n]) & (distance[:, 0] < BANDS[n + 1])


ridges = [rounded(slope[band(n)].max(0).clip(0) / TOP, sigma) for n, sigma in enumerate(ROUNDING)]
# The valley in front is flat, so the hill that leads into the footer is the only one made up
x = np.linspace(0, 1, len(AZIMUTH))
ridges.insert(0, 0.2 + 0.075 * np.sin(2 * np.pi * (3.1 * x + 0.05)) + 0.035 * np.sin(2 * np.pi * (5.3 * x + 0.4)))
# Here the second ridge would only peek over the hill as a thin sliver
ridges[1][80:112] = np.minimum(ridges[1][80:112], ridges[0][80:112] - 0.015)

text_slope, text_light = slope[band(TEXT)], lit[band(TEXT)]
seen = np.maximum.accumulate(text_slope, 0)
shade = []
for row in range(ROWS):  # the first point along each line of sight that reaches the row
    reach = seen >= TOP * (1 - (row + 0.5) / ROWS)
    first = np.where(reach.any(0), reach.argmax(0), seen.argmax(0))  # above the peak: its light
    shade.append(text_light[first, np.arange(len(AZIMUTH))])
shade = np.array(shade)
low, high = np.percentile(shade, [3, 97])
digits = (((shade - low) / (high - low)).clip(0, 1) * 9).round().astype(int)

json.dump(
    {
        "ridges": [(r * 1000).round().astype(int).tolist() for r in ridges],
        "shade": ["".join(map(str, row)) for row in digits],
    },
    open(sys.argv[1], "w"),
    separators=(",", ":"),
)
