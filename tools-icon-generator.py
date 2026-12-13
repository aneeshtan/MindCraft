#!/usr/bin/env python3
"""Draw Wordcraft's iOS icon and launch image at native resolution.

The App Store icon is a 128×128 pixel grid scaled by an integer 8× to
1024×1024. It is not a resample of public/icons/icon-512.png, so the edges
stay crisp. Both files are 8-bit sRGB PNG with no alpha channel.

The artwork matches the shipped Wordcraft mark: a grass-topped dirt block,
a gold pixel W, and white sparkles on sky blue. The launch image uses the
same block on the game's #10131a background with the WORDCRAFT wordmark.
"""

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent

# --- palette (sampled from public/icons, not invented) ---
SKY = (0x4B, 0xC2, 0xFC)          # icon-512 corner
GRASS = (0x7C, 0xC4, 0x3A)
GRASS_HI = (0xA6, 0xDC, 0x58)
GRASS_LO = (0x5A, 0x9A, 0x2C)
LIP_L = (0x4E, 0x8C, 0x28)
LIP_R = (0x68, 0xAE, 0x36)
DIRT_L = (0x7A, 0x4E, 0x2C)
DIRT_L_DK = (0x54, 0x32, 0x18)
DIRT_R = (0xA6, 0x74, 0x42)
DIRT_R_HI = (0xC4, 0x90, 0x58)
DIRT_R_DK = (0x6E, 0x46, 0x28)
INK = (0x14, 0x0E, 0x08)
GOLD = (0xFF, 0xD8, 0x3D)
GOLD_SH = (0xE0, 0x96, 0x14)
WHITE = (0xFF, 0xFF, 0xFF)
LAUNCH_BG = (0x10, 0x13, 0x1A)    # body background in src/index.css
CREAM = (0xFF, 0xE9, 0xA8)
GOLD_EDGE = (0xC4, 0x8A, 0x12)

N = 128  # logical icon grid; scaled by 8 → 1024


def new_grid(n, fill):
    return [[fill for _ in range(n)] for _ in range(n)]


def put(grid, x, y, c):
    x, y = int(round(x)), int(round(y))
    if 0 <= x < len(grid[0]) and 0 <= y < len(grid):
        grid[y][x] = c


def fill_poly(grid, pts, c):
    ys = [p[1] for p in pts]
    y0, y1 = int(min(ys)), int(max(ys))
    for y in range(y0, y1 + 1):
        xs = []
        for i in range(len(pts)):
            x1, y1 = pts[i]
            x2, y2 = pts[(i + 1) % len(pts)]
            if (y1 <= y < y2) or (y2 <= y < y1):
                xs.append(x1 + (y - y1) * (x2 - x1) / (y2 - y1))
        xs.sort()
        for i in range(0, len(xs) - 1, 2):
            for x in range(int(round(xs[i])), int(round(xs[i + 1])) + 1):
                put(grid, x, y, c)


def line(grid, p1, p2, c, t=1):
    (x1, y1), (x2, y2) = p1, p2
    n = int(max(abs(x2 - x1), abs(y2 - y1)) * 4) + 1
    for i in range(n + 1):
        x = x1 + (x2 - x1) * i / n
        y = y1 + (y2 - y1) * i / n
        for dx in range(t):
            for dy in range(t):
                put(grid, x + dx, y + dy, c)


def plus(grid, x, y, r, c):
    for i in range(-r, r + 1):
        put(grid, x + i, y, c)
        put(grid, x, y + i, c)


def shade_face(grid, base, alt, dark, pred):
    """Recolor pixels that still equal `base` and pass pred(x, y)."""
    for y, row in enumerate(grid):
        for x, p in enumerate(row):
            if p != base:
                continue
            if (x * 3 + y * 5) % 11 == 0:
                row[x] = dark
            elif (x * 5 + y) % 7 == 0:
                row[x] = alt
            elif pred(x, y):
                row[x] = alt


