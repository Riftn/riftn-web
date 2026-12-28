"""The dub line: a few jobs wait inside the worker, the rest are turned away."""
import os
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import MagicMock, patch

sys.modules.setdefault('torch', MagicMock())
from fastapi.testclient import TestClient

import server

JOB = {'dubId': 'dub', 'lang': 'es', 'videoUrl': 'https://example.test/v.mp4', 'uploadUrl': 'https://example.test/up',
       'callbackUrl': 'https://example.test/cb', 'path': 'dub/job.m4a'}


class DubLineTests(unittest.TestCase):
    def test_jobs_wait_their_turn_and_only_the_overflow_is_refused(self):
        places = 1 + server.DUB_QUEUE
        release = threading.Event()
        seen = []

        def render(event):
            seen.append(event['input'])
            release.wait(5)

        with patch.dict(os.environ, {'DUB_WORKER_SECRET': 'secret'}), patch.object(server, 'handler', side_effect=render):
            client = TestClient(server.app)
            auth = {'Authorization': 'Bearer secret'}
            codes = [
                client.post('/jobs', json={'input': {**JOB, 'jobId': f'job-{i}'}}, headers=auth).status_code
                for i in range(places + 1)
            ]
            self.assertEqual(codes, [202] * places + [503])
            self.assertEqual(client.get('/').json()['dubFree'], 0)
            release.set()
            server.executor.submit(lambda: None).result(5)
            self.assertEqual(client.get('/').json()['dubFree'], places)
        self.assertEqual([job['jobId'] for job in seen], [f'job-{i}' for i in range(places)])
        self.assertTrue(all(job['acceptedAt'] > 0 and job['secret'] == 'secret' for job in seen))

    def test_a_dub_waits_while_a_clip_is_cut(self):
        started, finish, line_read = threading.Event(), threading.Event(), threading.Event()

        def cut(job):
            started.set()
            finish.wait(5)

        def read_line():
            server.dubs.step_aside()
            line_read.set()

        slot = server.live_clip_slots['render']
        slot.acquire()
        with patch.object(server.live_clips, 'handler', side_effect=cut):
            clip = threading.Thread(target=server.run_live_clip, args=({'kind': 'render'},))
            clip.start()
            self.assertTrue(started.wait(5))
            line = threading.Thread(target=read_line)
            line.start()
            self.assertFalse(line_read.wait(0.2))
            finish.set()
            self.assertTrue(line_read.wait(5))
            clip.join(5)
            line.join(5)
        self.assertEqual(server.cutting, 0)

    def test_a_stuck_clip_does_not_hold_a_dub_for_good(self):
        server.cut_count(1)
        try:
            with patch.object(server, 'DUB_WAIT_S', 0.05):
                begun = time.monotonic()
                for _ in range(20):
                    server.dubs.step_aside()
            self.assertLess(time.monotonic() - begun, 1)
        finally:
            server.cut_count(-1)

    def test_the_voice_model_makes_room_in_the_middle_of_a_line(self):
        engine = MagicMock(sr=server.dubs.SR)
        with patch.object(server.dubs, 'load_engine', return_value=engine), patch.object(server.dubs, '_tts', None):
            server.dubs.tts()
        hook = engine.t3.tfmr.register_forward_pre_hook.call_args.args[0]
        with patch.object(server.dubs, 'step_aside') as step_aside:
            step_aside.return_value = None
            # Anything a pre-hook returns replaces the model's input.
            self.assertTrue(engine.t3.tfmr.register_forward_pre_hook.call_args.kwargs['with_kwargs'])
            self.assertIsNone(hook('module', (), {}))
        step_aside.assert_called_once()

    def test_the_model_goes_only_when_no_dub_is_waiting(self):
        for waiting, calls in ((1, 0), (0, 1)):
            server.slots.acquire()
            server.hold(1 + waiting)
            with patch.object(server, 'handler', side_effect=RuntimeError), patch.object(server.dubs, 'let_go') as let_go:
                with self.assertRaises(RuntimeError):
                    server.run({})
            server.hold(-waiting)
            self.assertEqual(let_go.call_count, calls)
        self.assertEqual(server.held, 0)

    def test_a_restart_carries_on_with_the_dubs_it_cut_off(self):
        job = {'jobId': 'one', **JOB}
        with tempfile.TemporaryDirectory() as cache, patch.dict(os.environ, {'DUB_WORKER_SECRET': 'secret', 'XDG_CACHE_HOME': cache}):
            with patch.object(server, 'start'):
                response = TestClient(server.app).post('/jobs', json={'input': job}, headers={'Authorization': 'Bearer secret'})
            server.slots.release()
            self.assertEqual(response.status_code, 202)
            seen = []
            with patch.object(server, 'handler', side_effect=lambda event: seen.append(event['input'])):
                with TestClient(server.app):
                    server.executor.submit(lambda: None).result(5)
                self.assertEqual([(j['jobId'], j['secret']) for j in seen], [('one', 'secret')])
                with TestClient(server.app):
                    server.executor.submit(lambda: None).result(5)
            self.assertEqual(len(seen), 1)
        self.assertEqual(server.held, 0)

    def test_letting_go_drops_the_model(self):
        with patch.object(server.dubs, '_tts', MagicMock()):
            server.dubs._voices['a.wav'] = 'learned'
            server.dubs.let_go()
            self.assertIsNone(server.dubs._tts)
            self.assertEqual(server.dubs._voices, {})

    def test_health_names_the_files_it_runs(self):
        self.assertRegex(TestClient(server.app).get('/').json()['build'], r'^[0-9a-f]{12}$')

    def test_grabbing_a_live_does_not_hold_up_a_dub(self):
        server.live_clip_slots['grab'].acquire()
        with patch.object(server.live_clips, 'handler', side_effect=lambda job: self.assertEqual(server.cutting, 0)):
            server.run_live_clip({'kind': 'grab'})

    def test_jobs_need_the_worker_secret(self):
        with patch.dict(os.environ, {'DUB_WORKER_SECRET': 'secret'}):
            response = TestClient(server.app).post('/jobs', json={'input': {**JOB, 'jobId': 'job'}})
        self.assertEqual(response.status_code, 403)


if __name__ == '__main__':
    unittest.main()
