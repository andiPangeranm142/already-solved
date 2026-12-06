#!/usr/bin/env python3
"""Compose the five Slide 4 figures from the raw live-demo screenshots.

Sources (all real captures of https://already-solved.netlify.app, 6 Dec 2026):
  vp-queue.png / vp-trace.png / vp-dashboard.png  - full viewports, 1280x800 CSS at DSF 2
  match-crossagent.png / conflict-panel.png       - clean element shots (DSF 2)
Crops are given in CSS px and scaled x2 for the DSF-2 viewports. Figures are
resized to 1100 px wide, saved as optimized PNG in docs/screenshots/.
No figure is ever upscaled, and no crop cuts through a button or a line of
text: crop edges were picked from the measured element boxes (boxes.json)
and checked visually after composing.
"""
import json
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent.parent / "docs" / "screenshots"
RAW = HERE / "raw"
PAPER = (251, 247, 239)  # #FBF7EF, the deck paper

boxes = json.loads((HERE / "boxes.json").read_text())
print("boxes:", boxes)

# Queue figure: rail + open ticket down to just below the first match card,
# so the card is whole and nothing is cut mid-way. (The card box is
# viewport-relative at scroll top, matching vp-queue.png.) The crop runs to
# the ticket panel's right edge (trace box right edge, +12 px margin) so no
# description or card line is cut mid-word on the right. The second rail
# row is cut below its title/meta (list-continues convention); its customer
# is a leftover test ticket ("Live Conflict Test") from conflict staging.
_qb = boxes["matchCard"]
_tb = boxes["trace"]
_q_bottom = _qb["y"] + _qb["height"] + 8
_q_right = _tb["x"] + _tb["width"] + 12
_queue_crop = (48, 145, _q_right - 48, _q_bottom - 145)
print("queue crop (CSS):", _queue_crop)

# (source file, crop in CSS px (x, y, w, h) or None for whole image, out name)
# vp-* are DSF-2 viewports, so CSS crops are doubled before cropping.
# Crops carry a 12 CSS px safety margin on the left where the measured box
# meets text: viewport captures have twice rendered content ~10 px left of
# its measured box (scrollbar/layout shift, 6 Dec 2026).
FIGURES = [
    ("vp-queue.png", _queue_crop, "fig-queue.png"),
    ("conflict-panel.png", None, "fig-conflict.png"),
    ("match-crossagent.png", None, "fig-ticket.png"),
    ("vp-dashboard.png", (54, 150, 800, 340), "fig-dashboard.png"),
    ("vp-trace.png", (443, 437, 758, 298), "fig-trace.png"),
]

# The dashboard figure is composed only when DASHBOARD_OK=1: the raw
# dashboard viewport is re-shot until a clean 100% run lands, and an
# intermediate polluted viewport must not overwrite the good figure.
import os
if os.environ.get("DASHBOARD_OK") != "1":
    FIGURES = [f for f in FIGURES if f[2] != "fig-dashboard.png"]
    print("dashboard skipped (set DASHBOARD_OK=1 to compose it)")

for src, crop, out in FIGURES:
    im = Image.open(RAW / src).convert("RGB")
    if crop is not None:
        x, y, w, h = (v * 2 for v in crop)  # DSF 2
        im = im.crop((x, y, x + w, y + h))
    w, h = im.size
    nw = 1100
    nh = round(h * nw / w)
    im = im.resize((nw, nh), Image.LANCZOS)
    if out == "fig-conflict.png":
        # Auto-trim the trailing paper below the "Not a conflict" button:
        # scan from the bottom for the last row that is not paper, keep
        # 10 px of margin. (The element shot carries ~50 device px of
        # empty paper under the button row.)
        px = im.load()
        last = 0
        for yy in range(nh - 1, -1, -1):
            row_diff = False
            for xx in range(0, nw, 4):
                r, g, b = px[xx, yy]
                if abs(r - PAPER[0]) > 10 or abs(g - PAPER[1]) > 10 or abs(b - PAPER[2]) > 10:
                    row_diff = True
                    break
            if row_diff:
                last = yy
                break
        nh2 = min(nh, last + 11)
        if nh2 < nh:
            print(f"fig-conflict: trimmed bottom paper {nh} -> {nh2}")
            im = im.crop((0, 0, nw, nh2))
            nh = nh2
    im.save(HERE / out, optimize=True)
    print(f"{out}: {nw}x{nh} from {src} ({(HERE / out).stat().st_size // 1024} KB)")
