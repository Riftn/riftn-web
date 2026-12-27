"""Live clip job checks; the end-to-end grab and render run only where ffmpeg is installed."""
import os
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import live_clips

MASTER = """#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360
360p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=4000000,RESOLUTION=1920x1080
1080p/index.m3u8
"""

MEDIA = """#EXTM3U
#EXT-X-TARGETDURATION:2
#EXT-X-MEDIA-SEQUENCE:100
#EXT-X-MAP:URI="init.mp4"
#EXTINF:2.000,
seg100.m4s
#EXTINF:2.000,
seg101.m4s
#EXTINF:2.000,
https://other.cdn/seg102.m4s
"""


# What the live server serves: sound in a playlist of its own, the first
# minutes padded with gaps, the newest seconds only as pieces.
SPLIT_MASTER = """#EXTM3U
#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="audio2",AUTOSELECT=YES,DEFAULT=YES,URI="audio2_stream.m3u8?session=x"

#EXT-X-STREAM-INF:BANDWIDTH=1735825,CODECS="avc1.64001f,mp4a.40.2",RESOLUTION=1280x720,AUDIO="audio"
video1_stream.m3u8?session=x
"""

LOW_LATENCY = """#EXTM3U
#EXT-X-MEDIA-SEQUENCE:40
#EXT-X-MAP:URI="init.mp4?session=x"
#EXT-X-GAP
#EXTINF:2.00000,
gap.mp4
#EXTINF:2.00000,
seg41.mp4
#EXT-X-PART:DURATION=0.50000,URI="part1.mp4",INDEPENDENT=YES
#EXTINF:2.00000,
seg42.mp4
#EXT-X-PART:DURATION=0.50000,URI="part2.mp4",INDEPENDENT=YES
#EXT-X-PART:DURATION=0.40000,URI="part3.mp4"
#EXT-X-PRELOAD-HINT:TYPE=PART,URI="part4.mp4"
"""


class Response:
    def __init__(self, body: bytes, status: int = 200):
        self.body, self.status_code, self.ok = body, status, status < 400
        self.text = body.decode(errors="ignore")

    def raise_for_status(self):
        if not self.ok:
            raise live_clips.requests.HTTPError(str(self.status_code))

    def iter_content(self, _n):
        yield self.body

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class PlaylistTests(unittest.TestCase):
    def test_master_picks_highest_bandwidth(self):
        self.assertEqual(live_clips.parse_master(MASTER, "https://cdn/hls/x/index.m3u8"), ("https://cdn/hls/x/1080p/index.m3u8", None))

    def test_master_names_the_playlist_the_sound_is_in(self):
        self.assertEqual(
            live_clips.parse_master(SPLIT_MASTER, "https://live/abc-aac/index.m3u8"),
            ("https://live/abc-aac/video1_stream.m3u8?session=x", "https://live/abc-aac/audio2_stream.m3u8?session=x"),
        )

    def test_media_playlist_is_not_a_master(self):
        self.assertIsNone(live_clips.parse_master(MEDIA, "https://cdn/x.m3u8"))

    def test_media_resolves_init_and_segments(self):
        media = live_clips.parse_media(MEDIA, "https://cdn/hls/x/1080p/index.m3u8")
        self.assertEqual(media.init, "https://cdn/hls/x/1080p/init.mp4")
        self.assertEqual(media.segments[-1].url, "https://other.cdn/seg102.m4s")
        self.assertEqual([s.seq for s in media.segments], [100, 101, 102])
        self.assertEqual(sum(s.duration for s in media.segments), 6.0)

    def test_gaps_are_skipped_and_only_the_newest_pieces_kept(self):
        media = live_clips.parse_media(LOW_LATENCY, "https://live/a/video1_stream.m3u8")
        self.assertEqual([(s.seq, s.url) for s in media.segments], [(41, "https://live/a/seg41.mp4"), (42, "https://live/a/seg42.mp4")])
        self.assertEqual(media.parts, [(0.5, "https://live/a/part2.mp4"), (0.4, "https://live/a/part3.mp4")])

    def test_window_ends_now_or_where_the_viewer_rewound_to(self):
        segs = [live_clips.Segment(i, 2.0, f"s{i}") for i in range(10)]
        picked = lambda *a: [s.url for s in live_clips.window(segs, *a)]
        self.assertEqual(picked(5), ["s7", "s8", "s9"])
        self.assertEqual(len(picked(100)), 10)
        self.assertEqual(picked(4, 6), ["s5", "s6"])
        # Half way into a segment: the whole of it, so the moment itself is in.
        self.assertEqual(picked(4, 7), ["s5", "s6"])
        # Further back than is kept: the oldest there is.
        self.assertEqual(picked(4, 500), ["s0"])


class JobTests(unittest.TestCase):
    base = {"clipId": "c", "jobId": "j", "callbackUrl": "https://cb"}

    def test_valid_grab_and_render(self):
        self.assertTrue(live_clips.valid({**self.base, "kind": "grab", "hlsUrl": "https://h", "uploadUrl": "https://u", "path": "p"}))
        uploads = {k: {"url": "https://u", "path": k} for k in ("video", "poster", "card")}
        self.assertTrue(live_clips.valid({**self.base, "kind": "render", "sourceUrl": "https://s", "ass": "x", "uploads": uploads}))
        self.assertFalse(live_clips.valid({**self.base, "kind": "render", "sourceUrl": "https://s", "ass": "x", "uploads": {"video": uploads["video"]}}))
        self.assertFalse(live_clips.valid({**self.base, "kind": "other"}))

    def test_insecure_source_fails_and_reports(self):
        job = {**self.base, "kind": "grab", "hlsUrl": "http://insecure", "uploadUrl": "https://u", "path": "p", "secret": "s"}
        with patch.object(live_clips, "report") as report:
            result = live_clips.handler(job)
        self.assertFalse(result["ok"])
        self.assertEqual(report.call_args.args[1]["ok"], False)

    def test_render_refuses_out_of_range_windows(self):
        job = {**self.base, "kind": "render", "sourceUrl": "https://s", "ass": "x", "start": 0, "end": 120,
               "uploads": {k: {"url": "https://u", "path": k} for k in ("video", "poster", "card")}}
        with patch.object(live_clips, "report"):
            self.assertIn("out of range", live_clips.handler(job)["error"])


