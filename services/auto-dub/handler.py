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
import fcntl
import gc
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import traceback
from contextlib import contextmanager
from typing import Any

import numpy as np
import requests
import soundfile as sf
import torch

SR = 24_000
MODEL = "chatterbox-multilingual-v3"
# Named in kept lines, so one read by another build is never joined to these.
BUILD = "light-2"
REF_TARGET_S = 20.0
# Three seconds of the speaker is a rougher copy than twenty, but it is still
# their pitch and tone. Below that the stock voice reads the lines.
REF_MIN_S = 3.0
# Lines this long go into the sample first; shorter ones only fill a gap.
REF_LINE_S = 1.0
REF_SHORT_LINE_S = 0.6
MAX_STRETCH = 1.5
# A translation is often longer than the original. It may run on into the
# silence after its line this far before it has to be sped up.
BORROW_S = 2.5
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
# A saved job is started again after a restart this many times. One that keeps
# taking the worker down with it is reported as failed.
MAX_RESUMES = 3
# The site, its database and the lives share this machine. A dub stops while
# other work fills the processors or memory runs short, but never for longer
# than this at a stretch, and then it runs for a while before stopping again.
HOST_WAIT_S = 10 * 60
HOST_RUN_S = 2 * 60
HOST_FREE_KB = 1_000_000
# A stage replay lets every waiting video dub go first, up to this long.
VIDEO_WAIT_S = 2 * 60 * 60

LANGUAGES = {"ar", "da", "de", "el", "en", "es", "fi", "fr", "he", "hi", "it", "ja", "ko", "ms", "nl", "no", "pl", "pt", "ru", "sv", "sw", "tr", "zh"}

_tts = None


def tts():
    global _tts
    if _tts is None:
        device = "cuda" if torch.cuda.is_available() else "cpu"
        print(f"loading {MODEL} on {device}")
        torch.set_num_threads(int(os.environ.get("DUB_CPU_THREADS", "2")))
        engine = load_engine(device)
        if engine.sr != SR:
            raise RuntimeError(f"unexpected sample rate {engine.sr}")
        # One line can take minutes on a CPU, so waiting between lines is not
        # enough. The model runs once for every sliver of speech: wait there.
        engine.t3.tfmr.register_forward_pre_hook(stage_forward, with_kwargs=True)
        engine.t3.inference = bounded(engine.t3.inference, engine.t3.hp.stop_speech_token)
        _tts = engine
    return _tts


def stage_forward(model, args, kwargs):
    """Keep normal scheduling on every step. Start a fresh cache per CPU Stage attempt."""
    make_room()
    if (getattr(_stage, "budget", None) is None or kwargs.get("past_key_values") is not None
            or not kwargs.get("use_cache") or args):
        return
    inputs = kwargs.get("inputs_embeds")
    if inputs is None or inputs.device.type != "cpu" or model.config.model_type != "llama":
        return

    # The worker can be updated independently of its speech dependencies.
    # Leave cache construction to the model on unverified library versions.
    import transformers
    if transformers.__version__ != "5.2.0":
        return
    from transformers.cache_utils import Cache, DynamicLayer

    class SpeechLayer(DynamicLayer):
        # The decoder only appends. Keep the same dtype, shape and token order
        # as DynamicLayer, without copying the entire history at every step.
        def update(self, key_states, value_states, cache_kwargs=None):
            start = self.get_seq_length()
            end = start + key_states.shape[-2]
            if not self.is_initialized:
                self.lazy_initialization(key_states, value_states)
            if not start or end > self.key_buffer.shape[-2]:
                # Bound unused space to 127 tokens per layer, even on a short
                # line with a high token limit. Never cap or evict history.
                capacity = (end + 127) // 128 * 128
                shape = (*key_states.shape[:-2], capacity, key_states.shape[-1])
                self.key_buffer = key_states.new_empty(shape)
                self.value_buffer = value_states.new_empty(shape)
                if start:
                    self.key_buffer[..., :start, :].copy_(self.keys)
                    self.value_buffer[..., :start, :].copy_(self.values)
            self.key_buffer[..., start:end, :].copy_(key_states)
            self.value_buffer[..., start:end, :].copy_(value_states)
            self.keys = self.key_buffer[..., :end, :]
            self.values = self.value_buffer[..., :end, :]
            return self.keys, self.values

    kwargs["past_key_values"] = Cache(layers=[SpeechLayer() for _ in range(model.config.num_hidden_layers)])


