# Footsteps in the square

`public/square/steps.mp3` is thirty two single steps, half a second each: snow at a walk, snow at a run, wet stone at a walk, wet stone at a run, eight of each.

They are cut from two recordings in the public domain (CC0), found on freesound.org:

- [559459](https://freesound.org/s/559459), walking in hard, crunchy snow, by mshahen
- [770085](https://freesound.org/s/770085), wet boots on rock, by Vrymaa

```
python3 tools/square-sound/steps.py 559459.mp3 770085.mp3 public/square/steps.mp3
```
