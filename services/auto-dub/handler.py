"""
Auto-dub worker.

One job in, one dubbed audio track out. The job carries everything the worker
needs — the video URL, the translated lines with their timings, the original
lines for picking a voice sample, a signed upload URL and a callback — so the
worker holds no database key. Lines already read are kept on disk until the dub
is delivered, so one cut off by a restart carries on instead of starting over.

Pipeline, per job:
  1. pull the video, extract mono 24 kHz audio
  2. build a voice sample per speaker: their longest clean lines, stitched to
     ~20 s, and learn the voice from it once
  3. read each translated line with Chatterbox in that voice
  4. bring every line to the same loudness and fit it into its slot (speed up
     a little, never more than 1.5x)
  5. keep only the new speech; players mix original audio separately
  6. encode AAC, PUT to the signed URL, report back

Runs as a RunPod serverless handler by default. `python handler.py job.json`
runs one job locally for a listen.
"""
from __future__ import annotations

import ctypes
import gc
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import traceback
from typing import Any

import numpy as np
import requests
import soundfile as sf
import torch

SR = 24_000
MODEL = "chatterbox-multilingual-v3"
REF_TARGET_S = 20.0
# Three seconds of the speaker is a rougher copy than twenty, but it is still
# their pitch and tone. Below that the stock voice reads the lines.
REF_MIN_S = 3.0
# Lines this long go into the sample first; shorter ones only fill a gap.
REF_LINE_S = 1.0
REF_SHORT_LINE_S = 0.6
MAX_STRETCH = 1.5
# Every line lands at the same speech level, whatever the sample's own level.
TARGET_RMS = 0.12
# Longer text is read sentence by sentence: one long passage can run past what
# the model takes in a single pass.
MAX_LINE_CHARS = 280
# A signed upload URL lasts two hours from the moment the job was handed over.
UPLOAD_REFRESH_S = 45 * 60
# Lines shorter than this are folded into a neighbour: a two-word
# fragment badly, and the join is inaudible when the gap is under half a second.
MERGE_GAP_S = 0.5
MERGE_MAX_S = 9.0
MERGE_MAX_CHARS = 240
# Lines of a dub nobody came back for are cleared after this.
KEEP_LINES_S = 7 * 24 * 60 * 60

LANGUAGES = {"ar", "da", "de", "el", "en", "es", "fi", "fr", "he", "hi", "it", "ja", "ko", "ms", "nl", "no", "pl", "pt", "ru", "sv", "sw", "tr", "zh"}

_tts = None


def tts():
    global _tts
    if _tts is None:
        from chatterbox.mtl_tts import ChatterboxMultilingualTTS

        device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"loading {MODEL} on {device}")
        torch.set_num_threads(int(os.environ.get("DUB_CPU_THREADS", "2")))
        _tts = ChatterboxMultilingualTTS.from_pretrained(device=device, t3_model="v3")
        if _tts.sr != SR:
            raise RuntimeError(f"unexpected sample rate {_tts.sr}")
        # One line can take minutes on a CPU, so waiting between lines is not
        # enough. The model runs once for every sliver of speech: wait there.
        _tts.t3.tfmr.register_forward_pre_hook(lambda *_: step_aside())
    return _tts


def let_go() -> None:
    """Hand the model's memory back once nothing is waiting to be read. It is
    several GB, the site and its database share the machine, and loading it
    again takes far less time than a dub."""
    global _tts
    if _tts is None:
        return
    _tts = None
    _voices.clear()
    # The model refers to itself, so it only goes when collected.
    gc.collect()
    try:
        # Freed memory otherwise stays with this process.
        ctypes.CDLL("libc.so.6").malloc_trim(0)
    except (OSError, AttributeError):
        pass