def load_engine(device: str):
    """Chatterbox, put together a part at a time. The stock loader holds two
    copies of every part at once, over 7 GB, on a machine with 16."""
    from chatterbox import mtl_tts
    from chatterbox.models.s3gen import S3Gen
    from huggingface_hub import hf_hub_download, snapshot_download
    from safetensors.torch import load_file

    weights = "t3_mtl23ls_v3.safetensors"
    folder = snapshot_download(
        mtl_tts.REPO_ID,
        allow_patterns=[weights, "ve.pt", "grapheme_mtl_merged_expanded_v1.json", "conds.pt", "Cangjie5_TC.json"],
    )

    def part(name: str) -> str:
        return os.path.join(folder, name)

    t3 = mtl_tts.T3(mtl_tts.T3Config.multilingual())
    t3.load_state_dict(load_file(part(weights)), assign=True)
    t3.to(device).eval()
    if device == "cpu":
        # Its cache keeps some 40 MB for every new line length and never gives
        # it back: over a gigabyte by the end of a long stage.
        torch.backends.mkldnn.set_flags(False)
        shrink(t3.tfmr)
        give_back()

    # The two-step sound decoder made for Chatterbox Turbo reads the same
    # speech tokens. It is over four times faster than the ten-step one, with
    # the same words and the same likeness to the speaker.
    s3gen = S3Gen(meanflow=True)
    decoder = hf_hub_download("ResembleAI/chatterbox-turbo", "s3gen_meanflow.safetensors")
    s3gen.load_state_dict(load_file(decoder), assign=True)
    s3gen.to(device).eval()

    ve = mtl_tts.VoiceEncoder()
    ve.load_state_dict(torch.load(part("ve.pt"), map_location="cpu", weights_only=True))
    ve.to(device).eval()
    tokenizer = mtl_tts.MTLTokenizer(part("grapheme_mtl_merged_expanded_v1.json"))
    conds = mtl_tts.Conditionals.load(part("conds.pt"), map_location="cpu").to(device)
    return mtl_tts.ChatterboxMultilingualTTS(t3, s3gen, ve, tokenizer, device, conds=conds)


def shrink(model) -> None:
    """Write the speech with weights stored in a quarter of the space. Most of
    its time goes on fetching them from memory, so it is over twice as fast.

    The text is still taken in at full precision. All its letters go through
    at once and would share one rounding step, set by the largest of them:
    that blurs the rest, and the voice slurs and slows down. Speech is written
    one piece at a time, where rounding costs next to nothing. The full weights
    stay in the model's file, read when needed, not in the worker's memory."""
    from torch.ao.quantization import per_channel_dynamic_qconfig, quantize_dynamic

    if "fbgemm" not in torch.backends.quantized.supported_engines:
        return
    torch.backends.quantized.engine = "fbgemm"

    class Linear(torch.nn.Module):
        def __init__(self, full):
            super().__init__()
            self.full = full
            self.small = quantize_dynamic(torch.nn.Sequential(full), {torch.nn.Linear: per_channel_dynamic_qconfig})[0]

        def forward(self, x):
            return self.full(x) if x.shape[1] > 1 else self.small(x)

    for name in [name for name, module in model.named_modules() if isinstance(module, torch.nn.Linear)]:
        parent, _, leaf = name.rpartition(".")
        setattr(model.get_submodule(parent), leaf, Linear(model.get_submodule(name)))


# Fewest and most speech tokens the line being read can sensibly take.
_token_range = (0, 1000)


def token_range(text: str) -> tuple[int, int]:
    """There are 25 speech tokens to a second. Around twice the usual reading
    speed either way is still a person talking."""
    digits = sum(c.isdigit() for c in text)
    wide = sum(ord(c) >= 0x2E80 and c.isalnum() and not c.isdigit() for c in text)
    other = sum(c.isalpha() for c in text) - wide
    return int(wide * 1.3 + other * 0.6), min(1000, int(75 + wide * 8 + other * 4 + digits * 14))


