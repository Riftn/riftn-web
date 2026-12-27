---
title: DeHub video dubs
sdk: docker
app_port: 7860
---

# Video dubbing

Chatterbox Multilingual v3 reads translated transcript segments using a sample
of each identified speaker. The cached AAC contains speech only. Web and mobile
play it alongside the video, with independent voice and original-volume controls.
Original volume stays constant between lines. If a speaker has under three
seconds of usable lines, the worker uses its stock voice. No database
credentials reach the worker.

One dub renders at a time and `DUB_QUEUE` more (default 2) wait inside the
worker. Past that the worker answers 503 and the Edge Function keeps the row
in its own line: `pending` with an attempt time, no attempt spent. Each time
the worker reports a dub finished the function sends the next ones, shortest
video first, so the line drains without a cron. A render that outlives its
two-hour upload URL asks the function for a new one before uploading.

## Memory, speed and sharing the host

- The voice model is loaded one part at a time and its speech half is packed to
  8 bits. The sound half uses the two-step decoder from
  `ResembleAI/chatterbox-turbo` (about 1 GB, downloaded on the first render).
  A loaded worker holds about 2 GB of its own memory; the rest it shows is the
  model files, which the system can take back.
- The text is taken in at full precision and only the speech is written with the
  packed weights. Packing both makes the voice slur and slow down.
- oneDNN is off on CPU: its cache grew with every new line length.
- A line that babbles on or stops too early is read again, up to three times.
- Accepted jobs are kept in `$XDG_CACHE_HOME/dub-jobs` until they are reported,
  so a restart picks them up again. The shared secret is never written there.
  After three restarts a job is reported as failed.
- A render pauses while the host is short of CPU or memory, for
  up to ten minutes at a time. A stage dub waits while a video dub renders, so
  only one of the two is ever working.

## Existing server deployment

The existing backend host can run the worker in `/srv/dehub-dub/app` with an
isolated `/srv/dehub-dub/venv`. Install CPU torch/torchaudio before the pinned
requirements, using the same versions/index as the Dockerfile. The checked-in
systemd unit runs as a dedicated user, on loopback only, capped at two CPUs and
6 GB RAM with lower scheduling priority. Keep `DUB_CPU_THREADS` equal to the
CPU cap: more threads than cores makes the render slower, not faster. Install `nginx-location.conf` as an
include in the existing TLS server block, validate nginx, then reload it.

The service reads the existing shared worker secret from `/etc/dehub-dub.env`
(root-owned, mode 0600). Set the service-only `video_dub_worker.worker_url` to
`https://live.dehub.io/internal/video-dubs/jobs`; the Edge Function reads
that row when environment overrides are absent. Apply the HTTP configuration
migration before deploying the function. Keep the sweep cron disabled.

## Hosting

The Dockerfile targets CPU and serves one job at a time on port 7860. It can run
on existing compute or a Hugging Face Docker Space if the account's plan allows it.
Copy this directory to the Space root. Set its `DUB_WORKER_SECRET` secret and
set these backend secrets:

```
DUB_WORKER_URL=https://<host>/jobs
DUB_WORKER_SECRET=<same random secret>
```

Do not publish secrets in the repository. Requests require the shared secret;
downloads and reference audio stay in a temporary directory removed after each
job. Only public videos enter the shared public audio cache. Callback results
must match both the dub and the current job ID, with a separate upload path per
attempt. Concurrent viewer requests claim a row before dispatching work.

Chatterbox has no per-character licence fee. Hosting has separate requirements;
the current Hugging Face signup requires a paid plan for Docker Spaces. Reuse
existing compute where possible. First renders can be slow and idle hosts may sleep. No
latency or throughput has been established for this deployment. The first job
downloads the weights; subsequent jobs reuse them. Device speech remains the
fallback while a render is pending or the host is unavailable. Finished audio
is shared by subsequent viewers on both platforms.

The existing RunPod adapter is also supported with a suitable CUDA image and
`python handler.py` as its command. It requires `RUNPOD_API_KEY` and
`RUNPOD_DUB_ENDPOINT_ID`; this is an optional paid host, not the default Docker
deployment. Do not enable the disabled sweep cron for this rollout.

