"""
Comprehensive Unit Tests for Saffron Clipper Sidebar Feature Navigation & Collapsible Panels
Author: Krish
"""
import re
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent

class TestSidebarNavigation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (PROJECT_ROOT / "index.html").read_text(encoding="utf-8")
        cls.app_js = (PROJECT_ROOT / "app.js").read_text(encoding="utf-8")
        cls.style_css = (PROJECT_ROOT / "style.css").read_text(encoding="utf-8")

    def test_01_all_sidebar_jump_targets_exist(self):
        """Verify that every [data-jump] button in the sidebar points to an existing DOM ID."""
        # Find all data-jump targets in index.html
        jump_targets = re.findall(r'data-jump="([^"]+)"', self.html)
        self.assertGreaterEqual(len(jump_targets), 10, "Expected at least 10 sidebar feature shortcuts")

        for target in jump_targets:
            self.assertIn(f'id="{target}"', self.html, f"Target id='{target}' referenced by data-jump does not exist in index.html")

    def test_02_studio_workflow_steps_exist(self):
        """Verify step 01 to step 05 exist with correct IDs."""
        expected_steps = ["step-import", "step-format", "step-crop", "step-captions", "style-panel"]
        for step_id in expected_steps:
            self.assertIn(f'id="{step_id}"', self.html, f"Step ID '{step_id}' missing in index.html")

    def test_03_secondary_tools_are_collapsible_details(self):
        """Verify that secondary tools are collapsible <details class="panel"> to eliminate vertical scrolling bloat."""
        collapsible_panels = ["queue-panel", "ai-panel", "creators-panel", "live-panel"]
        for panel_id in collapsible_panels:
            pattern = re.compile(rf'<details[^>]*\bid="{panel_id}"', re.IGNORECASE)
            self.assertTrue(pattern.search(self.html), f"Panel '{panel_id}' must be a collapsible <details> element")

    def test_04_js_navigation_and_scrollspy_wired(self):
        """Verify that app.js contains the jump handler and ScrollSpy observer."""
        self.assertIn("data-jump", self.app_js)
        self.assertIn("handleJump", self.app_js)
        self.assertIn("scrollIntoView", self.app_js)
        self.assertIn("highlightPanel", self.app_js)
        self.assertIn("step-import", self.app_js)
        self.assertIn("step-captions", self.app_js)

    def test_05_css_jump_styles_present(self):
        """Verify that style.css contains proper styles for jump buttons, badges, and details panels."""
        self.assertIn(".nav-jump", self.style_css)
        self.assertIn(".jump-num", self.style_css)
        self.assertIn(".jump-badge", self.style_css)
        self.assertIn("details.panel", self.style_css)
        self.assertIn("details.panel summary", self.style_css)

    def test_06_no_hindi_characters_in_files(self):
        """Verify zero Hindi/Devanagari characters exist in any updated file."""
        pattern = re.compile(r'[\u0900-\u097F]')
        for name, text in [("index.html", self.html), ("app.js", self.app_js), ("style.css", self.style_css)]:
            matches = pattern.findall(text)
            self.assertEqual(matches, [], f"Found forbidden Hindi characters in {name}: {matches[:5]}")

    def test_07_developer_attribution_retained(self):
        """Verify attribution is strictly Krish."""
        self.assertIn("by <strong>Krish</strong>", self.html)
        self.assertNotIn("Ajay", self.html)

if __name__ == "__main__":
    unittest.main()
