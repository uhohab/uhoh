"""Things that appear in several drawings. Each function draws on the Drawing `d` it is given."""

from collections.abc import Callable
from typing import Literal

from crayon import Drawing, Path, Point, mirror, points

Mood = Literal["smile", "shut", "talk", "puzzled"]  # "shut" smiles with closed eyes
Move = Callable[[Path], list[Point]]  # puts a path somewhere else

FINE = 5.4  # line width for small details


def head(d: Drawing, x: float, y: float, mood: Mood = "smile", facing: int = 1) -> None:
    """A head in a hard hat, looking right (facing=1) or left (-1)."""

    def at(path: Path) -> list[Point]:
        return [(x + facing * (a - 238), y + b - 88) for a, b in points(path)]

    # Hard hat: dome, brim and ridge
    d.pen(at("194,80 199,50 222,30 250,30 270,50 275,80"))
    d.pen(at("182,86 228,80 304,90"), 7.4)
    d.pen(at("234,33 238,54"))
    # Nose and chin, then the back of the head
    d.pen(at("273,92 276,100 291,105 290,116 274,119 268,136 252,146 236,142"))
    d.pen(at("203,90 203,104 201,118"))
    # Eyes
    if mood == "shut":
        d.pen(at("227,107 229,102 234,99 239,102 241,107"), 4.8, 0.1, steady=True)
        d.pen(at("248,107 250,102 255,99 260,102 262,107"), 4.8, 0.1, steady=True)
    else:
        d.pen(at("236,99 236,108"), 5.6, 0.1, steady=True)
        d.pen(at("256,99 256,108"), 5.6, 0.1, steady=True)
    # Mouth
    if mood == "talk":
        d.solid(at("246,120 255,119 258,128 252,135 244,130"))
    elif mood == "puzzled":
        d.pen(at("240,128 247,123 254,127 262,122"), 5.2)
    else:
        d.pen(at("238,122 247,130 258,124"), 5.2)


def boot(d: Drawing, heel: float, scale: float = 0.8) -> None:
    """A boot pointing right, standing on the ground line."""

    def at(path: Path) -> list[Point]:
        return [(heel + scale * (x - 82), y) for x, y in points(path)]

    d.pen(at("82,328 75,350"))
    d.pen(at("82,329 112,334 140,331 164,336 175,350"))


def bib(d: Drawing, x: float, y: float, width: float) -> None:
    """The top of a pair of overalls: two straps and the edge between them."""
    d.pen([(x + 12, y - 52), (x + 8, y)])
    d.pen([(x + width - 14, y - 46), (x + width - 10, y + 2)])
    d.pen([(x, y), (x + width / 2, y + 5), (x + width, y + 2)])


def ground(d: Drawing, left: float, right: float, shade_left: float, shade_right: float) -> None:
    """The rough ground line, with scribbled shade under part of it."""
    middle = (shade_left + shade_right) / 2
    d.pen([(left, 353), ((left + right) / 2, 351), (right, 353)], 7.4, 0.8)
    d.pen([(shade_left, 360), (middle, 362), (shade_right, 359)], FINE, 1.2)
    d.pen([(shade_left + 30, 366), (middle, 367), (shade_right - 24, 365)], 3.8, 1.2)


def both_sides(center: float) -> tuple[Move, Move]:
    """Two functions, to draw something twice: as it is, and mirrored around `center`."""
    return points, lambda path: mirror(path, center)
