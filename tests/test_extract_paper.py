import importlib.util
import sys
import unittest
from copy import deepcopy
from pathlib import Path


SCRIPT_PATH = Path(__file__).resolve().parents[1] / "scripts" / "extract_paper.py"
SPEC = importlib.util.spec_from_file_location("extract_paper", SCRIPT_PATH)
extract_paper = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = extract_paper
SPEC.loader.exec_module(extract_paper)


class SectionOverrideTests(unittest.TestCase):
    def setUp(self):
        self.original_config = extract_paper.CONFIG

    def tearDown(self):
        extract_paper.CONFIG = self.original_config

    def test_generic_sections_are_untouched_without_explicit_overrides(self):
        sections = [
            {
                "id": "abstract",
                "title": "Abstract",
                "paragraphs": ["A paper about coastal erosion."],
            },
            {
                "id": "4-results",
                "title": "4 Results",
                "paragraphs": ["The shoreline receded by two metres."],
            },
            {
                "id": "references",
                "title": "References",
                "paragraphs": ["Researcher, 2025."],
            },
        ]
        before = deepcopy(sections)
        extract_paper.CONFIG = {"specialCases": {}}

        result = extract_paper.apply_configured_section_overrides(sections)

        self.assertIs(result, sections)
        self.assertEqual(result, before)
        self.assertEqual(
            [section["id"] for section in result],
            ["abstract", "4-results", "references"],
        )

    def test_override_requires_explicit_configuration(self):
        sections = [
            {"id": "4-results", "title": "4 Results", "paragraphs": ["Original."]}
        ]
        extract_paper.CONFIG = {
            "specialCases": {
                "sectionOverrides": [
                    {"id": "4-results", "paragraphs": ["Corrected explicitly."]}
                ]
            }
        }

        result = extract_paper.apply_configured_section_overrides(sections)

        self.assertEqual(result[0]["paragraphs"], ["Corrected explicitly."])

    def test_missing_section_is_not_silently_appended(self):
        sections = [{"id": "abstract", "title": "Abstract", "paragraphs": []}]
        extract_paper.CONFIG = {
            "specialCases": {
                "sectionOverrides": [
                    {
                        "id": "ethics-statement",
                        "title": "Ethics statement",
                        "paragraphs": ["Explicit text."],
                    }
                ]
            }
        }

        with self.assertRaisesRegex(SystemExit, "appendIfMissing"):
            extract_paper.apply_configured_section_overrides(sections)

        self.assertEqual([section["id"] for section in sections], ["abstract"])

    def test_config_can_explicitly_append_a_missing_section(self):
        sections = [{"id": "abstract", "title": "Abstract", "paragraphs": []}]
        extract_paper.CONFIG = {
            "specialCases": {
                "sectionOverrides": [
                    {
                        "id": "ethics-statement",
                        "title": "Ethics statement",
                        "paragraphs": ["Author-supplied text."],
                        "appendIfMissing": True,
                    }
                ]
            }
        }

        result = extract_paper.apply_configured_section_overrides(sections)

        self.assertEqual(result[-1]["id"], "ethics-statement")
        self.assertEqual(result[-1]["paragraphs"], ["Author-supplied text."])


class PaperSpecificLeakageTests(unittest.TestCase):
    def test_extractor_contains_no_blind_refusal_section_payloads(self):
        source = SCRIPT_PATH.read_text(encoding="utf-8")
        forbidden = (
            "Blind RefusalPREPRINT",
            "3-1-taxonomy-design",
            "3-5-human-validation",
            "e-4-dual-use-stratification",
            "Language models refuse to help users navigate unjust rules",
        )
        for value in forbidden:
            with self.subTest(value=value):
                self.assertNotIn(value, source)


if __name__ == "__main__":
    unittest.main()
