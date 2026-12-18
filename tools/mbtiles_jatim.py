# Membuat peta batimetri offline (MBTiles, ubin JPEG) dari grid ETOPO Jawa Timur.
# Pakai: python3 tools/mbtiles_jatim.py data/batimetri-jatim.bin keluaran.mbtiles [zoom_min] [zoom_max] [pita|relief]
# Isi ubin: warna kedalaman + bayangan relief + garis kontur + angka kedalaman. Untuk Locus Map dan aplikasi lain yang membaca MBTiles.
import sys, gzip, json, struct, math, sqlite3, io
import numpy as np, cairocffi as cairo
from skimage.measure import find_contours
from scipy.ndimage import gaussian_filter, binary_erosion
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
ZMIN = int(sys.argv[3]) if len(sys.argv) > 3 else 6
ZMAX = int(sys.argv[4]) if len(sys.argv) > 4 else 11
STYLE = sys.argv[5] if len(sys.argv) > 5 else 'pita'

raw = gzip.decompress(open(src, 'rb').read())
hl = struct.unpack('<I', raw[:4])[0]; H = json.loads(raw[4:4 + hl])
Z = np.frombuffer(raw[4 + hl:], dtype='<i2').reshape(H['ny'], H['nx']).astype(np.int32)
if H['v'] == 2: Z = np.cumsum(Z, axis=1)
Z = Z.astype(np.float32)
LAT0, LON0, ST, NY, NX = H['lat0'], H['lon0'], H['step'], H['ny'], H['nx']
LAT1, LON1 = LAT0 + (NY - 1) * ST, LON0 + (NX - 1) * ST

SEA = [(0, (214, 238, 236)), (10, (188, 226, 226)), (30, (160, 210, 216)), (100, (126, 186, 206)), (200, (100, 160, 196)),
       (500, (78, 132, 182)), (1000, (62, 108, 164)), (2000, (50, 86, 142)), (4000, (40, 66, 118)), (7000, (30, 48, 92))]
SD = np.array([s[0] for s in SEA], float); SC = np.array([s[1] for s in SEA], float)
W = (255, 255, 255)
BANDS = [(0, 5, (24, 150, 235), (178, 224, 252)), (5, 10, (96, 190, 245), (214, 238, 253)), (10, 20, (245, 140, 30), (255, 222, 178)), (20, 30, W, W),
         (30, 50, (52, 200, 170), (206, 244, 234)), (50, 75, W, W), (75, 100, (90, 88, 214), (206, 205, 245)), (100, 150, W, W), (150, 200, (176, 58, 236), (240, 214, 252)),
         (200, 300, W, W), (300, 500, (24, 150, 235), (200, 232, 252)), (500, 750, (245, 140, 30), (255, 226, 186)), (750, 1000, (52, 200, 170), (210, 244, 236)),
         (1000, 1500, (90, 88, 214), (210, 209, 246)), (1500, 2000, (176, 58, 236), (242, 220, 252)), (2000, 3000, W, W), (3000, 8000, (120, 128, 206), (224, 227, 246))]
EDGES = {b[0] for b in BANDS if b[0]}
def band_rgb(d):
    out = np.zeros(d.shape + (3,))
    for a, b, c0, c1 in BANDS:
        m = (d >= a) & (d < b) if b < 8000 else (d >= a)
        t = np.clip((d[m] - a) / (b - a), 0, 1)[:, None]
        out[m] = np.array(c0) + (np.array(c1) - np.array(c0)) * t
    return out
DENSE = list(range(2, 51, 2)) + list(range(60, 201, 10)) + list(range(250, 1001, 50)) + list(range(1250, 8001, 250))
LEVELS = [5, 10, 20, 30, 50, 75, 100, 150, 200, 300, 400, 500, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000]
MAJOR = {10, 20, 50, 100, 200, 500, 1000, 1500, 2000, 3000, 4000}
def lcol(d): return (0.055, 0.42, 0.42) if d <= 30 else (0.114, 0.353, 0.541) if d <= 200 else (0.133, 0.251, 0.478) if d <= 1000 else (0.102, 0.169, 0.361)

def tile_ll(z, x, y, px, py):
    n = 2 ** z
    lon = (x + px / 256) / n * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (y + py / 256) / n))))
    return lat, lon

