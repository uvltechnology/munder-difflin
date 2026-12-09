# Team isometric avatars and furniture alignment

Completed locally on `logica/virtual-office`; no source commit, push or deployment.

All twelve employees now use distinct transparent four-view artwork matching the approved CEO style. Both floor sprites and portrait cards use the same per-person sheet/crop registry. The existing CEO asset is unchanged. The normal image-element loader preserves the renderer CSP and procedural failure fallback; each source crop fits the existing 18x32 logical body with aligned feet.

Generation mode: built-in imagegen, one call per employee, using that person's original avatar for identity and the approved CEO sheet for style/camera. The PNGs were copied unchanged from generated outputs. [Final prompt set](image-prompts.json), [source provenance](generation-1.json), [second batch](generation-2.json), [third batch](generation-3.json), [dimensions/crops/hashes](image-validation.json).

Final saved assets, relative to the repository root:

| Person | Saved PNG |
| --- | --- |
| Sumeragi | `src/renderer/src/assets/logica-roster/sumeragi-isometric-v1.png` |
| Lockon | `src/renderer/src/assets/logica-roster/lockon-isometric-v1.png` |
| Louise | `src/renderer/src/assets/logica-roster/louise-isometric-v1.png` |
| Ian | `src/renderer/src/assets/logica-roster/ian-isometric-v1.png` |
| Feldt | `src/renderer/src/assets/logica-roster/feldt-isometric-v1.png` |
| Tieria | `src/renderer/src/assets/logica-roster/tieria-isometric-v1.png` |
| Aeolia | `src/renderer/src/assets/logica-roster/aeolia-isometric-v1.png` |
| Mileina | `src/renderer/src/assets/logica-roster/mileina-isometric-v1.png` |
| Lichty | `src/renderer/src/assets/logica-roster/lichty-isometric-v1.png` |
| Wang Liu Mei | `src/renderer/src/assets/logica-roster/wang-liu-mei-isometric-v1.png` |
| Marina | `src/renderer/src/assets/logica-roster/marina-isometric-v1.png` |
| Graham | `src/renderer/src/assets/logica-roster/graham-isometric-v1.png` |

User follow-ups corrected the furniture poses. Sleepers now follow the north/south mattress with their heads at the pillows and feet inside the bed, beneath the teal cover. Exactly two existing bed claims remain exclusive. Board-game players keep their actual chair anchors rather than inheriting the forward desk slide; their standing legs are cropped, and the two outward backrests draw behind them while the table draws in front. These are resting/seating transforms of the base artwork, not newly authored limb-animation cycles.

Verification: 27 avatar/room checks passed, including three reproduced pose failures and two reproduced furniture-occlusion failures before their fixes. Final combined verification with the subsequent Claude/CEO entry task: 30 focused checks passed; node/web typechecks and production build passed. Full suite: 985 total, 874 passed, 100 failed, 11 skipped. All 100 failure titles exactly match the earlier baseline, with no new failures. Final logs and comparison are in [the subsequent task](../261205-claude-visibility-ceo-entry/SUMMARY.md).

Native observations in the existing `D:/Logica Virtual Office` profile: distinct employee portraits/floor figures, opposite board-game players, and occupied beds with heads visible above their covers. Existing employee identities, job descriptions, actual task/report records and engine state were preserved. Baselines are in `../../outputs/employee-isometric-baseline-20261205` relative to the workspace root.
