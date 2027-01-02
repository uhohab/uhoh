"""The small scenes in public/art, one function per drawing. The ground is at y = 352."""

import re

from crayon import INK, PAPER, Drawing, arc, points
from parts import FINE, bib, boot, both_sides, ground, head


def report(d: Drawing) -> None:
    """A worker ticking off a checklist."""
    head(d, 176, 88, "shut")
    d.pen("139,118 130,134 104,152 82,192 76,244 74,288 60,328")
    # Shoulder, arm, cuff and hand
    d.pen("190,148 204,162 224,170 238,184")
    d.pen("116,196 128,232 166,246 236,238")
    d.pen("98,218 110,262 160,280 238,264")
    d.pen("236,238 248,229 263,228 270,234 265,241 252,242", FINE)
    d.pen("265,241 274,247 269,255 255,256", FINE)
    d.pen("269,255 273,263 265,270 251,272 238,264", FINE)
    # Checklist
    d.patch("238,152 334,140 350,256 334,264 280,268 272,226 246,226")
    d.pen("248,162 346,148")
    d.pen("346,148 352,200 362,264")
    d.pen("362,264 320,269 276,274")
    d.pen("248,162 252,194 256,224")
    # Clip, ticks and lines
    d.pen("280,156 284,144 308,141 312,152")
    d.pen("272,190 279,198 292,180")
    d.pen("304,188 332,184")
    d.pen("286,222 292,229 304,212")
    d.pen("316,218 338,215")
    # Legs, boots and overalls
    d.pen("184,284 206,304 212,328")
    d.pen("112,328 126,304 140,294 152,306 158,328")
    boot(d, 60, 0.62)
    boot(d, 158, 0.7)
    d.pen("134,142 134,206")
    d.pen("188,160 192,212")
    d.pen("124,206 160,212 202,212")
    d.pen("218,238 222,266")
    ground(d, 40, 390, 170, 330)


def talk(d: Drawing) -> None:
    """Two workers talking; the answer is yes."""
    for side, x, facing, mood in zip(both_sides(226), (111, 341), (1, -1), ("talk", "shut"), strict=True):
        head(d, x, 262, mood, facing)
        # Shoulders and straps
        d.pen(side("74,292 68,308 38,324 22,350"))
        d.pen(side("122,322 138,334 158,340 168,350"))
        d.pen(side("70,316 68,348"))
        d.pen(side("126,334 127,349"))
    # Left bubble with three dots
    d.pen("112,146 56,142 34,112 40,66 84,42 150,42 196,58 206,98 186,134 146,146")
    d.pen("112,146 116,164 110,182")
    d.pen("110,182 132,168 146,146")
    for x in (84, 120, 156):
        d.solid([(x - 6, 94), (x, 87), (x + 7, 93), (x + 1, 101)])
    # Right bubble with a tick
    d.patch("256,70 300,52 372,54 410,78 414,124 384,150 300,152 250,134 244,98")
    d.pen("338,158 392,154 420,126 416,82 378,58 306,58 262,76 252,112 268,146 304,158")
    d.pen("338,158 334,176 344,192")
    d.pen("344,192 320,180 304,158")
    d.pen("308,108 326,128 364,88", 9)
    ground(d, 16, 436, 150, 310)


def team(d: Drawing) -> None:
    """Three colleagues, the middle one with an arm around each of the others."""
    head(d, 82, 132, "shut")
    d.patch("176,98 180,60 206,38 238,38 258,56 264,88 290,96 230,96")
    head(d, 226, 102, "talk")
    head(d, 370, 132, "smile", facing=-1)
    # Arms of the middle one. They go on behind the other two, and the hands come out on the far shoulders.
    d.pen("189,132 182,150 162,172 134,196")
    d.pen("242,160 264,166 290,178 318,196")
    # Middle body and overalls
    d.pen("148,238 164,236 174,252 171,290 172,350")
    d.pen("304,238 288,236 278,252 281,290 280,350")
    bib(d, 188, 232, 74)
    # The two at the sides
    for side in both_sides(226):
        # Far shoulder, with the fingers of the middle one on it
        d.pen(side("45,162 43,172 32,181 16,190"))
        d.pen(side("49,178 53,196 47,205 39,202 36,188"))
        d.pen(side("39,202 37,212 29,215 23,209 21,194"))
        d.pen(side("23,209 20,218 12,219 8,211 9,197 16,190"))
        # Sides, arm and overalls
        d.pen(side("7,216 3,246 4,350"))
        d.pen(side("98,192 120,202 138,224 144,270 144,350"))
        d.pen(side("34,350 38,300 37,256"))
        d.pen(side("66,204 64,268"))
        d.pen(side("54,268 90,273 130,270"))
        d.pen(side("54,268 52,296 42,306"))
        d.pen(side("116,212 118,270"))
    ground(d, 4, 448, 110, 330)


