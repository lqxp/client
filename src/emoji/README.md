# Emoji

Google's Noto Emoji Animation (CC BY 4.0), self-hosted. Emoji inside text
are static glyphs; emoji-only messages (one to three emoji) and reaction
chips animate while on screen; reduced motion or data saving keeps every
emoji static and fetches nothing.

## Component API

```vue
<Emoji emoji="🎉" />                 <!-- animates while on screen -->
<Emoji emoji="🎉" animate="hover" />  <!-- animates only while pointed at (grids, toolbars) -->
<EmojiPicker @pick="(emoji) => …" />  <!-- optional :label for the dialog's accessible name -->
```

- `ui/Emoji.vue`: props `emoji` (one fully-qualified RGI emoji) and
  `animate` (`"always"` default, or `"hover"`). Renders `span.emoji` with
  the emoji as text, so copy, search and screen readers still see it.
  Exposes `play()` / `still()`.
- `features/chat/EmojiPicker.vue`: search by CLDR name (en, fr, es, ru, pl,
  plus English words in every language), skin tone (remembered), recently
  used (24, remembered on this device), one tab per Unicode group. Emits
  `pick` with the chosen emoji; stays open. Used by the composer and, with
  `class="reaction-picker"`, for reactions.
- `emoji/text.ts`: `isRgiEmoji(text)`, `emojiOnly(text)` (the emoji of an
  emoji-only text, else `null`), `wrapEmoji(html)` for escaped text.
- `emoji/names.ts`: `loadEmojiNames(locale)` and `withTone(emoji, tone)`.

## Where the files come from

Nothing is fetched from a third party at run time. On a developer machine:

```sh
bun scripts/gen-emoji.ts fetch   # sources into the cache, checked against scripts/data/noto-emoji.sha256
bun scripts/gen-emoji.ts pack    # bundles into <cache>/out (`pack app`: the app one only; needs ImageMagick 7 with WebP)
bun scripts/gen-emoji.ts names   # src/emoji/names/*.json from CLDR (committed)
```

The cache is `assets-cache/noto-anim` in the first parent directory that
has one, or `QXP_EMOJI_CACHE`. The binaries are not in git.

| Bundle | For | Size |
|---|---|---|
| `out/web/noto-animated.bin` | web client: 850 Lottie animations, deflate per family | 9 687 095 B |
| `out/app/noto-animated-webp.zip` | Android and desktop: 879 animated WebP, 96 px, 10 fps (ImageMagick 7.1.2-36; SHA-256 pinned in the app build) | 20 182 956 B |

Measured from the index of Noto (881 entries, 2 not
served). 29 Lottie files use expressions, which the light player cannot
run (and needs no `eval` for): those emoji stay static on the web.

## Deploy

`vite build` resolves `@emoji-assets` to `<cache>/out/web` and emits the
bundle as `dist/assets/noto-animated-<hash>.bin`, so it is part of the
signed web release and the server serves it like any hashed asset
(`Cache-Control: immutable`). A build without the cache fails. The apps
ship `noto-animated-webp.zip` inside their package; entries are named by
code points (`2764_fe0f.webp`).

The web bundle is fetched the first time an animated emoji comes into
view, whole, never one emoji at a time: a per-emoji request would tell
the server which emoji a person reads.

## Emoji font

Emoji glyphs use Noto Color Emoji COLRv1 (OFL 1.1), the one font besides
SN Pro: `@font-face` in `emoji.css` with an emoji-only `unicode-range`, so
the browser fetches the single woff2 the first time an emoji is drawn.
Source: `assets-cache/noto-color-emoji/` (googlefonts/noto-emoji at
99701e0, `Noto-COLRv1.ttf` converted with fonttools + brotli), checked
against `scripts/data/noto-color-emoji.sha256` by `vite.config.ts`;
`scripts/font-policy.ts` allows exactly this one file.

## Licences

`public/licenses/noto-emoji-animation.txt` (attribution and changes),
`public/licenses/noto-color-emoji-OFL.txt`,
`public/licenses/unicode-cldr.txt`, `NOTICE`, and the credit line in
Settings.
