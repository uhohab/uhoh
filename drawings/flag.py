"""The two round flags at the top right: public/flag-se.svg and public/flag-us.svg."""

import math

from crayon import BLUE, NAVY, PAPER, RED, Drawing, arc

# The colored disc: center and radius. It sits slightly off the ring, like the yellow in the other drawings.
X, Y, RADIUS = 57.5, 61.5, 49


def ring(d: Drawing) -> None:
    """The outline both flags share. It stops just before it closes."""
    d.pen(arc(60, 60, 51, -100, 250, 26), 7, 0.4)


def swedish(d: Drawing) -> None:
    """A yellow cross on blue."""
    d.patch(arc(X, Y, RADIUS, 0, 335, 13), BLUE)
    d.patch("36,13 52,11 53,50 108,49 108,66 53,67 52,110 37,108 37,67 9,68 8,52 36,51")
    ring(d)


def american(d: Drawing) -> None:
    """Four red stripes, a blue corner and five stars. The paper shows through as the white stripes."""
    for top in (16, 41, 66, 91):
        bottom = top + 13
        # Half the width of the disc at the top and at the bottom of the stripe, so it ends at the circle.
        upper, lower = (math.sqrt(RADIUS**2 - (y - Y) ** 2) for y in (top, bottom))
        d.patch(
            [
                (X - upper, top),
                (X, top - 1),
                (X + upper, top),
                (X + lower, bottom),
                (X, bottom + 1),
                (X - lower, bottom),
            ],
            RED,
        )
    # The blue corner follows the circle on its left side.
    d.patch([*arc(X, Y, RADIUS, 178, 268, 6), (60, 14), (61, 36), (60, 60), (34, 61)], NAVY)
    # Five dabs for the stars: more would blur together at this size.
    for x, y in ((29, 34), (48, 25), (39, 43), (23, 52), (51, 51)):
        d.patch(arc(x, y, 3.6, 0, 300, 5), PAPER)
    ring(d)