def draw_w(grid, ox, oy, w, h, fill, outline, shadow, thick=3):
    """A block W: three peaks on top, two feet below. Drawn as four thick
    strokes so it cannot collapse into a trident or a crown."""
    peaks = [
        (0, 0),
        (0.27 * (w - 1), h - 1),
        (0.50 * (w - 1), 0),
        (0.73 * (w - 1), h - 1),
        ((w - 1), 0),
    ]

    def segment(a, b):
        n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1])) * 3) + 1
        for i in range(n + 1):
            t = i / n
            yield a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t

    filled = set()
    for i in range(len(peaks) - 1):
        for x, y in segment(peaks[i], peaks[i + 1]):
            for dy in range(-thick, thick + 1):
                for dx in range(-thick, thick + 1):
                    if max(abs(dx), abs(dy)) > thick:
                        continue
                    filled.add((int(round(ox + x + dx)), int(round(oy + y + dy))))
    ring = set()
    for x, y in filled:
        for dy in (-2, -1, 0, 1, 2):
            for dx in (-2, -1, 0, 1, 2):
                ring.add((x + dx, y + dy))
    for x, y in ring:
        put(grid, x, y, outline)
    for x, y in filled:
        put(grid, x + 2, y + 2, shadow)
    for x, y in filled:
        put(grid, x, y, fill)


def draw_mascot(n=N):
    """Grass block + W + sparkles. Sky pixels stay None so a launch screen
    can composite the mark onto #10131a without a blue box."""
    g = new_grid(n, None)
    cx, cy, hw, hh, depth, lip = 64, 66, 36, 17, 28, 7

    top = [(cx, cy - hh), (cx + hw, cy), (cx, cy + hh), (cx - hw, cy)]
    left_lip = [(cx - hw, cy), (cx, cy + hh), (cx, cy + hh + lip), (cx - hw, cy + lip)]
    left_dirt = [(cx - hw, cy + lip), (cx, cy + hh + lip), (cx, cy + hh + depth), (cx - hw, cy + depth)]
    right_lip = [(cx + hw, cy), (cx, cy + hh), (cx, cy + hh + lip), (cx + hw, cy + lip)]
    right_dirt = [(cx + hw, cy + lip), (cx, cy + hh + lip), (cx, cy + hh + depth), (cx + hw, cy + depth)]

    fill_poly(g, top, GRASS)
    fill_poly(g, left_lip, LIP_L)
    fill_poly(g, right_lip, LIP_R)
    fill_poly(g, left_dirt, DIRT_L)
    fill_poly(g, right_dirt, DIRT_R)

    shade_face(g, GRASS, GRASS_HI, GRASS_LO, lambda x, y: (x + y) % 4 == 0)
    shade_face(g, DIRT_L, DIRT_L, DIRT_L_DK, lambda x, y: False)
    shade_face(g, DIRT_R, DIRT_R_HI, DIRT_R_DK, lambda x, y: (x + y * 2) % 5 == 0)

    edges = [
        (top[0], top[1]), (top[1], top[2]), (top[2], top[3]), (top[3], top[0]),
        (left_dirt[0], left_dirt[1]), (left_dirt[1], left_dirt[2]),
        (left_dirt[2], left_dirt[3]), (left_dirt[3], left_dirt[0]),
        (right_dirt[1], right_dirt[2]), (right_dirt[2], right_dirt[3]),
        (right_dirt[3], right_dirt[0]),
        (left_lip[0], left_lip[3]), (right_lip[0], right_lip[3]),
        ((cx, cy + hh), (cx, cy + hh + depth)),
    ]
    for a, b in edges:
        line(g, a, b, INK, 1)

    # W sits on the grass. Wide enough that the three peaks read at 1024.
    ww, wh = 52, 30
    draw_w(g, cx - ww // 2, (cy - hh) - wh + 3, ww, wh, GOLD, INK, GOLD_SH, thick=2)

    for x, y, r in ((20, 24, 2), (108, 28, 2), (16, 52, 1), (112, 48, 1), (96, 16, 1), (34, 16, 1)):
        plus(g, x, y, r, WHITE)
    return g


def scale_grid(grid, factor, bg):
    n = len(grid)
    out_n = n * factor
    rows = []
    for y in range(n):
        row = bytearray()
        for x in range(n):
            c = grid[y][x] if grid[y][x] is not None else bg
            row += bytes(c) * factor
        for _ in range(factor):
            rows.append(bytes(row))
    return out_n, rows


def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path, rows):
    """8-bit RGB (color type 2), sRGB, no alpha, no interlacing."""
    h = len(rows)
    w = len(rows[0]) // 3
    raw = bytearray()
    for row in rows:
        raw.append(0)  # filter: none
        raw += row
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
    png += chunk(b"sRGB", b"\x00")  # perceptual
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    Path(path).write_bytes(png)
    return w, h


