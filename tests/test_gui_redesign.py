"""
Comprehensive Test Suite for Saffron Clipper GUI Redesign & Advanced Features
Author: Krish
"""
import unittest
import sys
from pathlib import Path

# Add project root to path
PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from fastapi.testclient import TestClient
import app as saffron_app
import phone

# Authorize testclient
if 'testclient' not in phone.LOCAL:
    phone.LOCAL = phone.LOCAL + ('testclient',)

class TestGuiRedesign(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(saffron_app.app)
        cls.html_path = PROJECT_ROOT / "index.html"
        cls.css_path = PROJECT_ROOT / "style.css"
        cls.app_js_path = PROJECT_ROOT / "app.js"
        cls.readme_path = PROJECT_ROOT / "README.md"
        cls.license_path = PROJECT_ROOT / "LICENSE"

        with open(cls.html_path, "r", encoding="utf-8") as f:
            cls.html_content = f.read()
        with open(cls.css_path, "r", encoding="utf-8") as f:
            cls.css_content = f.read()
        with open(cls.app_js_path, "r", encoding="utf-8") as f:
            cls.app_js_content = f.read()

    def test_01_essential_element_ids_exist(self):
        """Verify all essential DOM IDs required by app.js and extras.js exist."""
        required_ids = [
            "url", "srcq", "link", "make", "file", "make-results", "make-progress", "make-status", "make-grid",
            "range-pick", "range-start", "range-end", "range-go", "progress-wrap", "progress", "frames",
            "queue-panel", "queue-urls", "queue-time", "queue-add", "queue-pause", "queue-refresh", "queue-list",
            "ai-panel", "ai-url", "ai-split", "ai-parts", "ai-per", "ai-answers", "ai-read", "ai-make", "ai-moments",
            "creator-url", "creator-add", "creator-list", "live-url", "live-start", "live-stats", "live-grid",
            "accurate", "mode", "count", "minlen", "length", "analyze", "aspect", "resolution", "fps", "layouts",
            "recent", "import", "cam", "game", "save", "load", "smart-track-btn", "source", "empty-source",
            "video", "start", "end", "top", "height-value", "preview", "safe-zones",
            "captions", "language", "caption-y", "transcribe", "analyze-hook-btn", "hook-analysis-results",
            "timing-editor", "caption-shift", "shift-captions", "words", "hook", "clip-title", "post-caption",
            "st-template", "st-tpl-name", "st-tpl-handle", "st-bg-mode", "st-bg-color", "st-bg-color2",
            "st-padding", "st-radius", "st-bg-dim", "st-bg-file", "st-wm-file", "st-wm-pos", "st-wm-size",
            "st-wm-opacity", "st-credit", "st-credit-auto", "st-outro", "st-outro-sec", "st-music-file",
            "st-music-vol", "st-music-peak", "st-music-riser", "st-reset",
            "saved-edit", "edit-layouts", "edit-top", "apply-video", "apply-one", "download-bundle", "bundle-link",
            "status", "detail", "export-timeline", "batch", "export", "download", "srt", "vtt",
            "library-view", "library", "refresh-library", "library-count",
            "report-side", "supporters", "supporters-list", "update-bar", "update-now"
        ]
        missing = [elem_id for elem_id in required_ids if f'id="{elem_id}"' not in self.html_content]
        self.assertEqual(missing, [], f"Missing required element IDs in index.html: {missing}")

    def test_02_branding_and_attribution(self):
        """Verify developer attribution is Krish and no old developer remains in critical files."""
        self.assertIn("by <strong>Krish</strong>", self.html_content)
        self.assertIn("Built by Krish", self.html_content)
        self.assertIn("SAFFRON CLIPPER", self.html_content)
        self.assertNotIn("Ajay K Meena", self.html_content)
        self.assertNotIn("iamajmeena", self.html_content)

    def test_03_css_brand_palette_and_visual_fixes(self):
        """Verify Saffron/Blue/Yellow palette, smartphone mockup rules, and hidden floating report button."""
        # Palette variables
        self.assertIn("--saffron: #ff6f00;", self.css_content)
        self.assertIn("--blue-base: #060a16;", self.css_content)
        self.assertIn("--yellow: #ffd000;", self.css_content)

        # Floating report button suppression
        self.assertIn("#rp-btn", self.css_content)
        self.assertIn("display: none !important", self.css_content)

        # Smartphone layout miniature rules
        self.assertIn(".mini", self.css_content)
        self.assertIn("layout-cam", self.css_content)
        self.assertIn("layout-game", self.css_content)
        self.assertIn("layout-circle", self.css_content)

        # Supporters list column flex
        self.assertIn(".supporters-list", self.css_content)
        self.assertIn("flex-direction: column", self.css_content)

    def test_04_js_v2_handlers_wired(self):
        """Verify V2 action buttons are bound in app.js."""
        self.assertIn("export-timeline", self.app_js_content)
        self.assertIn("smart-track-btn", self.app_js_content)
        self.assertIn("analyze-hook-btn", self.app_js_content)

    def test_05_api_endpoints_functional(self):
        """Verify FastAPI routes for capabilities, layouts, timeline export, and hook analysis."""
        # Capabilities
        res = self.client.get("/api/v2/advanced-capabilities")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["status"], "active")
        self.assertTrue(data["features"]["smart_tracker"]["continuous_face_tracking"])

        # Layouts
        res_layouts = self.client.get("/layouts?top=0.32&aspect=vertical&resolution=1080")
        self.assertEqual(res_layouts.status_code, 200)
        layouts = res_layouts.json()
        self.assertEqual(len(layouts), 11, "Must offer all 11 geometric layout presets.")

        # Hook analyzer
        test_words = [
            {"word": "Bro", "start": 0.0, "end": 0.4},
            {"word": "look", "start": 0.4, "end": 0.7},
            {"word": "at", "start": 0.7, "end": 0.9},
            {"word": "this", "start": 0.9, "end": 1.2},
            {"word": "insane", "start": 1.2, "end": 1.6},
            {"word": "clutch", "start": 1.6, "end": 2.2}
        ]
        res_hook = self.client.post("/api/v2/analyze-hook", json={"words": test_words, "start": 0, "duration": 15})
        self.assertEqual(res_hook.status_code, 200)
        hook_data = res_hook.json()
        self.assertTrue(hook_data["ok"])
        self.assertGreaterEqual(hook_data["score"], 50)

        # Timeline export
        res_timeline = self.client.post("/api/v2/export-timeline", json={
            "id": "test_video",
            "format": "fcpxml",
            "clips": [{"start": 10.0, "end": 25.0, "title": "Highlight 1"}]
        })
        self.assertEqual(res_timeline.status_code, 200)
        timeline_data = res_timeline.json()
        self.assertTrue(timeline_data["ok"])
        self.assertIn("download_url", timeline_data)

    def test_06_kinetic_subtitles_and_timeline_download(self):
        """Verify kinetic subtitle generation, timeline download, and input validations."""
        # 1. Kinetic subtitles positive
        test_words = [{"word": "Epic", "start": 0.0, "end": 0.5}, {"word": "Clutch", "start": 0.5, "end": 1.0}]
        res_kin = self.client.post("/api/v2/kinetic-subtitles", json={"words": test_words, "style": "saffron_fusion", "name": "test_clip"})
        self.assertEqual(res_kin.status_code, 200)
        self.assertTrue(res_kin.json()["ok"])

        # 2. Kinetic subtitles empty negative test
        res_kin_empty = self.client.post("/api/v2/kinetic-subtitles", json={"words": []})
        self.assertEqual(res_kin_empty.status_code, 400)

        # 3. Timeline export empty clips negative test
        res_timeline_empty = self.client.post("/api/v2/export-timeline", json={"clips": []})
        self.assertEqual(res_timeline_empty.status_code, 400)

        # 4. Timeline download
        res_dl = self.client.get("/api/v2/timeline/test_video_timeline.fcpxml")
        self.assertIn(res_dl.status_code, [200, 404])

    def test_07_path_traversal_guards(self):
        """Verify that malicious identifiers with path traversal attempts are rejected."""
        # Malicious kinetic subtitle name
        res1 = self.client.post("/api/v2/kinetic-subtitles", json={"words": [{"word": "a", "start": 0, "end": 1}], "name": "../../bad"})
        self.assertEqual(res1.status_code, 400)

        # Malicious timeline export ID
        res2 = self.client.post("/api/v2/export-timeline", json={"id": "../../evil", "clips": [{"start": 0, "end": 10}]})
        self.assertEqual(res2.status_code, 400)

        # Malicious timeline download filename
        res3 = self.client.get("/api/v2/timeline/..%2F..%2Fetc%2Fpasswd")
        self.assertIn(res3.status_code, [400, 404])

if __name__ == "__main__":
    unittest.main()
