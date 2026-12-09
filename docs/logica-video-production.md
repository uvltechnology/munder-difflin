# Logica video production

Owner gives Setsuna the goal and source clips/files. Setsuna delegates through Sumeragi. The existing team produces a reviewable video package; the owner does not need to use a video editor.

## Handoffs

| Employee | Work | Required output |
| --- | --- | --- |
| Lichty | Plan the hook, audience, approved claims and post copy for Facebook, Instagram, TikTok and YouTube. After exact owner approval, schedule and publish the approved revision at the chosen time through authorized connections | Creative brief, calendar, actual scheduling/post IDs and platform links, or a specific blocker |
| Marina | Select takes, edit, caption and brand the video | Draft MP4, EDL/composition, captions, preview sheet and source list |
| Ian | Maintain local tools and reusable Remotion compositions | Reproducible setup/fix notes; no independent product claim changes |
| Graham | Check format, duration, dimensions, playback, frames, audio and caption accuracy against the brief | QA findings, evidence paths and pass/changes-needed decision |
| Tieria | Review searchable title, relevant phrases/hashtags, cover/post text, accessibility and claims | SEO/content review; no ranking or reach guarantees |
| Louise | Coordinate assets, revisions and production dependencies | Production handoff and blockers |
| Sumeragi | Inspect actual reports and coordinate corrections | Acceptance tied to employee report IDs and the exact output revision |
| Setsuna | Present the package and questions to the owner | Readable result with preview/output links and owner approval choices |

The reporting chain remains Employees -> Sumeragi -> Setsuna -> owner. No task status inferred from avatar movements or installed tools. Keep routine updates in the app.

## Workspace and commands (Windows)

The office folder is the parent of HIVE_ROOT. Its `video-production` directory contains:

- `toolchain.json`: exact upstream commits, runtime paths and versions.
- `vendor/i-hate-editing`: take selection, silence/word-timed edit decisions, cut and caption/timeline tools.
- `vendor/ffmpeg-skill`: local cuts, fit/audio/overlay/export, probe/check/look tools.
- `vendor/remotion-best-practices`: official Remotion creation, markup and preview guidance.
- `remotion-studio`: reusable local, editable branded video template.
- `runtime`: local Whisper transcription and isolated Python dependencies.
- `jobs/<work-id>`: source copies, studio intermediate files and final package.

Preferred Windows runner (also works when PowerShell script execution is disabled):

```powershell
$videoRoot = Join-Path (Split-Path $env:HIVE_ROOT -Parent) 'video-production'
node "$videoRoot/environment.cjs" python "$videoRoot/vendor/ffmpeg-skill/scripts/probe.py" '<input.mp4>' --json
```

The runner reads `toolchain.json` and supplies the isolated Python, office-local FFmpeg/ffprobe and Whisper paths to its child process only. Supported commands: python, ffmpeg, ffprobe, whisper-cli, node. It does not change execution policy, Windows PATH, credentials or administrator settings. `environment.ps1` is an optional process-local convenience when script execution is already allowed; do not weaken policy to run it.

For the relevant step, read the matching vendor SKILL.md and only the referenced rules needed. Probe sources before a multi-step delivery; use explicit output filenames. ffmpeg-skill's `doctor` reports environment failures; scripts have `--help` and JSON results. For drawtext-based tools, pass an explicit font file on this Windows FFmpeg build (`C:/Windows/Fonts/arial.ttf`).

```powershell
node "$videoRoot/environment.cjs" python "$videoRoot/vendor/i-hate-editing/scripts/transcribe.py" '<source.mp4>' --lang '<spoken-language>' --model "$videoRoot/runtime/models/ggml-small.bin" --studio '<job/studio>'
node "$videoRoot/environment.cjs" python "$videoRoot/vendor/i-hate-editing/scripts/render.py" --studio '<job/studio>'
node "$videoRoot/environment.cjs" python "$videoRoot/vendor/ffmpeg-skill/scripts/check.py" '<draft.mp4>' --platform reels --json
node "$videoRoot/environment.cjs" python "$videoRoot/vendor/ffmpeg-skill/scripts/look.py" '<draft.mp4>' --tiles 3x2 -o '<job/preview.jpg>' --json
```

Read the current Remotion skill before editing its composition. Preview: run `npm.cmd run dev` in `remotion-studio`. Render a named composition with a job-specific props JSON and output file. Test renders use `--is-production=false`. Review Remotion licensing for actual company production; installed AI avatars are not a count of human employees, and no license purchase is authorized by this setup.

