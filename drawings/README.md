# The pictures

The drawings and the flags are made by the Python scripts in `drawings/`. They need nothing but Python 3.10 or later.

```bash
python3 drawings/draw.py
```

This saves all of them in `public/`. Add names to redraw only some, such as `python3 drawings/draw.py talk sit`.

The picture that shows when someone shares a link, `public/share.png`, is put together from the hero, the drop and the logo. Make it again when one of them has changed. This needs `npm install`, and the browser from [Tests in a browser](../docs/development.md#tests-in-a-browser):

```bash
npm run share
```

- `drawings/crayon.py`: the crayon line and the loose color patches
- `drawings/parts.py`: shared pieces, such as heads, boots and the ground
- `drawings/draw.py`: the list of pictures. Add a new one here, and to the part that shows it, such as `components/Art.tsx` or `sections/Badges.tsx`
- `drawings/logo.svg` and `drawings/logo-dark.svg`: the logo for the project's README, on a light and a dark page. The scripts don't draw it: it is the same as in `components/Logo.tsx`, and `npm test` says if it isn't
- The other scripts are the pictures themselves. `drawings/widget.py` has the ones in the report widget

People look the same in every picture:

- Head, hard hat and boots come from `parts.py`, and everyone wears overalls with two straps and no pockets
- A hand has three round fingers, and a thumb if it is open. They are drawn with the thin line, `FINE`
- A sleeve ends in a cuff, and an arm is no longer than it needs to be

Check changes to the scripts with [Ruff](https://docs.astral.sh/ruff/): `ruff check drawings` and `ruff format --check drawings`.
