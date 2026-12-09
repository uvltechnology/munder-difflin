## Current status - 2026-12-08 23:35 Asia/Manila

The actual Business API My Apps row changed to **Approved**, App ID **7716953284096540680**, and the app detail page exposes its generated account-holder authorization URL with video.publish and profile scopes. The server callback was activated at 23:31 Manila; Sales configuration, conversations, sent attempts and the published Meta receipt were preserved.

Revealing the App Secret requires TikTok identity verification. The portal opened a company-email verification modal and then a CAPTCHA after Send Code. The owner was asked to complete the CAPTCHA and email code directly in that tab. No full secret has been revealed, copied or saved. Do not reset the secret, create another app, or resubmit the approved application. Credentials, owner OAuth, media URL ownership and the actual publishing adapter/receipt verification remain incomplete; approval is not posting readiness.

## Earlier correction - 2026-12-08 18:28 Asia/Manila

Reviewer rejected the initial profile and requested Direct Advertiser classification for managing the owner's own account. When the profile was reopened, Account type already showed Direct Advertiser. Updated the description to explicitly identify Universal Logic Technology Inc. as the Logica brand/account owner, internal first-party organic publishing only, and selected Accounts as the primary use case. Verified company name, website, Philippines and Technology vertical. Resubmitted at 18:25 Manila; reloaded the profile and verified Direct Advertiser, Accounts, the corrected description and currently under review.

The earlier Accounts API form contained Technology Company, so its latest response was corrected to Direct Advertiser as well. View Responses required a separate Feishu login and did not expose anonymous editing; did not create a new Feishu account or perform authentication. Submitted one corrected replacement response at 18:28 Manila, explicitly marking it as superseding the previous classification. The form states the latest response is used when reviewing repeat submissions. Same approved certificate/prototype files and company/app/email were used. Checked all selected values and verified Submitted. Do not submit again unless a specific correction is required.

Evidence: .workspace/tiktok-registration-20261208/direct-advertiser-resubmitted.png and .yml; accounts-api-corrected-ready.yml; accounts-api-direct-advertiser-submitted.png and .yml. These confirm resubmission and review status, not approval or publishing access.

Fresh reload at 18:57 Manila still confirms under review, Direct Advertiser, Accounts, Universal Logic Technology Inc. and uvltechnology.com. No further submission was made.

## Business API app submitted - 2026-12-08 23:08 Asia/Manila

Created the separate API for Business app "Logica Virtual Office" under the corrected Direct Advertiser profile. Only TikTok Accounts was selected, not advertising management. Description identifies Universal Logic Technology Inc., uvltechnology.com, own Logica brand and internal marketing use, owner approval, server-held tokens and no external client management. Uploaded the existing Logica logo in the required 512x512 PNG format.

Actual confirmation: "App submitted" and My Apps row "Logica Virtual Office", Verification Status "Pending", App ID "--", Secret "--". Reloaded My Apps and captured .workspace/tiktok-registration-20261208/business-app-submitted-pending.yml. This confirms submission, not approval, OAuth or posting readiness. No duplicate app or new Accounts access response was submitted.

Both the required advertiser redirect and TikTok account holder redirect fields contain https://sales.logicatechnology.com/oauth/tiktok/callback/ . The server callback foundation is being tested/reviewed in TIKTOK-API-PROGRESS.md; registration alone is not an activation claim. Real approved App ID/Secret are needed before owner OAuth, URL ownership and publishing verification.

## Earlier registration record (historical)
# TikTok API for Business registration

Updated 2026-12-08 16:17 Asia/Manila. User authorized registration under Universal Logic Technology Inc., uvltechnology.com, logica@uvltechnology.com. No TikTok post has been sent.

## Developer profile: submitted, under review

The user manually completed the email/CAPTCHA step and advanced Step 1. Developer application submitted around 15:57 Manila. Fresh portal check at 16:12: Your profile is currently under review; review may take up to 3 days.

Verified saved profile: John Ronald Robillos; Universal Logic Technology Inc.; https://uvltechnology.com; Technology Company; Philippines; Accounts; Technology; APAC. Mutual clients: none, own Logica brand and internal team only. Estimated yearly TikTok revenue: 0 USD, based on the owner's statement that there is no TikTok revenue yet. Intended account: Logica (@logicatechnology), subject to later OAuth identity verification. No phone number was inferred or entered by the assistant.

