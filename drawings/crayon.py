"""The crayon: turns lists of points into rough, hand-drawn lines and loose patches of color.

Points are written as text, "x,y x,y x,y", and joined by a smooth curve. The roughness is random, but
each drawing has a fixed seed, so running the scripts again gives exactly the same picture.
"""

import math
import random
from collections.abc import Iterable

Point = tuple[float, float]
Path = str | Iterable[Point]  # "x,y x,y x,y", or the points themselves

# Ink, paper and yellow are the same as in app/globals.css.
INK = "#16141a"
PAPER = "#faf9f4"
YELLOW = "#ffda16"
BLUE = "#1f6fc4"
NAVY = "#2b4a9b"
RED = "#e0443e"


def points(path: Path) -> list[Point]:
    """Read "x,y x,y" into a list of (x, y). Lists pass through, so both forms work everywhere."""
    if not isinstance(path, str):
        return list(path)
    pairs = (pair.split(",") for pair in path.split())
    return [(float(x), float(y)) for x, y in pairs]


def mirror(path: Path, center: float) -> list[Point]:
    """Flip a path left to right around the vertical line x = center."""
    return [(2 * center - x, y) for x, y in points(path)]


def turn(path: Path, degrees: float) -> list[Point]:
    """Turn a path clockwise around 0,0, and move it to the middle of a picture that is 120 by 120."""
    angle = math.radians(degrees)
    cos, sin = math.cos(angle), math.sin(angle)
    return [(60 + x * cos - y * sin, 60 + x * sin + y * cos) for x, y in points(path)]


def arc(center_x: float, center_y: float, radius: float, start: float, end: float, steps: int) -> list[Point]:
    """Points along a circle, from one angle to another, in degrees."""
    angles = [math.radians(start + (end - start) * i / steps) for i in range(steps + 1)]
    return [(center_x + radius * math.cos(a), center_y + radius * math.sin(a)) for a in angles]


def number(value: float) -> str:
    """Write a coordinate with one decimal at most, to keep the files small."""
    return f"{value:.1f}".rstrip("0").rstrip(".")


def outline(corners: Iterable[Point]) -> str:
    """A closed SVG shape."""
    return "M" + "L".join(f"{number(x)} {number(y)}" for x, y in corners) + "Z"


def curve(path: Path, step: float = 2.6) -> list[Point]:
    """A smooth curve (Catmull-Rom) through every point, sampled about every `step` units."""
    knots = points(path)
    padded = [knots[0], *knots, knots[-1]]
    samples = []
    for before, start, end, after in zip(padded, padded[1:], padded[2:], padded[3:], strict=False):
        count = max(2, int(math.dist(start, end) / step))
        for i in range(count):
            t = i / count
            samples.append(
                tuple(
                    0.5
                    * (
                        2 * b
                        + (c - a) * t
                        + (2 * a - 5 * b + 4 * c - d) * t * t
                        + (3 * b - a - 3 * c + d) * t**3
                    )
                    for a, b, c, d in zip(before, start, end, after, strict=True)
                )
            )
    return [*samples, knots[-1]]


class Drawing:
    """One picture. Color patches always end up behind the lines."""

    def __init__(self, seed: int, ink: str = INK, width: float = 6.2, *, stretch: bool = False) -> None:
        """Start an empty picture.

        `seed` decides how the lines wobble, and `width` is that of a normal line. A picture with `stretch`
        fills whatever space it gets, instead of keeping its proportions.
        """
        self.ink = ink
        self.width = width
        self.stretch = stretch
        self.random = random.Random(seed)
        self.lines: list[str] = []
        # Color -> shapes, painted in the order the colors were first used.
        self.patches: dict[str, list[str]] = {}

    def _wave(self, length: int, cell: float) -> list[float]:
        """Smooth random values between -1 and 1. A larger `cell` gives a slower wave."""
        knots = [self.random.uniform(-1, 1) for _ in range(int(length / cell) + 3)]
        values = []
        for i in range(length):
            index, along = int(i / cell), i / cell % 1
            blend = (1 - math.cos(math.pi * along)) / 2
            values.append(knots[index] * (1 - blend) + knots[index + 1] * blend)
        return values

    def pen(
        self, path: Path, width: float | None = None, rough: float = 0.34, *, steady: bool = False
    ) -> None:
        """Draw a line: uneven in width, slightly shaky, thinner at the ends and ragged at the edges.

        A `steady` line is neither uneven nor shaky. It is for small things that come in pairs, such as eyes,
        where even a small difference shows.
        """
        width = width or self.width
        samples = curve(path)
        count = len(samples)
        wobble = 0 if steady else 1
        pressure = self._wave(count, 15)
        shake_x, shake_y = self._wave(count, 24), self._wave(count, 24)
        left_edge, right_edge = self._wave(count, 2.3), self._wave(count, 2.3)

        def ragged(wave: float) -> float:
            return wave * rough * 1.5 + self.random.uniform(-rough, rough) * 0.5

        left, right = [], []
        for i, sample in enumerate(samples):
            back, ahead = samples[max(i - 1, 0)], samples[min(i + 1, count - 1)]
            length = math.dist(back, ahead) or 1
            # The direction straight out from the line, which is where its two edges lie.
            out_x, out_y = -(ahead[1] - back[1]) / length, (ahead[0] - back[0]) / length
            taper = min(1, 0.62 + 0.38 * min(i, count - 1 - i) / 3)
            half = width / 2 * (1 + 0.17 * wobble * pressure[i]) * taper
            x, y = sample[0] + shake_x[i] * 0.7 * wobble, sample[1] + shake_y[i] * 0.7 * wobble
            to_left = half + ragged(left_edge[i])
            to_right = half + ragged(right_edge[i])
            left.append((x + out_x * to_left, y + out_y * to_left))
            right.append((x - out_x * to_right, y - out_y * to_right))
        self.lines.append(outline(left + right[::-1]))

    def _shape(self, path: Path) -> str:
        """A filled shape with a slightly uneven edge."""
        corners = points(path)
        jitter = self.random.uniform
        closed = curve([*corners, corners[0]])
        return outline([(x + jitter(-0.5, 0.5), y + jitter(-0.5, 0.5)) for x, y in closed])

    def patch(self, path: Path, color: str = YELLOW) -> None:
        """A loose patch of color. Let it miss the lines a little: that is the style."""
        self.patches.setdefault(color, []).append(self._shape(path))

    def solid(self, path: Path) -> None:
        """A small shape filled with ink, such as an open mouth."""
        self.lines.append(self._shape(path))

    def svg(self, box: tuple[float, float, float, float], size: tuple[int, int] | None = None) -> str:
        """The finished file. `box` is the visible part (x, y, width, height); `size` the size in pixels."""
        width, height = size or (round(box[2]), round(box[3]))
        layers = [*self.patches.items(), (self.ink, self.lines)]
        paths = "".join(f'<path fill="{color}" d="{"".join(shapes)}"/>' for color, shapes in layers)
        fit = ' preserveAspectRatio="none"' if self.stretch else ""
        return (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
            f'viewBox="{" ".join(number(side) for side in box)}"{fit}>{paths}</svg>\n'
        )
