#!/usr/bin/env python3
"""Draw a small cinnabar table-mark icon at several sizes."""
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "icons"


def chunk(tag, data):
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)


def write_png(path, size, pixels):
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        raw.extend(pixels[y])
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    path.write_bytes(png)


def draw(size):
    scale = 8
    s = size * scale
    buf = [[(0, 0, 0, 0) for _ in range(s)] for _ in range(s)]

    def put(x, y, color):
        if 0 <= x < s and 0 <= y < s:
            buf[y][x] = color

    def fill_round_rect(x0, y0, x1, y1, radius, color):
        r = radius
        for y in range(y0, y1):
            for x in range(x0, x1):
                dx = dy = 0
                if x < x0 + r and y < y0 + r:
                    dx, dy = (x0 + r - 1) - x, (y0 + r - 1) - y
                elif x > x1 - 1 - r and y < y0 + r:
                    dx, dy = x - (x1 - r), (y0 + r - 1) - y
                elif x < x0 + r and y > y1 - 1 - r:
                    dx, dy = (x0 + r - 1) - x, y - (y1 - r)
                elif x > x1 - 1 - r and y > y1 - 1 - r:
                    dx, dy = x - (x1 - r), y - (y1 - r)
                if dx * dx + dy * dy <= r * r:
                    put(x, y, color)

    margin = int(s * 0.08)
    bg = (180, 56, 26, 255)
    paper = (255, 250, 245, 255)
    line = (232, 214, 204, 255)
    fill_round_rect(margin, margin, s - margin, s - margin, int(s * 0.22), bg)

    left, top = int(s * 0.26), int(s * 0.28)
    right, bottom = int(s * 0.74), int(s * 0.74)
    fill_round_rect(left, top, right, bottom, int(s * 0.06), paper)
    header_bottom = top + int((bottom - top) * 0.26)
    for y in range(top, header_bottom):
        for x in range(left, right):
            if buf[y][x][0] > 240:
                put(x, y, bg)

    body_top = header_bottom
    cols, rows = 3, 2
    for i in range(1, cols):
        x = left + (right - left) * i // cols
        for y in range(body_top, bottom):
            if buf[y][x][0] > 230:
                put(x, y, line)
    for i in range(1, rows):
        y = body_top + (bottom - body_top) * i // rows
        for x in range(left, right):
            if buf[y][x][0] > 230:
                put(x, y, line)

    pixels = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            r = g = b = a = 0
            n = scale * scale
            for dy in range(scale):
                for dx in range(scale):
                    pr, pg, pb, pa = buf[y * scale + dy][x * scale + dx]
                    r += pr
                    g += pg
                    b += pb
                    a += pa
            row.extend((r // n, g // n, b // n, a // n))
        pixels.append(row)
    return pixels


def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    for size in (16, 32, 48, 128):
        write_png(ROOT / f"icon{size}.png", size, draw(size))
        print(ROOT / f"icon{size}.png")


if __name__ == "__main__":
    main()
