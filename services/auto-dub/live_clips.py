"""
Live clips: the last stretch of a live video stream, and the vertical Short
cut from it.

Runs beside the Stage clips on the dub host, with the same ffmpeg, secret and
nginx route. Two kinds of job, both answered through the live-clips edge
function's callback; the worker holds no database key and no state.

  grab    Pull up to `maxSeconds` of a live HLS stream, ending now or
          `behindSeconds` ago for a viewer who has rewound, join picture and
          sound and remux to one MP4 with no re-encode. That file is what the
          clipper trims in the editor.
  render  Cut [start, end] out of a source MP4 (a grabbed window or a whole
          replay; ffmpeg seeks it over HTTP), fit it whole to a 9:20 frame over a
          blurred copy of itself, burn in the overlay and end card, and write a
          poster frame and a 1200x630 share card next to it.

`python live_clips.py job.json` runs one job locally.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import tempfile
import time
import traceback
from dataclasses import dataclass, field
from urllib.parse import urljoin

import requests

import clips

MAX_GRAB_S = 90.0
# The live server keeps a few minutes; a viewer can rewind this far.
MAX_BEHIND_S = 600.0
MAX_SEGMENT_BYTES = 40 * 1024 * 1024
MAX_GRAB_BYTES = 250 * 1024 * 1024
MIN_CLIP_S, MAX_CLIP_S = 3.0, 75.0
CARD_W, CARD_H = 1200, 630


def fetch_text(url: str) -> str:
    if not url.startswith("https://"):
        raise RuntimeError("only https sources are fetched")
    r = requests.get(url, timeout=15)
    r.raise_for_status()
    return r.text


def attributes(line: str) -> dict[str, str]:
    """The KEY=VALUE list of an HLS tag; quoted values may hold commas."""
    return {k: v.strip('"') for k, v in re.findall(r'([A-Z0-9-]+)=("[^"]*"|[^,]*)', line.split(":", 1)[-1])}


def parse_master(text: str, base: str) -> tuple[str, str | None] | None:
    """The highest-bandwidth variant of a master playlist and the playlist its
    sound is in, or None for a media playlist. The live server keeps each track
    in a playlist of its own, so the picture alone would make a silent clip."""
    best: tuple[int, str, str | None] | None = None
    audio: dict[str, tuple[bool, str]] = {}
    lines = [ln.strip() for ln in text.splitlines()]
    for line in lines:
        if not line.startswith("#EXT-X-MEDIA:"):
            continue
        a = attributes(line)
        if a.get("TYPE") != "AUDIO" or not a.get("URI"):
            continue
        group, default = a.get("GROUP-ID", ""), a.get("DEFAULT") == "YES"
        if group not in audio or (default and not audio[group][0]):
            audio[group] = (default, urljoin(base, a["URI"]))
    for i, line in enumerate(lines):
        if not line.startswith("#EXT-X-STREAM-INF"):
            continue
        a = attributes(line)
        try:
            bw = int(a.get("BANDWIDTH", "0"))
        except ValueError:
            bw = 0
        uri = next((ln for ln in lines[i + 1:] if ln and not ln.startswith("#")), None)
        if uri and (best is None or bw > best[0]):
            sound = audio.get(a.get("AUDIO", ""))
            best = (bw, urljoin(base, uri), sound[1] if sound else None)
    return (best[1], best[2]) if best else None


@dataclass
class Segment:
    seq: int
    duration: float
    url: str


@dataclass
class Media:
    init: str | None = None
    segments: list[Segment] = field(default_factory=list)
    # Pieces of the segment still being made: what happened in the last seconds.
    parts: list[tuple[float, str]] = field(default_factory=list)


def parse_media(text: str, base: str) -> Media:
    """The segments of a media playlist that exist. A broadcast's first minutes
    are padded with gap entries whose files were never made."""
    media = Media()
    seq = 0
    duration: float | None = None
    gap = False
    for raw in text.splitlines():
        line = raw.strip()
        if line.startswith("#EXT-X-MEDIA-SEQUENCE:"):
            seq = int(line.split(":", 1)[1])
        elif line.startswith("#EXT-X-MAP:"):
            uri = attributes(line).get("URI")
            media.init = urljoin(base, uri) if uri else None
        elif line == "#EXT-X-GAP":
            gap = True
        elif line.startswith("#EXT-X-PART:"):
            a = attributes(line)
            if a.get("URI") and a.get("GAP") != "YES":
                media.parts.append((float(a.get("DURATION") or 0), urljoin(base, a["URI"])))
        elif line.startswith("#EXTINF:"):
            try:
                duration = float(line.split(":", 1)[1].split(",", 1)[0])
            except ValueError:
                duration = None
        elif line and not line.startswith("#"):
            if duration is not None and not gap:
                media.segments.append(Segment(seq, duration, urljoin(base, line)))
            seq += 1
            duration, gap = None, False
            media.parts = []
    return media


def window(segments: list[Segment], seconds: float, behind: float = 0.0) -> list[Segment]:
    """The segments covering `seconds` up to the moment `behind` seconds before
    the newest one ends (or as far back as they go)."""
    out: list[Segment] = []
    total = 0.0
    skip = behind
    for seg in reversed(segments):
        if not out and skip >= seg.duration and seg is not segments[0]:
            skip -= seg.duration
            continue
        out.append(seg)
        total += seg.duration
        if total >= seconds:
            break
    return out[::-1]


def download_bytes(url: str, limit: int) -> bytes:
    if not url.startswith("https://"):
        raise RuntimeError("only https sources are fetched")
    with requests.get(url, stream=True, timeout=30) as r:
        r.raise_for_status()
        buf = bytearray()
        for chunk in r.iter_content(1 << 16):
            buf += chunk
            if len(buf) > limit:
                raise RuntimeError("segment exceeds download limit")
        return bytes(buf)


def probe(path: str, entry: str) -> float:
    out = clips.sh("ffprobe", "-v", "error", "-show_entries", f"format={entry}", "-of", "csv=p=0", path)
    try:
        return float(out.strip())
    except ValueError:
        return 0.0


def join(media: Media, picked: list[Segment], parts: list[tuple[float, str]], path: str, limit: int) -> int:
    """Write the init segment, the picked segments and any newest pieces to one file."""
    size = 0
    with open(path, "wb") as f:
        if media.init:
            f.write(download_bytes(media.init, MAX_SEGMENT_BYTES))
        for seg in picked:
            data = download_bytes(seg.url, MAX_SEGMENT_BYTES)
            size += len(data)
            if size > limit:
                raise RuntimeError("live window exceeds download limit")
            f.write(data)
        for _, url in parts:
            try:
                data = download_bytes(url, MAX_SEGMENT_BYTES)
            except requests.RequestException:
                # Pieces are dropped soon after their segment is done. The
                # window is whole without them.
                break
            size += len(data)
            if size > limit:
                break
            f.write(data)
    return size


def grab(job: dict, tmp: str) -> dict:
    """Join the live segments up to the clipper's moment into one faststart MP4 and upload it."""
    want = max(5.0, min(MAX_GRAB_S, float(job.get("maxSeconds") or 60)))
    behind = max(0.0, min(MAX_BEHIND_S, float(job.get("behindSeconds") or 0)))
    url = job["hlsUrl"]
    text = fetch_text(url)
    master = parse_master(text, url)
    sound = None
    if master:
        url, sound_url = master
        text = fetch_text(url)
        if sound_url:
            sound = parse_media(fetch_text(sound_url), sound_url)
    video = parse_media(text, url)
    fresh = behind < 1
    # The unfinished segment counts towards the distance from live.
    late = max(0.0, behind - sum(d for d, _ in video.parts))
    picked = window(video.segments, want, late)
    parts = video.parts if fresh and video.init else []
    if not picked and not parts:
        raise RuntimeError("live window too short to clip")

    ext = ".mp4" if video.init else ".ts"
    joined = os.path.join(tmp, "video" + ext)
    size = join(video, picked, parts, joined, MAX_GRAB_BYTES)
    inputs = ["-i", joined]
    maps: list[str] = []
    if sound:
        # Both playlists cut at the same moments, so the same numbers are the same seconds.
        wanted = {s.seq for s in picked}
        heard = [s for s in sound.segments if s.seq in wanted] or window(sound.segments, sum(s.duration for s in picked), late)
        joined_sound = os.path.join(tmp, "sound" + (".mp4" if sound.init else ".ts"))
        join(sound, heard, sound.parts if parts else [], joined_sound, MAX_GRAB_BYTES - size)
        # Each file is read as if it began at zero; put back how far apart the two really start.
        offset = probe(joined_sound, "start_time") - probe(joined, "start_time")
        inputs += ["-itsoffset", f"{offset:.6f}", "-i", joined_sound]
        maps = ["-map", "0:v:0", "-map", "1:a:0"]

    out = os.path.join(tmp, "source.mp4")
    try:
        clips.sh("ffmpeg", "-y", "-v", "error", *inputs, *maps, "-c", "copy", "-bsf:a", "aac_adtstoasc", "-movflags", "+faststart", out)
    except subprocess.CalledProcessError:
        # Opus audio or a codec MP4 will not carry: re-encode the audio only.
        clips.sh("ffmpeg", "-y", "-v", "error", *inputs, *maps, "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out)
    duration = probe(out, "duration")
    if duration < MIN_CLIP_S:
        raise RuntimeError("live window too short to clip")
    put(job["uploadUrl"], out, "video/mp4")
    return {"ok": True, "path": job["path"], "durationSeconds": round(duration, 2)}


def card_cmd(source: str, at: float, out: str) -> list[str]:
    """A 1200x630 share card: the frame fitted over a blurred copy of itself."""
    graph = (
        "split=2[bg][fg];"
        f"[bg]scale={CARD_W}:{CARD_H}:force_original_aspect_ratio=increase,crop={CARD_W}:{CARD_H},boxblur=20:2,eq=brightness=-0.2[b];"
        f"[fg]scale={CARD_W}:{CARD_H}:force_original_aspect_ratio=decrease[f];"
        "[b][f]overlay=(W-w)/2:(H-h)/2"
    )
    return ["ffmpeg", "-y", "-v", "error", "-ss", f"{at:.3f}", "-i", source, "-frames:v", "1", "-filter_complex", graph, "-q:v", "3", out]


def render(job: dict, tmp: str) -> dict:
    start, end = float(job["start"]), float(job["end"])
    clip_s = round(end - start, 3)
    if start < 0 or not (MIN_CLIP_S <= clip_s <= MAX_CLIP_S):
        raise RuntimeError("clip window out of range")
    source = job["sourceUrl"]
    if not source.startswith("https://"):
        raise RuntimeError("only https sources are fetched")
    with open(os.path.join(tmp, "clip.ass"), "w", encoding="utf-8") as f:
        f.write(job["ass"])
    out = os.path.join(tmp, "clip.mp4")
    audio = clips.sh("ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
                     "stream=codec_type", "-of", "csv=p=0", source).strip() == "audio"
    clips.sh(*clips.render_cmd(source, start, clip_s, True, None, out, audio=audio, tall=True), cwd=tmp)
    poster = os.path.join(tmp, "poster.jpg")
    clips.sh("ffmpeg", "-y", "-v", "error", "-ss", f"{min(1.0, clip_s / 2):.3f}", "-i", out, "-frames:v", "1", "-q:v", "3", poster)
    card = os.path.join(tmp, "card.jpg")
    clips.sh(*card_cmd(source, start + clip_s / 2, card))

    uploads = job["uploads"]
    put(uploads["video"]["url"], out, "video/mp4")
    put(uploads["poster"]["url"], poster, "image/jpeg")
    put(uploads["card"]["url"], card, "image/jpeg")
    return {
        "ok": True,
        "paths": {k: uploads[k]["path"] for k in ("video", "poster", "card")},
        "durationSeconds": round(clip_s + clips.END_CARD_S, 2),
    }


def put(url: str, path: str, mime: str) -> None:
    with open(path, "rb") as f:
        r = requests.put(url, data=f.read(), headers={"Content-Type": mime, "x-upsert": "true"}, timeout=180)
    if not r.ok:
        raise RuntimeError(f"upload failed ({r.status_code})")


def valid(job: dict) -> bool:
    keys = ("kind", "clipId", "jobId", "callbackUrl")
    if not all(job.get(k) for k in keys):
        return False
    if job["kind"] == "grab":
        return all(job.get(k) for k in ("hlsUrl", "uploadUrl", "path"))
    if job["kind"] == "render":
        uploads = job.get("uploads") or {}
        return bool(job.get("sourceUrl") and job.get("ass")) and all(
            isinstance(uploads.get(k), dict) and uploads[k].get("url") and uploads[k].get("path") for k in ("video", "poster", "card")
        )
    return False


def report(job: dict, payload: dict) -> None:
    body = {"action": "complete", "secret": job.get("secret"), "kind": job.get("kind"), "clipId": job.get("clipId"), "jobId": job.get("jobId"), **payload}
    for attempt in range(3):
        try:
            r = requests.post(job["callbackUrl"], json=body, timeout=30)
            if r.ok:
                return
            print(f"live clip callback failed: {r.status_code}")
        except requests.RequestException:
            print("live clip callback connection failed")
        time.sleep(2 * (attempt + 1))


def handler(job: dict) -> dict:
    t0 = time.time()
    try:
        with tempfile.TemporaryDirectory() as tmp:
            result = grab(job, tmp) if job.get("kind") == "grab" else render(job, tmp)
    except Exception as e:  # noqa: BLE001
        if not isinstance(e, (requests.RequestException, subprocess.CalledProcessError, RuntimeError)):
            traceback.print_exc()
        result = {"ok": False, "error": clips.error_text(e)}
    result["seconds"] = round(time.time() - t0, 1)
    print(json.dumps({"clipId": job.get("clipId"), "kind": job.get("kind"), **result}))
    report(job, result)
    return result


if __name__ == "__main__":
    with open(sys.argv[1]) as f:
        print(json.dumps(handler(json.load(f)), indent=2))
