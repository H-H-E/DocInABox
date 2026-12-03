# Install MedGemma 2 E4B

The Device view can download or import the official generic MedGemma 2 E4B LiteRT-LM checkpoint, verify it, and keep a local browser copy for subsequent offline use. Installation does not start inference. Select **Load installed model** when you want to initialize the optional WebGPU runtime.

The reference workspace works without this model. The model path is an early-preview research feature; the app, its rules and its outputs remain restricted to invented cases. Installing the correct bytes does not establish clinical validity or compatibility with a particular GPU.

## Pinned artifact

The catalog identifies one exact file from the [official repository](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm). Values below were obtained from the [public Hugging Face model API](https://huggingface.co/api/models/litert-community/medgemma-2-e4b-it-litert-lm?blobs=true) on **3 December 2026**.

| Field | Value |
| --- | --- |
| Repository | `litert-community/medgemma-2-e4b-it-litert-lm` |
| Revision | `077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc` |
| Filename | `medgemma-2-e4b-it.litertlm` |
| Exact size | `4692606976` bytes, approximately 4.69 GB / 4.37 GiB |
| Payload SHA-256 | `559f7104cf562b26d201019879ab3f122b5566817915bdb3b86099c3e6f4d793` |
| API access state | `gated: "auto"` |
| Pinned runtime | `@litert-lm/core@0.20.1` |

The [immutable download URL](https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm/resolve/077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc/medgemma-2-e4b-it.litertlm) includes that revision. The larger Google Tensor G6 checkpoint is a separate artifact and will fail this catalog's checks. A repository pointer's Git blob ID is not the model payload checksum; this catalog uses the API's `lfs.sha256` value.

## Direct installation in Device

1. Use a secure app origin: HTTPS or localhost. Have at least the model's full size available in browser storage, with additional free disk space for the app, runtime and the browser's own storage bookkeeping. Successful download does not guarantee enough GPU memory for inference.
2. Follow **Accept terms on Hugging Face**. Sign into your own provider account and complete its access process. The app does not accept HAI-DEF terms or submit access requests for you. Hugging Face grants gated access to individual accounts; a public file listing does not mean anonymous download is permitted. See [gated models](https://huggingface.co/docs/hub/models-gated).
3. Follow **Create a read token** and create a token for an account already authorized for this repository. Prefer a fine-grained token with read access limited to this model. A read token cannot accept the repository's terms for you. See [User Access Tokens](https://huggingface.co/docs/hub/security-tokens).
4. Enter the token in Device's password field and choose **Install MedGemma**. The field is cleared on submission. The token remains only in memory for the active download; it is not written to localStorage, IndexedDB, OPFS metadata, reports, source files or the model manifest. Never paste a token into a chat, Git commit, URL or issue report.
5. Keep the tab open while installation progresses. The worker writes bounded chunks to OPFS and verifies the complete byte count and SHA-256 before marking the model installed. **Pause download** retains resumable partial data; **Resume download** continues it when supported by a valid provider response. Re-enter a token if needed because it is not saved between operations or reloads.
6. Choose **Load installed model**. The same-origin LiteRT runtime is cached on demand. Loading into the GPU is separate from the download, and the app does not automatically load it after reload.
7. To check offline readiness, confirm the reference app cache, finish a successful runtime load, unload the model, disconnect, reload, and load the installed model again. A controlled test on the intended device is necessary; a completed download alone is not an offline-inference result.

The completion marker is written only after full integrity verification. A paused, incomplete, oversized or corrupted file is not a usable model. A resumed request must match the expected HTTP byte range and total size; the installer must not append a full response to a partial file when a server ignores Range.

## Import an existing official file

Open **Already downloaded the model?**, select the **Official model file**, and choose **Import model file**. Import copies and verifies the file into the same OPFS installation store. You do not need to enter a checksum or reselect the original file after every reload.

Import supports the pinned generic checkpoint only. Renaming another file will not make its byte length and digest match. Keep the original on a permitted local drive or removable medium if you need recovery after browser storage loss. The browser copy is origin-private; it is not a portable folder in the user's ordinary filesystem.

## Provision a local or same-origin bundle

A provisioner can acquire the checkpoint once, under the applicable access and distribution terms, and serve it from the same origin as the app. This is useful for a local static-server installation where the destination browser should not need to authenticate with Hugging Face.

This helper requires Python 3 and uses its standard library. From the project directory:

```sh
npm run provision:model
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

The provisioning command obtains the token through a hidden terminal prompt, or from `HF_TOKEN` if supplied securely in the process environment. Do not put the token in a command-line argument or commit it to an environment file. The command downloads the immutable artifact, checks its full size and digest, and writes the verified model and manifest into `public/models/`. That local directory and weight formats are ignored by Git. The subsequent build makes the bundle available under the app's origin.

Device detects a valid same-origin manifest, shows **Model supplied with this installation**, and offers **Install MedGemma** without a Hugging Face token field. The same pinned size and digest apply when the artifact is installed into OPFS. The model is excluded from the initial reference service-worker cache; it is acquired only through an explicit model-installation action.

Source-code publication does not grant permission to redistribute the checkpoint. Keep a prepared bundle local unless its intended distribution satisfies [HAI-DEF terms](https://developers.google.com/health-ai-developer-foundations/terms), including applicable notices and use restrictions. The app does not remove the provider gate, establish rights for other recipients, or change the project's licensing status. See [NOTICE](../NOTICE.md).

## Storage and recovery

OPFS storage is associated with the app's origin and browser profile. Changing host, scheme, port or profile can produce a different store. Clearing site data or browser eviction can remove it. A persistence request may be denied, and storage estimates are not a promise of future capacity. See [OPFS](https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system) and [browser storage quotas](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).

**Unload model** releases the inference worker but keeps the installed file. **Remove downloaded model** opens a deliberate confirmation before deleting the browser's model installation or partial download. This does not delete the source file on disk. Deleting a saved practice case is a different operation and does not remove model weights.

The import panel also offers **Load file for this tab** for an already acquired official checkpoint when there is insufficient browser storage for a second copy. If persistent storage is unsupported, its primary action is **Load local model file**. Both paths verify the same pinned size and SHA-256, then load the selected file without making a persistent browser copy. They require selecting the file again after reload and do not bypass WebGPU or memory requirements. The reference workspace remains usable if model loading fails. Explicit download/import actions request browser eviction protection on a best-effort basis; the Device view reports whether the browser granted it.

Full disk, revoked access, a changed provider response or a corrupted file must produce a failed or resumable installation, never a success marker. Retrying does not silently substitute a mock model.

## Network and CORS evidence

Direct installation requests the immutable provider URL with `credentials: 'omit'` and an authorization header for the active download. It does not rely on third-party browser cookies. Hugging Face redirects large files to its storage/CDN hosts. Clinical findings, free-text notes, prompts and outputs are not part of these requests; inference itself has no remote endpoint.

The deployment CSP permits the explicit provider/CDN origins alongside same-origin app resources. Hosts should use the repository's current CSP configuration and review the [official download host documentation](https://huggingface.co/docs/hub/models-downloading) and [machine-readable host list](https://huggingface.co/.well-known/meta.json) when updating it. Hosting platforms that add a stricter HTTP CSP can block a browser download even if the app's own policy allows it. A provider/CDN change requires a reviewed allowlist update, not a wildcard allowance for all HTTPS endpoints.

Observed on 3 December 2026, without credentials:

- The public model API returned the pinned revision, exact size, SHA-256 and `gated: "auto"`.
- A HEAD request to the pinned MedGemma URL returned HTTP `401`, `X-Error-Code: GatedRepo`, and a requirement for authorized authenticated access. No MedGemma weight bytes were retrieved.
- With a localhost Origin header, the provider's OPTIONS response permitted GET with `authorization,range`; its response exposed range and integrity-related headers and allowed that origin.
- A separate, publicly accessible Sentence Transformers file was used only to check transport behavior. A one-byte Range GET redirected to `us.aws.cdn.hf.co` and returned `206`, the matching Content-Range, `Access-Control-Allow-Origin: *` and `Access-Control-Expose-Headers: *`. This is evidence for an analogous public download path, not a successful authenticated MedGemma transfer.

The authenticated multi-gigabyte transfer, target-device loading and actual MedGemma inference were **not executed during this implementation**. Software tests of the installer, mocked transport and output constraints must stay distinct from those missing measurements. The model integration does not change any clinical validation gate.
