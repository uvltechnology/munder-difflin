# Marketing publisher execution

Plan: docs/superpowers/plans/2026-12-08-marketing-server-publishing.md
Spec: docs/superpowers/specs/2026-12-08-sales-conversations-marketing-design.md
Owner requested implementation on 2026-12-08 after the memory/connection correction.

- Task 1 complete: immutable private media, exact revision/hash approval, durable jobs and separate scoped Marketing auth.
- Task 2 complete and active: Meta adapters, guarded worker, fair scheduling and read-only reconciliation. Actual Facebook/Instagram publications positively verified.
- Task 3 complete and active: protected/native panel, Lichty broker CLI, separate OS-encrypted Marketing device pairing (read/draft/execute, no approval/cancel), generated role instructions, review and activation.

Ruling: Continue inline in existing logica/virtual-office checkout and existing GSD quick tracking. Preserve all prior dirty files; no commit/push. Per-file baselines under .workspace/marketing-publisher-20261208/base define the actual review diff.
Ruling: Current live Sales mode is automatic, not the obsolete draft-mode constraint in the original plan. Preserve its exact config/revision and receipts; marketing settings never call SalesConfig.update or invalidate Sales work.
Ruling: Existing sales:read device tokens gain no marketing scopes. Marketing uses a separate explicitly issued pairing credential. Owner approval is exposed only in the trusted owner UI; the Lichty broker never exposes approve or credentials.
Pre-flight: Task 1 produces revision/hash/attempt/media interfaces used by Task 2; every external write checks current approval, cancellation, credentials fingerprint and immutable media. Task 3 consumes sanitized jobs and scoped routes; browser results are not API receipts. Unsupported TikTok/YouTube stay selected with blockers.
Activation gate: no real upload/publication as a connectivity test. A fresh exact owner-approved package is required for live publication. Prepare/review deployment before privileged restart or new device access.

## Activation evidence - 2026-12-08

- Root Webuzo session used for scoped server restart and Sales-only Apache upload limits; exact source hashes and private SQLite/source/config backup recorded. Sales config unchanged, auto mode retained at revision 14, 11 prior reply receipts preserved; Sales and Stream health both 200.
- Original 21:30 Manila target missed; owner explicitly delegated an adjusted time. Exact r4 main was scheduled at 21:50, Facebook + Instagram only, caption from final master copy. Conditional silent fallback not used.
- Job `e11827176e45e623602a2329`, revision 1, hash `b1196d647245c11e90304539b681dfa16713e948f9c2ca7a9919348ab882ec07`, now **published**. Facebook `1092237333858095`; Instagram `18351657469286693`.
- Live provider-contract corrections: FINISH follows completed Facebook upload before encoding starts; relative Meta permalink is resolved only against the pinned HTTPS provider origin. Added RED/GREEN regressions, kept original upload ID and verified no prior FINISH before explicit recovery of the restart hold. Final receipt collection was read-only, without a replacement post.
- Native desktop restarted against the same LogicaVirtualOfficeDev profile and saved D: office. Actual Lichty `md-marketing status`, `get`, idempotent `execute`, and `md-social` discovery verified; no worker credential output. Encrypted unrelated desktop credentials unchanged.
- Verification: service suite **170/170**; targeted native/browser/owner-panel tests **45/45**; node/web typecheck and build passed. Full workspace suite **1255 passed, 146 failed, 11 skipped**; all 146 failing names also failed in the pre-review run (147 failures), no new failing names. These unrelated workspace failures are not claimed fixed.
- Three-agent autonomous ultra-review and fixes: `.workspace/logica/virtual-office/ultra-review/20261208-marketing/`. Final publication/activation/tool evidence: `.workspace/marketing-publisher-20261208/`.
- Owner-visible receipt and updated operational memory: `D:/Logica Virtual Office/video-production/jobs/video-invitation-tip-2026-12-08/meta-api-published-receipt.md`; LVO-45 completed from actual evidence. No commit/push.