# Only looks like a code: it leads nowhere.
CODE = [
    "#####.#.#.#####",
    "#...#..##.#...#",
    "#.#.#.#...#.#.#",
    "#...#.##..#...#",
    "#####.#.#.#####",
    "......##.......",
    "#.##.#..##.#.##",
    ".#..##.#..##..#",
    "##.#..###.#.##.",
    "......#..#..#.#",
    "#####..#.##.#..",
    "#...#.##..#..##",
    "#.#.#..#.##.#..",
    "#...#.#.#..##.#",
    "#####.##..#.#.#",
]


def block(d: Drawing, x: float, y: float, width: float, height: float) -> None:
    """A dark block on the poster."""
    across, down = x + width / 2, y + height / 2
    right, bottom = x + width, y + height
    corners = (
        (x, y),
        (across, y),
        (right, y),
        (right, down),
        (right, bottom),
        (across, bottom),
        (x, bottom),
        (x, down),
    )
    d.patch(corners, INK)


def scan(d: Drawing) -> None:
    """A worker scans the QR code on a poster on the wall. Made for a dark background."""
    head(d, 150, 88, "smile")
    d.pen("113,118 104,134 78,152 58,196 54,248 52,290 38,328")
    # Phone, with its two cameras. The hand covers a part of its edge.
    d.pen("282,130 288,88 291,80 299,77 334,82 341,86 343,94 329,193 326,201 318,203 284,198")
    d.solid(arc(328, 97, 5, 0, 320, 8))
    d.solid(arc(326, 113, 5, 0, 320, 8))
    # Arm, hand and cuff. The arm goes on into the first and the last finger, so no line breaks at the wrist.
    d.pen("166,150 182,170 206,180 232,175 254,163 266,150 279,142 303,141 311,147 306,154 289,155")
    d.pen("306,154 315,161 310,169 288,169")
    d.pen("310,169 314,176 306,183 288,186 266,197 236,211 198,213 170,192")
    d.pen("250,166 259,200")
    # Front, legs and boots
    d.pen("178,204 184,244 186,280 192,328")
    d.pen("90,328 104,302 118,292 130,304 138,328")
    boot(d, 38, 0.62)
    boot(d, 138, 0.7)
    # Overalls
    d.pen("108,142 106,196")
    d.pen("156,154 158,196")
    d.pen("92,196 128,200 168,196")
    # The poster, with an exclamation mark, the QR code and two lines of text
    d.patch(
        "376,44 380,43 438,42 496,44 500,45 501,49 500,154 499,258 "
        "498,262 494,263 438,262 380,263 376,262 375,258 376,154 375,48"
    )
    d.patch("429,58 438,57 448,58 446,76 443,90 434,90 431,76", INK)
    block(d, 433, 96, 11, 10)
    for y, row in enumerate(CODE):
        for run in re.finditer("#+", row):
            block(d, 393 + 6 * run.start(), 118 + 6 * y, 6 * len(run[0]), 6)
    block(d, 393, 222, 90, 7)
    block(d, 393, 238, 56, 7)
    # Tape on every corner
    for tape in ("364,58 390,36", "486,36 512,58", "364,248 390,270", "486,270 512,248"):
        d.pen(tape, 12)
    ground(d, 20, 520, 60, 330)


