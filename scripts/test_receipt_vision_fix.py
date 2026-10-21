"""Offline regression tests for the v0.9.3 receipt scanner hotfix.

Use: python scripts/test_receipt_vision_fix.py
No Ollama connection, DB changes, or receipt files required.
"""
import importlib.util
import json
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import patch

import httpx

ROOT = Path(__file__).resolve().parents[1]
# Avoid importing the whole FastAPI application just to test this pure module.
mock_g_ai = types.ModuleType("backend.g_ai")
mock_g_ai.ollama_endpoint = lambda: "http://127.0.0.1:11434"
with patch.dict(sys.modules, {"backend.g_ai": mock_g_ai}):
    spec = importlib.util.spec_from_file_location("receipt_vision_under_test", ROOT / "backend/receipt_vision.py")
    vision = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(vision)


class ScannerTests(unittest.TestCase):
    def test_parser_accepts_json_and_fences_not_noise(self):
        self.assertEqual(vision._object_from_text('{"merchant":"Walmart"}')["merchant"], "Walmart")
        self.assertEqual(vision._object_from_text('```json\n{"total":"73.53"}\n```')["total"], "73.53")
        self.assertEqual(vision._object_from_text('response: {"items":[]} thanks')["items"], [])
        self.assertEqual(vision._object_from_text('{"other":"value"}'), {})
        self.assertEqual(vision._object_from_text('not json'), {})

    def test_api_disables_thinking_and_enforces_json_schema(self):
        requests = []
        def handler(request):
            data = json.loads(request.content)
            requests.append(data)
            return httpx.Response(200, json={"message": {"content": json.dumps({
                "merchant": "Walmart", "purchase_date": "", "total": "73.53", "tax": "", "items": []})}})
        real_client = httpx.Client
        transport = httpx.MockTransport(handler)
        with patch.object(vision.httpx, "Client", side_effect=lambda **kw: real_client(transport=transport, **kw)):
            raw = vision._chat("qwen3.5:9b", b"image", vision.RECEIPT_INSTRUCTION, 2, structured=True)
        self.assertEqual(vision._object_from_text(raw)["total"], "73.53")
        self.assertIs(requests[0]["think"], False)
        self.assertIn("format", requests[0])
        self.assertIn("images", requests[0]["messages"][0])

    def test_fallbacks_if_vision_returns_empty_content(self):
        calls = []
        def fake_chat(model, image, instruction, timeout, *, structured=False):
            calls.append((model, image is not None, structured))
            if model == "glm-ocr":
                return "Walmart\nTOTAL 73.53\n"
            if image is not None:
                return ""  # Qwen response consumed by thinking; should fall back
            return '{"merchant":"Walmart","purchase_date":"","total":"73.53","tax":"","items":[]}'
        with patch.object(vision, "_chat", fake_chat):
            ocr, details, notices = vision.recognize_receipt(b"test-image", "png")
        self.assertEqual(details["total"], "73.53")
        self.assertTrue(any("recovered" in notice for notice in notices))
        self.assertEqual(calls, [("glm-ocr", True, False), ("qwen3.5:9b", True, True), ("qwen3.5:9b", False, True)])

    def test_ocr_failure_does_not_prevent_vision(self):
        def fake_chat(model, image, instruction, timeout, *, structured=False):
            if model == "glm-ocr":
                raise httpx.ConnectError("test unavailable")
            return '{"merchant":"Walmart", "items":[]}'
        with patch.object(vision, "_chat", fake_chat):
            text, obj, notices = vision.recognize_receipt(b"bytes", "png")
        self.assertEqual(text, "")
        self.assertEqual(obj["merchant"], "Walmart")
        self.assertTrue(any("OCR unavailable" in message for message in notices))

    def test_schema_unsupported_retries_json_mode(self):
        bodies = []
        def handler(request):
            data = json.loads(request.content)
            bodies.append(data)
            if isinstance(data.get("format"), dict):
                return httpx.Response(400, json={"error": "unsupported schema"})
            return httpx.Response(200, json={"message": {"content": '{"items":[]}'}})
        real_client = httpx.Client
        transport = httpx.MockTransport(handler)
        with patch.object(vision.httpx, "Client", side_effect=lambda **kw: real_client(transport=transport, **kw)):
            raw = vision._chat("qwen3.5:9b", None, "test", 2, structured=True)
        self.assertEqual(vision._object_from_text(raw), {"items": []})
        self.assertEqual(len(bodies), 2)
        self.assertEqual(bodies[1]["format"], "json")
        self.assertIs(bodies[1]["think"], False)


if __name__ == "__main__":
    unittest.main(verbosity=0)
    print("PASS: Qwen non-thinking JSON mode, Ollama fallback, OCR fallback, safe parsing")
