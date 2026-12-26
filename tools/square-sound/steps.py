"""Cuts single footsteps out of two field recordings and lays them in one small file for the square.

  python tools/square-sound/steps.py <crunchy-snow.mp3> <wet-boots.mp3> public/square/steps.mp3

Both are in the public domain (CC0): freesound.org/s/559459 and freesound.org/s/770085.
Thirty two steps, half a second each: eight of snow at a walk and eight at a run,
then the same on wet stone. A foot comes down 50 ms into its half second.
"""
import subprocess
import sys

import numpy as np

RATE, SLOT, LEAD = 44100, 0.5, 0.05
# When a foot comes down, how much of it to keep, how loud, and how much of the weight behind it to add.
SNOW, STONE = sys.argv[1:3]
SETS = [
    (SNOW, 0.44, 0.105, 0.05, [52.21, 52.81, 53.38, 54.97, 57.15, 58.01, 59.31, 65.27]),
    (SNOW, 0.34, 0.15, 0.17, [45.46, 46.29, 46.67, 47.10, 77.47, 77.83, 80.69, 81.05]),
    (STONE, 0.42, 0.085, 0.05, [0.45, 1.54, 2.65, 3.16, 3.72, 4.28, 4.83, 5.37]),
    (STONE, 0.34, 0.125, 0.17, [15.56, 16.44, 17.24, 18.05, 18.85, 19.70, 22.19, 26.77]),
]


def heard(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-af', 'highpass=f=60', '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def landing(sound, near):
    """The moment a foot touches: where it first gets a fifth as loud as it is going to be."""
    start = int((near - 0.05) * RATE)
    piece = np.abs(sound[start:start + int(0.16 * RATE)])
    loud = np.convolve(piece, np.ones(66) / 66, 'same')
    return start + int(np.argmax(loud > loud.max() * 0.2))


def main():
    sounds = {path: heard(path) for path in {SNOW, STONE}}
    out = np.zeros(int(sum(len(times) for *_, times in SETS) * SLOT * RATE))
    slot = 0
    for path, keep, loud, weight, times in SETS:
        for near in times:
            sound, long, early = sounds[path], int(keep * RATE), int(0.012 * RATE)
            at = landing(sound, near)
            step = sound[at - early:at - early + long].copy()
            step *= loud / np.sqrt((step[:int(0.2 * RATE)] ** 2).mean())
            t = (np.arange(long) - early) / RATE
            step += np.where(t > 0, weight * np.sin(2 * np.pi * (62 + 40 * np.exp(-t / 0.02)) * t) * np.exp(-np.maximum(t, 0) / 0.04) * np.minimum(1, np.maximum(t, 0) / 0.004), 0)
            step *= np.minimum(1, np.arange(long) / early) * np.clip((long - np.arange(long)) / (long * 0.5), 0, 1) ** 1.5
            # One hard click would set how loud all the others may be.
            step = np.tanh(step * 1.15) / 1.15
            start = int((slot * SLOT + LEAD) * RATE) - early
            out[start:start + long] += step
            slot += 1
    print(slot, 'steps, loudest', round(float(np.abs(out).max()), 2))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-q:a', '6', sys.argv[3]], input=out.astype(np.float32).tobytes(), check=True)


main()
