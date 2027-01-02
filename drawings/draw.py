"""Makes the drawings and the flags on the site, and saves them in public/.

    python3 drawings/draw.py              all of them
    python3 drawings/draw.py talk sit     only these

Needs nothing but Python 3.10 or later.
"""

import sys
from pathlib import Path

from badges import box, lock, mail, shield, worker
from crayon import PAPER, Drawing
from flag import american, swedish
from hero import drop, hero, stamp
from line import first, second
from scenes import missing, report, scan, sit, talk, team
from widget import (
    done,
    phone,
    progress,
    spinner,
    sticker,
)

PUBLIC = Path(__file__).resolve().parent.parent / "public"

# file: (function, settings for Drawing, visible box, size in pixels or None to use the box)
# The seed decides exactly how the lines wobble. The box is cropped tight around the drawing:
# change it if you draw outside it.
PICTURES = {
    "hero": (hero, {"seed": 11, "width": 6.6}, (27.8, 22.3, 876.8, 350.4), (1200, 480)),
    "drop": (drop, {"seed": 11}, (27.8, 22.3, 876.8, 350.4), (1200, 480)),  # the same box as the hero
    "stamp": (stamp, {"seed": 29, "width": 3.3}, (0, 0, 120, 120), None),
    "mail": (mail, {"seed": 31}, (0, 0, 120, 120), None),
    "flag-se": (swedish, {"seed": 5}, (4, 4, 112, 112), (120, 120)),
    "flag-us": (american, {"seed": 10}, (4, 4, 112, 112), (120, 120)),
    "line-1": (first, {"seed": 8, "stretch": True}, (5.6, 1.0, 485.1, 30.4), None),
    "line-2": (second, {"seed": 9, "stretch": True}, (4.5, 1.2, 486.0, 31.2), None),
    "badges/worker": (worker, {"seed": 24}, (0, 0, 120, 120), None),
    "badges/lock": (lock, {"seed": 23}, (0, 0, 120, 120), None),
    "badges/box": (box, {"seed": 22}, (0, 0, 120, 120), None),
    "badges/shield": (shield, {"seed": 21}, (0, 0, 120, 120), None),
    "widget/sticker": (sticker, {"seed": 44, "width": 6.6}, (4, 2, 174, 176), None),
    "widget/phone": (phone, {"seed": 41, "width": 8}, (0, 4, 112, 116), None),
    "widget/spinner": (spinner, {"seed": 37}, (0, 0, 120, 120), None),
    "widget/done": (done, {"seed": 38}, (0, 0, 120, 120), None),
    "widget/progress": (progress, {"seed": 39, "stretch": True}, (0, 0, 500, 20), None),
    "art/report": (report, {"seed": 2}, (39.8, 23.8, 350.3, 347.3), None),
    "art/talk": (talk, {"seed": 3}, (15.8, 35.8, 420.8, 336), None),
    "art/team": (team, {"seed": 4}, (0, 34.8, 456, 335.8), None),
    "art/scan": (scan, {"seed": 6, "ink": PAPER}, (19.5, 24.3, 500.8, 346.5), None),
    "art/missing": (missing, {"seed": 12}, (18, 22, 476, 350), None),
    "art/sit": (sit, {"seed": 7}, (39.8, 21.8, 360.8, 349), None),
}


def main(wanted: list[str]) -> None:
    """Draw the wanted pictures, or all of them."""
    names = {file.split("/")[-1]: file for file in PICTURES}
    if unknown := set(wanted) - set(names):
        sys.exit(f"Unknown drawing: {', '.join(sorted(unknown))}. Choose from: {', '.join(names)}")
    for name in wanted or names:
        function, settings, box, size = PICTURES[names[name]]
        drawing = Drawing(**settings)
        function(drawing)
        target = PUBLIC / f"{names[name]}.svg"
        target.write_text(drawing.svg(box, size), encoding="utf-8")
        print(f"Saved public/{names[name]}.svg")


if __name__ == "__main__":
    main(sys.argv[1:])
