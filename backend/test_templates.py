import copy
import re
import unittest
from types import SimpleNamespace

from bson import ObjectId
from fastapi.testclient import TestClient

import main


class FakeCursor:
    def __init__(self, records):
        self.records = records

    def sort(self, key, direction):
        self.records.sort(key=lambda record: record.get(key, ""), reverse=direction < 0)
        return self

    def __iter__(self):
        return iter(self.records)


class FakeTemplateCollection:
    def __init__(self):
        self.records = [
            {
                "_id": ObjectId(),
                "title": f"Starter {index:02}",
                "category": "Starter",
                "description": "Existing starter template",
                "prompt_text": f"Starter prompt {index}",
            }
            for index in range(1, 13)
        ]

    @staticmethod
    def matches(record, query):
        for key, expected in query.items():
            actual = record.get(key)
            if key == "title" and isinstance(expected, dict) and "$regex" in expected:
                if not re.search(expected["$regex"], actual or "", re.IGNORECASE):
                    return False
            elif isinstance(expected, dict) and "$ne" in expected:
                if actual == expected["$ne"]:
                    return False
            elif actual != expected:
                return False
        return True

    def create_index(self, *args, **kwargs):
        return None

    def count_documents(self, query):
        return sum(self.matches(record, query) for record in self.records)

    def find(self, query=None):
        query = query or {}
        return FakeCursor([
            copy.deepcopy(record)
            for record in self.records
            if self.matches(record, query)
        ])

    def find_one(self, query):
        for record in self.records:
            if self.matches(record, query):
                return copy.deepcopy(record)
        return None

    def insert_one(self, record):
        saved = copy.deepcopy(record)
        saved["_id"] = ObjectId()
        self.records.append(saved)
        return SimpleNamespace(inserted_id=saved["_id"])

    def update_one(self, query, update):
        for record in self.records:
            if self.matches(record, query):
                record.update(copy.deepcopy(update.get("$set", {})))
                return SimpleNamespace(matched_count=1, modified_count=1)
        return SimpleNamespace(matched_count=0, modified_count=0)

    def delete_one(self, query):
        for index, record in enumerate(self.records):
            if self.matches(record, query):
                del self.records[index]
                return SimpleNamespace(deleted_count=1)
        return SimpleNamespace(deleted_count=0)


class FakeDatabase:
    connected = True
    error = None

    def __init__(self):
        self.templates = FakeTemplateCollection()

    def collection(self, name):
        return self.templates


class TemplateApiTests(unittest.TestCase):
    def setUp(self):
        self.original_database = main.database
        self.original_overrides = main.app.dependency_overrides.copy()
        self.fake_database = FakeDatabase()
        main.database = self.fake_database
        self.user = {"_id": ObjectId(), "full_name": "Template Test"}
        main.app.dependency_overrides[main.require_current_user] = lambda: self.user
        self.client = TestClient(main.app)
        self.client.__enter__()
        self.starter_ids = {str(record["_id"]) for record in self.fake_database.templates.records}

    def tearDown(self):
        self.client.__exit__(None, None, None)
        main.app.dependency_overrides.clear()
        main.app.dependency_overrides.update(self.original_overrides)
        main.database = self.original_database

    @staticmethod
    def payload(**overrides):
        template = {
            "title": "Weekly Project Brief",
            "category": "Planning",
            "description": "Organize a project into clear weekly milestones.",
            "prompt_text": "Create a weekly project brief with goals, owners, milestones, risks, and next actions.",
        }
        template.update(overrides)
        return template

    def test_create_retrieve_update_delete_preserves_starter_templates(self):
        response = self.client.post("/api/templates", json=self.payload())

        self.assertEqual(response.status_code, 201)
        created = response.json()
        self.assertNotIn("created_by", created)
        template_id = created["_id"]
        self.assertEqual(len(self.client.get("/api/templates").json()), 13)
        self.assertEqual(
            self.client.get(f"/api/templates/{template_id}").json()["title"],
            "Weekly Project Brief",
        )

        updated_payload = self.payload(
            title="Weekly Team Project Brief",
            description="Coordinate milestones and owners for a team.",
        )
        updated = self.client.put(f"/api/templates/{template_id}", json=updated_payload)
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["title"], "Weekly Team Project Brief")

        deleted = self.client.delete(f"/api/templates/{template_id}")
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(self.client.get(f"/api/templates/{template_id}").status_code, 404)
        remaining_ids = {item["_id"] for item in self.client.get("/api/templates").json()}
        self.assertEqual(remaining_ids, self.starter_ids)

        starter_id = next(iter(self.starter_ids))
        self.assertEqual(self.client.put(
            f"/api/templates/{starter_id}",
            json=self.payload(title="Changed Starter"),
        ).status_code, 403)
        self.assertEqual(self.client.delete(f"/api/templates/{starter_id}").status_code, 403)

    def test_duplicate_titles_and_invalid_content_are_rejected(self):
        duplicate = self.client.post(
            "/api/templates",
            json=self.payload(title="starter 01"),
        )
        self.assertEqual(duplicate.status_code, 409)

        invalid = self.client.post(
            "/api/templates",
            json=self.payload(title="   ", prompt_text="   "),
        )
        self.assertEqual(invalid.status_code, 422)

    def test_selected_language_is_saved_and_legacy_templates_default_to_english(self):
        response = self.client.post(
            "/api/templates",
            json=self.payload(title="Hindi Writing Template", language="Hindi"),
        )

        self.assertEqual(response.status_code, 201)
        template = response.json()
        self.assertEqual(template["language"], "Hindi")
        self.assertEqual(
            self.fake_database.templates.find_one({"_id": ObjectId(template["_id"])})["language"],
            "Hindi",
        )
        self.assertTrue(all(
            item["language"] == "English"
            for item in self.client.get("/api/templates").json()
            if item["_id"] in self.starter_ids
        ))

    def test_only_creator_can_update_or_delete_custom_templates(self):
        created = self.client.post("/api/templates", json=self.payload()).json()
        self.user = {"_id": ObjectId(), "full_name": "Different User"}

        self.assertEqual(
            self.client.put(
                f"/api/templates/{created['_id']}",
                json=self.payload(title="Another User's Update"),
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(f"/api/templates/{created['_id']}").status_code,
            403,
        )

    def test_creation_requires_an_authenticated_user(self):
        main.app.dependency_overrides.pop(main.require_current_user)

        response = self.client.post("/api/templates", json=self.payload())

        self.assertEqual(response.status_code, 401)

    def test_invalid_template_id_returns_a_client_error(self):
        self.assertEqual(self.client.get("/api/templates/not-an-id").status_code, 400)


if __name__ == "__main__":
    unittest.main()
