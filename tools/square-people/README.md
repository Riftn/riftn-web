# The crowd in the square

Turns the people of the [Microsoft Rocketbox avatar library](https://github.com/microsoft/Microsoft-Rocketbox) into `public/square/people.bin.gz` (24 bodies at four levels of detail, and their recorded moves) and `public/square/people/` (their clothes and faces, smaller copies for phones, and `far.webp`, everyone painted from the front and the back for the far levels).

1. Download the avatars named at the top of `people.py` (`Export/*.fbx` and the `*_color.tga` textures) and the moves in `MOVES` (`*.max.fbx`) into one folder.
2. `pip install bpy numpy pillow scipy`
3. `python3 people.py src out moves`, then `python3 people.py src out <names>` for the bodies (split the names over a few processes), then `node pack.mjs out` from a folder with these scripts, `meshoptimizer@1.3` and `sharp` (the page's own copy of meshoptimizer is older and can't wrap a body in one skin).

`pack.mjs` also works out which piece of clothing every corner belongs to (a top, trousers or a skirt, shoes), from the bones it hangs on. The page dyes the tops and gives trousers colours of their own.

`people.py` gives everyone a slight closed smile of their own, gives the face more of the picture than the rest of the body, and writes down how far each point of an eyelid travels when it shuts (`lid`), which is how the page makes people blink. `pack.mjs` keeps eyes, lids and lips whole when it takes corners away. Heads turn in the page itself, on top of the recorded moves (`turnHead` in `src/pages/square/crowd.ts`).

Everyone of a kind shares one skeleton of 28 joints, so any move fits any body, and a thousand people are a thousand rows of numbers.

The avatars are used under the MIT licence:

> Copyright (c) Microsoft Corporation.
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
