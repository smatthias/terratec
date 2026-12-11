# R02 — local workspace and furniture lifecycle

Status: **Accepted for the scoped local Linux/Chromium workflow**.
Source: `663ee9de42b827fedd5d685c827924326e2e93f0`, `feature/toolset`.

Fixture: [local-workshop-v1.json](../fixtures/acceptance/local-workshop-v1.json),
SHA-256 `8837cd6a75f4c7eef4374fe71ec1324f29e2a21f067e3211246bb7b4649a0fb1`.
Baseline: [RELEASE_BASELINE.md](RELEASE_BASELINE.md).

The fixture enters the checksum-verified extracted application through Import
JSON. The harness does not edit Vue state or substitute application operations.
The local Linux/Chromium matrix is the scope; a narrow viewport is not a mobile
OS or every-device certification. No application defect was found in these cases;
this package adds explicit acceptance coverage.

| Acceptance criterion | Evidence |
| --- | --- |
| Real UI duplicate | Duplicate design creates a third design with private design/layer/part/feature IDs. Existing designs and rooms remain identical. |
| Independent copy editing | Editing the duplicate's panel height leaves both original designs and their placed references unchanged; placing the edited duplicate produces a 0.9 m copy beside the unchanged 0.72 m existing copy. |
| All-room deletion guard | Deletion is blocked with two original references; after deleting the active-room placement it remains blocked by the single inactive Kitchen reference. Downloaded JSON remains identical after each rejection. |
| Confirmation is scoped to the design | Switching to another design clears the pending delete confirmation and does not delete either design. |
| Safe deletion | Removing the last original placement permits deletion of only the original. The independent copy and edited duplicate survive with their Store placements and no orphan design IDs. |
| Desktop and narrow controls | Desktop lifecycle uses visible controls; at 390×844 the Designs taskbar exposes the selector/name field. Keyboard text editing and Tab commit rename the surviving duplicate; its input bounds stay within the viewport. |
| Persistence | Save creates a new record; a fresh browser context after a second packaged-process restart reopens the identical complete saved record and JSON export, then selects the surviving Store placement. |
| Existing workspace behavior retained | The same packaged run retains earlier room switches, material edits, Plan cancellation, group operations and history/rejection checks. The separate full production-browser suite covers the broader workspace. |

## Reproduction and retained evidence

- `npm test` includes [furniture-lifecycle.test.mjs](../shared/furniture-lifecycle.test.mjs)
  and all other Node regressions: 865 passing locally.
- `npm run test:browser:package` invokes
  [furniture-lifecycle-browser.mjs](../scripts/furniture-lifecycle-browser.mjs)
  through the existing extracted-package harness.
- Foundation run 47539379745 passed the focused packaged-browser case.
  `test-results/package-browser.json` records `r02Lifecycle` checks and a second
  saved project ID; `test-results/r02-lifecycle-reloaded.png` captures the reloaded UI.
- Container run 47539379802 passed.
- Foundation run 47539379745 passed the complete native/Node/build/budget/package,
  packaged-browser and full production-browser regression. All 865 Node tests
  passed. The acceptance evidence is tied to the source commit above.

R01's provider/machine choices are still open. They do not affect this independent
local workflow package. Full product release acceptance remains R18.