# 5×7 pixel font for the launch wordmark. Every glyph is 7 rows.
FONT = {
    "A": [" ### ", "#   #", "#   #", "#####", "#   #", "#   #", "#   #"],
    "B": ["#### ", "#   #", "#   #", "#### ", "#   #", "#   #", "#### "],
    "C": [" ### ", "#   #", "#    ", "#    ", "#    ", "#   #", " ### "],
    "D": ["#### ", "#   #", "#   #", "#   #", "#   #", "#   #", "#### "],
    "E": ["#####", "#    ", "#    ", "#### ", "#    ", "#    ", "#####"],
    "F": ["#####", "#    ", "#    ", "#### ", "#    ", "#    ", "#    "],
    "H": ["#   #", "#   #", "#   #", "#####", "#   #", "#   #", "#   #"],
    "I": ["#####", "  #  ", "  #  ", "  #  ", "  #  ", "  #  ", "#####"],
    "K": ["#   #", "#  # ", "# #  ", "##   ", "# #  ", "#  # ", "#   #"],
    "L": ["#    ", "#    ", "#    ", "#    ", "#    ", "#    ", "#####"],
    "N": ["#   #", "##  #", "# # #", "#  ##", "#   #", "#   #", "#   #"],
    "O": [" ### ", "#   #", "#   #", "#   #", "#   #", "#   #", " ### "],
    "P": ["#### ", "#   #", "#   #", "#### ", "#    ", "#    ", "#    "],
    "R": ["#### ", "#   #", "#   #", "#### ", "# #  ", "#  # ", "#   #"],
    "S": [" ####", "#    ", "#    ", " ### ", "    #", "    #", "#### "],
    "T": ["#####", "  #  ", "  #  ", "  #  ", "  #  ", "  #  ", "  #  "],
    "U": ["#   #", "#   #", "#   #", "#   #", "#   #", "#   #", " ### "],
    "W": ["#   #", "#   #", "#   #", "# # #", "# # #", "# # #", " # # "],
    "X": ["#   #", " # # ", "  #  ", "  #  ", "  #  ", " # # ", "#   #"],
    "·": ["     ", "     ", "     ", "  #  ", "     ", "     ", "     "],
    " ": ["   ", "   ", "   ", "   ", "   ", "   ", "   "],
}


def text_width(text, scale, gap):
    w = 0
    for i, ch in enumerate(text):
        w += len(FONT[ch][0]) * scale
        if i != len(text) - 1:
            w += gap
    return w


def draw_text(rows, text, x, y, scale, fill, edge, gap):
    """Nearest-neighbor pixel letters. `rows` is a list of bytearrays (RGB)."""
    w = len(rows[0]) // 3
    h = len(rows)

    def pix(px, py, col):
        if 0 <= px < w and 0 <= py < h:
            i = px * 3
            rows[py][i:i + 3] = bytes(col)

    cursor = x
    for i, ch in enumerate(text):
        glyph = FONT[ch]
        gw = len(glyph[0])
        # darker gold edge, one source pixel down-right, then the fill
        for pass_col, ox, oy in ((edge, 1, 1), (fill, 0, 0)):
            for gy, row in enumerate(glyph):
                for gx, bit in enumerate(row):
                    if bit != "#":
                        continue
                    for dy in range(scale):
                        for dx in range(scale):
                            pix(cursor + (gx + ox) * scale + dx, y + (gy + oy) * scale + dy, pass_col)
        cursor += gw * scale
        if i != len(text) - 1:
            cursor += gap


def solid(w, h, color):
    row = bytes(color) * w
    return [bytearray(row) for _ in range(h)]