def sample(lat, lon):
    fi = (lat - LAT0) / ST; fj = (lon - LON0) / ST
    ok = (fi >= 0) & (fi <= NY - 1) & (fj >= 0) & (fj <= NX - 1)
    fi = np.clip(fi, 0, NY - 1); fj = np.clip(fj, 0, NX - 1)   # di luar cakupan: nilai tepi (lalu disamarkan)
    i = np.clip(np.floor(fi).astype(int), 0, NY - 2); j = np.clip(np.floor(fj).astype(int), 0, NX - 2)
    a = np.clip(fi - i, 0, 1); b = np.clip(fj - j, 0, 1)
    v = Z[i, j] * (1 - a) * (1 - b) + Z[i, j + 1] * (1 - a) * b + Z[i + 1, j] * a * (1 - b) + Z[i + 1, j + 1] * a * b
    return v, ok

def render(z, x, y):
    P = 3  # tepi tambahan agar kontur dan relief menyambung antar ubin
    g = np.arange(-P, 256 + P) + 0.5
    lat, lon = tile_ll(z, x, y, g[None, :], g[:, None])
    v, ok = sample(lat, lon)
    if not ok.any(): return None
    res = 156543.03 * math.cos(math.radians(float(lat.mean()))) / 2 ** z  # meter per piksel
    ex = np.where(v < 0, 3.0, 1.5)
    cellpx = ST * 111320 / res                      # ukuran satu sel grid dalam piksel
    vs = gaussian_filter(v, sigma=max(0.6, 0.35 * cellpx)) if cellpx > 1.5 else v   # haluskan relief agar tidak berundak
    gy, gx = np.gradient(vs, res)          # gy: ke bawah (selatan), gx: ke timur
    dzdx, dzdn = gx * ex, -gy * ex
    az, alt = math.radians(315), math.radians(45)
    Lx, Ly, Lz = math.sin(az) * math.cos(alt), math.cos(az) * math.cos(alt), math.sin(alt)
    sh = np.clip((-dzdx * Lx - dzdn * Ly + Lz) / np.sqrt(dzdx ** 2 + dzdn ** 2 + 1) / Lz, 0, 1)
    d = np.clip(-v, 0, 7000)
    if STYLE == 'pita':
        sea = band_rgb(d); land = np.array([247, 236, 160], float)
        col = np.where((v < 0)[..., None], sea * (0.9 + 0.12 * sh)[..., None], land * (0.8 + 0.25 * sh)[..., None])
    else:
        sea = np.stack([np.interp(d, SD, SC[:, k]) for k in range(3)], -1)
        land = np.array([237, 226, 200], float)
        col = np.where((v < 0)[..., None], sea * (0.5 + 0.62 * sh)[..., None], land * (0.62 + 0.45 * sh)[..., None])
    col = np.where(ok[..., None], col, np.array([228, 222, 208], float))
    col = np.clip(col, 0, 255).astype(np.uint8)[P:-P, P:-P]
    # gambar ke kanvas cairo (BGRA)
    surf = cairo.ImageSurface(cairo.FORMAT_RGB24, 256, 256)
    buf = np.ndarray((256, 256, 4), np.uint8, surf.get_data()); buf[..., 0] = col[..., 2]; buf[..., 1] = col[..., 1]; buf[..., 2] = col[..., 0]; buf[..., 3] = 255
    surf.mark_dirty()
    c = cairo.Context(surf); c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_cap(cairo.LINE_CAP_ROUND)
    okc = ok[P:-P, P:-P]; rows = np.where(okc.any(1))[0]; cols = np.where(okc.any(0))[0]
    okl = binary_erosion(okc, iterations=10) if not okc.all() else okc   # angka tidak menempel di tepi cakupan
    c.rectangle(cols[0], rows[0], cols[-1] - cols[0] + 1, rows[-1] - rows[0] + 1); c.clip()   # garis hanya di dalam cakupan
    vv = v
    maxd = float(np.max(-v[ok]))
    if STYLE == 'pita':
        lv = [L for L in DENSE if L < maxd and (z >= 11 or (z >= 9 and (L % 10 == 0 or L in EDGES) and (L <= 200 or L % 100 == 0 or L in EDGES)) or L in MAJOR)]
    else:
        lv = [L for L in LEVELS if L < maxd and (z >= 9 or L in MAJOR) and (z >= 8 or L >= 50 or L in (20,))]
    labels, placed = [], []
    wscale = 1.0 if z >= 10 else 0.8
    for L in [0] + lv:
        segs = find_contours(vv, -L)
        for s in segs:
            pts = s[:, ::-1] - P + 0.0  # (x, y)
            if len(pts) < 3: continue
            c.move_to(*pts[0])
            for p in pts[1:]: c.line_to(*p)
            if STYLE == 'pita':
                c.set_source_rgba(0.118, 0.165, 0.2, 1 if L == 0 else 0.85 if L in MAJOR else 0.6 if L in EDGES else 0.35)
                c.set_line_width((1.4 if L == 0 else 1.3 if L in MAJOR else 0.9 if L in EDGES else 0.55) * wscale)
            elif L == 0: c.set_source_rgb(0.094, 0.255, 0.176); c.set_line_width(1.8 * wscale)
            else: c.set_source_rgba(*lcol(L), 0.95 if L in MAJOR else 0.7); c.set_line_width((1.5 if L in MAJOR else 0.8) * wscale)
            c.stroke()
            if L and (L in MAJOR or (z >= 10 and STYLE != 'pita')) and z >= 8:
                seg = np.hypot(*np.diff(pts, axis=0).T); cum = np.concatenate([[0], np.cumsum(seg)])
                if cum[-1] < 110: continue
                k = int(np.searchsorted(cum, cum[-1] / 2)); k = min(max(k, 2), len(pts) - 3)
                labels.append((L, pts[k], pts[k + 2] - pts[k - 2]))
    c.select_font_face('DejaVu Sans', cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD); c.set_font_size(10 if z >= 10 else 9)
    for L, p, dv in labels:
        if not (20 < p[0] < 236 and 14 < p[1] < 242): continue
        if not okl[int(p[1]), int(p[0])]: continue
        if any(math.hypot(p[0] - q[0], p[1] - q[1]) < 70 for q in placed): continue
        placed.append(p)
        ang = math.atan2(dv[1], dv[0])
        if ang > math.pi / 2: ang -= math.pi
        if ang < -math.pi / 2: ang += math.pi
        t = f'{L:,}'.replace(',', '.'); xb, yb, tw, th = c.text_extents(t)[:4]
        c.save(); c.translate(*p); c.rotate(ang); c.move_to(-tw / 2 - xb, th / 2)
        c.text_path(t); c.set_source_rgba(0.97, 0.945, 0.886, 0.95); c.set_line_width(3); c.stroke_preserve()
        c.set_source_rgb(0.08, 0.19, 0.31); c.fill(); c.restore()
    surf.flush()
    a = np.ndarray((256, 256, 4), np.uint8, surf.get_data())
    im = Image.fromarray(a[..., [2, 1, 0]].copy())
    b = io.BytesIO(); im.save(b, 'JPEG', quality=84, optimize=False); return b.getvalue()

