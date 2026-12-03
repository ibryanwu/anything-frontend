# WeChat emoji dictionary (v1)

| 文件 | 用途 |
|---|---|
| [`wechat-emoji-dictionary.json`](./wechat-emoji-dictionary.json) | 144 个中文 canonical token + `aliases` 映射（英文/变体 → 中文） |
| [`wechat-approx-unicode.json`](./wechat-approx-unicode.json) | 本地近似图：`emoji_key` → Twemoji 字符（非微信原图） |
| [`ATTRIBUTION.md`](./ATTRIBUTION.md) | 字典与图片来源说明 |
| [`emoji-assets-report.md`](./emoji-assets-report.md) | `yarn emoji:build` 生成的本地/远程资源报告 |
| [`wechat-emoji-seed.sql`](./wechat-emoji-seed.sql) | 手工补库的参考 SQL（表名已设为 `chatlog.chat_emoji_dictionary`） |

**应用内落库：** 运行 chat 迁移 `SeedWechatEmojiDictionaryV11764547500000`（`yarn migration:run`）。迁移读取 [`src/modules/chat/db/seeds/wechat-emoji-dictionary.json`](../src/modules/chat/db/seeds/wechat-emoji-dictionary.json)（与本文档 JSON 保持一致），`UPSERT` canonical 与 alias 共约 300+ 行。

更新字典时：先改 `docs/emoji/wechat-emoji-dictionary.json`，再同步复制到 `src/modules/chat/db/seeds/`，需要时可重新生成 `wechat-emoji-seed.sql`。

前端发送框表情 UI 方案：[chat-composer-emoji-picker-frontend.md](../chat-composer-emoji-picker-frontend.md)。

**本地静态图（前端）：**

```bash
yarn emoji:build-fluent-index   # 构建 Fluent glyph 索引（必要时）
yarn emoji:fetch-approx         # 下载 Fluent Color SVG → public/emojis/wechat/{emoji_key}.svg
yarn emoji:build                # 生成 src/lib/emoji/emoji-assets.ts 与资源报告
```

图形为语义近似替代，见 [`ATTRIBUTION.md`](./ATTRIBUTION.md)。