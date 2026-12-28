"""Exercise timing and voice isolation without downloading speech weights."""
import os
import sys
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import numpy as np

try:
    import torch
except ImportError:
    torch = sys.modules.setdefault('torch', MagicMock())
import handler


class DubTests(unittest.TestCase):
    def test_original_audio_never_enters_dub_track(self):
        original = np.full(handler.SR * 5, 0.8, dtype=np.float32)
        lines = [{'start': 1, 'end': 2, 'text': 'Hello', 'speaker': 'a'}]
        with patch.object(handler, 'synth', return_value=np.full(handler.SR, 0.25, dtype=np.float32)):
            speech, spoken = handler.render(len(original), lines, {'a': 'speaker.wav'}, 'en', '')
        self.assertEqual(spoken, 1)
        self.assertTrue(np.all(speech[:handler.SR] == 0))
        self.assertTrue(np.all(speech[2 * handler.SR:] == 0))
        self.assertAlmostEqual(float(speech[handler.SR]), handler.TARGET_RMS, places=4)

    def test_quiet_and_loud_lines_land_at_one_level(self):
        quiet = handler.level(np.full(handler.SR, 0.03, dtype=np.float32))
        loud = handler.level(np.full(handler.SR, 0.6, dtype=np.float32))
        self.assertAlmostEqual(float(quiet[100]), float(loud[100]), places=4)

    def test_one_unreadable_line_does_not_lose_the_dub(self):
        lines = [{'start': 0, 'end': 1, 'text': 'bad', 'speaker': 'a'}, {'start': 2, 'end': 3, 'text': 'good', 'speaker': 'a'}]
        voices = [IndexError('index out of range in self'), np.full(handler.SR // 2, 0.2, dtype=np.float32)]
        with patch.object(handler, 'synth', side_effect=voices):
            _, spoken = handler.render(handler.SR * 4, lines, {'a': None}, 'en', '')
        self.assertEqual(spoken, 1)

    def test_long_text_is_read_in_sentences(self):
        text = ' '.join(['This is one sentence of the passage.'] * 20)
        parts = handler.split_text(text)
        self.assertGreater(len(parts), 1)
        self.assertTrue(all(len(part) <= handler.MAX_LINE_CHARS for part in parts))
        self.assertEqual(' '.join(parts), text)
        self.assertEqual(handler.split_text('Short line.'), ['Short line.'])

    def test_voice_is_learned_once_per_sample(self):
        engine = MagicMock()
        spoken = engine.generate.return_value.squeeze.return_value.detach.return_value.cpu.return_value.numpy.return_value
        spoken.astype.return_value = np.full(handler.SR // 4, 0.2, dtype=np.float32)
        handler._voices.clear()
        with patch.object(handler, 'tts', return_value=engine):
            handler.synth('one', 'a.wav', 'es')
            handler.synth('two', 'a.wav', 'es')
            handler.synth('three', 'b.wav', 'es')
        self.assertEqual(engine.prepare_conditionals.call_count, 2)
        self.assertNotIn('audio_prompt_path', engine.generate.call_args.kwargs)
        handler._voices.clear()

    def test_each_speaker_uses_their_own_reference(self):
        lines = [{'start': 0, 'end': 1, 'text': 'Hi', 'speaker': 'a'}, {'start': 2, 'end': 3, 'text': 'Hi', 'speaker': 'b'}]
        with patch.object(handler, 'synth', return_value=np.zeros(100)) as synth:
            handler.render(handler.SR * 4, lines, {'a': 'a.wav', 'b': 'b.wav'}, 'es', '')
        self.assertEqual([call.args[1] for call in synth.call_args_list], ['a.wav', 'b.wav'])

    def test_insufficient_attributable_speech_uses_stock(self):
        with tempfile.TemporaryDirectory() as tmp:
            path, voice = handler.build_reference(np.ones(handler.SR * 20), [{'start': 1, 'end': 2}], tmp)
        self.assertIsNone(path)
        self.assertEqual(voice, 'stock')

    def test_a_few_short_lines_are_enough_to_copy_a_voice(self):
        lines = [{'start': 1, 'end': 2.6}, {'start': 4, 'end': 5.1}, {'start': 7, 'end': 7.8}]
        with tempfile.TemporaryDirectory() as tmp:
            path, voice = handler.build_reference(np.ones(handler.SR * 20, dtype=np.float32), lines, tmp)
            self.assertIsNotNone(path)
        self.assertEqual(voice, 'cloned')

    def test_long_reference_reads_only_the_audible_window(self):
        frames = int(handler.REF_TARGET_S * handler.SR)
        source = MagicMock()
        source.__len__.return_value = 7200 * handler.SR
        source.read.side_effect = lambda count, dtype: np.full(count, 0.5, dtype=dtype)
        with tempfile.TemporaryDirectory() as tmp:
            path, kind = handler.build_reference(source, [{'start': 2, 'end': 7200}], tmp)
            sample = handler.read_wav(path)
        source.seek.assert_called_once_with(2 * handler.SR)
        source.read.assert_called_once_with(frames, dtype='float32')
        self.assertEqual(kind, 'cloned')
        self.assertEqual(len(sample), frames)
        self.assertEqual(sample[0], 0)
        self.assertAlmostEqual(sample[-1], 0.9, places=4)

    def test_mix_normalizes_in_the_original_buffer(self):
        track = np.zeros(handler.SR * 3, dtype=np.float32)
        lines = [{'start': 1, 'end': 2, 'text': 'one'}]
        with patch.object(handler.np, 'zeros', return_value=track), \
                patch.object(handler, 'speak', return_value=np.full(handler.SR, -2, dtype=np.float32)), \
                patch.object(handler, 'level', side_effect=lambda wav: wav):
            mix, count = handler.render(len(track), lines, {}, 'en', '')
        self.assertIs(mix, track)
        self.assertEqual(count, 1)
        self.assertAlmostEqual(float(mix.min()), -0.95)

    def test_long_render_renews_its_upload_url(self):
        job = {'uploadUrl': 'https://example.test/old', 'callbackUrl': 'https://example.test/callback', 'dubId': 'dub', 'jobId': 'attempt', 'secret': 'test', 'acceptedAt': 0}
        fresh = MagicMock(ok=True)
        fresh.json.return_value = {'uploadUrl': 'https://example.test/new'}
        with patch.object(handler.requests, 'post', return_value=fresh) as post:
            self.assertEqual(handler.upload_url(job, 0), 'https://example.test/new')
        self.assertEqual(post.call_args.kwargs['json']['action'], 'upload')
        with patch.object(handler.requests, 'post', return_value=MagicMock(ok=False, status_code=403)):
            self.assertEqual(handler.upload_url(job, 0), 'https://example.test/old')
        with patch.object(handler.requests, 'post') as post:
            self.assertEqual(handler.upload_url({**job, 'acceptedAt': handler.time.time()}, 0), 'https://example.test/old')
        post.assert_not_called()

    def test_short_lines_do_not_merge_across_speakers(self):
        lines = [{'start': 0, 'end': 1, 'text': 'one', 'speaker': 'a'}, {'start': 1.1, 'end': 2, 'text': 'two', 'speaker': 'b'}]
        self.assertEqual(len(handler.merge_lines(lines)), 2)

    def test_callback_identifies_the_attempt(self):
        job = {'callbackUrl': 'https://example.test/callback', 'dubId': 'dub', 'jobId': 'attempt', 'secret': 'test'}
        with patch.object(handler.requests, 'post', return_value=MagicMock(ok=True)) as post:
            handler.report(job, {'ok': True, 'path': 'dub/attempt.m4a'})
        self.assertEqual(post.call_args.kwargs['json']['jobId'], 'attempt')


class LineLengthTests(unittest.TestCase):
    STOP = 9

    def read(self, *tries):
        tries = [np.array([t]) for t in tries]
        engine = MagicMock(side_effect=tries)
        with patch.object(handler, '_token_range', (4, 50)):
            return handler.bounded(engine, self.STOP)(temperature=1), engine

    def test_a_line_that_babbles_or_stops_early_is_read_again(self):
        good = [1, 2, 3, 4, self.STOP]
        tokens, engine = self.read([1] * 50, [1, self.STOP], good)
        self.assertEqual(tokens.tolist(), [good])
        self.assertEqual(engine.call_count, 3)
        self.assertEqual(engine.call_args.kwargs, {'temperature': 1, 'max_new_tokens': 50})

    def test_the_longest_finished_try_is_kept(self):
        tokens, _ = self.read([1, self.STOP], [1, 2, self.STOP], [1] * 50)
        self.assertEqual(tokens.tolist(), [[1, 2, self.STOP]])

    def test_a_line_that_never_ends_is_left_out(self):
        with self.assertRaises(RuntimeError):
            self.read([1] * 50, [1] * 50, [1] * 50)

    def test_the_range_holds_lines_the_model_read_well(self):
        # Speech tokens measured on clean readings of each line.
        for text, tokens in (
            ('每个人都必须通过它，当然因为你穿过它，你进入了一个平行的世界。', (117, 157)),
            ('来吧，拿去吧。', (39, 64)),
            ('आज की यह युवा पीढ़ी खो गई है।', (60, 72)),
            ('شكراً لصبركم، وشكراً لوجودكم هنا اليوم معنا.', (105, 127)),
            ('忍耐強く待ってくれてありがとうございます。また会いましょう。', (95, 117)),
            ('Danke, dass Sie hier sind. Wir sehen uns auf der anderen Seite.', (82, 106)),
            ('The other day I read a phrase that fascinated me, and it went more or less like this.', (95, 125)),
        ):
            least, most = handler.token_range(text)
            self.assertLess(least, tokens[0], text)
            self.assertGreater(most, tokens[1] * 1.3, text)


class SharingTests(unittest.TestCase):
    def setUp(self):
        cache = tempfile.TemporaryDirectory()
        self.addCleanup(cache.cleanup)
        env = patch.dict(os.environ, {'XDG_CACHE_HOME': cache.name})
        env.start()
        self.addCleanup(env.stop)
        handler._host.update(checked=-1e9, resumed=-1e9)
        handler._video.update(checked=-1e9)

    def test_a_dub_waits_for_a_busy_machine_but_not_for_good(self):
        with patch.object(handler, 'host_busy', side_effect=[True, True, False]), patch.object(handler.time, 'sleep') as sleep:
            handler.wait_for_host()
        self.assertEqual(sleep.call_count, 1)
        handler._host.update(checked=-1e9, resumed=-1e9)
        with patch.object(handler, 'host_busy', return_value=True), patch.object(handler, 'HOST_WAIT_S', 0), patch.object(handler.time, 'sleep'):
            handler.wait_for_host()
            handler._host['checked'] = -1e9
            with patch.object(handler, 'host_busy') as again:
                handler.wait_for_host()
            again.assert_not_called()

    def test_a_stage_waits_while_a_video_is_dubbed(self):
        held = []

        def sleep(_):
            held.append(True)
            turn.__exit__(None, None, None)

        turn = handler.video_turn()
        turn.__enter__()
        with patch.object(handler.time, 'sleep', side_effect=sleep):
            handler.let_videos_finish()
            handler._video['checked'] = -1e9
            handler.let_videos_finish()
        self.assertEqual(held, [True])

    def test_a_saved_job_keeps_no_secret_and_gives_up_in_the_end(self):
        job = {'dubId': 'dub', 'jobId': 'one', 'secret': 'hidden', 'acceptedAt': handler.time.time()}
        handler.save_job('video', job)
        with open(handler.job_file('video', job)) as f:
            self.assertNotIn('hidden', f.read())
        handler.drop_job('video', {**job, 'jobId': 'older'})
        with patch.object(handler, 'report') as report:
            for _ in range(handler.MAX_RESUMES):
                self.assertEqual([j['jobId'] for j in handler.saved_jobs('video', 'hidden')], ['one'])
            report.assert_not_called()
            self.assertEqual(handler.saved_jobs('video', 'hidden'), [])
            for thread in handler.threading.enumerate():
                if thread.daemon and thread._target is report:
                    thread.join(5)
            report.assert_called_once()
        self.assertEqual(handler.saved_jobs('video', 'hidden'), [])


class StageCacheTests(unittest.TestCase):
    def test_only_new_cpu_stage_attempts_replace_the_cache(self):
        model = SimpleNamespace(config=SimpleNamespace(model_type='llama', num_hidden_layers=1))
        cpu = SimpleNamespace(device=SimpleNamespace(type='cpu'))
        gpu = SimpleNamespace(device=SimpleNamespace(type='cuda'))
        with patch.object(handler, 'make_room') as schedule:
            for stage, inputs, enabled, existing in [
                (None, cpu, True, None), (object(), gpu, True, None),
                (object(), cpu, False, None), (object(), cpu, True, object()),
            ]:
                kwargs = dict(inputs_embeds=inputs, use_cache=enabled, past_key_values=existing)
                with patch.object(handler._stage, 'budget', stage, create=True):
                    handler.stage_forward(model, (), kwargs)
                self.assertIs(kwargs['past_key_values'], existing)
            with patch.dict(sys.modules, transformers=SimpleNamespace(__version__='unknown')), \
                    patch.object(handler._stage, 'budget', object(), create=True):
                kwargs = dict(inputs_embeds=cpu, use_cache=True)
                handler.stage_forward(model, (), kwargs)
                self.assertNotIn('past_key_values', kwargs)
            self.assertEqual(schedule.call_count, 5)

    @unittest.skipIf(isinstance(torch, MagicMock), 'requires CPU torch')
    def test_decoder_is_bit_exact_across_growth_and_retry(self):
        try:
            import transformers
        except ImportError:
            self.skipTest('requires speech dependencies')
        if transformers.__version__ != '5.2.0':
            self.skipTest('requires pinned speech dependencies')
        from transformers import LlamaConfig, LlamaModel

        previous = torch.get_num_threads()
        self.addCleanup(torch.set_num_threads, previous)
        torch.set_num_threads(1)
        with torch.random.fork_rng(devices=[]), torch.inference_mode(), patch.object(handler, 'make_room'):
            torch.manual_seed(42)
            model = LlamaModel(LlamaConfig(vocab_size=8, hidden_size=64, intermediate_size=128,
                                           num_hidden_layers=2, num_attention_heads=2,
                                           num_key_value_heads=2, attn_implementation='sdpa')).eval()
            model.register_forward_pre_hook(handler.stage_forward, with_kwargs=True)
            steps = [torch.randn(2, n, 64) for n in (126, 1, 1, 1, 1)]
            expected = []
            past = None
            for x in steps:
                out = model(inputs_embeds=x, use_cache=True, past_key_values=past)
                past = out.past_key_values
                expected.append(out.last_hidden_state)
            with patch.object(handler._stage, 'budget', object(), create=True):
                for _ in range(2):
                    past = None
                    pointers = []
                    for i, x in enumerate(steps):
                        out = model(inputs_embeds=x, use_cache=True, past_key_values=past)
                        past = out.past_key_values
                        self.assertEqual(past.get_seq_length(), 126 + i)
                        self.assertTrue(torch.equal(out.last_hidden_state, expected[i]))
                        pointers.append(past.layers[0].keys.data_ptr())
                    self.assertEqual(len(set(pointers[:3])), 1)
                    self.assertNotEqual(pointers[2], pointers[3])
                    self.assertEqual(pointers[3], pointers[4])


class StageBudgetTests(unittest.TestCase):
    def setUp(self):
        self.wall = 100000.0
        self.cpu = 0.0
        self.sleeps = []
        clock = SimpleNamespace(time=lambda: self.wall, monotonic=lambda: self.wall,
                                process_time=lambda: self.cpu, sleep=self.sleep)
        self.enterContext(patch.object(handler, 'time', clock))
        self.enterContext(patch.object(handler, 'step_aside', lambda: None))
        self.enterContext(patch.object(handler, 'wait_for_host', lambda: None))
        self.busy = self.enterContext(patch.object(handler, 'host_busy', return_value=False))
        self.enterContext(patch.dict(os.environ, {'STAGE_DUB_CPU_DUTY': '0.75'}))
        self.enterContext(patch.object(handler, '_lines_dir', None))
        self.generate = self.enterContext(patch.object(handler, 'synth', side_effect=self.synth))
        self.audio = np.ones(120, dtype=np.float32)
        self.cost = self.elapsed = 3

    def sleep(self, seconds):
        self.assertTrue(0 < seconds <= 1)
        self.sleeps.append(seconds)
        self.wall += seconds

    def synth(self, text, ref, lang):
        self.wall += self.elapsed
        self.cpu += self.cost
        return self.audio

    def pair(self, age=0, chars=2):
        self.sleeps.clear()
        budget = handler.StageBudget(self.wall - age, [{'text': 'x' * chars}])
        for text in ('a', 'b'):
            self.assertIs(handler.read_line(text, None, 'en', budget), self.audio)
        return sum(self.sleeps)

    def test_cpu_time_pressure_and_existing_waits(self):
        self.assertEqual(self.pair(), 1)
        self.busy.return_value = True
        self.assertAlmostEqual(self.pair(), 3 / (0.75 * 0.75) - 3)
        self.elapsed = 10
        self.assertEqual(self.pair(), 0)

    def test_configuration_and_pause_cap(self):
        for value in ('nan', 'invalid', '0', '-1', '2'):
            os.environ['STAGE_DUB_CPU_DUTY'] = value
            self.assertEqual(self.pair(), 1)
        os.environ['STAGE_DUB_CPU_DUTY'] = '1'
        self.assertEqual(self.pair(), 0)
        os.environ['STAGE_DUB_CPU_DUTY'] = '0.5'
        self.assertEqual(self.pair(), 3)
        self.cost = self.elapsed = 120
        self.assertEqual(self.pair(), 30)

    def test_long_and_resumed_jobs_keep_delivery_margin(self):
        self.assertEqual(self.pair(chars=10000), 0)
        self.assertEqual(self.pair(age=5.5 * 3600), 0)
        self.assertEqual(self.pair(age=7 * 3600), 0)
        self.assertEqual(self.pair(age=5.5 * 3600 - 8), 0)
        self.assertEqual(self.generate.call_count, 8)

    def test_slow_second_half_cannot_spend_the_delivery_margin(self):
        for first, later, count in [(6, 14, 960), (6, 15, 900), (5, 14, 1000), (6, 15, 1000)]:
            started = self.wall
            lines = [{'text': 'x' * 40}] * (2 * count)
            budget = handler.StageBudget(started, lines)
            for i, line in enumerate(lines):
                self.cost = self.elapsed = first if i < count else later
                budget.synthesize(line['text'], None, 'es')
            work = (first + later) * count
            self.assertLess(self.wall - started, 6 * 3600)
            if work < 5.5 * 3600:
                self.assertLess(self.wall - started, 5.5 * 3600)

    def run_parts(self, costs, age=0, threads=1):
        def forward(text, ref, lang):
            for _ in range(cost * 2):
                self.wall += 0.5
                self.cpu += 0.5 * threads
                handler.make_room()
            return self.audio

        text = 'x' * 40
        started = self.wall
        budget = handler.StageBudget(started - age, [{'text': text}] * len(costs), resumed=bool(age))
        samples = []
        with patch.object(handler, 'synth', forward):
            for cost in costs:
                self.assertIs(budget.synthesize(text, None, 'es'), self.audio)
                samples.append(self.wall - started)
        self.assertEqual(budget.remaining, 0)
        return samples

    def test_five_cpu_hours_are_paced_in_every_quarter(self):
        samples = self.run_parts([9] * 2000)
        previous = 0
        for elapsed in samples[499::500]:
            self.assertLessEqual(4500 / (elapsed - previous), 0.96)
            previous = elapsed
        self.assertLess(18000 / samples[-1], 0.93)
        self.assertLessEqual(samples[-1], 5.5 * 3600)

    def test_cost_quadruples_in_final_quarter(self):
        elapsed = self.run_parts([6] * 1500 + [24] * 500)[-1]
        # Even unpaced synthesis needs 5h50. Stop spending slack on slowdown.
        self.assertLess(elapsed, 6 * 3600 - 90)

    def test_parallel_cpu_time_cannot_multiply_the_delay(self):
        elapsed = self.run_parts([6] * 960 + [14] * 960, threads=2)[-1]
        self.assertLess(elapsed, 5.5 * 3600)

    def test_long_part_and_restart_use_original_deadline(self):
        self.assertGreater(self.run_parts([120])[0], 125)
        self.assertGreater(self.run_parts([120], age=100)[0], 125)
        self.assertEqual(self.run_parts([120, 120], age=5 * 3600), [120, 240])

    def test_failed_stage_part_cannot_pace_following_video(self):
        self.generate.side_effect = RuntimeError('failed synthesis')
        budget = handler.StageBudget(self.wall, [{'text': 'a'}])
        with self.assertRaises(RuntimeError):
            budget.synthesize('a', None, 'es')
        self.wall += 10
        self.cpu += 10
        handler.make_room()
        self.assertEqual(self.sleeps, [])

    def test_cached_parts_and_final_part_never_wait(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(handler, '_lines_dir', folder):
            budget = handler.StageBudget(self.wall, [{'text': 'abc'}])
            for text in ('a', 'a', 'b', 'b'):
                np.testing.assert_array_equal(handler.read_line(text, None, 'en', budget), self.audio)
        self.assertEqual(self.generate.call_count, 2)
        self.assertEqual(self.sleeps, [1])


class StageTimingTests(unittest.TestCase):
    def render(self, clips):
        lines = [{'start': start, 'end': min(4, start + 1), 'text': str(i)}
                 for i, start in enumerate((0, 1.8, 3.7))]
        budget = handler.StageBudget(handler.time.time(), lines)
        with patch.object(handler, 'speak', side_effect=clips), \
                patch.object(handler, 'level', side_effect=lambda wav: wav), \
                patch.object(handler, 'stretch', side_effect=lambda wav, factor, tmp: wav[:int(len(wav) / factor)]):
            return handler.render(4 * handler.SR, lines, {}, 'es', '', budget)

    def test_borrows_silence_for_the_entire_last_line(self):
        clips = [np.full(handler.SR, value, dtype=np.float32) for value in (0.1, 0.2, 0.3)]
        mix, count = self.render(clips)
        self.assertEqual(count, 3)
        self.assertEqual(len(mix), 4 * handler.SR)
        np.testing.assert_array_equal(mix[mix != 0], np.concatenate([*clips[:2], clips[2][:16000]]))
        self.assertEqual(mix[-1], clips[-1][-1])

    def test_packed_lines_move_back_together_without_losing_samples(self):
        audio = np.arange(1, 11, dtype=np.float32)
        handler.place_stage_lines(audio, [(0, 3, 2), (3, 4, 8), (7, 3, 15)], 10)
        np.testing.assert_array_equal(audio, np.arange(1, 11))

    def test_impossible_fit_cannot_be_reported_as_success(self):
        with self.assertRaisesRegex(RuntimeError, 'cannot fit'):
            self.render([np.ones(3 * handler.SR, dtype=np.float32)] * 3)

    def test_failed_or_empty_stage_lines_never_leave_a_silent_gap(self):
        for failed in (RuntimeError('synthesis failed'), np.zeros(0, dtype=np.float32)):
            with self.assertRaises(RuntimeError):
                self.render([np.ones(100), failed, np.ones(100)])


class FinishedLinesTests(unittest.TestCase):
    """Runs whole jobs with ffmpeg and the network replaced, cutting them off part way."""

    def setUp(self):
        self.cache = tempfile.TemporaryDirectory()
        self.addCleanup(self.cache.cleanup)
        self.addCleanup(setattr, handler, '_lines_dir', None)
        self.read = []
        self.cut_at = None
        self.voice = 0.2
        segments = [{'start': i * 5, 'end': i * 5 + 4, 'text': f'line {i}', 'speaker': 'a'} for i in range(6)]
        self.job = {'lang': 'pt', 'sourceKind': 'stage', 'cloneSpeakers': ['a'], 'segments': segments, 'dubId': 'dub', 'jobId': 'one',
                    'videoUrl': 'https://example.test/in', 'uploadUrl': 'https://example.test/up', 'path': 'dub/one.m4a'}

    def synth(self, text, ref, lang):
        if self.cut_at is not None and len(self.read) == self.cut_at:
            raise KeyboardInterrupt  # like a stopped worker, nothing below handles it
        self.read.append(text)
        return np.full(handler.SR, 0.1 + int(text.split()[1]) / 100, dtype=np.float32)

    def run_job(self, upload=True, **changes):
        download = MagicMock()
        download.__enter__.return_value.iter_content.return_value = [b'x']
        mixes = []

        def ffmpeg(*cmd):
            mixes.append(handler.read_wav(cmd[cmd.index('-i') + 1]))
            with open(cmd[-1], 'wb') as output:
                output.write(b'aac')

        def put(url, data, headers, timeout):
            self.assertEqual(data.read(), b'aac')
            return MagicMock(ok=upload, status_code=200 if upload else 400)

        original = np.full(handler.SR * 32, self.voice, dtype=np.float32)
        original[::2] *= -1
        def extract(video, path):
            handler.sf.write(path, original, handler.SR)
        with patch.dict(os.environ, {'XDG_CACHE_HOME': self.cache.name}), \
                patch.object(handler.requests, 'get', return_value=download), \
                patch.object(handler.requests, 'put', side_effect=put), \
                patch.object(handler, 'extract_audio', side_effect=extract), patch.object(handler, 'sh', side_effect=ffmpeg), \
                patch.object(handler, 'synth', side_effect=self.synth):
            result = handler.process({**self.job, **changes})
            self.assertEqual(result['bytes'], 3)
            self.assertEqual(result['durationSeconds'], 32)
        return mixes[-1]

    def cut_off_after(self, lines):
        self.cut_at = lines
        with self.assertRaises(KeyboardInterrupt):
            self.run_job()
        self.cut_at = None
        self.read.clear()

    def test_a_cut_dub_carries_on_and_sounds_the_same(self):
        whole = self.run_job(dubId='uncut')
        self.read.clear()
        self.cut_off_after(4)
        resumed = self.run_job(jobId='two')
        self.assertEqual(self.read, ['line 4', 'line 5'])
        np.testing.assert_array_equal(resumed, whole)

    def test_empty_stage_part_is_retried_without_repeating_good_lines(self):
        normal = self.synth
        def drop_part(text, ref, lang):
            if text == 'line 2':
                return np.zeros(0, dtype=np.float32)
            return normal(text, ref, lang)

        with patch.object(self, 'synth', side_effect=drop_part), self.assertRaisesRegex(RuntimeError, 'empty Stage'):
            self.run_job()
        self.assertEqual(self.read, ['line 0', 'line 1'])
        self.read.clear()
        self.run_job(resumes=1)
        self.assertEqual(self.read, ['line 2', 'line 3', 'line 4', 'line 5'])

    def test_a_failed_upload_keeps_the_lines(self):
        with self.assertRaises(RuntimeError):
            self.run_job(upload=False)
        self.read.clear()
        self.run_job()
        self.assertEqual(self.read, [])

    def test_a_delivered_dub_leaves_nothing_behind(self):
        self.run_job()
        self.assertEqual(os.listdir(os.path.join(self.cache.name, 'dub-lines')), [])
        self.read.clear()
        self.run_job()
        self.assertEqual(len(self.read), 6)

    def test_changed_text_language_or_voice_is_read_again(self):
        self.cut_off_after(6 - 1)
        segments = [dict(s) for s in self.job['segments']]
        segments[0]['text'] = 'line 9'
        self.run_job(segments=segments, sourceSegments=self.job['segments'])
        self.assertEqual(self.read, ['line 9', 'line 5'])
        self.read.clear()
        self.cut_off_after(3)
        self.run_job(lang='es')
        self.assertEqual(len(self.read), 6)
        self.read.clear()
        self.cut_off_after(3)
        self.run_job(cloneSpeakers=[])
        self.assertEqual(len(self.read), 6)

    def test_a_damaged_line_is_read_again(self):
        self.cut_off_after(3)
        folder = handler._lines_dir
        name = os.listdir(folder)[0]
        with open(os.path.join(folder, name), 'r+b') as f:
            f.truncate(200)
        self.run_job()
        self.assertEqual(len(self.read), 4)

    def test_a_dub_still_finishes_when_lines_cannot_be_kept(self):
        with patch.object(handler.os, 'makedirs', side_effect=PermissionError):
            self.run_job()
        self.assertEqual(len(self.read), 6)
        self.read.clear()
        with patch.object(handler.np, 'save', side_effect=OSError(28, 'No space left on device')):
            self.run_job(dubId='full')
        self.assertEqual(len(self.read), 6)

    def test_only_stage_synthesis_uses_the_budget(self):
        with patch.object(handler, 'StageBudget', wraps=handler.StageBudget) as budget:
            video = self.run_job(sourceKind='video')
            budget.assert_not_called()
            stage = self.run_job(acceptedAt=1, resumes=1)
            budget.assert_called_once()
            self.assertEqual(budget.call_args.args[0], 1)
        np.testing.assert_array_equal(stage, video)
        self.assertEqual(len(self.read), 12)

    def test_forgotten_lines_are_cleared(self):
        self.cut_off_after(3)
        old = handler._lines_dir
        os.utime(old, (0, 0))
        self.run_job(dubId='other')
        self.assertFalse(os.path.exists(old))


if __name__ == '__main__':
    unittest.main()
