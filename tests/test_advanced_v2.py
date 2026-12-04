import unittest
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import numpy as np
import smart_tracker
import kinetic_engine
import timeline_export
import advanced_analyzer

class TestAdvancedV2(unittest.TestCase):
    def test_smart_tracker_init(self):
        tracker = smart_tracker.SmartTracker()
        self.assertIsNotNone(tracker.detector)

    def test_smart_tracker_crop_computation(self):
        tracker = smart_tracker.SmartTracker()
        # 1920x1080 source -> 9:16 target
        cx, cy, cw, ch = tracker.compute_optimal_crop(1920, 1080, (9, 16), face_box=None)
        self.assertEqual(cw, 607)
        self.assertEqual(ch, 1080)
        self.assertTrue(0 <= cx <= 1920 - cw)

    def test_kinetic_captions_generation(self):
        kg = kinetic_engine.KineticCaptionGenerator(style_name='hormozi', enable_emojis=True)
        words = [
            {'text': 'OMG', 'start': 0.1, 'end': 0.5},
            {'text': 'look', 'start': 0.5, 'end': 0.8},
            {'text': 'money', 'start': 0.8, 'end': 1.2}
        ]
        out_ass = Path(__file__).resolve().parent / 'test_sample.ass'
        kg.generate_ass(words, out_ass)
        self.assertTrue(out_ass.exists())
        content = out_ass.read_text(encoding='utf-8')
        self.assertIn('Kinetic', content)
        self.assertIn('💸', content)  # Emoji injection check
        out_ass.unlink(missing_ok=True)

    def test_timeline_exporter(self):
        clips = [{'start': 10.0, 'end': 25.0, 'title': 'Test Clip', 'hook': 'Check this out'}]
        out_fcpxml = Path(__file__).resolve().parent / 'test_sample.fcpxml'
        out_edl = Path(__file__).resolve().parent / 'test_sample.edl'
        timeline_export.TimelineExporter.export_fcpxml(clips, 'sample.mp4', out_fcpxml)
        timeline_export.TimelineExporter.export_edl(clips, 'sample.mp4', out_edl)
        self.assertTrue(out_fcpxml.exists())
        self.assertTrue(out_edl.exists())
        out_fcpxml.unlink(missing_ok=True)
        out_edl.unlink(missing_ok=True)

    def test_advanced_analyzer(self):
        fake_audio = np.random.randn(8000 * 2).astype(np.float32)
        words = [{'text': 'Why', 'start': 0.0, 'end': 0.4}, {'text': 'this', 'start': 0.4, 'end': 0.8}]
        score = advanced_analyzer.score_clip_dynamics(fake_audio, 8000, words, 0.0, 2.0)
        self.assertIn('overall_viral_score', score)
        self.assertIn('hook_score', score)

if __name__ == '__main__':
    unittest.main()
