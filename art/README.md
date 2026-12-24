# Chess artwork

`pieces.webp` holds every piece in one picture: king, queen, bishop, knight, rook, pawn across; White, Black, White red, White yellow, Black red, Black yellow down. `board.webp` is the board.

## Pieces
Rendered pictures of the 3D model **"A Beautiful Game"**:
- Original model © 2020 ASWF, by Moeen Sayed and Mujtaba Sayed for a SideFX tutorial, released through the [MaterialX project](https://github.com/AcademySoftwareFoundation/MaterialX/pull/982).
- glTF version © 2022 Ed Mackey, from the [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ABeautifulGame).
- Licence of both: [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/legalcode) (CC BY 4.0). The authors don't endorse this game.

Changes made for this game (December 2026): shortened and thickened so the pieces fill a square on a phone, bigger king's cross, new ivory, ebony, red and yellow materials and lighting, rendered as flat pictures with a shadow. The pictures here are shared under CC BY 4.0 too.

The icons in `icons/` use the same knight.

## Board
Drawn by `board.py` from computed noise; no outside pictures. © 2026 Zer0 Software Studio Inc., GPL-3.0-or-later like the rest of the game.

## Making them again
1. `pip install bpy pillow numpy`, and download `ABeautifulGame.glb` from the Khronos page above.
2. `python3 art/render.py ABeautifulGame.glb /tmp/pieces` (about 3 minutes)
3. `python3 art/sheet.py /tmp/pieces art/pieces.webp`
4. `python3 art/board.py art/board.webp`
5. Icons: `python3 art/icons.py <a red White knight render> <the board as .png> icons`