def sit(d: Drawing) -> None:
    """A worker on a crate, taking a break with a warm drink."""
    head(d, 176, 86, "shut")
    d.pen("139,116 130,132 100,150 78,192 80,236 96,256")
    # Arm and fingers
    d.pen("190,146 206,164 236,176 268,166 288,146")
    d.pen("172,190 212,212 262,204 304,172")
    d.pen("288,146 287,134 296,126 314,125 321,131 316,138 302,139", FINE)
    d.pen("316,138 325,144 320,152 306,153", FINE)
    d.pen("320,152 325,160 317,168 304,172", FINE)
    # Mug
    d.patch("290,84 344,80 350,142 334,150 330,136 318,122 294,120")
    d.pen("300,88 300,104 301,120")
    d.pen("300,88 328,92 352,86")
    d.pen("352,86 351,116 346,142")
    d.pen("346,142 339,145 332,146")
    d.pen("352,98 374,98 374,122 350,126")
    # Steam
    d.pen("314,68 308,56 318,46 312,32", FINE)
    d.pen("336,66 330,54 340,44 334,30", FINE)
    # Legs and boot
    d.pen("188,230 232,226 270,232 284,256 280,328")
    d.pen("216,270 234,274 236,300 234,328")
    boot(d, 234, 0.8)
    # Crate
    d.pen("94,262 150,266 216,264")
    d.pen("98,264 94,306 98,350")
    d.pen("212,266 216,306 212,350")
    d.pen("100,306 156,308 212,305")
    d.pen("118,284 134,285", FINE)
    d.pen("172,330 190,329", FINE)
    # Overalls and cuffs
    d.pen("128,152 126,206")
    d.pen("172,150 174,178")
    d.pen("98,208 126,212 166,210")
    d.pen("272,166 284,192")
    d.pen("233,312 282,314")
    ground(d, 40, 400, 180, 350)


def missing(d: Drawing) -> None:
    """A worker wonders where the poster went. Made for a yellow background."""
    head(d, 150, 88, "puzzled")
    # The arm behind, with the hand on the hat
    d.pen("80,62 56,76 31,94 29,108 48,124 74,138 98,152")
    d.pen("95,80 80,89 64,101 84,115 110,128")
    d.pen("80,62 78,48 86,37 98,35 104,41 99,48 88,49", FINE)
    d.pen("99,48 106,54 101,61 90,62", FINE)
    d.pen("101,61 105,68 99,75 95,80", FINE)
    d.pen("72,67 86,84")
    # Back, and the other arm and hand
    d.pen("98,152 86,174 76,206 72,250 70,290 56,328")
    d.pen("162,150 182,164 194,196 198,234 193,252")
    d.pen("168,188 173,220 171,242")
    d.pen("172,258 172,270 179,277 189,275 196,264 194,246")
    d.pen("183,263 183,275", FINE)
    d.pen("172,238 183,242 195,240")
    d.pen("171,242 162,250 160,262 166,266 172,258")
    # Legs, boots and overalls
    d.pen("179,284 180,300 184,328")
    d.pen("106,328 116,304 126,294 136,304 140,328")
    boot(d, 56, 0.62)
    boot(d, 140, 0.62)
    d.pen("116,146 114,200")
    d.pen("152,154 154,200")
    d.pen("96,200 128,204 166,200")
    # What is left of the poster: a torn corner under each piece of tape. A tear is measured from its corner.
    left, right, top, bottom = 296, 460, 48, 262
    tears = (
        (left, top, "0,62 12,50 20,56 26,36 42,38 46,18 58,16 66,0"),
        (right, top, "0,44 14,46 18,30 34,34 40,16 54,18 58,0"),
        (left, bottom, "0,50 10,38 24,42 28,24 44,26 50,12 74,0"),
        (right, bottom, "0,70 10,54 22,58 24,38 38,34 40,18 56,16 62,0"),
    )
    for x, y, tear in tears:
        across, down = (1 if x == left else -1), (1 if y == top else -1)
        edge = [(x + across * a, y + down * b) for a, b in points(tear)]
        d.patch([*edge, (x + across * 30, y), (x, y), (x, y + down * 30)], PAPER)
        d.pen(edge, FINE)
        d.pen([edge[0], (x - across, y + down * 30), (x, y)], FINE)
        d.pen([(x, y), (x + across * 30, y - down), edge[-1]], FINE)
        d.pen([(x - across * 16, y + down * 14), (x + across * 16, y - down * 14)], 12)
    ground(d, 20, 490, 60, 330)
