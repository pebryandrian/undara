#!/usr/bin/env python3
"""Hitung rasio kontras WCAG: kontras.py "#teks" "#latar" """
import re, sys

def lum(h):
    h = h.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if not re.fullmatch(r"[0-9a-fA-F]{6}", h):
        sys.exit(f"Warna tidak valid: {h}")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    r, g, b = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * r + 0.7152 * g + 0.0722 * b

if len(sys.argv) != 3:
    sys.exit(__doc__)
a, b = sorted((lum(sys.argv[1]), lum(sys.argv[2])), reverse=True)
ratio = (a + 0.05) / (b + 0.05)
print(f"{ratio:.2f}:1", "LULUS" if ratio >= 4.5 else "GAGAL", "(AA teks normal)")
sys.exit(0 if ratio >= 4.5 else 1)
