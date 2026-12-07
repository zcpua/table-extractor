#!/usr/bin/env python3
"""Black-and-white line-art table icon."""
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "icons"
INK = (17, 17, 17, 255)
PAPER = (255, 255, 255, 255)


def chunk(tag, data):
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)


def write_png(path, size, pixels):
    raw = bytearray()
    for row in pixels:
        raw.append(0)
        raw.extend(row)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    path.write_bytes(png)


def draw(size):
    scale = 8
    span = size * scale
    buf = [[(0, 0, 0, 0) for _ in range(span)] for _ in range(span)]
    stroke = max(scale, int(round(1.5 * scale)))

    def put(x, y, color):
        if 0 <= x < span and 0 <= y < span:
            buf[y][x] = color

    def fill_round(x0, y0, x1, y1, radius, color):
        radius = max(0, radius)
        for y in range(y0, y1):
            for x in range(x0, x1):
                dx = dy = 0
                if x < x0 + radius and y < y0 + radius:
                    dx, dy = (x0 + radius - 1) - x, (y0 + radius - 1) - y
                elif x > x1 - 1 - radius and y < y0 + radius:
                    dx, dy = x - (x1 - radius), (y0 + radius - 1) - y
                elif x < x0 + radius and y > y1 - 1 - radius:
                    dx, dy = (x0 + radius - 1) - x, y - (y1 - radius)
                elif x > x1 - 1 - radius and y > y1 - 1 - radius:
                    dx, dy = x - (x1 - radius), y - (y1 - radius)
                if dx * dx + dy * dy <= radius * radius:
                    put(x, y, color)

    margin = int(span * 0.06)
    radius = int(span * 0.18)
    fill_round(margin, margin, span - margin, span - margin, radius, INK)
    fill_round(margin + stroke, margin + stroke, span - margin - stroke, span - margin - stroke, max(0, radius - stroke), PAPER)

    left, top = int(span * 0.26), int(span * 0.28)
    right, bottom = int(span * 0.74), int(span * 0.74)
    inner = max(1, int(span * 0.035))
    fill_round(left, top, right, bottom, inner, INK)
    fill_round(left + stroke, top + stroke, right - stroke, bottom - stroke, max(0, inner - stroke // 2), PAPER)

    header = top + int((bottom - top) * 0.34)
    for y in range(header, header + stroke):
        for x in range(left + stroke, right - stroke):
            put(x, y, INK)
    body_top = header + stroke
    for frac in (1 / 3, 2 / 3):
        vx = left + int((right - left) * frac)
        for x in range(vx, min(right - stroke, vx + stroke)):
            for y in range(body_top, bottom - stroke):
                put(x, y, INK)
    mid = body_top + (bottom - stroke - body_top) // 2
    for y in range(mid, mid + max(1, stroke - scale // 2)):
        for x in range(left + stroke, right - stroke):
            put(x, y, INK)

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
        path = ROOT / f"icon{size}.png"
        write_png(path, size, draw(size))
        print(path)


if __name__ == "__main__":
    main()
