# TikTok publishing continuation - 2026-12-09

Continue the owner-approved direct social / server Marketing flow. Business app 7716953284096540680 is Approved; exact @logicatechnology OAuth succeeded at 01:06 Manila with profile, username, video.list and video.publish. Credentials remain encrypted on the server. LVO-45 stays closed and no post/test publication is authorized by this setup task.

Use the existing draft -> exact owner approval -> due worker -> per-platform checkpoint -> verified public receipt flow. Add only owned-brand TikTok video publishing initially (one MP4, explicit own-business promotional disclosure and AI disclosure). Keep unsupported photos/YouTube visible as blockers, never silently deselect destinations. Keep old Meta packages/hashes and receipts valid.

- [x] Verify Logica media URL prefix using TikTok's official app-secret property API and an exact public signature file.
- [x] Add guarded TikTok provider, per-provider credential bindings, preflight account/public/privacy/media checks, durable share ID and read-only receipt reconciliation. Unknown write outcomes never retry automatically.
- [x] Connect server and native Marketing status/destination/receipt display, including opaque TikTok account ID; preserve Meta validation.
- [x] Regression tests: approval guard, uncertain writes/restarts, exact account/caption/public receipt, identity changes, media constraints, unsafe proof/property data, legacy Meta hash compatibility.
- [x] Run service/native checks, security/data integrity ultra-review on actual task diff, fix survivors and activate with bounded backups and no public post.
- [x] Verify live account/property/readiness and existing Sales/Meta state; distinguish ready for an approved first post from a real published receipt.

Activated and verified Dec 9, 2026, 01:49-01:56 Asia/Manila. See TIKTOK-PUBLISHING-SUMMARY.md and `.workspace/tiktok-publishing-20261209/live-verification.json`. No actual TikTok post or draft was created; the first exact new post still requires owner approval.

Primary contracts read live: Accounts property/add and property/verify require app_id, secret and url_property_meta; video/publish takes business_id=open_id, verified video_url and post_info; status uses publish_id=share_id and only PUBLISH_COMPLETE with public post_ids is complete; video/list filters exact video_ids and returns videos with item_id/caption/share_url/create_time. Existing /usr/bin/ffprobe is available on the server for MP4 preflight.