## Stage speech

Stage replay accepts the same timed translations as video playback. Device
speech follows the selected transcript language immediately; public stages can
also request a shared speaker-voice AAC track. The stage queue runs in
`dehub-stage-media.service`, separately from the video service so a release
does not interrupt an existing render. It reuses the current environment and
model cache. Install `stage-nginx-location.conf` in the existing TLS server
block. Its `/recordings` route converts legacy WebM/AAC to seekable AAC/M4A;
its `/stage-jobs` route accepts stage replay jobs. Originals are retained.

Stage renders are requested per selected language, with no new sweep or cron.
Device speech remains available while the cached render is pending. A device
without a voice waits for cached audio rather than labelling original speech
as a dub.

Stage voice pickers request Google Chirp 3 HD through the existing speech
endpoints. Set backend secret `GOOGLE_TTS_SERVICE_ACCOUNT_JSON` to the JSON key
of a dedicated Google Cloud service account allowed to use Text-to-Speech.
The backend exchanges signed assertions for short-lived OAuth tokens and caches
them until shortly before expiry. Credentials remain in backend secrets. Deploy `elevenlabs-voices`
and `elevenlabs-tts` after applying `20261008140000_chirp_speech_budget.sql`.
Existing custom voices retain their ownership checks and original provider.

The shared database reserves characters atomically before each Chirp call and
stops at 1,000,000 per billing month. Failed or uncertain calls remain counted;
there is no automatic paid fallback after that cap. This counter covers this
application, not unrelated use of the same Google Cloud project. Before the
Google secret is configured, the picker retains the existing voice catalogue
and logs the fallback reason. Google API errors are surfaced to the caller.

## Verification

Cloud CI tests speech-only output, per-speaker references and callback attempt
identity without downloading weights. Deployment still requires a real public
video render and an authenticated stage speech request on production. Confirm
the cached voice follows pause, seek, mute and playback speed on web/mobile,
and that each volume slider affects only its own track.

## Stage clips

The same service renders vertical shorts from finished public Stages
(`clips.py`, `POST /clips`). The `stage-clips` Edge Function picks up to three
30-60 s highlights from the transcript, writes each clip's captions, DeHub
watermark and end card as an ASS overlay, and sends one job per stage. The
worker cuts each window, builds a 1080x1920 frame (the stage video over a
blurred copy, or for audio-only stages the cover or host avatar with a
waveform), burns in the overlay and uploads the MP4 through a signed URL to
the public `stage-clips` bucket. Clips run on their own thread, one stage at a
time with one waiting, so they never take the dub slot.

No new secret: the function reuses `DUB_WORKER_SECRET` and derives the route
from the dub worker URL (`…/jobs` becomes `…/clips`); set
`STAGE_CLIP_WORKER_URL` to point elsewhere. The image needs
`fonts-dejavu-core` next to ffmpeg; on the existing host install it with apt.
Finished clips are queued for the brand accounts as `stage_clip` posts that
wait for an admin.

## Live clips

Viewer clips and streamer highlights from live video streams
(`live_clips.py`, `POST /live-clips`), driven by the `live-clips` Edge
Function. Two job kinds:

- `grab`: while a stream is live, download the newest segments of its HLS
  playlist (up to 90 s, whatever the CDN still holds), join them and remux to
  one MP4 with no re-encode. That file is what the clipper trims.
- `render`: cut 3-60 s out of the grabbed MP4 or the stream's replay, fit it to
  1080x1920 over a blurred copy, burn in the watermark and end card (same ASS
  overlay as Stage clips), and upload the MP4, a poster frame and a 1200x630
  share card through signed URLs to the public `live-clips` bucket.

Two jobs run at a time on their own thread, with a short line behind them.
Same secret, and the route is derived the same way (`…/jobs` becomes
`…/live-clips`); `LIVE_CLIP_WORKER_URL` overrides. The existing nginx location
already forwards it. To deploy on the existing host, copy `live_clips.py` and
`server.py` into `/srv/dehub-dub/app` and restart `dehub-dub`; `GET /` then
answers `"liveClips": true`.