def blit_scaled(dest_rows, grid, origin_x, origin_y, factor, bg_skip=True):
    """Paint `grid` (logical pixels, None = skip) onto dest at integer scale."""
    dw = len(dest_rows[0]) // 3
    dh = len(dest_rows)
    n = len(grid)
    for y in range(n):
        for x in range(n):
            c = grid[y][x]
            if c is None and bg_skip:
                continue
            if c is None:
                continue
            px0 = origin_x + x * factor
            py0 = origin_y + y * factor
            for dy in range(factor):
                py = py0 + dy
                if not (0 <= py < dh):
                    continue
                row = dest_rows[py]
                for dx in range(factor):
                    px = px0 + dx
                    if 0 <= px < dw:
                        i = px * 3
                        row[i:i + 3] = bytes(c)


def build_icon():
    grid = draw_mascot()
    # App icon needs an opaque sky. Fill None with SKY before scaling.
    for row in grid:
        for i, p in enumerate(row):
            if p is None:
                row[i] = SKY
    _, rows = scale_grid(grid, 8, SKY)
    icon = ROOT / "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"
    proposal = ROOT / "AppIcon-proposal.png"
    write_png(icon, rows)
    write_png(proposal, rows)
    return icon


def build_launch():
    size = 2732
    rows = solid(size, size, LAUNCH_BG)
    grid = draw_mascot()
    factor = 7  # 128×7 = 896 px mascot, integer scale, no blur
    mascot = N * factor
    # Stack: mascot, WORDCRAFT, tagline. Kept inside the center 70% so a
    # landscape or portrait aspect-fill crop cannot clip the wordmark.
    title = "WORDCRAFT"
    tag = "EXPLORE · BUILD · SPEAK · SHINE"
    title_scale, title_gap = 28, 18
    tag_scale, tag_gap = 9, 8
    title_w = text_width(title, title_scale, title_gap)
    tag_w = text_width(tag, tag_scale, tag_gap)
    title_h = 7 * title_scale
    tag_h = 7 * tag_scale
    gap1, gap2 = 36, 28
    block_h = mascot + gap1 + title_h + gap2 + tag_h
    top = (size - block_h) // 2
    blit_scaled(rows, grid, (size - mascot) // 2, top, factor)
    draw_text(rows, title, (size - title_w) // 2, top + mascot + gap1, title_scale, GOLD, GOLD_EDGE, title_gap)
    draw_text(rows, tag, (size - tag_w) // 2, top + mascot + gap1 + title_h + gap2, tag_scale, CREAM, (0x8A, 0x6A, 0x28), tag_gap)
    path = ROOT / "ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732.png"
    write_png(path, rows)
    # The old Capacitor set used three identical files. One image, referenced
    # at 1x/2x/3x, is the same asset without three copies.
    for extra in ("splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        p = path.with_name(extra)
        if p.exists():
            p.unlink()
    return path


def png_facts(path):
    data = Path(path).read_bytes()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", path
    pos = 8
    facts = {"srgb": False, "alpha": False, "trns": False}
    while pos < len(data):
        length = struct.unpack(">I", data[pos:pos + 4])[0]
        tag = data[pos + 4:pos + 8]
        chunk_data = data[pos + 8:pos + 8 + length]
        if tag == b"IHDR":
            w, h, bit, color, *_ = struct.unpack(">IIBBBBB", chunk_data)
            facts.update(w=w, h=h, bit=bit, color=color)
            facts["alpha"] = color in (4, 6)
        elif tag == b"sRGB":
            facts["srgb"] = True
        elif tag == b"tRNS":
            facts["trns"] = True
        pos += 12 + length
        if tag == b"IEND":
            break
    return facts


def main():
    icon = build_icon()
    launch = build_launch()
    for path, want in ((icon, (1024, 1024)), (ROOT / "AppIcon-proposal.png", (1024, 1024)), (launch, (2732, 2732))):
        facts = png_facts(path)
        ok = (
            facts["w"] == want[0] and facts["h"] == want[1]
            and facts["bit"] == 8 and facts["color"] == 2
            and facts["srgb"] and not facts["alpha"] and not facts["trns"]
        )
        print(f"{'ok' if ok else 'BAD'} {path.name}: {facts}")
        if not ok:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
