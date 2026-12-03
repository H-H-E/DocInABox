# Offline installation and deployment

## What “offline” means here

After a successful production-shell installation, the app opens, asks questions, applies independent rules, searches the included reference pack, saves/restores a synthetic session, and exports a handoff without a network connection. There is no inference server. A service worker caches static resources; IndexedDB stores only an explicitly saved synthetic session.

The optional neural path adds two separately provisioned requirements: the matching LiteRT-LM runtime variant must be cached, and the verified `.litertlm` model must be available locally. Device normally offers an explicit provider download or an official-file import into origin-private browser storage (OPFS). A completed installation survives reload without selecting the file again; loading it into the GPU remains an explicit action. When persistent storage is unavailable, a direct official-file load remains possible but requires reselection after reload. A browser-storage permission, capacity or eviction failure can still require reinstallation.

Opening an external source URL still requires connectivity. Browser caches are not permanent storage and can be evicted. Do not equate the operating system's “online” flag with actual internet reachability or cache completeness; the Device page separately reports verified app-cache availability.

## Build and serve

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

The build copies all pinned LiteRT-LM loader/WASM variants into `dist/runtime/`, currently about 126 MB uncompressed. These optional files are **not** in the initial reference cache. The reference assets and their exact sizes are listed in `dist/offline-manifest.json` and `evaluation/results/build-size.json`.

An alternative local static server, using Python's standard library, is included:

```sh
python scripts/serve-local.py --directory dist --port 4173
```

Use localhost for the bootstrap. This local static server is not a clinical backend and does not process inference or store patient data. It serves the files required by the browser.

## Static hosting

Host `dist/` on an HTTPS origin. The app uses a relative Vite base and can live in an origin subdirectory. Configure correct JavaScript/WASM content types and these response headers:

```text
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
```

The supplied `public/_headers` is copied to the build for hosts supporting that file convention. Other hosts must configure equivalent HTTP headers. Scripts and runtime assets remain same-origin; the CSP additionally permits the specific Hugging Face and download-CDN origins needed for explicit model installation. These endpoints transfer model bytes, not clinical data or inference requests. There is no analytics domain or inference service. Production workers use classic IIFE bundles because LiteRT's module-worker fallback otherwise uses JavaScript eval, which this CSP disallows. Never add broad `unsafe-eval` merely to mask a loader failure.

