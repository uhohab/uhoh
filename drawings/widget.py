"""The pictures in the report widget, in public/widget."""

from crayon import Drawing, Point, arc, turn


def sticker(d: Drawing) -> None:
    """The sticker on the wall that a report starts from. Only a doodle: it has no real QR code in it."""
    d.patch("9,14 60,8 112,8 172,13 173,70 171,172 110,175 12,172 8,90", "#fff")
    d.pen("12,12 90,9 170,12")
    d.pen("170,12 172,90 170,170")
    d.pen("170,170 90,173 12,170")
    d.pen("12,170 9,90 12,12")
    # The three corners of the QR code
    for x, y in ((30, 30), (112, 30), (30, 112)):
        d.pen([(x, y), (x + 40, y)], 9)
        d.pen([(x + 40, y), (x + 40, y + 40)], 9)
        d.pen([(x + 40, y + 40), (x, y + 40)], 9)
        d.pen([(x, y + 40), (x, y)], 9)
        d.pen([(x + 11, y + 20), (x + 29, y + 20)], 18)
    # A few dots between them
    for x, y in ((91, 38), (91, 66), (38, 91), (66, 91), (91, 91)):
        d.pen([(x - 5.5, y), (x + 5.5, y)], 12)
    # The logo's exclamation mark
    d.patch(arc(133, 134, 27, 0, 332, 12))
    d.pen("138,117 136,127 134,138", 9)
    d.solid(arc(132, 150, 5.2, 0, 310, 7))


def phone(d: Drawing) -> None:
    """A phone that rings, for what can't wait for a report. It shows small, so the lines are thick."""

    def at(path: str) -> list[Point]:
        # Drawn lying down, and turned so that the sound has a corner of its own.
        return [(x - 7, y + 7) for x, y in turn(path, 225)]

    # The back, then the side with the two ends. They overlap a little where they meet.
    d.pen(at("-50,14 -51,2 -46,-14 -28,-25 0,-29 28,-25 46,-14 51,2 50,14 47,20"))
    ends = "51,8 50,15 48,20 38,21 27,20 24,14 23,4 19,-3 0,-6 -19,-3 -23,4 -24,14 -27,20 -38,21 -48,20 -51,8"
    d.pen(at(ends))
    # The sound
    d.pen(arc(58, 60, 20, -80, -8, 8))
    d.pen(arc(58, 60, 40, -82, -6, 12))


def spinner(d: Drawing) -> None:
    """An open ring. The widget turns it around its middle, so keep the circle in the middle of the box."""
    d.pen(arc(60, 60, 48, -80, 195, 24), 8.4)


def done(d: Drawing) -> None:
    """The same ring, closed, with a tick: the report is sent."""
    d.patch(arc(56, 62, 46, 0, 332, 12))
    d.pen(arc(60, 60, 48, -80, 268, 28), 8.4)
    d.pen("38,61 54,77 85,43", 11)


def progress(d: Drawing) -> None:
    """The line at the top that grows for every answer."""
    d.pen("6,10 120,8 260,11 400,8 494,10", 11, 0.6)
