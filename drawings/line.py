"""The crayon lines under the headings, public/line-1.svg and line-2.svg.

Each is one stroke, out and back again, the way you underline something by hand. The crayon is the one the
workers are drawn with. The lines are about as long as their headings at the hero's scale, so the crayon
looks equally thick in both places.
"""

from crayon import Drawing


def first(d: Drawing) -> None:
    """Under "Uhoh or oh no?"."""
    d.pen("5,14 90,10 210,7 340,6 440,7 482,9 487,13 474,16 390,18 280,21 176,27", 8.4)


def second(d: Drawing) -> None:
    """Under "Get in the loop."."""
    d.pen("5,11 110,8 240,6 370,7 450,8 482,10 487,14 474,17 400,18 300,20 200,23 100,28", 8.4)
