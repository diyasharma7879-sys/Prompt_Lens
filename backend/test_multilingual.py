import copy
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from analyzer import analyze_prompt, detect_prompt_language
from improver import local_improve
from bson import ObjectId

import main
from models import AnalyzeRequest, ImproveRequest, SaveRequest, TemplateRequest


PROMPTS = {
    "English": (
        "Act as an experienced teacher. Context: I am preparing a beginner workshop on "
        "photosynthesis for 20 students. Task: Explain photosynthesis clearly with two "
        "everyday examples. Include exactly five steps and a short quiz. Format: Use "
        "headings and bullet points. Do not exceed 300 words."
    ),
    "Hindi": (
        "आप एक अनुभवी शिक्षक के रूप में कार्य करें। संदर्भ: मैं 20 विद्यार्थियों के लिए "
        "प्रकाश संश्लेषण पर शुरुआती कार्यशाला तैयार कर रहा हूँ। कार्य: प्रकाश संश्लेषण को "
        "दो रोज़मर्रा के उदाहरणों सहित स्पष्ट रूप से समझाएँ। ठीक पाँच चरण और एक छोटी "
        "प्रश्नोत्तरी शामिल करें। प्रारूप: शीर्षक और बिंदुओं का उपयोग करें। 300 शब्दों से "
        "अधिक न लिखें।"
    ),
    "Hinglish": (
        "Aap ek experienced teacher ki tarah kaam karein. Context: Main 20 students ke "
        "liye photosynthesis par beginner workshop prepare kar raha hoon. Task: "
        "Photosynthesis ko do everyday examples ke saath clearly samjhao. Exactly five "
        "steps aur ek short quiz include karo. Format: headings aur bullet points use "
        "karo. 300 words se zyada mat likho."
    ),
}


class MemoryCollection:
    def __init__(self):
        self.records = []

    def insert_one(self, record):
        saved = copy.deepcopy(record)
        saved["_id"] = ObjectId()
        self.records.append(saved)
        return SimpleNamespace(inserted_id=saved["_id"])


class MemoryDatabase:
    connected = True
    error = None

    def __init__(self):
        self.collections = {}

    def collection(self, name):
        return self.collections.setdefault(name, MemoryCollection())


class MultilingualPromptTests(unittest.TestCase):
    def test_language_detection_and_scoring_are_consistent(self):
        analyses = {
            language: analyze_prompt(prompt)
            for language, prompt in PROMPTS.items()
        }
        detected_languages = {
            language: detect_prompt_language(prompt)
            for language, prompt in PROMPTS.items()
        }

        self.assertEqual(detected_languages, {language: language for language in PROMPTS})
        self.assertEqual(
            {language: result["language"] for language, result in analyses.items()},
            {language: language for language in PROMPTS},
        )
        self.assertEqual(
            {result["score"] for result in analyses.values()},
            {100},
        )

    def test_explicit_language_override_is_preserved(self):
        analysis = analyze_prompt(PROMPTS["English"], language="Hindi")
        self.assertEqual(analysis["language"], "Hindi")
        self.assertEqual(analysis["score"], 100)

    def test_local_improver_uses_selected_output_language(self):
        english = local_improve(PROMPTS["English"], "Education", "Professional", "English")
        hindi = local_improve(PROMPTS["English"], "Education", "Professional", "Hindi")
        hinglish = local_improve(PROMPTS["English"], "Education", "Professional", "Hinglish")

        self.assertIn("## Background and Context", english["improved_prompt"])
        self.assertIn("## पृष्ठभूमि और संदर्भ", hindi["improved_prompt"])
        self.assertIn("## Background aur Context", hinglish["improved_prompt"])
        self.assertEqual(english["language"], "English")
        self.assertEqual(hindi["language"], "Hindi")
        self.assertEqual(hinglish["language"], "Hinglish")
        for result in (english, hindi, hinglish):
            self.assertIn(PROMPTS["English"], result["improved_prompt"])

    def test_language_defaults_preserve_older_api_clients(self):
        self.assertEqual(
            ImproveRequest(prompt="Write a plan").language,
            "English",
        )
        self.assertIsNone(AnalyzeRequest(prompt="Write a plan").language)
        self.assertIsNone(SaveRequest(original_prompt="Write a plan").language)
        self.assertEqual(
            TemplateRequest(
                title="Legacy Compatible",
                category="General",
                description="Compatible template.",
                prompt_text="Write a plan.",
            ).language,
            "English",
        )

    def test_language_validation_rejects_unsupported_values(self):
        with self.assertRaises(ValueError):
            ImproveRequest(prompt="Write a plan", language="French")

    def test_analysis_and_saved_prompt_records_store_the_language(self):
        database = MemoryDatabase()
        user = {"_id": ObjectId()}

        with patch.object(main, "database", database):
            for language, prompt in PROMPTS.items():
                result = main.analyze(AnalyzeRequest(prompt=prompt), user)
                self.assertEqual(result["language"], language)

            for language, prompt in PROMPTS.items():
                main.save(
                    SaveRequest(
                        original_prompt=prompt,
                        improved_prompt=prompt,
                        language=language,
                    ),
                    user,
                )

        prompts = database.collection("prompts").records
        history = database.collection("analysis_history").records
        self.assertEqual([record["language"] for record in prompts], list(PROMPTS) * 2)
        self.assertEqual([record["language"] for record in history], list(PROMPTS))


if __name__ == "__main__":
    unittest.main()
