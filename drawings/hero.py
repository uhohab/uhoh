"""The hero, public/hero.svg: two workers talk beside a leaking water cooler. Also its drop, and the stamp.

Someone has put a bucket under the leak, but nobody has reported it. That is what Uhoh is for: what people
tell a coworker and nobody else. Keep it harmless, as what could hurt someone badly isn't for Uhoh.
"""

from crayon import Drawing, arc, mirror
from parts import FINE, boot, head


def whisperer(d: Drawing) -> None:
    """The one who tells, on the left, with a hand beside the mouth."""
    head(d, 182, 88, "talk")
    # Back and leg
    d.pen("145,118 136,134 110,152 88,192 82,244 80,288 66,328")
    # Chest, arm, and the hand that keeps the words between the two of them: a thumb and three fingers
    d.pen("194,148 204,164 218,174 232,169 244,152")
    d.pen("196,192 212,207 234,206 255,188 272,158")
    d.pen("239,161 266,171")
    d.pen("244,152 241,143 231,135 232,126 240,125 248,134", FINE)
    d.pen("248,134 246,112 247,99 254,95 260,101 260,119", FINE)
    d.pen("260,101 262,90 269,87 275,93 274,118", FINE)
    d.pen("275,96 281,91 287,97 288,116 284,136 272,158", FINE)
    # Front, legs and boots
    d.pen("206,212 210,246 212,290 218,328")
    d.pen("118,328 134,304 148,296 160,306 166,328")
    boot(d, 66, 0.62)
    boot(d, 166, 0.7)
    # Overalls
    d.pen("144,142 142,194")
    d.pen("190,156 192,196")
    d.pen("130,194 164,199 198,196")


def listener(d: Drawing) -> None:
    """The one who hears it, on the right, with a mug."""

    def at(path: str) -> list[tuple[float, float]]:
        """The body faces right in these numbers, like the other one."""
        return mirror(path, 364)

    head(d, 490, 88, "shut", facing=-1)
    # Back and leg
    d.pen(at("201,118 192,134 166,152 146,192 140,244 138,288 124,328"))
    # Chest, arm, and the fingers around the mug
    d.pen(at("250,148 264,170 269,198"))
    d.pen(at("166,204 176,232 206,246 246,242 286,228"))
    d.pen(at("190,205 198,216 222,219 252,211 284,200"))
    d.pen(at("274,204 278,231"))
    d.pen(at("284,200 294,190 309,189 315,195 310,202 297,202"), FINE)
    d.pen(at("310,202 317,208 312,215 298,215"), FINE)
    d.pen(at("312,215 316,221 310,229 297,232 286,228"), FINE)
    # Mug
    d.pen(at("292,190 290,172 291,160"))
    d.pen(at("291,160 312,163 334,159"))
    d.pen(at("334,159 334,190 330,216"))
    d.pen(at("330,216 325,218 320,218"))
    # Front, legs and boots
    d.pen(at("267,246 268,268 272,296 276,328"))
    d.pen(at("176,328 192,304 206,296 218,306 224,328"))
    for heel, scale in ((124, 0.62), (224, 0.7)):
        d.pen(at(f"{heel},328 {heel - 7 * scale},350"))
        d.pen(
            at(
                " ".join(
                    f"{heel + scale * x},{y}"
                    for x, y in ((0, 329), (30, 334), (58, 331), (82, 336), (93, 350))
                )
            )
        )
    # Overalls
    d.pen(at("200,142 198,194"))
    d.pen(at("246,156 247,195"))
    d.pen(at("186,194 218,199 256,196"))


def bubble(d: Drawing) -> None:
    """What is said, in the yellow of the logo."""
    d.patch("296,46 336,34 380,42 394,70 384,98 346,108 308,102 288,76")
    d.pen("310,104 290,92 286,70 300,46 338,36 378,44 394,70 382,98 348,111 330,110")
    d.pen("310,104 306,116 294,126")
    d.pen("294,126 314,124 330,110")
    d.pen("344,52 342,68 339,80", 9)
    d.solid(arc(337, 94, 5, 0, 310, 7))


def cooler(d: Drawing) -> None:
    """The water cooler, with a leak that someone has put a bucket under."""
    # Bottle
    d.pen("724,146 722,130 708,116 706,80 710,48")
    d.pen("710,48 748,43 786,48")
    d.pen("786,48 791,80 788,116 774,130 772,146")
    d.pen("709,84 730,88 752,82 772,87 788,83", FINE)
    # Stand
    d.pen("702,148 748,145 798,149")
    d.pen("702,148 704,250 700,350")
    d.pen("798,149 796,250 800,350")
    d.pen("704,232 748,235 796,232", FINE)
    # Tap. The drops that fall from it are not here: see drop() below.
    d.pen("700,182 666,183 664,202", 9)
    # Bucket
    d.pen("632,296 660,300 690,295")
    d.pen("632,296 637,324 642,350")
    d.pen("690,295 685,324 680,350")
    d.pen("634,308 644,328 664,333 682,325 688,308", 4)


def hero(d: Drawing) -> None:
    """Both workers, what is said between them, the cooler and the ground."""
    whisperer(d)
    listener(d)
    bubble(d)
    cooler(d)
    # The ground line, with scribbled shade under it
    d.pen("28,353 200,352 420,355 640,352 904,354", 8, 0.9)
    d.pen("80,360 210,362 360,359", 6, 1.4)
    d.pen("130,366 210,368 300,365", 4, 1.4)
    d.pen("640,360 730,362 810,359", 5, 1.3)


def drop(d: Drawing) -> None:
    """A drop that hangs from the tap, public/drop.svg. The page puts it over the drawing and lets it fall."""
    # From the tip, past a narrow waist, around the belly and back. A line leaves a notch where it starts, and
    # at the tip that doesn't show.
    d.solid([(664, 202), (666.4, 207), *arc(664, 218.5, 8.4, -30, 210, 6), (661.6, 207)])


def stamp(d: Drawing) -> None:
    """The rings of a rubber stamp, public/stamp.svg. The page writes the words in it, in each language."""
    d.pen(arc(60, 60, 56, -80, 283, 40))
    d.pen(arc(60, 60, 49.5, 100, 463, 36), 1.7)
