"""One bounded worker, deployable on an existing host."""
import hashlib
import hmac
import os
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from threading import BoundedSemaphore, Condition, Lock

from fastapi import FastAPI, Header, HTTPException

import clips
import handler as dubs
import live_clips
from handler import handler

# Which files this worker started with, so a release can be checked from outside.
HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = hashlib.sha256()
for name in ("server.py", "handler.py", "clips.py", "live_clips.py"):
    with open(os.path.join(HERE, name), "rb") as file:
        BUILD.update(file.read())
BUILD = BUILD.hexdigest()[:12]

@asynccontextmanager
async def lifespan(_):
    carry_on()
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
# One dub renders at a time. A couple more wait their turn here rather than
# being turned away; past that the caller keeps the rest in its own line.
DUB_QUEUE = max(0, int(os.environ.get("DUB_QUEUE", "2")))
slots = BoundedSemaphore(1 + DUB_QUEUE)
executor = ThreadPoolExecutor(max_workers=1)
held = 0
held_lock = Lock()


def hold(change: int) -> None:
    global held
    with held_lock:
        held += change
# Stage clips are ffmpeg only and run on their own thread, one at a time, with
# room for one more stage to wait its turn.
clip_slots = BoundedSemaphore(2)
clip_executor = ThreadPoolExecutor(max_workers=1)
# Live clips: a grab is a few seconds of downloads, a render up to a minute of
# ffmpeg. Two renders at a time, a short line behind them; a viewer waits on
# these. Grabs have a line of their own: behind two renders, the moment someone
# clipped would have moved on by the time its turn came.
live_clip_slots = {"grab": BoundedSemaphore(8), "render": BoundedSemaphore(6)}
live_clip_executors = {"grab": ThreadPoolExecutor(max_workers=3), "render": ThreadPoolExecutor(max_workers=2)}
# Dubs and clips share one CPU allowance, and a dub uses all of it for many
# minutes: a 60 second clip took nearly five minutes next to one. Someone is
# watching a clip being cut and nobody is watching a dub, so the dub stops
# until the clip is done. A run of cutting longer than this no longer holds it.
DUB_WAIT_S = 600
cutting = 0
cutting_since = 0.0
cutting_changed = Condition()


def cut_count(change: int) -> None:
    global cutting, cutting_since
    with cutting_changed:
        if cutting == 0:
            cutting_since = time.monotonic()
        cutting += change
        cutting_changed.notify_all()


def let_clips_finish() -> None:
    if cutting == 0:
        return
    with cutting_changed:
        left = cutting_since + DUB_WAIT_S - time.monotonic()
        cutting_changed.wait_for(lambda: cutting == 0, timeout=max(0.0, left))


dubs.step_aside = let_clips_finish


@app.get("/")
def health():
    # dubFree lets the caller skip handing over a dub that would only bounce.
    return {
        "service": "video-dubs",
        "build": BUILD,
        "provider": "chatterbox-multilingual-v3",
        "dubFree": max(0, 1 + DUB_QUEUE - held),
        "clips": True,
        "liveClips": True,
    }


def authorized(authorization: str) -> str:
    secret = os.environ.get("DUB_WORKER_SECRET", "")
    if not secret or not hmac.compare_digest(authorization, f"Bearer {secret}"):
        raise HTTPException(403, "Forbidden")
    return secret


def run(job):
    try:
        with dubs.video_turn():
            handler({"input": job})
        dubs.drop_job("video", job)
    finally:
        hold(-1)
        try:
            # The next dub in line reuses the model.
            if held == 0:
                dubs.let_go()
        finally:
            slots.release()


def run_live_clip(job):
    waited_on = job["kind"] == "render"
    if waited_on:
        cut_count(1)
    try:
        live_clips.handler(job)
    finally:
        if waited_on:
            cut_count(-1)
        live_clip_slots[job["kind"]].release()


def run_clips(job):
    try:
        clips.handler(job)
    finally:
        clip_slots.release()


@app.post("/jobs", status_code=202)
def submit(body: dict, authorization: str = Header(default="")):
    secret = authorized(authorization)
    job = body.get("input") or {}
    if not all(job.get(k) for k in ("dubId", "jobId", "lang", "videoUrl", "uploadUrl", "callbackUrl", "path")):
        raise HTTPException(400, "Incomplete job")
    if not slots.acquire(blocking=False):
        raise HTTPException(503, "Worker busy", headers={"Retry-After": "60"})
    job["secret"] = secret
    # The upload URL ages from now, not from when the render starts.
    job["acceptedAt"] = time.time()
    dubs.save_job("video", job)
    start(job)
    return {"id": job["jobId"]}


def start(job):
    hold(1)
    try:
        executor.submit(run, job)
    except Exception:
        hold(-1)
        slots.release()
        raise


def carry_on():
    """Pick up the dubs the last restart cut off."""
    for job in dubs.saved_jobs("video", os.environ.get("DUB_WORKER_SECRET", "")):
        if not slots.acquire(blocking=False):
            break
        start(job)


@app.post("/clips", status_code=202)
def submit_clips(body: dict, authorization: str = Header(default="")):
    secret = authorized(authorization)
    job = body.get("input") or {}
    if not job.get("stageId") or not job.get("recordingUrl") or not job.get("callbackUrl") or not clips.valid_clips(job):
        raise HTTPException(400, "Incomplete job")
    if not clip_slots.acquire(blocking=False):
        raise HTTPException(503, "Worker busy", headers={"Retry-After": "300"})
    job["secret"] = secret
    try:
        clip_executor.submit(run_clips, job)
    except Exception:
        clip_slots.release()
        raise
    return {"id": job["stageId"]}


@app.post("/live-clips", status_code=202)
def submit_live_clip(body: dict, authorization: str = Header(default="")):
    secret = authorized(authorization)
    job = body.get("input") or {}
    if not live_clips.valid(job):
        raise HTTPException(400, "Incomplete job")
    kind = job["kind"]
    if not live_clip_slots[kind].acquire(blocking=False):
        raise HTTPException(503, "Worker busy", headers={"Retry-After": "30"})
    job["secret"] = secret
    try:
        live_clip_executors[kind].submit(run_live_clip, job)
    except Exception:
        live_clip_slots[kind].release()
        raise
    return {"id": job["jobId"]}
