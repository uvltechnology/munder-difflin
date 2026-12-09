# Marketing refresh recovery fix

Continue the existing quick Sales/Marketing integration workflow inline. User screenshot shows marketing:list fetch failed while saved posts and verified accounts remain visible. Current staff status/list reads succeed, one old published Meta job remains, TikTok postingReady true. No posting, pairing, credential or server changes authorized/needed for this defect.

- [x] Reproduce failed poll followed by successful poll in the actual MarketingPanel.
- [x] Keep load failures separate from action failures, clear recovered load errors, preserve draft and last posts, avoid advertising a pairing problem while loading/offline, and use a readable connection warning.
- [x] Run focused regressions and type/build checks; activate only the renderer after safe backup, preserving the current native main/worker sessions and saved posts.

No commit/push. Verification must distinguish temporary connectivity from permanent auth failure. Do not retry publication or clear business/action errors during polling.