## Brief before editing

Record: product, goal, audience, approved brief/source references, actual assets and their usage rights, spoken language, duration, hook, call to action and target platforms. Missing assets or unapproved product facts are specific blockers. E-Invitation/YamconTools briefs still need their existing owner review; do not turn repository-only features or unapproved prices into advertising claims.

Default delivery is 1080x1920, 30 fps, H.264/AAC MP4 for Facebook/Instagram Reels, TikTok and YouTube Shorts. Measure the actual output. Preserve readable text inside UI safe areas. Use a different aspect or cut when the creative brief calls for one. Platform upload requirements are checked again at publishing time.

Keep uploaded originals unchanged. Work on copies under the job's input folder; record original path and hash. I Hate Editing replaces its own `studio/segments` directory: use a fresh studio folder per revision, inside the job. Keep EDL, source hashes, transcripts and output-timeline captions together. Spoken-language transcription is local; proofread Tagalog/English code-switching and all product names before approving captions. The small multilingual model is installed for a low-footprint start; request a larger local model only when observed errors justify it.

## Local editing scope

### Voice-over quality

The owner requires a natural, conversational voice, not robotic narration. Windows System.Speech in the setup sample is diagnostic only, not the production voice. Marina prepares a short voice audition before the complete edit: believable Filipino/Taglish pronunciation, natural emphasis/pauses and correct product names. Present voice/style choices through Questions with custom feedback and retain the selected voice/script revision. Use a supplied natural recording when available; otherwise use a connected expressive TTS service after verifying access, usage cost and commercial-use terms. Do not quietly fall back to a robotic voice if generation fails. No production voice provider or audition is verified by the original test sample.

Use the upstream cutting, caption timing, motion and measured verification techniques. Keep Logica's own branding and supplied copy. This installation does not invoke the upstream Adobe upload/enhance browser flow, remote Gemini proxy, generated B-roll, third-party download library, or third-party publishing. No paid video generation, Adobe login or media upload is part of the editing path. Use only licensed audio and assets actually available for the job. Optional HyperFrames composition is not required: the supported path is I Hate Editing cut/timing -> Remotion branding as needed -> ffmpeg-skill captions/audio/export -> independent checks.

## Review and posting flow

Draft -> cut review -> edited revision -> QA and SEO review -> owner review -> approved revision -> connected-account scheduling -> platform receipt.

Present the base cut before spending on detailed motion. For subsequent revisions preserve feedback and invalidate the old approval whenever the video, caption or cover changes. A sample test render is labelled TEST and is never scheduled. Sumeragi includes QA and SEO findings with the exact revision; Setsuna offers Approve, Request changes and Custom feedback through the existing Questions flow.

Each package includes `draft.mp4`, `captions.srt` when applicable, `preview.jpg`, `post.md`, editable EDL/Remotion props, `qa.md`, `seo.md` and source references. Submit actual report paths through the office report chain so the owner can read them in Reports. Approved research may be saved/updated through the existing memory flow; raw drafts are not automatically approved business facts.

Social publishing uses the app-owned signed-in Chrome MCP, independently of legacy API/OAuth integrations. All employees run `md-social --json` to discover current platform grants and account evidence; an empty API list or old `publishing/accounts.json` entry does not prove there is no social access. Coordinate through Sumeragi to Lichty's actual granted worker ID, normally using his configured Gemini session. Lichty owns verification and publishing through the separate Facebook, Instagram, TikTok and YouTube MCP servers; other staff need awareness and delegation, not broader browser grants. Read `LOGICA-WORKFLOW.md`, section Social MCP, for the current authoritative flow.

Ask which platforms if the owner only says post. all/lahat means all four; FB or an explicit list selects only those platforms. Verify each selected account visibly and check media compatibility. Preserve exact owner-approved media/copy/account/time, ask only for missing or changed decisions, and retain per-platform receipts/IDs/URLs. Never silently omit blocked targets, create an unapproved platform version, auto-repeat an uncertain submission or mark a missing receipt as posted. A connected transport, saved link or grant alone is not a successful account check. Keep credentials in app-managed storage. Schedules use existing Triggers with explicit Asia/Manila timing; keep Logica, Chrome and the computer awake. No test sample is posted.