## Accounts API application: SUBMITTED

Actual new-app form requires this access form before requesting TikTok Accounts permissions:
https://bytedance.sg.larkoffice.com/share/base/form/shrlgu4WEvtSXpEDLcCw56u4Rfc

Filled and verified:
- Business Name: Universal Logic Technology Inc.
- Company-name match: Yes
- App Name: Logica Virtual Office
- Email: logica@uvltechnology.com
- Website: https://uvltechnology.com
- Verification: acceptable business document
- Supporting document attached: output/pdf/uvl-sec-certificate.pdf
- Screen prototype attached: output/tiktok/logica-accounts-api-prototype.mp4
- Estimated accounts: Less Than 10
- Developer type: Technology Company
- Use case: first-party account identity, owner-approved original photo/video publishing, server scheduling, status reconciliation and receipts; no external clients; server-held tokens and internal-team access only. Explains why this needs integration with internal assignments/approval/history rather than native TikTok tools.

The use case explicitly calls the MP4 a prototype made from captured UI states. Every demo screen labels authorization/API/results as simulated. No live API, account authorization or publication is claimed.

The owner explicitly approved Agree + Submit. Selected the exact Agree option, verified its checked state, then submitted once at 16:17 Manila (08:17 UTC). The actual form changed to Submitted with a Fill Again button. No duplicate response was submitted. Proof: .workspace/tiktok-registration-20261208/accounts-api-submitted.png and accounts-api-submitted.yml. This confirms receipt, not API approval.

## Evidence and checks

The supplied original 22-page SEC PDF is preserved. Extracted only its first certificate page for business proof to avoid unrelated personal information. The one-page extract was reopened and rendered; its rendered pixels match the source certificate. TikTok's official acceptable-documents page lists Philippine incorporation/registration certificates as acceptable document types; TikTok has not approved this specific document yet.

- Certificate: output/pdf/uvl-sec-certificate.pdf; 1 page; 1,040,951 bytes; SHA256 E9827E1545F0E90C5E029D47EA74B41E68547A8960664CA399845F323D6124D4
- Video: output/tiktok/logica-accounts-api-prototype.mp4; H.264; 1366x900; 50 seconds; 790,786 bytes; SHA256 4181C297305F87586E4EBC9C29C72792F20BBE50C410D8861198C0BDFB695B0A
- Video full decode succeeded without errors; ending frame visually inspected.
- Prototype manually checked for required visibility and owner approval.
- Prototype source/screenshots: .workspace/tiktok-registration-20261208/prototype/
- Form snapshot: .workspace/tiktok-registration-20261208/accounts-api-application-ready.yml
- Profile evidence: .workspace/tiktok-registration-20261208/developer-profile-under-review.png
- Isolated prototype server bound to 127.0.0.1:19336 and served only the prototype directory. Its verified owned process was stopped after capture/upload.

## Business app: draft form only

Business portal Create New App name/description prepared but not submitted. No Business API app ID/secret generated. A real OAuth callback needs implementation and verification before registering it; no callback URL has been invented. Separate generic TikTok for Developers app 7716018785999980564 remains a Production Draft and is a different API route.

## Next actions

1. DONE: Owner-approved Accounts API access application submitted once; visible Submitted receipt verified at 16:17 Manila.
2. Prepare the Business API app with a real verified OAuth callback and only intended Accounts permissions, following actual portal requirements.
3. Await developer/app/Accounts approvals, handle reviewer requirements, then complete OAuth and store server tokens securely.
4. Verify account identity/capabilities and permitted publishing. Claim publication only after a confirmed platform receipt.

No production TikTok connector deployed, no TikTok token issued, no live TikTok post sent.



Post-submission inspection at 16:18 Manila: Business portal still shows no created apps and the unsubmitted Create New App form. Name/description persist; no permission checkbox is selected and Advertiser redirect URL is blank. The DOM input itself is not HTML-required, so do not assert server validation requirements from that attribute alone. No app creation or credential generation was attempted in this submission turn. Completing that separate app/authorization setup remains necessary before publishing.
