# Offline installation and deployment

## What “offline” means here

After a successful production-shell installation, the app opens, asks questions, applies independent rules, searches the included reference pack, saves/restores a synthetic session, and exports a handoff without a network connection. There is no inference server. A service worker caches static resources; IndexedDB stores only an explicitly saved synthetic session.

The optional neural path adds two separately provisioned requirements: the matching LiteRT-LM runtime variant must be cached, and the `.litertlm` model must be present as a local file. The file is reselected after reload. The app does not retain a multi-gigabyte copy in OPFS or download model weights automatically.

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

The supplied `public/_headers` is copied to the build for hosts supporting that file convention. Other hosts must configure equivalent HTTP headers. The CSP permits only same-origin resources, local worker/blob use and WebAssembly compilation; no external model endpoint or analytics domain is permitted. Production workers use classic IIFE bundles because LiteRT's module-worker fallback otherwise uses JavaScript eval, which this CSP disallows. Never add broad `unsafe-eval` merely to mask a loader failure.

Give `sw.js` and `index.html` no-cache response headers so update discovery works. Other build assets have versioned names. The generated service worker checks hashes before installation, waits for normal browser activation, and removes only caches with this application's prefix. Review updates and close existing tabs when an old worker remains active. Clinical content versioning and signing are distinct from the browser's app-update mechanism.

## USB and local distribution

A prebuilt directory and a legitimately acquired model file can be copied through removable storage. No npm installation is needed on the destination if the app has already been built. The browser still needs a secure origin to register its service worker:

1. Copy the built directory and local static-server script to the destination computer or a provisioner.
2. Serve it on the destination's localhost, or through a trusted HTTPS origin reachable by that device.
3. Open the app, confirm that Device reports App cache “Available,” and install using the browser's install control when supported.
4. Disconnect the network, reload, and verify a synthetic warning-sign case and reference search.
5. For optional neural use, acquire/transfer the gated model under its terms, provide an independently trusted digest, and initialize while the runtime assets are reachable. Then verify a separate disconnected load.

**A `file://` URL or an untrusted HTTP LAN address does not make this an offline-installable PWA.** This is particularly relevant on Android phones, where local static hosting may require additional provisioning software. This release does not supply a native APK, a trusted local certificate installation flow, or an automatic peer-to-peer installer. Those are explicit distribution gaps, not hidden dependencies.

Redistribution of weights is governed by their own terms; app source availability does not grant new model rights. The application never asks for a Hugging Face credential or stores one. Initial model-provider access may require an account and terms acceptance, even though ongoing local operation does not.

## Model setup and recovery

The expected SHA-256 field is mandatory. The model is hashed in bounded chunks, then passed as a local File/Blob to the official runtime. The runtime itself reads the local blob in chunks. Verifying a supplied digest protects against accidental corruption relative to that digest; it does not independently authenticate the publisher.

WebGPU capability, browser-specific buffer limits, memory availability and early-preview runtime compatibility can still prevent loading. The adapter fails after a bounded deadline, unloads its worker on failure, and leaves the deterministic app functional. No dummy response is substituted. A separate mock adapter is test-only and self-identifies.

The runtime files are checked against the application build's hashes and cached on demand. For a fully disconnected first load, provision the selected runtime beforehand. A browser's cache eviction may require re-provisioning. Model caching, resumed weight downloads, model signature trust roots, automatic rolling updates and cryptographic rollback governance are not implemented.

## Privacy boundary

No session or model output is sent to an app server. The CSP prevents arbitrary external connections, and source URLs are opened only through explicit user links. The app has no analytics, authentication service or backend database.

Local storage and exported reports are not encrypted by the app. Anyone with access to the browser profile or downloaded text may read them. “Local” does not establish regulatory compliance, access control, secure deletion, or clinical data suitability. Use invented cases only.

Delete saved practice data removes the saved IndexedDB session. It does not remove the currently open unsaved state, clipboard contents, previously exported files or a model file on disk; the UI says so. Browser “clear site data” removes app caches as well, after which a fresh installation is required.

## Field reliability study still required

Measure offline cold launch after reboot, interrupted installation, corrupted updates, full disk, storage eviction, battery interruption, clock changes, multi-tab updates and browser upgrades on each target device/browser combination. Measure memory and energy with platform tools; browser heap approximations do not measure total GPU allocation. See the validation roadmap for the device matrix.