def bounded(read, stop: int):
    """Now and then the model never finds the end of a line and babbles for
    forty seconds, or stops after a syllable. Read the line again when that
    happens: another try nearly always comes out right."""

    def inference(**kwargs):
        least, most = _token_range
        best = None
        for _ in range(3):
            tokens = read(**{**kwargs, "max_new_tokens": most})
            if int(tokens[0, -1]) != stop:
                continue
            if tokens.shape[1] >= least:
                return tokens
            if best is None or tokens.shape[1] > best.shape[1]:
                best = tokens
        if best is None:
            raise RuntimeError("the line never ended")
        return best

    return inference


def let_go() -> None:
    """Hand the model's memory back once nothing is waiting to be read. It is
    several GB, the site and its database share the machine, and loading it
    again takes far less time than a dub."""
    global _tts
    if _tts is None:
        return
    _tts = None
    _voices.clear()
    give_back()


def give_back() -> None:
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


def build_reference(orig: np.ndarray | sf.SoundFile, source_segments: list[dict], tmp: str) -> tuple[str | None, str]:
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
        # Only the first REF_TARGET_S survive concatenation. Keep the
        # original end fade aligned even for an unusually long first cue.
        count = min(b - a, int(REF_TARGET_S * SR))
        if isinstance(orig, np.ndarray):
            piece = orig[a:a + count].astype(np.float32)
        else:
            orig.seek(a)
            piece = orig.read(count, dtype="float32")
        # A cut in the middle of a sound clicks, and the click is cloned too.
        piece[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
        tail = count - (b - a - fade)
        if tail > 0:
            piece[-tail:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)[:tail]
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
    key = json.dumps([MODEL, BUILD, lang, _samples[ref] if ref else None, text])
    return os.path.join(_lines_dir or "", hashlib.sha256(key.encode()).hexdigest() + ".npy")


# The model's existing forward hook also runs in ordinary video jobs. Only
# the thread synthesizing an uncached Stage part gets a pacing callback.
_stage = threading.local()


class StageBudget:
    """Share one core while keeping the original six-hour attempt alive."""

    def __init__(self, accepted: float, lines: list[dict], resumed: bool = False):
        # Include queue time and previous attempts. Leave 30 minutes for
        # encoding, URL renewal, transfer, callback retries and timing error.
        self.until = accepted + 5.5 * 3600
        self.started = time.monotonic()
        self.room = self.until - time.time()
        self.remaining = sum(len(line["text"]) for line in lines)
        self.recent = self.work = self.slept = 0.0
        self.chars = 0
        self.checked = float("-inf")
        self.resume_at = self.started
        try:
            duty = float(os.getenv("STAGE_DUB_CPU_DUTY", "0.75"))
        except ValueError:
            duty = 0.75
        self.duty = duty if 0.1 <= duty <= 1 else 0.75
        # A restart has no fresh timing history. Avoid pacing late resumes.
        if resumed and self.room <= 30 * 60:
            self.duty = 1.0

    def _left(self, now: float) -> float:
        return min(self.until - time.time(), self.room - (now - self.started))

    def _target(self, now: float) -> float:
        left = self._left(now)
        if self.duty == 1 or left <= 60:
            return 1.0
        if not self.chars:
            # A single long part can occupy the core before the first sample.
            return max(0.95, self.duty) if left > 30 * 60 else 1.0
        rate = max(self.recent, self.work / self.chars)
        # Charge host waits and cache/fit overhead against the clock. Exclude
        # deliberate sleeps from the work estimate so pacing doesn't compound.
        estimate = rate * max(0, self.remaining)
        if left <= estimate:
            return 1.0
        if now - self.checked >= 5:
            self.busy = host_busy()
            self.checked = now
        duty = self.duty * (0.75 if self.busy else 1)
        # Spend slack proportionally across the remaining work, with 2% for
        # estimation error. A five CPU-hour job needs at least 5/5.5 of a core.
        duty = max(duty, 1.02 * estimate / left)
        # Early lines can be much faster than the rest. On long jobs hold
        # back most of the apparent slack until the final quarter of the text.
        if self.chars <= 3 * self.remaining and self.work + estimate > 0.4 * self.room:
            duty = max(duty, 0.95)
        return min(1.0, duty)

    def _wait(self) -> None:
        for _ in range(30):
            now = time.monotonic()
            pause = min(1.0, self.resume_at - now, self._left(now) - 60)
            if pause <= 0:
                break
            time.sleep(pause)
            self.slept += time.monotonic() - now

    def checkpoint(self, final: bool = False) -> None:
        now = time.monotonic()
        if not final and now - self.window < 0.25:
            return
        cpu = time.process_time()
        target = self._target(now)
        # Credit time already spent waiting for video jobs or host pressure.
        # Discard debt from a slow non-interruptible operation after 30s.
        # Process time includes parallel threads. A one-core duty budget must
        # never charge more than one busy second per second of active work.
        busy = min(cpu - self.cpu, now - self.window)
        self.resume_at = now if target >= 1 else min(now + 30, self.window + busy / target)
        if not final:
            self._wait()
            self.window = time.monotonic()
            self.cpu = time.process_time()

    def synthesize(self, text: str, ref: str | None, lang: str) -> np.ndarray:
        # A completed part is cached before waiting for the next cache miss.
        self._wait()
        start = self.window = time.monotonic()
        self.cpu = time.process_time()
        before = self.slept
        _stage.budget = self
        try:
            wav = synth(text, ref, lang)
        finally:
            del _stage.budget
        if not len(wav):
            raise RuntimeError("empty Stage speech part")
        elapsed = time.monotonic() - start - (self.slept - before)
        self.work += elapsed
        self.recent = 0.5 * self.recent + 0.5 * elapsed / max(1, len(text))
        self.chars += len(text)
        self.remaining -= len(text)
        self.checkpoint(final=True)
        return wav


def read_line(text: str, ref: str | None, lang: str, budget: StageBudget | None = None) -> np.ndarray:
    """The line from an earlier attempt at this dub, or read now and kept."""
    generate = budget.synthesize if budget else synth
    if not _lines_dir:
        return generate(text, ref, lang)
    path = line_path(text, ref, lang)
    try:
        kept = np.load(path, allow_pickle=False)
        if budget is None or kept.size:
            if budget is not None:
                budget.remaining -= len(text)
            return kept
    except FileNotFoundError:
        pass
    except (OSError, ValueError, EOFError):
        print("a kept line was unreadable, reading it again")
    wav = generate(text, ref, lang)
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


_host = {"checked": 0.0, "resumed": 0.0}


def host_busy() -> bool:
    """Whether other work wants this machine. Unknown counts as no."""
    try:
        with open("/proc/meminfo") as f:
            free = next(int(line.split()[1]) for line in f if line.startswith("MemAvailable"))
        own = int(os.environ.get("DUB_CPU_THREADS", "2"))
        return free < HOST_FREE_KB or os.getloadavg()[0] - own > (os.cpu_count() or 1)
    except (OSError, StopIteration, ValueError):
        return False


def wait_for_host() -> None:
    now = time.monotonic()
    if now - _host["checked"] < 5 or now - _host["resumed"] < HOST_RUN_S:
        return
    _host["checked"] = now
    if not host_busy():
        return
    print("the machine is busy, waiting")
    while host_busy() and time.monotonic() - now < HOST_WAIT_S:
        time.sleep(5)
    _host["resumed"] = time.monotonic()


def make_room() -> None:
    step_aside()
    wait_for_host()
    budget = getattr(_stage, "budget", None)
    if budget is not None:
        budget.checkpoint()


# ───────────────────────────── one at a time ─────────────────────────────


def cache_path(*names: str) -> str | None:
    root = os.environ.get("XDG_CACHE_HOME")
    return os.path.join(root, *names) if root else None


@contextmanager
def video_turn():
    """Held by the video worker while it dubs. The kernel drops it with the
    process, so a crash never leaves it behind."""
    path = cache_path("video-dub.lock")
    lock = None
    try:
        if path:
            lock = open(path, "a")
            fcntl.flock(lock, fcntl.LOCK_EX)
    except OSError as e:
        print(f"video turn not held: {type(e).__name__}")
    try:
        yield
    finally:
        if lock:
            lock.close()


_video = {"checked": 0.0}


def let_videos_finish() -> None:
    """The stage worker's wait. A viewer sits in front of a video; a stage
    replay is an hour long and dubbed in the background."""
    now = time.monotonic()
    path = cache_path("video-dub.lock")
    if not path or now - _video["checked"] < 5:
        return
    _video["checked"] = now
    while time.monotonic() - now < VIDEO_WAIT_S:
        try:
            with open(path, "a") as lock:
                fcntl.flock(lock, fcntl.LOCK_SH | fcntl.LOCK_NB)
            return
        except BlockingIOError:
            time.sleep(5)
        except OSError:
            return


# ───────────────────────────── saved jobs ────────────────────────────────


def job_file(queue: str, job: dict) -> str | None:
    return cache_path("dub-jobs", queue, hashlib.sha256(str(job["dubId"]).encode()).hexdigest()[:32] + ".json")


def save_job(queue: str, job: dict) -> None:
    """Keep an accepted job until it is done. Every release restarts the
    worker, and the jobs it held used to be lost with it for six hours. The
    worker secret stays out of the file."""
    path = job_file(queue, job)
    if not path:
        return
    try:
        os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
        with open(path + ".part", "w") as f:
            json.dump({k: v for k, v in job.items() if k != "secret"}, f)
        os.replace(path + ".part", path)
    except OSError as e:
        print(f"job not kept: {type(e).__name__}")


def drop_job(queue: str, job: dict) -> None:
    path = job_file(queue, job)
    try:
        if path:
            with open(path) as f:
                # A newer attempt at the same dub may have taken its place.
                if json.load(f).get("jobId") != job.get("jobId"):
                    return
            os.remove(path)
    except (OSError, ValueError):
        pass


def saved_jobs(queue: str, secret: str) -> list[dict]:
    """Jobs a restart cut off, oldest first."""
    folder = cache_path("dub-jobs", queue)
    jobs = []
    for name in os.listdir(folder) if folder and os.path.isdir(folder) else []:
        if not name.endswith(".json"):
            continue
        path = os.path.join(folder, name)
        try:
            with open(path) as f:
                job = json.load(f)
        except (OSError, ValueError):
            continue
        job["resumes"] = int(job.get("resumes") or 0) + 1
        job["secret"] = secret
        if job["resumes"] > MAX_RESUMES or time.time() - float(job.get("acceptedAt") or 0) > KEEP_LINES_S:
            os.remove(path)
            # The service is starting: it must not wait on a slow answer.
            failed = {"ok": False, "error": "the worker kept stopping during this dub"}
            threading.Thread(target=report, args=(job, failed), daemon=True).start()
            continue
        save_job(queue, job)
        jobs.append(job)
    return sorted(jobs, key=lambda job: float(job.get("acceptedAt") or 0))


def synth(text: str, ref: str | None, lang: str) -> np.ndarray:
    global _token_range
    make_room()
    engine = tts()
    _token_range = token_range(text)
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


def speak(text: str, ref: str | None, lang: str, budget: StageBudget | None = None) -> np.ndarray:
    pause = np.zeros(int(0.12 * SR), dtype=np.float32)
    out: list[np.ndarray] = []
    for part in split_text(text):
        wav = read_line(part, ref, lang, budget)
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


def place_stage_lines(speech: np.ndarray, spans: list[tuple[int, int, int]], used: int) -> None:
    """Restore cue times, borrowing earlier silence only where the tail needs it."""
    # Speech starts packed at the front of the output. Moving backwards keeps
    # every destination at or after its source without another full track.
    gap = min(int(0.05 * SR), (len(speech) - used) // max(1, len(spans) - 1))
    end = len(speech)
    for i in reversed(range(len(spans))):
        offset, size, cue = spans[i]
        # Reserve space for every earlier clip, even with rounded cue times.
        start = max(offset + i * gap, min(cue, end - size))
        if start != offset:
            speech[start:start + size] = speech[offset:offset + size]
        # Outside the packed region the buffer is already silent.
        speech[start + size:min(end, used)] = 0
        end = start - gap
        speech[max(0, end):min(start, used)] = 0
    speech[:max(0, min(end, used))] = 0


def render(frames: int, lines: list[dict], refs: dict[str, str | None], lang: str, tmp: str,
           budget: StageBudget | None = None) -> tuple[np.ndarray, int]:
    speech = np.zeros(frames, dtype=np.float32)
    cursor = 0.0  # where the previous line actually ended, in seconds
    spoken = 0
    packed = 0
    spans: list[tuple[int, int, int]] = []

    for i, line in enumerate(lines):
        try:
            wav = speak(line["text"], refs.get(str(line.get("speaker") or "0")), lang, budget)
        except Exception as e:  # noqa: BLE001
            if budget is not None:
                raise
            # One unreadable line is a gap in the dub, not a lost dub.
            print(f"line {i} skipped: {type(e).__name__}: {e}")
            continue
        if not len(wav):
            if budget is not None:
                raise RuntimeError("empty Stage speech line")
            continue
        wav = level(wav)
        start = max(line["start"], cursor + 0.05)
        next_start = lines[i + 1]["start"] if i + 1 < len(lines) else frames / SR
        # The slot is the line's own span plus whatever silence follows it,
        # up to BORROW_S.
        allowed = max(0.6, (line["end"] - start) + min(BORROW_S, max(0.0, next_start - line["end"])))
        dur = len(wav) / SR
        if dur > allowed:
            factor = min(MAX_STRETCH, dur / allowed)
            if factor > 1.03:
                wav = stretch(wav, factor, tmp)
        a = int(start * SR)
        if budget is not None:
            if not len(wav) or packed + len(wav) > frames:
                # The job retains its line cache. Never publish partial audio.
                raise RuntimeError("Stage speech cannot fit within the recording at the allowed tempo")
            speech[packed:packed + len(wav)] = wav
            spans.append((packed, len(wav), a))
            packed += len(wav)
            cursor = (a + len(wav)) / SR
        else:
            b = min(len(speech), a + len(wav))
            if b <= a:
                break
            speech[a:b] += wav[: b - a]
            cursor = b / SR
        spoken += 1

    if spans:
        place_stage_lines(speech, spans, packed)

    # Avoid a recording-sized absolute value temporary and output copy.
    peak = max(float(speech.max()), -float(speech.min())) if frames else 0.0
    if peak > 0.95:
        speech *= 0.95 / peak
    return speech, spoken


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
        stage = job.get("sourceKind") == "stage"
        # ffmpeg extracts mono PCM. Seek only to the reference clips and
        # close the source before allocating the speech track.
        with sf.SoundFile(orig_path) as orig:
            if orig.samplerate != SR or orig.channels != 1:
                raise RuntimeError(f"expected mono {SR} Hz audio")
            frames = len(orig)
            if frames < SR:
                raise RuntimeError("audio too short")
            maximum = 7200 if stage else 900
            if frames > maximum * SR:
                raise RuntimeError("recording exceeds duration limit")

            refs = {}
            cloned = False
            for speaker in {str(s.get("speaker") or "0") for s in segments}:
                if stage and speaker not in job.get('cloneSpeakers', []):
                    refs[speaker] = None
                    continue
                sample_lines = [s for s in source_segments if str(s.get("speaker") or "0") == speaker]
                ref, kind = build_reference(orig, sample_lines, tmp)
                refs[speaker] = ref
                cloned = cloned or kind == "cloned"
        voice = "cloned" if cloned else "stock"
        lines = merge_lines(segments)
        budget = StageBudget(float(job.get("acceptedAt") or t0), lines, bool(job.get("resumes"))) if stage else None
        mix, spoken = render(frames, lines, refs, lang, tmp, budget)
        if spoken == 0:
            raise RuntimeError("nothing synthesised")

        mix_path = os.path.join(tmp, "mix.wav")
        out_path = os.path.join(tmp, "out.m4a")
        sf.write(mix_path, mix, SR)
        del mix
        sh("ffmpeg", "-y", "-v", "error", "-i", mix_path, "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", out_path)

        with open(out_path, "rb") as f:
            size = os.fstat(f.fileno()).st_size
            up = requests.put(
                upload_url(job, t0),
                data=f,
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
        "durationSeconds": frames / SR,
        "lines": spoken,
        "seconds": round(time.time() - t0, 1),
        "bytes": size,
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
