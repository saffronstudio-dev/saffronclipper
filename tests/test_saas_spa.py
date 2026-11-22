"""
Unit tests for Saffron Clipper SaaS Multi-View SPA Workspace Architecture
Author: Krish
"""
import re
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent

class TestSaasSpaArchitecture(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (PROJECT_ROOT / "index.html").read_text(encoding="utf-8")
        cls.app_js = (PROJECT_ROOT / "app.js").read_text(encoding="utf-8")
        cls.style_css = (PROJECT_ROOT / "style.css").read_text(encoding="utf-8")

    def test_01_wizard_stepper_elements(self):
        """Verify the 5-step wizard stepper exists at the top of #editor-view."""
        self.assertIn('id="wizard-stepper"', self.html)
        steps = ["step-import", "step-format", "step-crop", "step-captions", "style-panel"]
        for step in steps:
            self.assertIn(f'data-step="{step}"', self.html, f"Stepper missing tab for step: {step}")

    def test_02_flow_action_buttons(self):
        """Verify Next, Prev, and Tool-Return buttons exist with valid targets."""
        next_targets = re.findall(r'data-next="([^"]+)"', self.html)
        prev_targets = re.findall(r'data-prev="([^"]+)"', self.html)
        back_targets = re.findall(r'data-back="([^"]+)"', self.html)

        self.assertGreaterEqual(len(next_targets), 4, "Expected at least 4 Next buttons")
        self.assertGreaterEqual(len(prev_targets), 4, "Expected at least 4 Prev buttons")
        self.assertGreaterEqual(len(back_targets), 3, "Expected at least 3 Tool-Return buttons")

        for target in next_targets + prev_targets + back_targets:
            self.assertIn(f'id="{target}"', self.html, f"Flow button target id '{target}' does not exist in index.html")

    def test_03_spa_css_rules_enforce_single_view(self):
        """Verify CSS hides non-active panels and displays only active-spa-view."""
        self.assertIn("#editor-view > .panel", self.style_css)
        self.assertIn("display: none !important", self.style_css)
        self.assertIn(".active-spa-view", self.style_css)
        self.assertIn("display: block !important", self.style_css)
        self.assertIn(".wizard-stepper", self.style_css)
        self.assertIn(".stepper-tab", self.style_css)
        self.assertIn(".wizard-flow-actions", self.style_css)

    def test_04_js_spa_controller_and_hooks(self):
        """Verify app.js contains switchSpaView, handleJump, canvas redraw on crop, and event listeners."""
        self.assertIn("function switchSpaView", self.app_js)
        self.assertIn("function handleJump", self.app_js)
        self.assertIn("SPA_WIZARD_STEPS", self.app_js)
        self.assertIn("SPA_ALL_PANELS", self.app_js)
        self.assertIn("active-spa-view", self.app_js)
        self.assertIn("drawSource", self.app_js)
        self.assertIn("drawPreview", self.app_js)

    def test_05_no_hindi_characters(self):
        """Verify zero Hindi/Devanagari characters in index.html, app.js, and style.css."""
        pattern = re.compile(r'[\u0900-\u097F]')
        for name, text in [("index.html", self.html), ("app.js", self.app_js), ("style.css", self.style_css)]:
            matches = pattern.findall(text)
            self.assertEqual(matches, [], f"Found forbidden Hindi characters in {name}: {matches[:5]}")

    def test_06_branding_attribution(self):
        """Verify author attribution is strictly Krish."""
        self.assertIn("by <strong>Krish</strong>", self.html)
        self.assertIn("Built by Krish", self.html)
        self.assertNotIn("Ajay", self.html)

if __name__ == "__main__":
    unittest.main()
