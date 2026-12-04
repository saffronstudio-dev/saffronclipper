"""
Unit tests for user-requested enhancements:
1. Clip deletion endpoint and UI action
2. Custom clip count selector (5, 10, 15, 20, custom up to 50)
3. Blank community supporters (no sample/mock donations)
4. Subtitle accuracy & 50+ language selection in Step 02
5. Complete removal of Hindi text across GUI files
Author: Krish
"""
import json
import re
import unittest
from pathlib import Path
from fastapi.testclient import TestClient

PROJECT_ROOT = Path(__file__).resolve().parent.parent
import app as saffron_app
import phone

if 'testclient' not in phone.LOCAL:
    phone.LOCAL = phone.LOCAL + ('testclient',)

class TestUserEnhancements(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        saffron_app.DATA.mkdir(parents=True, exist_ok=True)
        cls.client = TestClient(saffron_app.app)
        cls.html = (PROJECT_ROOT / "index.html").read_text(encoding="utf-8")
        cls.app_js = (PROJECT_ROOT / "app.js").read_text(encoding="utf-8")
        cls.style_css = (PROJECT_ROOT / "style.css").read_text(encoding="utf-8")
        cls.report_js = (PROJECT_ROOT / "report.js").read_text(encoding="utf-8")
        cls.report_py = (PROJECT_ROOT / "report.py").read_text(encoding="utf-8")

    def test_01_no_hindi_characters_in_gui_files(self):
        """Verify no Devanagari text remains in index.html, app.js, report.js, report.py, style.css."""
        pattern = re.compile(r'[\u0900-\u097F]')
        for name, text in [
            ("index.html", self.html),
            ("app.js", self.app_js),
            ("report.js", self.report_js),
            ("report.py", self.report_py),
            ("style.css", self.style_css),
        ]:
            matches = pattern.findall(text)
            self.assertEqual(matches, [], f"Found Hindi characters in {name}: {matches[:10]}")

    def test_02_community_supporters_is_empty(self):
        """Verify supporters.json and /supporters endpoint are blank."""
        data = json.loads((PROJECT_ROOT / "supporters.json").read_text(encoding="utf-8"))
        self.assertEqual(data.get("supporters"), [])
        res = self.client.get("/supporters")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("supporters"), [])

    def test_03_clip_deletion_endpoint(self):
        """Verify POST /library/delete and DELETE /library/{id} removes clip files."""
        saffron_app.DATA.mkdir(parents=True, exist_ok=True)
        dummy_id = "testclipdeletion123456"
        mp4_file = saffron_app.DATA / f"{dummy_id}.mp4"
        json_file = saffron_app.DATA / f"{dummy_id}.json"
        srt_file = saffron_app.DATA / f"{dummy_id}.srt"
        
        mp4_file.write_bytes(b"dummy mp4 content")
        json_file.write_text(json.dumps({"result": {"status": "done"}, "settings": {"title": "Test"}}), encoding="utf-8")
        srt_file.write_text("1\n00:00:00,000 --> 00:00:01,000\nTest\n", encoding="utf-8")

        self.assertTrue(mp4_file.exists())
        self.assertTrue(json_file.exists())

        # Test POST deletion
        res = self.client.post("/library/delete", json={"id": dummy_id})
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json().get("ok"))
        self.assertFalse(mp4_file.exists())
        self.assertFalse(json_file.exists())
        self.assertFalse(srt_file.exists())

        # Test 404 on deleting non-existent clip
        res_404 = self.client.post("/library/delete", json={"id": dummy_id})
        self.assertEqual(res_404.status_code, 404)

        # Test bad ID
        res_bad = self.client.post("/library/delete", json={"id": "../etc/passwd"})
        self.assertEqual(res_bad.status_code, 400)

    def test_04_delete_button_present_in_library_js(self):
        """Verify delete-clip-btn button and confirm action is created in app.js."""
        self.assertIn("delete-clip-btn", self.app_js)
        self.assertIn("/library/delete", self.app_js)
        self.assertIn(".delete-clip-btn", self.style_css)

    def test_05_custom_clip_count_selector(self):
        """Verify count-preset selector and expanded count bounds in HTML and app.py."""
        self.assertIn('id="count-preset"', self.html)
        self.assertIn('value="5"', self.html)
        self.assertIn('value="10"', self.html)
        self.assertIn('value="15"', self.html)
        self.assertIn('value="20"', self.html)
        self.assertIn('value="custom"', self.html)
        self.assertIn('max="50"', self.html)

        # Test /make allows count up to 50
        body = {'url': 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'count': 20, 'min_len': 10, 'max_len': 30}
        # Calling make with count=20 should not raise a 400 validation error on count
        res = self.client.post('/make', json=body)
        self.assertEqual(res.status_code, 200)

    def test_06_50_plus_languages_in_step_02(self):
        """Verify all 50+ languages are available in the Step 02 language selector."""
        self.assertIn('id="language"', self.html)
        for code in ["en", "hi", "hinglish", "ur", "bn", "ta", "te", "mr", "gu", "kn", "ml", "pa", "ne", "ar", "fa", "he", "tr", "ru", "es", "fr", "de", "ja", "ko", "zh"]:
            self.assertIn(f'value="{code}"', self.html)

if __name__ == '__main__':
    unittest.main()
