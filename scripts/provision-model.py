"""Provision the pinned MedGemma checkpoint for an authorized local installation.

No dependencies outside Python's standard library. Credentials are never written.
Accept the provider's model terms in your own Hugging Face account first.
"""
import argparse
from datetime import datetime, timezone
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parent.parent
SPEC = json.loads((ROOT / "src/data/model-catalog.json").read_text())
HOSTS = frozenset({
    "huggingface.co", "cdn-lfs.hf.co", "cdn-lfs-us-1.hf.co", "cdn-lfs-eu-1.hf.co",
    "cas-bridge.xethub.hf.co", "cas-bridge.xethub-eu.hf.co", "cas-server.xethub.hf.co",
    "cas-server.xethub-eu.hf.co", "transfer.xethub.hf.co", "transfer.xethub-eu.hf.co",
    "aws.cdn.hf.co", "us.aws.cdn.hf.co", "us-east-1.aws.cdn.hf.co", "us-west-2.aws.cdn.hf.co",
    "eu-west-3.aws.cdn.hf.co", "ap-southeast-1.aws.cdn.hf.co", "us.gcp.cdn.hf.co",
    "us-east1.us.gcp.cdn.hf.co", "us-central1.us.gcp.cdn.hf.co", "us-west4.us.gcp.cdn.hf.co",
    "europe-west4.us.gcp.cdn.hf.co", "asia-southeast1.us.gcp.cdn.hf.co",
    "s3.us-east-1.amazonaws.com", "s3.eu-west-3.amazonaws.com",
})

class ProviderRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        old = urllib.parse.urlsplit(req.full_url)
        new = urllib.parse.urlsplit(newurl)
        try:
            approved_port = new.port in (None, 443)
        except ValueError:
            approved_port = False
        if (new.scheme != "https" or new.hostname not in HOSTS or not approved_port or
                new.username is not None or new.password is not None):
            raise ValueError("The provider redirected outside the approved HTTPS download hosts.")
        redirected = super().redirect_request(req, fp, code, msg, headers, newurl)
        if redirected and new.hostname != old.hostname:
            redirected.remove_header("Authorization")
        return redirected

def hash_existing(path):
    digest = hashlib.sha256()
    if path.exists():
        with path.open("rb") as source:
            while chunk := source.read(4 * 1024 * 1024):
                digest.update(chunk)
    return digest

def validate_response(status, headers, offset, spec=None):
    spec = SPEC if spec is None else spec
    if not isinstance(offset, int) or offset < 0 or offset >= spec["bytes"]:
        raise ValueError("The saved download offset is invalid.")
    if status not in (200, 206):
        raise ValueError("The provider did not return a model file.")
    if status == 206:
        match = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", headers.get("Content-Range", ""))
        if not match or tuple(map(int, match.groups())) != (offset, spec["bytes"]-1, spec["bytes"]):
            raise ValueError("The provider returned an unexpected byte range.")
    if headers.get("Content-Encoding", "identity") != "identity":
        raise ValueError("Unexpected model transfer encoding.")
    expected = spec["bytes"] - (offset if status == 206 else 0)
    length = headers.get("Content-Length")
    if length is not None and (not re.fullmatch(r"[0-9]+", length) or int(length) != expected):
        raise ValueError("The model transfer size does not match the pinned checkpoint.")
    return 0 if status == 200 else offset