Hugging Face redirects large downloads to separate CDN hosts. Its [official download documentation](https://huggingface.co/docs/hub/models-downloading) and [machine-readable host list](https://huggingface.co/.well-known/meta.json) describe these origins; review both when updating the explicit CSP allowlist. An HTTP-header CSP and a document CSP are cumulative, so a host's stale `connect-src 'self'` policy will block the provider path even if the document permits it. The same-origin provisioning alternative in [model installation](model-installation.md) avoids browser contact with Hugging Face after a provisioner has acquired the file under its terms.

Give `sw.js` and `index.html` no-cache response headers so update discovery works. Other build assets have versioned names. The generated service worker checks hashes before installation, waits for normal browser activation, and removes only caches with this application's prefix. Review updates and close existing tabs when an old worker remains active. Clinical content versioning and signing are distinct from the browser's app-update mechanism.

## USB and local distribution

A prebuilt directory and a legitimately acquired model file can be copied through removable storage. No npm installation is needed on the destination if the app has already been built. The browser still needs a secure origin to register its service worker:

1. Copy the built directory and local static-server script to the destination computer or a provisioner.
2. Serve it on the destination's localhost, or through a trusted HTTPS origin reachable by that device.
3. Open the app, confirm that Device reports App cache “Available,” and install using the browser's install control when supported.
4. Disconnect the network, reload, and verify a synthetic warning-sign case and reference search.
5. For optional neural use, acquire/transfer the gated generic model under its terms and import it in Device. The app checks its pinned publisher-derived size and digest. Load it once while the same-origin runtime assets are reachable, then verify a separate disconnected load after reload.

**A `file://` URL or an untrusted HTTP LAN address does not make this an offline-installable PWA.** This is particularly relevant on Android phones, where local static hosting may require additional provisioning software. This release does not supply a native APK, a trusted local certificate installation flow, or an automatic peer-to-peer installer. Those are explicit distribution gaps, not hidden dependencies.

Redistribution of weights is governed by their own terms; app source availability does not grant new model rights. Direct provider installation uses a one-time read token that stays in memory and is not saved to browser storage, exports or source files. Initial model-provider access requires the individual user's account and terms acceptance while the repository remains gated. Ongoing local inference uses the installed file and needs no provider account request.

## Model setup and recovery

The catalog pins the generic official checkpoint's immutable revision, exact byte length and published SHA-256. Users do not enter a digest. The installation worker streams data into OPFS with bounded writes and hashing, and writes the completed marker only after the byte count and full digest match. Imports apply the same checks. The verified local File/Blob is passed to the official runtime, which reads it in chunks. A pinned digest establishes equality to the published artifact identified by this app release; it is not a clinical approval or a separately signed publisher attestation.

An interrupted provider download can retain a partial file. Resume requests use HTTP Range and validate the returned range and size before appending. Partial data is never offered as an installed model. A provider that ignores or contradicts the requested range must not cause corrupt concatenation. Resume may require entering a fresh read token; credentials are not retained with the partial file. Device exposes progress, pause, explicit load and deliberate removal separately.

WebGPU capability, browser-specific buffer limits, memory availability and early-preview runtime compatibility can still prevent loading. The adapter fails after a bounded deadline, unloads its worker on failure, and leaves the deterministic app functional. No dummy response is substituted. A separate mock adapter is test-only and self-identifies.

The runtime files are checked against the application build's hashes and cached on demand. For a fully disconnected first load, provision the selected runtime beforehand. A browser's cache or OPFS eviction may require re-provisioning. Persistent model installation and resumed downloads are implemented; model signature trust roots, automatic rolling updates and cryptographic rollback governance are not. The model stays outside the app-shell cache so installing the lightweight reference workspace does not implicitly download 4.69 GB.

For a locally served installation, `npm run provision:model` downloads and verifies the pinned checkpoint into the ignored `public/models/` directory and writes its manifest. Run the production build afterward, then use Device to install that same-origin artifact into browser storage. Do not publish a model-enabled build to a public host without satisfying the model's redistribution requirements. The provisioning script and catalog can be committed; the acquired weights, partial files, credentials and generated local model bundle are excluded from Git.

## Privacy boundary

No session or model output is sent to an app server or the model provider. Only explicit initial acquisition contacts Hugging Face and its allowed file CDN endpoints; the authorization header is used for provider file access. Session findings and model prompts are never part of that request. Inference operates on the installed local model. The CSP limits external connections to the provider download origins, and source URLs are opened only through explicit user links. The app has no analytics, application authentication service or backend database.

Local storage and exported reports are not encrypted by the app. Anyone with access to the browser profile or downloaded text may read them. “Local” does not establish regulatory compliance, access control, secure deletion, or clinical data suitability. Use invented cases only.

Delete saved practice data removes the saved IndexedDB session. It does not remove the currently open unsaved state, clipboard contents, previously exported files, the source model on disk or its installed OPFS copy. Use Remove downloaded model in Device for the browser's model copy. Browser “clear site data” can remove app caches, saved practice data and the installed model, after which a fresh installation is required.

## Field reliability study still required

Measure offline cold launch after reboot, interrupted installation, corrupted updates, full disk, storage eviction, battery interruption, clock changes, multi-tab updates and browser upgrades on each target device/browser combination. Measure memory and energy with platform tools; browser heap approximations do not measure total GPU allocation. See the validation roadmap for the device matrix.
