import asyncio
import tempfile
import unittest
from pathlib import Path
from fastapi import HTTPException
import styling
from app import app, media_asset, voiceover_generate, youtube_package


class TestVoiceover(unittest.TestCase):
    def test_plan_voiceover_active_and_parsing(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp)
            asset_dir = data / 'assets'
            asset_dir.mkdir(parents=True, exist_ok=True)
            vo_file = asset_dir / 'testvo.mp3'
            vo_file.write_bytes(b'ID3FakeAudioData' * 10)

            body = {
                'voiceover': 'testvo',
                'voiceover_duck': 0.20,
                'voiceover_vol': 1.25,
            }
            p = styling.plan(body, data)
            self.assertIsNotNone(p)
            self.assertTrue(p.active)
            self.assertEqual(p.voiceover, vo_file)
            self.assertEqual(p.voiceover_duck, 0.20)
            self.assertEqual(p.voiceover_vol, 1.25)

    def test_plan_audio_voiceover_mixing_and_ducking(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp)
            asset_dir = data / 'assets'
            asset_dir.mkdir(parents=True, exist_ok=True)
            vo_file = asset_dir / 'voice1.mp3'
            vo_file.write_bytes(b'ID3FakeAudioData' * 10)

            body = {'voiceover': 'voice1', 'voiceover_duck': 0.15, 'voiceover_vol': 1.10}
            p = styling.plan(body, data)
            p.has_audio = True

            af, amap = p.audio(15.0)
            self.assertEqual(amap, '[aout]')
            self.assertIn('[ducked_src][vo]amix=inputs=2:duration=first:normalize=0:dropout_transition=0[aout]', af)
            self.assertIn('volume=0.15[ducked_src]', af)
            self.assertIn('volume=1.10[vo]', af)

    def test_plan_audio_voiceover_with_music(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp)
            asset_dir = data / 'assets'
            asset_dir.mkdir(parents=True, exist_ok=True)
            vo_file = asset_dir / 'voice2.mp3'
            vo_file.write_bytes(b'ID3FakeAudioData' * 10)
            music_file = asset_dir / 'music1.mp3'
            music_file.write_bytes(b'ID3FakeAudioData' * 10)

            body = {
                'voiceover': 'voice2',
                'voiceover_duck': 0.10,
                'music': 'music1',
                'music_volume': 0.18,
                'music_peak': 0.80,
                'music_riser': 3.0,
            }
            p = styling.plan(body, data)
            p.has_audio = True

            af, amap = p.audio(20.0)
            self.assertEqual(amap, '[aout]')
            self.assertIn('[ducked_src][vo][bed]amix=inputs=3:duration=first:normalize=0:dropout_transition=0[aout]', af)
            self.assertIn('volume=0.10[ducked_src]', af)

    def test_plan_audio_silent_source(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp)
            asset_dir = data / 'assets'
            asset_dir.mkdir(parents=True, exist_ok=True)
            vo_file = asset_dir / 'voice3.mp3'
            vo_file.write_bytes(b'ID3FakeAudioData' * 10)

            body = {'voiceover': 'voice3'}
            p = styling.plan(body, data)
            p.has_audio = False

            af, amap = p.audio(10.0)
            self.assertEqual(amap, '[aout]')
            self.assertIn('aevalsrc=0:d=10.000:s=48000:c=stereo[ducked_src]', af)

    def test_youtube_package_generation(self):
        pkg = youtube_package({'hook': 'Mission Impossible Escape', 'topic': 'gta6'})
        self.assertIn('Mission Impossible Escape', pkg['title'])
        self.assertIn('#Shorts', pkg['title'])
        self.assertIn('#shorts #gaming', pkg['description'])
        self.assertIn('gta6', pkg['tags'])
        self.assertIn('TITLE:', pkg['package'])
        self.assertIn('DESCRIPTION:', pkg['package'])
        self.assertIn('TAGS:', pkg['package'])

    def test_media_asset_serving_and_traversal_check(self):
        with self.assertRaises(HTTPException):
            media_asset('../etc/passwd')
        with self.assertRaises(HTTPException):
            media_asset('sub/dir/test.mp3')
        with self.assertRaises(HTTPException):
            media_asset('*')
        with self.assertRaises(HTTPException):
            media_asset('test?.mp3')

    def test_plan_with_underscored_asset_names(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp)
            asset_dir = data / 'assets'
            asset_dir.mkdir(parents=True, exist_ok=True)
            vo_file = asset_dir / 'sample_indian_storyteller.mp3'
            vo_file.write_bytes(b'ID3FakeAudioData' * 10)

            p = styling.plan({'voiceover': 'sample_indian_storyteller'}, data)
            self.assertIsNotNone(p)
            self.assertEqual(p.voiceover, vo_file)

    def test_voiceover_generate_validation(self):
        with self.assertRaises(HTTPException):
            asyncio.run(voiceover_generate({'text': ''}))

    def test_voiceover_generate_cartesia_or_edge(self):
        # Generates a short voiceover test
        res = asyncio.run(voiceover_generate({'text': 'Hello gamers', 'preset': 'american_narrator'}))
        self.assertIn('id', res)
        self.assertIn('duration', res)
        self.assertIn(res.get('engine'), ('cartesia', 'edge-tts'))

    def test_voiceover_preset_american_mapping(self):
        res = asyncio.run(voiceover_generate({'text': 'Watch this insane play', 'preset': 'sample_american'}))
        self.assertIn('id', res)
        self.assertIn('American Cinematic Male', res['name'])
        if res.get('engine') == 'cartesia':
            self.assertEqual(res['voice'], 'fbf7d2ec-ebea-49f2-8889-a482b9b0a7ed')
        else:
            self.assertIn('en-US', res['voice'])

    def test_voiceover_female_voices_mapping(self):
        res_us = asyncio.run(voiceover_generate({'text': 'Watch this incredible gameplay', 'preset': 'american_female'}))
        self.assertIn('American Storyteller Female', res_us['name'])
        if res_us.get('engine') == 'cartesia':
            self.assertEqual(res_us['voice'], 'd1d9c946-7cfc-4378-85a4-07d09827cb7e')

        res_hi = asyncio.run(voiceover_generate({'text': 'Yeh gaming moment dekho', 'preset': 'indian_female'}))
        self.assertIn('Indian Storyteller Female', res_hi['name'])
        if res_hi.get('engine') == 'cartesia':
            self.assertEqual(res_hi['voice'], 'ce45ddca-5f4b-4047-ada3-3fce2bc78acd')

    def test_voiceover_preset_indian_english_mapping(self):
        res = asyncio.run(voiceover_generate({'text': 'Watch this gameplay', 'preset': 'indian_english'}))
        self.assertIn('id', res)
        self.assertIn('Indian English Narrator', res['name'])
        if res.get('engine') == 'cartesia':
            self.assertEqual(res['voice'], '39d518b7-fd0b-4676-9b8b-29d64ff31e12')
        else:
            self.assertIn('en-IN', res['voice'])

    def test_make_clip_narration(self):
        from app import make_clip_narration
        n_hi_m = make_clip_narration('Epic Headshot', 'GTA 6', 'transcript', 'indian_storyteller')
        self.assertIn('Bhai ye mission itna khatarnak', n_hi_m)
        self.assertIn('Epic Headshot', n_hi_m)

        n_hi_f = make_clip_narration('Unbelievable Escape', 'GTA 6', 'transcript', 'indian_female')
        self.assertIn('Yeh gaming moment', n_hi_f)
        self.assertIn('Unbelievable Escape', n_hi_f)

        n_us_m = make_clip_narration('Final Circle Clutch', 'Warzone', 'transcript', 'american_narrator')
        self.assertIn('insane mission ever', n_us_m)
        self.assertIn('Final Circle Clutch', n_us_m)

        n_us_f = make_clip_narration('Stealth Infiltration', 'Hitman', 'transcript', 'american_female')
        self.assertIn('You will not believe', n_us_f)
        self.assertIn('Stealth Infiltration', n_us_f)

    def test_cartesia_client_pool(self):
        from app import get_cartesia_client
        c1 = get_cartesia_client()
        c2 = get_cartesia_client()
        self.assertIsNotNone(c1)
        self.assertIs(c1, c2)

    def test_cartesia_samples_exist(self):
        p_hi_m = Path('data/assets/sample_indian_storyteller.mp3')
        p_hi_f = Path('data/assets/sample_indian_female.mp3')
        p_us_m = Path('data/assets/sample_american_narrator.mp3')
        p_us_f = Path('data/assets/sample_american_female.mp3')
        for p in (p_hi_m, p_hi_f, p_us_m, p_us_f):
            if not p.exists():
                self.skipTest(f'{p.name} not generated in fresh checkout (data/ is gitignored)')
            self.assertGreater(p.stat().st_size, 1000)


if __name__ == '__main__':
    unittest.main()