def sh(*cmd: str) -> None:
    subprocess.run(list(cmd), check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def read_wav(path: str) -> np.ndarray:
    data, sr = sf.read(path, dtype="float32", always_2d=False)
    if data.ndim > 1:
        data = data.mean(axis=1)
    if sr != SR:
        raise RuntimeError(f"expected {SR} Hz, got {sr}")
    return data


def extract_audio(video: str, out: str) -> None:
    sh("ffmpeg", "-y", "-v", "error", "-i", video, "-vn", "-ac", "1", "-ar", str(SR), "-c:a", "pcm_s16le", out)


def stretch(wav: np.ndarray, factor: float, tmp: str) -> np.ndarray:
    """Speed up by `factor` (>1) without changing pitch."""
    src = os.path.join(tmp, "st_in.wav")
    dst = os.path.join(tmp, "st_out.wav")
    sf.write(src, wav, SR)
    # atempo takes 0.5–2.0 per stage; chain if ever asked for more.
    stages = []
    f = factor
    while f > 2.0:
        stages.append("atempo=2.0")
        f /= 2.0
    stages.append(f"atempo={f:.4f}")
    sh("ffmpeg", "-y", "-v", "error", "-i", src, "-filter:a", ",".join(stages), "-ar", str(SR), dst)
    return read_wav(dst)


# ───────────────────────────── voice sample ──────────────────────────────


def build_reference(orig: np.ndarray, source_segments: list[dict], tmp: str) -> tuple[str | None, str]:
    """Return (path, 'cloned'|'stock'). Picks the speaker who talks most and
    stitches their longest lines up to REF_TARGET_S."""
    by_speaker: dict[str, float] = {}
    for s in source_segments:
        d = max(0.0, float(s.get("end", 0)) - float(s.get("start", 0)))
        by_speaker[str(s.get("speaker") or "0")] = by_speaker.get(str(s.get("speaker") or "0"), 0.0) + d
    speaker = max(by_speaker, key=by_speaker.get) if by_speaker else "0"

    def length(s: dict) -> float:
        return float(s.get("end", 0)) - float(s.get("start", 0))

    own = [s for s in source_segments if str(s.get("speaker") or "0") == speaker]
    # Longest first: the model leans hardest on the opening ten seconds.
    lines = sorted((s for s in own if length(s) >= REF_LINE_S), key=length, reverse=True)
    lines += sorted((s for s in own if REF_SHORT_LINE_S <= length(s) < REF_LINE_S), key=length, reverse=True)

    pieces: list[np.ndarray] = []
    total = 0.0
    gap = np.zeros(int(0.15 * SR), dtype=np.float32)
    fade = int(0.01 * SR)
    for s in lines:
        a = max(0, int(float(s["start"]) * SR))
        b = min(len(orig), int(float(s["end"]) * SR))
        if b - a <= 2 * fade:
            continue
        piece = orig[a:b].astype(np.float32).copy()
        # A cut in the middle of a sound clicks, and the click is cloned too.
        piece[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
        piece[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
        pieces.append(piece)
        pieces.append(gap)
        total += (b - a) / SR
        if total >= REF_TARGET_S:
            break

    voice = "cloned"
    if total < REF_MIN_S:
        return None, "stock"

    ref = np.concatenate(pieces)[: int(REF_TARGET_S * SR)]
    peak = float(np.max(np.abs(ref))) if len(ref) else 0.0
    if peak > 0:
        ref = ref * (0.9 / peak)
    path = os.path.join(tmp, f"ref-{len(os.listdir(tmp))}.wav")
    sf.write(path, ref, SR)
    return path, voice


# ───────────────────────────── line merging ──────────────────────────────


def merge_lines(segments: list[dict]) -> list[dict]:
    out: list[dict] = []
    for s in segments:
        text = " ".join(str(s.get("text") or "").split())
        if not text:
            continue
        cur = {"start": float(s["start"]), "end": float(s["end"]), "text": text, "speaker": s.get("speaker")}
        if out:
            prev = out[-1]
            same = prev.get("speaker") == cur.get("speaker")
            gap = cur["start"] - prev["end"]
            if (
                same
                and gap <= MERGE_GAP_S
                and cur["end"] - prev["start"] <= MERGE_MAX_S
                and len(prev["text"]) + len(text) + 1 <= MERGE_MAX_CHARS
            ):
                prev["end"] = cur["end"]
                prev["text"] = prev["text"] + " " + text
                continue
        out.append(cur)
    return out


# ───────────────────────────── finished lines ────────────────────────────


# Where the running job keeps its lines, or None to keep nothing.
_lines_dir: str | None = None
_samples: dict[str, str] = {}


def open_lines(dub_id: Any) -> str | None:
    """The folder for this dub's finished lines. A retry has a new job id but the
    same dub id. No cache folder, or one that can't be written, means no reuse."""
    root = os.environ.get("XDG_CACHE_HOME")
    if not root or not dub_id:
        return None
    base = os.path.join(root, "dub-lines")
    folder = os.path.join(base, hashlib.sha256(str(dub_id).encode()).hexdigest()[:32])
    try:
        os.makedirs(folder, mode=0o700, exist_ok=True)
        os.utime(folder)
        for name in os.listdir(base):
            old = os.path.join(base, name)
            if time.time() - os.path.getmtime(old) > KEEP_LINES_S:
                shutil.rmtree(old, ignore_errors=True)
    except OSError as e:
        print(f"finished lines not kept: {type(e).__name__}")
        return None
    return folder


def line_path(text: str, ref: str | None, lang: str) -> str:
    """Named after everything that changes how the line sounds, so an edited
    translation or another voice sample is read again."""
    if ref and ref not in _samples:
        with open(ref, "rb") as f:
            _samples[ref] = hashlib.sha256(f.read()).hexdigest()
    key = json.dumps([MODEL, lang, _samples[ref] if ref else None, text])
    return os.path.join(_lines_dir or "", hashlib.sha256(key.encode()).hexdigest() + ".npy")


def read_line(text: str, ref: str | None, lang: str) -> np.ndarray:
    """The line from an earlier attempt at this dub, or read now and kept."""
    if not _lines_dir:
        return synth(text, ref, lang)
    path = line_path(text, ref, lang)
    try:
        return np.load(path, allow_pickle=False)
    except FileNotFoundError:
        pass
    except (OSError, ValueError, EOFError):
        print("a kept line was unreadable, reading it again")
    wav = synth(text, ref, lang)
    try:
        # Renamed into place, so a stop halfway never leaves half a line.
        with open(path + ".part", "wb") as f:
            np.save(f, wav, allow_pickle=False)
        os.replace(path + ".part", path)
    except OSError as e:
        print(f"line not kept: {type(e).__name__}")
    return wav


# ───────────────────────────── synthesis ─────────────────────────────────


# Voice learned from each sample, kept for the length of one job. Learning it
# again for every line cost more than reading the line.
_voices: dict[str, Any] = {}


def step_aside() -> None:
    """Called all through reading a line. The server swaps in a wait, so a dub
    makes room while a viewer's clip is being cut."""


def synth(text: str, ref: str | None, lang: str) -> np.ndarray:
    step_aside()
    engine = tts()
    stock = engine.conds
    try:
        if ref:
            if ref not in _voices:
                engine.prepare_conditionals(ref)
                _voices[ref] = engine.conds
            engine.conds = _voices[ref]
        with torch.inference_mode():
            wav = engine.generate(text, language_id=lang)
        arr = wav.squeeze().detach().cpu().numpy().astype(np.float32)
    finally:
        engine.conds = stock
    # Trim leading/trailing near-silence so the line lands on its cue.
    thresh = 0.01
    idx = np.where(np.abs(arr) > thresh)[0]
    if len(idx):
        arr = arr[max(0, idx[0] - int(0.02 * SR)) : min(len(arr), idx[-1] + int(0.05 * SR))]
    return arr


def split_text(text: str, limit: int = MAX_LINE_CHARS) -> list[str]:
    """Break long text at sentence ends, then at commas, then at spaces."""
    if len(text) <= limit:
        return [text]
    parts: list[str] = []
    rest = text
    while len(rest) > limit:
        window = rest[:limit]
        cut = max(window.rfind(mark) for mark in (". ", "! ", "? ", "。", "！", "？", "؟ ", "। "))
        if cut < limit // 3:
            cut = max(window.rfind(mark) for mark in (", ", "; ", ": ", "، ", "，", "、"))
        if cut < limit // 3:
            cut = window.rfind(" ")
        if cut < limit // 3:
            cut = limit - 1
        parts.append(rest[: cut + 1].strip())
        rest = rest[cut + 1 :].strip()
    if rest:
        parts.append(rest)
    return [part for part in parts if part]


def speak(text: str, ref: str | None, lang: str) -> np.ndarray:
    pause = np.zeros(int(0.12 * SR), dtype=np.float32)
    out: list[np.ndarray] = []
    for part in split_text(text):
        wav = read_line(part, ref, lang)
        if len(wav):
            out += [wav, pause]
    return np.concatenate(out[:-1]) if out else np.zeros(0, dtype=np.float32)


def level(wav: np.ndarray) -> np.ndarray:
    """Bring a line to TARGET_RMS, measured over its voiced frames only."""
    frame = int(0.02 * SR)
    count = len(wav) // frame
    if not count:
        return wav
    rms = np.sqrt((wav[: count * frame].reshape(count, frame) ** 2).mean(axis=1))
    voiced = rms[rms > 0.01]
    if not len(voiced):
        return wav
    out = wav * min(4.0, TARGET_RMS / float(np.sqrt((voiced ** 2).mean())))
    peak = float(np.max(np.abs(out)))
    return out * (0.95 / peak) if peak > 0.95 else out


def render(orig: np.ndarray, lines: list[dict], refs: dict[str, str | None], lang: str, tmp: str) -> tuple[np.ndarray, int]:
    speech = np.zeros_like(orig)
    cursor = 0.0  # where the previous line actually ended, in seconds
    spoken = 0

    for i, line in enumerate(lines):
        try:
            wav = speak(line["text"], refs.get(str(line.get("speaker") or "0")), lang)
        except Exception as e:  # noqa: BLE001
            # One unreadable line is a gap in the dub, not a lost dub.
            print(f"line {i} skipped: {type(e).__name__}: {e}")
            continue
        if not len(wav):
            continue
        wav = level(wav)
        start = max(line["start"], cursor + 0.05)
        next_start = lines[i + 1]["start"] if i + 1 < len(lines) else len(orig) / SR
        # The slot is the line's own span plus whatever silence follows it,
        # up to a second — a translation is often longer than the original.
        allowed = max(0.6, (line["end"] - start) + min(1.0, max(0.0, next_start - line["end"])))
        dur = len(wav) / SR
        if dur > allowed:
            factor = min(MAX_STRETCH, dur / allowed)
            if factor > 1.03:
                wav = stretch(wav, factor, tmp)
        a = int(start * SR)
        b = min(len(speech), a + len(wav))
        if b <= a:
            break
        speech[a:b] += wav[: b - a]
        cursor = b / SR
        spoken += 1

    mix = speech
    peak = float(np.max(np.abs(mix))) if len(mix) else 0.0
    if peak > 0.95:
        mix = mix * (0.95 / peak)
    return mix.astype(np.float32), spoken


# ───────────────────────────── job ───────────────────────────────────────


def report(job: dict, payload: dict) -> None:
    url = job.get("callbackUrl")
    if not url:
        print("no callback:", json.dumps(payload)[:300])
        return
    body = {"action": "complete", "secret": job.get("secret"), "dubId": job.get("dubId"), "jobId": job.get("jobId"), **payload}
    for attempt in range(3):
        try:
            r = requests.post(url, json=body, timeout=30)
            if r.ok:
                return
            print(f"callback failed: {r.status_code}")
        except requests.RequestException:
            print("callback connection failed")
        time.sleep(2 * (attempt + 1))


def upload_url(job: dict, started: float) -> str:
    """The URL the job came with, or a new one once that one is close to expiry."""
    url = job.get("callbackUrl")
    if not url or time.time() - float(job.get("acceptedAt") or started) < UPLOAD_REFRESH_S:
        return job["uploadUrl"]
    try:
        r = requests.post(
            url,
            json={"action": "upload", "secret": job.get("secret"), "dubId": job.get("dubId"), "jobId": job.get("jobId")},
            timeout=30,
        )
        fresh = r.json().get("uploadUrl") if r.ok else None
        if isinstance(fresh, str) and fresh.startswith("https://"):
            return fresh
        print(f"upload url not renewed: {r.status_code}")
    except (requests.RequestException, ValueError):
        print("upload url not renewed: connection failed")
    return job["uploadUrl"]


def process(job: dict) -> dict:
    global _lines_dir
    t0 = time.time()
    lang = str(job["lang"]).lower()
    if lang not in LANGUAGES:
        raise RuntimeError("unsupported dub language")
    segments = job.get("segments") or []
    source_segments = job.get("sourceSegments") or segments
    if not segments:
        raise RuntimeError("no lines to dub")

    _voices.clear()
    _samples.clear()
    _lines_dir = open_lines(job.get("dubId"))
    if _lines_dir:
        kept = sum(name.endswith(".npy") for name in os.listdir(_lines_dir))
        if kept:
            print(f"carrying on with {kept} lines already read")
    with tempfile.TemporaryDirectory() as tmp:
        video = os.path.join(tmp, "in.mp4")
        with requests.get(job["videoUrl"], stream=True, timeout=120) as r:
            r.raise_for_status()
            with open(video, "wb") as f:
                size = 0
                for chunk in r.iter_content(1 << 20):
                    size += len(chunk)
                    if size > 500 * 1024 * 1024:
                        raise RuntimeError("video exceeds download limit")
                    f.write(chunk)

        orig_path = os.path.join(tmp, "orig.wav")
        extract_audio(video, orig_path)
        orig = read_wav(orig_path)
        if len(orig) < SR:
            raise RuntimeError("audio too short")
        maximum = 7200 if job.get('sourceKind') == 'stage' else 900
        if len(orig) > maximum * SR:
            raise RuntimeError("recording exceeds duration limit")

        refs = {}
        cloned = False
        for speaker in {str(s.get("speaker") or "0") for s in segments}:
            if job.get('sourceKind') == 'stage' and speaker not in job.get('cloneSpeakers', []):
                refs[speaker] = None
                continue
            sample_lines = [s for s in source_segments if str(s.get("speaker") or "0") == speaker]
            ref, kind = build_reference(orig, sample_lines, tmp)
            refs[speaker] = ref
            cloned = cloned or kind == "cloned"
        voice = "cloned" if cloned else "stock"
        lines = merge_lines(segments)
        mix, spoken = render(orig, lines, refs, lang, tmp)
        if spoken == 0:
            raise RuntimeError("nothing synthesised")

        mix_path = os.path.join(tmp, "mix.wav")
        out_path = os.path.join(tmp, "out.m4a")
        sf.write(mix_path, mix, SR)
        sh("ffmpeg", "-y", "-v", "error", "-i", mix_path, "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", out_path)

        with open(out_path, "rb") as f:
            data = f.read()
        up = requests.put(
            upload_url(job, t0),
            data=data,
            headers={"Content-Type": "audio/mp4", "x-upsert": "true"},
            timeout=120,
        )
        if not up.ok:
            raise RuntimeError(f"upload failed ({up.status_code})")

    _voices.clear()
    # Delivered: a later redo should read every line afresh.
    if _lines_dir:
        shutil.rmtree(_lines_dir, ignore_errors=True)
    # The signed URL is .../upload/sign/<bucket>/<path>?token=…; the row wants <path>.
    path = job["path"]
    result = {
        "ok": True,
        "path": path,
        "voice": voice,
        "durationSeconds": len(orig) / SR,
        "lines": spoken,
        "seconds": round(time.time() - t0, 1),
        "bytes": len(data),
    }
    print(json.dumps({k: v for k, v in result.items()}))
    return result


def handler(event: dict) -> dict:
    job = event.get("input") or {}
    try:
        result = process(job)
        report(job, result)
        return result
    except Exception as e:  # noqa: BLE001
        err = f"{type(e).__name__}: network request failed" if isinstance(e, requests.RequestException) else f"{type(e).__name__}: {e}"
        if isinstance(e, subprocess.CalledProcessError) and e.stderr:
            err += " — " + e.stderr.decode(errors="ignore")[-300:]
        if not isinstance(e, requests.RequestException):
            traceback.print_exc()
        report(job, {"ok": False, "error": err})
        return {"ok": False, "error": err}


if __name__ == "__main__":
    if len(sys.argv) > 1:
        with open(sys.argv[1]) as f:
            print(json.dumps(handler({"input": json.load(f)}), indent=2))
    else:
        import runpod

        runpod.serverless.start({"handler": handler})
