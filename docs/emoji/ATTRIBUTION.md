# WeChat bracket emoji assets — attribution

## Dictionary data

- Source: `anything-backend` seed file `wechat-emoji-dictionary.json` (wechat, v1).
- Synced into this repo via `yarn emoji:sync-dict`.
- Field `emoji_key` values (e.g. `source-weixiao`) are stable identifiers; do not rename.

## Image files (local static)

- Layout: `public/emojis/wechat/{emoji_key}.svg` (Fluent **Color** style) or `.png` / `.webp` if added manually.
- **These are not Tencent / WeChat original stickers.** When populated via `yarn emoji:fetch-approx`, files are **Microsoft Fluent Emoji** (Color SVG) under the **MIT License**, chosen as **semantic approximations** for each dictionary `label` — see [`wechat-approx-unicode.json`](./wechat-approx-unicode.json) and [`fluent-glyph-index.json`](./fluent-glyph-index.json).
- Attribution: **Fluent Emoji © Microsoft Corporation** — [microsoft/fluentui-emoji](https://github.com/microsoft/fluentui-emoji) (MIT).
- Pipeline:
  1. `yarn emoji:build-fluent-index` — refresh glyph → asset lookup (pin in `fluent-emoji-resolve.ts`)
  2. `yarn emoji:fetch-approx` — download Color SVGs into `public/emojis/wechat/`
  3. `yarn emoji:build` — regenerate `src/lib/emoji/emoji-assets.ts`

## Remote CDN (backend)

- Backend stores emoji blobs under `{ASSETS_ROOT_PREFIX}/chat-emoji/` and serves **presigned** URLs via the emoji dictionary API.
- Frontend must not guess unsigned CDN paths for those objects.