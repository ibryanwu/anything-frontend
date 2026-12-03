# WeChat emoji asset report

Generated: 2026-12-03T02:27:22.779Z

## Local files (`public/emojis/wechat/`)

| Metric | Count |
|--------|------:|
| Canonical entries in dictionary | 144 |
| **Local images matched** | **144** |
| Missing local files | 0 |
| Duplicate emoji_key filenames | 0 |
| Orphan files (not in dictionary) | 0 |







## Remote / CDN

- Backend object prefix (signed URLs only): `{ASSETS_ROOT_PREFIX}/chat-emoji/` — **not** `emojis/wechat/`.
- Dictionary rows with non-null `asset_key`: **0** / 144.
- Anonymous CloudFront/S3 requests return **403 AccessDenied** (private bucket); **cannot verify** whether objects exist without a presigned URL from the API.
- Do **not** construct remote emoji URLs by guessing CDN paths; use API `assetUrl` when `asset_key` is populated.
- Local static path convention: `public/emojis/wechat/{emoji_key}.png|.webp|.svg` served via `NEXT_PUBLIC_EMOJI_ASSET_BASE` or `BASEPATH + /emojis/wechat/`.

## Commands

- `yarn emoji:sync-dict` — copy dictionary from backend, update hash meta
- `yarn emoji:check-dict` — fail if hash drift
- `yarn emoji:build` — regenerate this report and `emoji-assets.ts`
