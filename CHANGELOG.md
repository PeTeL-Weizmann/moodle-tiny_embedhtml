# Changelog — tiny_embedhtml

All notable changes to this plugin are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [0.2] — 2026-05-31 (PTL #14358)

### Added
- `serve_draft.php` — new endpoint that serves draft HTML files **inline** (prevents browser download-trigger that draftfile.php causes for HTML content).
- `ajax.php` — new AJAX upload endpoint; returns both a persistent `draftfile.php` URL and a preview `serve_draft.php` URL.
- `classes/local/upload_handler.php` — server-side upload processing: validates extension, MIME type, and capability; stores file in user draft area.
- `classes/local/draft_server.php` — serves draft HTML files for the current user, guarded by `require_sesskey()`.
- `classes/observer.php` + `db/events.php` — event observer that listens to `question_created` / `question_updated`; converts any residual `serve_draft.php` URLs in question text to `@@PLUGINFILE@@` tokens as a server-side fallback.
- `amd/src/options.js` — new JS module that registers and exposes `usercontextid` to the editor (needed for reconstructing `draftfile.php` URLs at save time).
- Hebrew language file `lang/he/tiny_embedhtml.php`.

### Changed
- **Save flow refactored:** JS hook changed from `BeforeGetContent` to `SaveContent` for more reliable URL rewriting at submit time.
- `commands.js` — new `prepareContentForSave()` function rewrites `serve_draft.php` preview URLs to persistent `draftfile.php` URLs on save; strips editor-only attributes (`embedhtml-shim`, `data-preview-src`, `data-mce-selected`).
- `plugin.js` — `Options.register(editor)` now called before `setupCommands(editor)` to ensure option values are available when commands initialise.
- `plugininfo.php` — exposes `usercontextid` to the editor configuration so JavaScript can build correct `draftfile.php` paths.
- `plugininfo.php` — toolbar button visibility is now gated on `moodle/course:managefiles` at course context level, replacing the previously undefined `tiny/embedhtml:embedhtml` capability. The plugin walks up the context tree (`get_course_context()`) so the check works correctly on module, course, and question-bank pages alike.
- `options.js` — registers the `permissions` editor option (with `filepicker` field) so the server-side permission is available to JavaScript; exports new `getPermissions()` helper.
- `commands.js` — `addButton` and `addMenuItem` now include an `onSetup` callback that calls `api.setEnabled(false)` when `permissions.filepicker` is `false`; previously the `permissions.filepicker` flag was set in PHP but never read by the frontend.
- `configuration.js` — `figure.embedhtml` CSS changed from `display: inline-block` to `display: block`.
- `configuration.js` — extended `ExtendedValidElements` to allow `sandbox` and `data-*` attributes on iframes.
- `version.php` — bumped to `2026053101`; `requires` corrected to `2022112800` (Moodle 4.1).

### Fixed
- Embedded HTML files now survive Moodle's standard draft→permanent file save flow (previously `serve_draft.php` URLs were left in stored content).
- `isEmbedIframeTagForSave()` now also recognises `serve_draft.php` src attributes (was previously missed).

---

## [0.1-patch4] — 2026-04-19 (PTL #16423)

### Fixed
- Allow any teacher (non-editing teacher) to preview embedded HTML in edit mode.

---

## [0.1-patch3] — 2026-02-15 (PTL #15987)

### Fixed
- Accept `text/plain` MIME type during upload validation to accommodate browsers that report HTML files without a `text/html` content type.

---

## [0.1-patch2] — 2025-12-22 (PTL #15456)

### Added
- Backup and restore API support so embedded HTML files are included when a course or activity is backed up and restored.

---

## [0.1-patch1] — 2025-08-12 (PTL #14660)

### Fixed
- Corrected capability check for the embed toolbar button — permission was evaluated in the wrong context.

---

## [0.1] — 2025-06-05 (PTL #13333)

### Added
- Initial release of `tiny_embedhtml` for Moodle 4.5 (ALPHA).
- Upload dialog for `.html` / `.htm` files with width/height configuration.
- Files stored in Moodle draft file area and embedded as `pluginfile.php` iframes.
- Sandboxed iframes: `allow-scripts allow-popups allow-forms` (no `allow-same-origin`).
- Capability `tiny/embedhtml:embedhtml` controls access to the toolbar button.
- Privacy API: `null_provider` (no personal data stored).