def tx(lon, z): return int((lon + 180) / 360 * 2 ** z)
def ty(lat, z): r = math.radians(lat); return int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2 ** z)

db = sqlite3.connect(out); cur = db.cursor()
cur.executescript('DROP TABLE IF EXISTS metadata; DROP TABLE IF EXISTS tiles; CREATE TABLE metadata (name text, value text); '
                  'CREATE TABLE tiles (zoom_level integer, tile_column integer, tile_row integer, tile_data blob); '
                  'CREATE UNIQUE INDEX tile_index on tiles (zoom_level, tile_column, tile_row);')
meta = {'name': 'Batimetri Jawa Timur (Samudra)' + (' - pita warna' if STYLE == 'pita' else ''), 'type': 'baselayer', 'version': '1', 'format': 'jpg',
        'description': 'Kedalaman laut, relief dasar laut, dan kontur. Sumber: ' + H.get('src', 'ETOPO 2022') + '. Bukan untuk navigasi.',
        'attribution': 'BATNAS (BIG); ETOPO 2022 (NOAA NCEI)' if 'BATNAS' in H.get('src', '') else 'NOAA NCEI ETOPO 2022', 'bounds': f'{LON0:.4f},{LAT0:.4f},{LON1:.4f},{LAT1:.4f}',
        'center': '112.68,-8.43,10', 'minzoom': str(ZMIN), 'maxzoom': str(ZMAX)}
cur.executemany('INSERT INTO metadata VALUES (?,?)', meta.items())
total = 0
for z in range(ZMIN, ZMAX + 1):
    n = 0
    for x in range(tx(LON0, z), tx(LON1, z) + 1):
        for y in range(ty(LAT1, z), ty(LAT0, z) + 1):
            t = render(z, x, y)
            if t is None: continue
            cur.execute('INSERT INTO tiles VALUES (?,?,?,?)', (z, x, 2 ** z - 1 - y, t)); n += 1
    db.commit(); total += n; print('zoom', z, 'ubin', n, flush=True)
db.execute('VACUUM'); db.close(); print('total ubin', total)
