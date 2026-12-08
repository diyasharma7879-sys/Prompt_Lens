import os
import time
import unittest
from unittest.mock import patch

import jwt
from pydantic import ValidationError

from auth import (
    AuthConfigurationError,
    create_session_token,
    decode_session_token,
    hash_password,
    hash_reset_token,
    verify_password,
)
from models import RegisterRequest, ResetPasswordRequest


class AuthSecurityTests(unittest.TestCase):
    def test_passwords_are_hashed_and_verified(self):
        stored_hash = hash_password("PromptLens-Test-Passphrase-93!")

        self.assertNotEqual(stored_hash, "PromptLens-Test-Passphrase-93!")
        self.assertTrue(verify_password("PromptLens-Test-Passphrase-93!", stored_hash))
        self.assertFalse(verify_password("incorrect-passphrase", stored_hash))

    def test_session_token_expires_and_contains_only_session_claims(self):
        with patch.dict(os.environ, {"JWT_SECRET_KEY": "test-secret-" * 5}):
            token, max_age = create_session_token("user-123", 4, remember_me=False)
            claims = decode_session_token(token)

            self.assertEqual(max_age, 12 * 60 * 60)
            self.assertEqual(claims["sub"], "user-123")
            self.assertEqual(claims["ver"], 4)
            self.assertNotIn("email", claims)
            expired = jwt.encode(
                {"sub": "user-123", "ver": 4, "exp": int(time.time()) - 1},
                os.environ["JWT_SECRET_KEY"],
                algorithm="HS256",
            )
            with self.assertRaises(jwt.ExpiredSignatureError):
                decode_session_token(expired)

    def test_signing_secret_must_be_configured(self):
        with patch.dict(os.environ, {"JWT_SECRET_KEY": "too-short"}):
            with self.assertRaises(AuthConfigurationError):
                create_session_token("user-123", 0, remember_me=False)

    def test_reset_tokens_are_stored_as_one_way_hashes(self):
        token = "one-time-reset-token"

        token_hash = hash_reset_token(token)

        self.assertNotEqual(token_hash, token)
        self.assertEqual(token_hash, hash_reset_token(token))

    def test_registration_accepts_eight_characters_and_rejects_shorter_passwords(self):
        registration = RegisterRequest(
            full_name="PromptLens User",
            email="user@example.com",
            password="Abcd1234",
            confirm_password="Abcd1234",
            terms_accepted=True,
        )
        self.assertEqual(registration.password, "Abcd1234")

        with self.assertRaises(ValidationError) as error:
            RegisterRequest(
                full_name="PromptLens User",
                email="user@example.com",
                password="Abcd123",
                confirm_password="Abcd123",
                terms_accepted=True,
            )
        self.assertEqual(
            error.exception.errors(include_url=False)[0]["msg"],
            "Password must be at least 8 characters long.",
        )

    def test_registration_still_requires_matching_confirmation(self):
        with self.assertRaises(ValidationError) as error:
            RegisterRequest(
                full_name="PromptLens User",
                email="user@example.com",
                password="Abcd1234",
                confirm_password="Abcd1235",
                terms_accepted=True,
            )
        self.assertIn("Passwords do not match", str(error.exception))

    def test_password_reset_uses_the_same_minimum_length(self):
        reset = ResetPasswordRequest(token="r" * 32, password="Abcd1234")
        self.assertEqual(reset.password, "Abcd1234")

        with self.assertRaises(ValidationError) as error:
            ResetPasswordRequest(token="r" * 32, password="Abcd123")
        self.assertEqual(
            error.exception.errors(include_url=False)[0]["msg"],
            "Password must be at least 8 characters long.",
        )


if __name__ == "__main__":
    unittest.main()
