"""Offline regression tests for the model provisioner; no real weights or tokens.

Run with: python3 -B tests/provision-model.test.py
"""

from contextlib import ExitStack, redirect_stdout
from email.message import Message
import hashlib
import importlib.util
import io
import json
from pathlib import Path
from types import SimpleNamespace
import tempfile
import unittest
from unittest import mock
import urllib.request


ROOT = Path(__file__).resolve().parent.parent
MODULE_SPEC = importlib.util.spec_from_file_location(
    "docinabox_provision_model", ROOT / "scripts/provision-model.py"
)
PROVISION = importlib.util.module_from_spec(MODULE_SPEC)
MODULE_SPEC.loader.exec_module(PROVISION)

PAYLOAD = b"DocInABox tiny synthetic model fixture.\n"
TOKEN = "hf_testtoken00000001"
FIXTURE_SPEC = {
    "id": "fixture",
    "repository": "fixture/model",
    "revision": "a" * 40,
    "filename": "fixture.litertlm",
    "bytes": len(PAYLOAD),
    "sha256": hashlib.sha256(PAYLOAD).hexdigest(),
    "downloadUrl": "https://huggingface.co/fixture/model/resolve/" + "a" * 40 + "/fixture.litertlm",
    "pageUrl": "https://huggingface.co/fixture/model",
    "termsUrl": "https://huggingface.co/fixture/model",
}


def headers(**values):
    result = Message()
    for key, value in values.items():
        result[key.replace("_", "-")] = str(value)
    return result


class FakeResponse(io.BytesIO):
    def __init__(self, body, status=200, response_headers=None):
        super().__init__(body)
        self.status = status
        self.headers = response_headers if response_headers is not None else headers(Content_Length=len(body))


class FakeOpener:
    def __init__(self, responses=()):
        self.responses = list(responses)
        self.requests = []

    def open(self, request, timeout):
        self.requests.append(request)
        if not self.responses:
            raise AssertionError("The provisioner attempted an unexpected request.")
        return self.responses.pop(0)


class ResponseValidationTests(unittest.TestCase):
    def validate(self, status, response_headers, offset=0):
        return PROVISION.validate_response(status, response_headers, offset, FIXTURE_SPEC)

    def test_valid_full_response_and_ignored_range_restart_from_zero(self):
        full = headers(Content_Length=len(PAYLOAD))
        self.assertEqual(self.validate(200, full), 0)
        self.assertEqual(self.validate(200, full, 7), 0)

    def test_valid_resume_requires_exact_start_end_total_and_length(self):
        offset = 7
        partial = headers(
            Content_Range=f"bytes {offset}-{len(PAYLOAD)-1}/{len(PAYLOAD)}",
            Content_Length=len(PAYLOAD)-offset,
        )
        self.assertEqual(self.validate(206, partial, offset), offset)

    def test_rejects_malformed_or_mismatched_ranges(self):
        size, offset = len(PAYLOAD), 7
        invalid = (
            "", f"bytes 0-{size-1}/{size}", f"bytes {offset}-{size-2}/{size}",
            f"bytes {offset}-{size-1}/{size+1}", f"bytes {offset}-{size-1}/*",
            f"items {offset}-{size-1}/{size}", f"bytes {offset}-/{size}",
        )
        for value in invalid:
            with self.subTest(content_range=value), self.assertRaises(ValueError):
                self.validate(206, headers(Content_Range=value), offset)

    def test_rejects_wrong_lengths_and_transfer_encodings(self):
        for length in (0, len(PAYLOAD)-1, len(PAYLOAD)+1):
            with self.subTest(length=length), self.assertRaises(ValueError):
                self.validate(200, headers(Content_Length=length))
        with self.assertRaises(ValueError):
            self.validate(206, headers(
                Content_Range=f"bytes 7-{len(PAYLOAD)-1}/{len(PAYLOAD)}",
                Content_Length=len(PAYLOAD),
            ), 7)
        for encoding in ("gzip", "br"):
            with self.subTest(encoding=encoding), self.assertRaises(ValueError):
                self.validate(200, headers(Content_Encoding=encoding))

    def test_malformed_length_error_does_not_echo_provider_input(self):
        value = "provider-controlled-value"
        with self.assertRaises(ValueError) as failure:
            self.validate(200, headers(Content_Length=value))
        self.assertNotIn(value, str(failure.exception))

    def test_missing_content_length_is_allowed_for_stream_verification(self):
        self.assertEqual(self.validate(200, headers()), 0)

    def test_rejects_error_status_and_invalid_saved_offsets(self):
        for status in (301, 401, 403, 404, 416, 500):
            with self.subTest(status=status), self.assertRaises(ValueError):
                self.validate(status, headers())
        for offset in (-1, len(PAYLOAD), len(PAYLOAD)+1, 1.5, "7"):
            with self.subTest(offset=offset), self.assertRaises(ValueError):
                self.validate(200, headers(), offset)


