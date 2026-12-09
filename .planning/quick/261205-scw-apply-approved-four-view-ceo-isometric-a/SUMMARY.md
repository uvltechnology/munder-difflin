---
status: complete
---

# Approved CEO isometric avatar applied locally

The exact user-approved four-view PNG now supplies Setsuna's floor character and portrait. The source and built asset retain SHA-256 `ab9c8b472f33548a4778c00c5ce32a1c9d5746a43efdd5ce0475ffb4fd79b4b5`. Other workers, the approved office layout, role assignments and room scheduling were preserved. No source commit, push, deployment or live office/profile reset was performed.

## Implementation

- A small CEO-only atlas adapter samples four source crops while preserving body aspect ratio, the existing logical 18x32 dimensions and a common feet anchor. `SpritePortrait` uses the same approved front-view crop without importing Pixi into the portrait path.
- Four-row frame grids use their authored left view; existing three-row workers retain their mirrored right view. Replacing frames restores facing, logical dimensions, seated crop and sleeping transform.
- The first native check exposed an actual CSP error: Pixi's Assets loader tried to create a blob worker, was blocked by `script-src 'self'`, and took the procedural fallback. A failing entry-point regression reproduced this boundary. The final implementation follows the existing floor's normal Image-element loader; no security policy was changed. Fallback still preserves a visible CEO if the asset is unavailable.

## Verification

- `node --test test/ceo-isometric.test.cjs test/office-activities.test.cjs`: **20 passed, 0 failed**, including actual Pixi textures/sprite geometry, four-view/legacy facing, replacement, seated/bed transforms and actual cast loading under a simulated worker-blocking CSP. Initial failures are in red.log and csp-red.log; final output is in focused-tests.log.
- `npm run typecheck`: node and web passed, exit 0.
- `npm run build`: passed, exit 0; the emitted PNG is byte-identical to the approved concept.
- `npm run test:focused`: **975 tests; 864 passed, 100 failed, 11 skipped**. All 100 failure titles exactly match the recorded pre-task baseline after normalizing reporter path escaping. No new failures. See suite-comparison.json and known-failures.md for every title.
- Scoped `git diff --check` passed. The actual task delta was inspected against the three saved dirty-file baselines; unrelated source edits were preserved.
- Native app: reopened the existing **D:\Logica Virtual Office** config after renderer refresh; the full roster remained. The new CEO portrait was visible, the new floor body followed its random activity, and Setsuna was observed lying horizontally on the left mattress with Ian in the second bed. Names/status bubbles remained upright, with no floor sleeper. The app was returned to its maximized office view and Developer Tools closed.

## Limits

The approved concept provides four standing views, not a complete animation sheet. Those views follow existing floor movement, desk/sofa leg cropping and mattress rotation. Dedicated limb walk cycles, typing/sitting drawings and drawn sleeping frames have not been generated. Other staff have not yet received isometric artwork. Native development runtime was inspected; an installed Windows release was not packaged or tested.
