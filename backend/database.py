
import os
from pathlib import Path
from pymongo import MongoClient
from dotenv import load_dotenv

# Load .env from the backend folder
env_path = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=env_path, override=True)


class Database:

    def __init__(self):
        self.uri = os.getenv("MONGODB_URI", "").strip()
        self.db_name = os.getenv("MONGODB_DB_NAME", "promptlens_db")
        self.client = None
        self.db = None
        self.error = None
        self.connect()

    def connect(self):

        if not self.uri:
            self.error = "MONGODB_URI is not configured"
            print(self.error)
            return

        try:
            self.client = MongoClient(
                self.uri,
                serverSelectionTimeoutMS=5000
            )

            self.client.admin.command("ping")

            self.db = self.client[self.db_name]
            self.error = None

            print("MongoDB connected successfully!")

        except Exception as exc:
            self.db = None
            self.error = f"MongoDB connection failed: {exc}"
            print(self.error)

    @property
    def connected(self):
        return self.db is not None

    def collection(self, name):

        if not self.connected:
            raise RuntimeError(
                self.error or "Database is unavailable"
            )

        return self.db[name]


database = Database()