@unittest.skipUnless(shutil.which("ffmpeg"), "ffmpeg not installed")
class EndToEndTests(unittest.TestCase):
    """A real HLS stream made with ffmpeg, served through a mocked requests.get."""

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        subprocess.run([
            "ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=30", "-f", "lavfi", "-i", "sine=frequency=440",
            "-t", "12", "-c:v", "libx264", "-g", "60", "-c:a", "aac", "-f", "hls", "-hls_time", "2", "-hls_list_size", "0",
            os.path.join(self.dir, "index.m3u8"),
        ], check=True)
        self.puts = {}

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def get(self, url, **_kw):
        name = url.rsplit("/", 1)[-1]
        with open(os.path.join(self.dir, name), "rb") as f:
            return Response(f.read())

    def put(self, url, data=None, **_kw):
        self.puts[url] = data
        return Response(b"")

    def test_grab_then_render(self):
        self.grab_then_render(silent=False)

    def test_grab_then_render_without_audio(self):
        self.grab_then_render(silent=True)

    def grab_then_render(self, silent):
        with patch.object(live_clips.requests, "get", self.get), patch.object(live_clips.requests, "put", self.put), \
                tempfile.TemporaryDirectory() as tmp:
            grabbed = live_clips.grab({"hlsUrl": "https://cdn/live/index.m3u8", "maxSeconds": 8, "uploadUrl": "https://up/source", "path": "s.mp4"}, tmp)
            self.assertTrue(grabbed["ok"])
            self.assertGreaterEqual(grabbed["durationSeconds"], 7)
            source = os.path.join(tmp, "source.mp4")
            if silent:
                silent_source = os.path.join(tmp, "silent.mp4")
                live_clips.clips.sh("ffmpeg", "-v", "error", "-i", source, "-c:v", "copy", "-an", silent_source)
                source = silent_source

            uploads = {k: {"url": f"https://up/{k}", "path": k} for k in ("video", "poster", "card")}
            ass = "[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
            # render() takes an https URL; point ffmpeg at the local file instead.
            real_sh = live_clips.clips.sh

            def local_sh(*cmd, **kwargs):
                return real_sh(*(source if arg == "https://cdn/source.mp4" else arg for arg in cmd), **kwargs)

            with patch.object(live_clips.clips, "sh", local_sh), tempfile.TemporaryDirectory() as work:
                result = live_clips.render({"sourceUrl": "https://cdn/source.mp4", "start": 1.4, "end": 4.4, "ass": ass, "uploads": uploads}, work)
            self.assertTrue(result["ok"])
            self.assertEqual(set(self.puts), {"https://up/source", "https://up/video", "https://up/poster", "https://up/card"})
            self.assertTrue(self.puts["https://up/poster"][:2] == b"\xff\xd8")
            made = os.path.join(tmp, "made.mp4")
            with open(made, "wb") as f:
                f.write(self.puts["https://up/video"])
            size = live_clips.clips.sh("ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height", "-of", "csv=p=0", made)
            # As tall as the longest phones, so filling one never trims the stream's sides.
            self.assertEqual(size.strip(), "864,1920")


    def test_grab_keeps_the_sound_of_a_split_live_in_step(self):
        """Picture and sound in playlists of their own, as the live server has them."""
        for kind, args in (("video", ["-map", "0:v", "-c:v", "copy"]), ("audio", ["-map", "0:a", "-c:a", "copy", "-bsf:a", "aac_adtstoasc"])):
            subprocess.run([
                "ffmpeg", "-v", "error", "-copyts", "-i", os.path.join(self.dir, "index.m3u8"), *args, "-f", "hls", "-hls_time", "2", "-hls_list_size", "0",
                "-hls_segment_type", "fmp4", "-hls_fmp4_init_filename", f"{kind}-init.mp4", "-hls_segment_filename", os.path.join(self.dir, f"{kind}-%d.m4s"),
                os.path.join(self.dir, f"{kind}.m3u8"),
            ], check=True)
        with open(os.path.join(self.dir, "split.m3u8"), "w") as f:
            f.write(SPLIT_MASTER.replace("audio2_stream.m3u8?session=x", "audio.m3u8").replace("video1_stream.m3u8?session=x", "video.m3u8"))
        with patch.object(live_clips.requests, "get", self.get), patch.object(live_clips.requests, "put", self.put), tempfile.TemporaryDirectory() as tmp:
            live_clips.grab({"hlsUrl": "https://live/split.m3u8", "maxSeconds": 6, "uploadUrl": "https://up/s", "path": "s"}, tmp)
            streams = live_clips.clips.sh("ffprobe", "-v", "error", "-show_entries", "stream=codec_type,start_time", "-of", "csv=p=0", os.path.join(tmp, "source.mp4"))
        starts = {k: float(v) for k, v in (line.split(",") for line in streams.split())}
        self.assertEqual(set(starts), {"video", "audio"})
        self.assertLess(abs(starts["video"] - starts["audio"]), 0.1)


if __name__ == "__main__":
    unittest.main()