class RedirectTests(unittest.TestCase):
    def setUp(self):
        self.handler = PROVISION.ProviderRedirects()
        self.request = urllib.request.Request(
            FIXTURE_SPEC["downloadUrl"],
            headers={"Authorization": "Bearer " + TOKEN, "Range": "bytes=7-"},
        )

    def redirect(self, target, request=None):
        return self.handler.redirect_request(
            request or self.request, None, 302, "Found", headers(), target
        )

    def test_same_origin_retains_authentication_and_range(self):
        result = self.redirect("https://huggingface.co/fixture/redirected")
        self.assertEqual(result.get_header("Authorization"), "Bearer " + TOKEN)
        self.assertEqual(result.get_header("Range"), "bytes=7-")

    def test_cross_host_redirect_strips_authorization_but_keeps_range(self):
        result = self.redirect("https://us.aws.cdn.hf.co/fixture/model")
        self.assertIsNone(result.get_header("Authorization"))
        self.assertEqual(result.get_header("Range"), "bytes=7-")
        second = self.redirect("https://us.gcp.cdn.hf.co/fixture/model", result)
        self.assertIsNone(second.get_header("Authorization"))
        self.assertEqual(second.get_header("Range"), "bytes=7-")
        self.assertEqual(self.request.get_header("Authorization"), "Bearer " + TOKEN)

    def test_rejects_unapproved_hosts_schemes_userinfo_and_ports(self):
        invalid = (
            "https://unapproved.example/model",
            "https://huggingface.co.unapproved.example/model",
            "https://unapproved-huggingface.co/model",
            "http://huggingface.co/model",
            "ftp://huggingface.co/model",
            "https://user:password@huggingface.co/model",
            "https://@huggingface.co/model",
            "https://:@huggingface.co/model",
            "https://huggingface.co:444/model",
            "https://us.aws.cdn.hf.co:444/model",
            "https://huggingface.co:not-a-port/model",
        )
        for target in invalid:
            with self.subTest(target=target), self.assertRaises(ValueError):
                self.redirect(target)

    def test_explicit_standard_https_port_remains_allowed(self):
        result = self.redirect("https://us.aws.cdn.hf.co:443/fixture/model")
        self.assertIsNone(result.get_header("Authorization"))


class ProvisionTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(prefix="docinabox-provision-test-")
        self.addCleanup(self.temporary.cleanup)
        self.directory = Path(self.temporary.name)
        self.destination = self.directory / FIXTURE_SPEC["filename"]
        self.partial = self.directory / (FIXTURE_SPEC["filename"] + ".part")
        self.manifest = self.directory / "manifest.json"
        self.args = SimpleNamespace(output=str(self.directory), check=False, no_prompt=True)
        self.output = io.StringIO()
        self.contexts = ExitStack()
        self.addCleanup(self.contexts.close)
        self.contexts.enter_context(mock.patch.dict(PROVISION.SPEC, FIXTURE_SPEC, clear=True))
        self.contexts.enter_context(mock.patch.dict(PROVISION.os.environ, {"HF_TOKEN": TOKEN}))
        self.contexts.enter_context(mock.patch.object(PROVISION.shutil, "disk_usage", return_value=SimpleNamespace(free=10**9)))
        self.contexts.enter_context(mock.patch("socket.create_connection", side_effect=AssertionError("Network access is forbidden in provisioning tests.")))

    def run_provision(self, *responses):
        opener = FakeOpener(responses)
        with mock.patch.object(PROVISION.urllib.request, "build_opener", return_value=opener), redirect_stdout(self.output):
            PROVISION.provision(self.args)
        return opener

    def assert_no_publication(self):
        self.assertFalse(self.manifest.exists())
        self.assertFalse((self.directory / "manifest.json.tmp").exists())
        self.assertFalse((self.directory / ".provision.lock").exists())

    def assert_published(self):
        self.assertEqual(self.destination.read_bytes(), PAYLOAD)
        result = json.loads(self.manifest.read_text())
        self.assertEqual(result["bytes"], len(PAYLOAD))
        self.assertEqual(result["sha256"], hashlib.sha256(PAYLOAD).hexdigest())
        self.assertEqual(result["revision"], FIXTURE_SPEC["revision"])
        self.assertIn("provisionedAt", result)
        self.assertFalse(self.partial.exists())
        self.assertFalse((self.directory / ".provision.lock").exists())
        for path in self.directory.iterdir():
            self.assertNotIn(TOKEN.encode(), path.read_bytes())
        self.assertNotIn(TOKEN, self.output.getvalue())

    def test_full_download_publishes_only_verified_fixture_without_token(self):
        opener = self.run_provision(FakeResponse(PAYLOAD))
        self.assert_published()
        self.assertEqual(len(opener.requests), 1)
        self.assertEqual(opener.requests[0].full_url, FIXTURE_SPEC["downloadUrl"])
        self.assertIsNone(opener.requests[0].get_header("Range"))

    def test_exact_range_resume_appends_and_publishes_complete_digest(self):
        offset = 7
        self.partial.write_bytes(PAYLOAD[:offset])
        response = FakeResponse(PAYLOAD[offset:], 206, headers(
            Content_Range=f"bytes {offset}-{len(PAYLOAD)-1}/{len(PAYLOAD)}",
            Content_Length=len(PAYLOAD)-offset,
        ))
        opener = self.run_provision(response)
        self.assertEqual(opener.requests[0].get_header("Range"), f"bytes={offset}-")
        self.assert_published()

    def test_server_ignoring_range_replaces_partial_instead_of_appending(self):
        self.partial.write_bytes(b"stale prefix")
        opener = self.run_provision(FakeResponse(PAYLOAD))
        self.assertEqual(opener.requests[0].get_header("Range"), "bytes=12-")
        self.assert_published()

    def test_mismatched_resume_does_not_modify_partial_or_publish(self):
        prefix = PAYLOAD[:7]
        self.partial.write_bytes(prefix)
        response = FakeResponse(PAYLOAD[8:], 206, headers(
            Content_Range=f"bytes 8-{len(PAYLOAD)-1}/{len(PAYLOAD)}",
            Content_Length=len(PAYLOAD)-8,
        ))
        with self.assertRaises(ValueError):
            self.run_provision(response)
        self.assertEqual(self.partial.read_bytes(), prefix)
        self.assertFalse(self.destination.exists())
        self.assert_no_publication()

    def test_incomplete_body_retains_resumable_bytes_without_manifest(self):
        prefix = PAYLOAD[:7]
        response = FakeResponse(prefix, response_headers=headers(Content_Length=len(PAYLOAD)))
        with self.assertRaises(ValueError):
            self.run_provision(response)
        self.assertEqual(self.partial.read_bytes(), prefix)
        self.assertFalse(self.destination.exists())
        self.assert_no_publication()

    def test_oversized_body_cannot_publish_or_write_beyond_pinned_size(self):
        response = FakeResponse(PAYLOAD + b"extra", response_headers=headers(Content_Length=len(PAYLOAD)))
        with self.assertRaises(ValueError):
            self.run_provision(response)
        self.assertFalse(self.destination.exists())
        self.assertLessEqual(self.partial.stat().st_size, len(PAYLOAD))
        self.assert_no_publication()

    def test_wrong_digest_removes_corrupt_partial_and_does_not_publish(self):
        wrong = b"!" * len(PAYLOAD)
        with self.assertRaises(ValueError):
            self.run_provision(FakeResponse(wrong))
        self.assertFalse(self.partial.exists())
        self.assertFalse(self.destination.exists())
        self.assert_no_publication()

    def test_invalid_existing_final_removes_stale_publication_marker(self):
        for wrong in (PAYLOAD[:-1], b"!" * len(PAYLOAD)):
            with self.subTest(size=len(wrong)):
                self.destination.write_bytes(wrong)
                self.manifest.write_text(json.dumps(FIXTURE_SPEC))
                with self.assertRaises(ValueError):
                    self.run_provision()
                self.assertEqual(self.destination.read_bytes(), wrong)
                self.assert_no_publication()

    def test_valid_existing_final_is_reverified_without_network(self):
        self.destination.write_bytes(PAYLOAD)
        opener = self.run_provision()
        self.assertEqual(opener.requests, [])
        self.assert_published()

    def test_complete_partial_is_verified_and_published_without_network(self):
        self.partial.write_bytes(PAYLOAD)
        opener = self.run_provision()
        self.assertEqual(opener.requests, [])
        self.assert_published()

    def test_corrupt_complete_partial_never_becomes_a_final_model(self):
        self.partial.write_bytes(b"!" * len(PAYLOAD))
        with self.assertRaises(ValueError):
            self.run_provision()
        self.assertFalse(self.partial.exists())
        self.assertFalse(self.destination.exists())
        self.assert_no_publication()

    def test_access_check_uses_head_and_creates_no_local_artifacts(self):
        self.args.check = True
        opener = self.run_provision(FakeResponse(b"", response_headers=headers(Content_Length=len(PAYLOAD))))
        self.assertEqual(opener.requests[0].get_method(), "HEAD")
        self.assertEqual(list(self.directory.iterdir()), [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
