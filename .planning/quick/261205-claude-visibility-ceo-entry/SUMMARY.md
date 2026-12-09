# Claude visibility and the CEO entry

Completed locally on `logica/virtual-office`; no source commit, push, deployment or credential changes.

The native VS Code Claude Code 2.1.336 binary remains authenticated through claude.ai with a Pro subscription. The titlebar had hidden Claude while its in-memory usage reading was empty after app restart. The all-engines view now keeps selected installed engines visible with a truthful pending label and plan, without inventing percentages or reusing an expired window. Real usage readings still replace that label. Explicit engine visibility choices and compact/icon modes remain respected.

The employee workspace now explains whose terminal is open and offers **Give CEO an idea**. This selects the existing CEO and opens Chat. The CEO chat explains the existing attachment/idea -> Setsuna -> Sumeragi -> employees -> review flow; engine/setup controls are marked Advanced. Queue delivery, attachment paths and evidence-based task status logic are unchanged.

Native check: the shortcut opened Setsuna's Chat with auto delivery enabled and files/folder/message controls visible. The Limits panel showed Claude Pro at 0% five-hour and 21% weekly, alongside Codex's 70% weekly. Other engine rows correctly said Not installed. These numbers describe usage quota, not employee progress.

Final verification:

- [Focused checks](focused-tests.log): 30 passed, zero failed (avatars, furniture/activities and pending/live/expired usage handling).
- [Typechecks](typecheck.log): node and web passed.
- [Production build](build.log): passed, including main assets copy.
- [Full suite](full-suite.log): 985 tests, 874 passed, 100 failed, 11 skipped.
- [Baseline comparison](suite-comparison.json): the same 100 failure titles, no new or resolved failures. [All existing failures by name](known-failures.md).
- Scoped `git diff --check` passed; Git's existing LF/CRLF advisory is informational.

The team artwork and bed/chair follow-ups are recorded in [the avatar task](../261205-t9j-apply-matching-four-view-isometric-artwo/SUMMARY.md). Existing source changes and the D: profile/task records were retained.