def provision(args):
    token = os.environ.get("HF_TOKEN", "").strip()
    if not token and not args.check and not args.no_prompt and sys.stdin.isatty():
        print("Accept the model terms first: " + SPEC["pageUrl"])
        token = getpass.getpass("Hugging Face read token (hidden; used only for this download): ").strip()
    if token and not re.fullmatch(r"hf_[A-Za-z0-9]{8,250}", token):
        raise ValueError("The token format is invalid. Use a Hugging Face read token.")
    if not token and not args.check:
        raise ValueError("Model access requires a read token after terms acceptance. Run interactively or supply HF_TOKEN through your local secret store.")
    headers = {"Accept-Encoding": "identity", "User-Agent": "DocInABox-Provisioner/0.2"}
    if token:
        headers["Authorization"] = "Bearer " + token
    opener = urllib.request.build_opener(ProviderRedirects())
    if args.check:
        request = urllib.request.Request(SPEC["downloadUrl"], headers=headers, method="HEAD")
        with opener.open(request, timeout=45) as response:
            validate_response(response.status, response.headers, 0)
        print("Provider access verified. No model weights were downloaded.")
        return

    directory = Path(args.output).resolve()
    directory.mkdir(parents=True, exist_ok=True)
    destination = directory / SPEC["filename"]
    partial = directory / (SPEC["filename"] + ".part")
    manifest = directory / "manifest.json"
    lock = directory / ".provision.lock"
    try:
        lock_fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        raise ValueError("Another provisioner may be using this directory. Stop it before removing a stale .provision.lock.") from None
    try:
        os.close(lock_fd)
        # A manifest is a publication marker, never evidence that unchecked bytes
        # are still intact. Re-publish it only after this invocation verifies them.
        manifest.unlink(missing_ok=True)
        if destination.exists():
            if destination.stat().st_size == SPEC["bytes"] and hash_existing(destination).hexdigest() == SPEC["sha256"]:
                print("The existing model matches the pinned checksum.")
            else:
                raise ValueError("An existing final model does not match. Move it aside before provisioning.")
        else:
            offset = partial.stat().st_size if partial.exists() else 0
            if offset > SPEC["bytes"]:
                raise ValueError("The partial model is too large. Remove that partial file before retrying.")
            if shutil.disk_usage(directory).free < SPEC["bytes"] - offset + 256 * 1024 * 1024:
                raise ValueError("There is not enough free storage for the model and download reserve.")
            print(f"Pinned checkpoint: {SPEC['revision']}; {SPEC['bytes']:,} bytes.")
            print(f"Checking {offset:,} existing bytes before resuming.")
            digest = hash_existing(partial)
            if offset < SPEC["bytes"]:
                if offset:
                    headers["Range"] = f"bytes={offset}-"
                request = urllib.request.Request(SPEC["downloadUrl"], headers=headers)
                with opener.open(request, timeout=90) as response:
                    start = validate_response(response.status, response.headers, offset)
                    if start == 0:
                        digest = hashlib.sha256()
                    received = start
                    last_report = time.monotonic()
                    with partial.open("ab" if start else "wb") as target:
                        while chunk := response.read(1024 * 1024):
                            if received + len(chunk) > SPEC["bytes"]:
                                raise ValueError("The transfer exceeded the expected model size.")
                            target.write(chunk)
                            digest.update(chunk)
                            received += len(chunk)
                            if time.monotonic() - last_report > 3:
                                target.flush(); os.fsync(target.fileno())
                                print(f"Downloaded {received:,} / {SPEC['bytes']:,} bytes ({100*received/SPEC['bytes']:.1f}%).", flush=True)
                                last_report = time.monotonic()
                        target.flush(); os.fsync(target.fileno())
                if received != SPEC["bytes"]:
                    raise ValueError("The transfer ended early. Run the command again to resume.")
            if digest.hexdigest() != SPEC["sha256"]:
                partial.unlink(missing_ok=True)
                raise ValueError("SHA-256 mismatch. The corrupt partial was removed; no model was published.")
            os.replace(partial, destination)
        content = {**SPEC, "provisionedAt": datetime.now(timezone.utc).isoformat()}
        temporary = directory / "manifest.json.tmp"
        temporary.write_text(json.dumps(content, indent=2) + "\n")
        os.replace(temporary, manifest)
        print("Verified model and manifest are ready. Run npm run build to include them in an authorized installation.")
        print("Model weights are ignored by Git and must be distributed under the provider's terms.")
    finally:
        lock.unlink(missing_ok=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", default=str(ROOT / "public/models"))
    parser.add_argument("--check", action="store_true", help="Check provider access without downloading weights")
    parser.add_argument("--no-prompt", action="store_true", help="Never request an interactive credential")
    try:
        provision(parser.parse_args())
    except urllib.error.HTTPError as error:
        if error.code in (401, 403):
            print("Hugging Face denied access. Accept the model terms in your own account and use a read token with gated-repository access. No weights were downloaded.", file=sys.stderr)
        else:
            print(f"Provider request failed (HTTP {error.code}). A partial download, if any, is retained for resume.", file=sys.stderr)
        sys.exit(2)
    except urllib.error.URLError:
        print("The provider could not be reached. Check the connection and retry; partial bytes are retained.", file=sys.stderr)
        sys.exit(2)
    except (ValueError, OSError) as error:
        # These messages are authored locally and never contain response URLs or credentials.
        print(str(error) if isinstance(error, ValueError) else "A local file operation failed. Check storage space and permissions.", file=sys.stderr)
        sys.exit(2)
    except KeyboardInterrupt:
        print("Download paused. Run the same command to resume verified transfer.", file=sys.stderr)
        sys.exit(130)
