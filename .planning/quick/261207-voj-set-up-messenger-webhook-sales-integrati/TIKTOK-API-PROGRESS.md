# TikTok Business API continuation

Owner goal: connect Logica Virtual Office to TikTok API posting under Universal Logic Technology Inc. and uvltechnology.com, using the existing owner approval and Lichty publishing flow. LVO-45 remains closed; no repost is authorized.

- [x] Confirm Direct Advertiser profile and previous Accounts access form submission.
- [x] Submit Business API app "Logica Virtual Office" with TikTok Accounts scope, existing Logica logo and HTTPS callback URL.
- [x] Verify initial My Apps receipt: Pending. At 23:32 Manila it changed to Approved; actual App ID is 7716953284096540680.
- [x] Implement and verify server OAuth callback and protected connection controls, preserving Sales/Meta configuration (182 service tests passed).
- [x] Review and activate callback at 23:31 Manila, then verify public invalid-state rejection (400), owner-only status (401 unauthenticated), protected setup status and Sales/Stream health (200).
- [ ] Complete TikTok identity verification to reveal the actual App Secret, then save credentials securely. CAPTCHA and company-email code requested in the portal; owner action pending. No secret has been captured or saved.
- [ ] Complete owner OAuth for @logicatechnology, verify media URL ownership, and integrate/verify actual TikTok publishing with durable receipts.

Registered and active callback: https://sales.logicatechnology.com/oauth/tiktok/callback/ . Both the required advertiser redirect field and the TikTok account holder redirect field contain this URL; only TikTok Accounts scope was selected, not advertising management.

Security design: separate server-held encrypted credentials, owner-only CSRF-protected configuration/start/disconnect, 10-minute single-use state bound to an HttpOnly SameSite=Lax browser cookie, pinned TikTok endpoints, exact account handle verification, no token/code reflection. Approval, credentials, authorization, URL verification and publishing readiness remain separate states. Full API publishing is not yet live-verified.

Activation evidence: `.workspace/tiktok-api-20261208/activation-receipt.json`. Preserved 4 conversations, 11 sent attempts and the single existing published Meta job. Sales mode remains auto, config revision 14. No TikTok post, OAuth exchange, test message or employee task was created. Reviewed source backup is `/home/singaris/logica-sales-backups/tiktok-connect-2026-12-08T15-31-12-618Z`.

Official docs consulted: Accounts API Authorization; Obtain a short-term access token; Renew a short-term access token; Get profile data of a TikTok account; Publish a public video post to an owned account, all v1.3 on business-api.tiktok.com/portal/docs/.
