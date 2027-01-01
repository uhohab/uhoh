"""The four badges under the hero, in public/badges, and the one for email. Each fits in 120 by 120."""

from crayon import Drawing, arc, turn


def worker(d: Drawing) -> None:
    """A worker with a question mark for a face: nobody asks who it is."""
    d.patch("25,50 28,27 42,12 59,8 77,12 90,30 93,50 58,45")
    # Hard hat: dome, brim and ridge
    d.pen("30,50 33,29 45,14 61,9 77,14 89,29 92,50")
    d.pen("17,55 60,48 105,55", 7.4)
    d.pen("61,12 61,29")
    # Face
    d.pen("32,58 33,82 44,102 61,111 78,102 89,82 90,58")
    d.pen("49,71 52,62 61,59 71,63 71,72 62,78 61,84", 7.4)
    d.solid("56,94 61,90 67,94 65,100 58,100")


def lock(d: Drawing) -> None:
    """A padlock."""
    d.patch("14,56 58,51 97,55 96,107 58,111 17,107")
    d.pen("20,56 60,54 101,56")
    d.pen("101,56 103,82 100,111")
    d.pen("100,111 60,110 21,111")
    d.pen("21,111 18,84 20,56")
    d.pen("35,54 34,33 43,17 60,11 78,17 87,33 86,54", 7.4)
    d.solid("60,70 68,74 67,82 63,85 65,97 55,97 57,85 53,82 52,74")


def box(d: Drawing) -> None:
    """A cardboard box, marked EU. No ring of stars: that is the EU's own emblem."""
    d.patch("11,46 60,43 99,46 98,107 58,111 13,107")
    d.pen("17,47 60,48 104,46")
    d.pen("104,46 102,80 103,111")
    d.pen("103,111 60,110 18,111")
    d.pen("18,111 19,80 17,47")
    d.pen("17,47 33,20")
    d.pen("32,20 60,21 89,19")
    d.pen("88,19 104,46")
    d.pen("60,22 60,46")
    d.pen("53,64 36,64 36,96 54,95", 7.4)
    d.pen("37,80 50,79", 7.4)
    d.pen("68,63 67,84 72,95 81,95 87,84 86,62", 7.4)


def shield(d: Drawing) -> None:
    """A shield with a tick."""
    d.patch("18,26 58,13 92,23 93,62 80,92 56,110 30,94 17,62")
    d.pen("60,8 45,19 22,24")
    d.pen("22,24 20,54 28,82 43,100 61,112")
    d.pen("61,112 80,98 95,78 100,50 98,24")
    d.pen("98,24 75,19 60,8")
    d.pen("40,60 55,76 83,42", 9.4)


def mail(d: Drawing) -> None:
    """An envelope on a white spot, public/mail.svg. It lies on the photos of us, and opens a form."""
    d.patch(arc(60, 60, 57, 0, 340, 18), "#fff")
    # As tilted as the words in the stamp
    for line in (
        "-26,-18 0,-20 27,-18",
        "27,-18 29,-1 27,18",
        "27,18 0,20 -27,18",
        "-27,18 -29,-1 -26,-18",
        "-25,-16 -12,-4 0,4 12,-4 25,-16",
    ):
        d.pen(turn(line, -10), 6)
