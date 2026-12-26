# Contributing to client

Thank you for helping. This repository holds QxChat in the browser, in TypeScript with Vue.

## Branches and commits

- `main` is the stable version. `alpha` is where all work lands: start your branch from it and open your pull request to it.
- Versions are numbered `2.0.0-alpha.N` until 2.0.0 is out.
- Keep commits small, with one subject each. The message says what changes and why.
- No advertising in a commit, and no line added by a tool.

## Set up

You need [Bun](https://bun.sh) 1.4 or later and Node.js 22 or later.

```sh
git clone -b alpha https://github.com/lqxp/client
cd client
bun install --frozen-lockfile --ignore-scripts
bunx playwright install chromium firefox   # for the tests that open a browser
QXP_SERVER_ORIGIN=http://localhost:4560 bun run dev
```

The emoji pictures are not in git. This fetches them from Google (Noto Emoji, CC BY 4.0 and OFL 1.1) and checks them against the sums in `scripts/data/`:

```sh
mkdir -p ../assets-cache/noto-anim
bun scripts/gen-emoji.ts fetch
bun scripts/gen-emoji.ts pack
```

`QXP_SERVER_ORIGIN` is the server the page talks to. To run your own, see [lqxp](https://github.com/lqxp/lqxp).

## Check before you send

```sh
bun run typecheck
bun run lint
bun run check:strict
bun run test
bun run build && bun run check:css
```

While you work, run one file or one folder: `bun test --isolate src/i18n`.

`bun run test:e2e-qxp2` tries the whole client against a real server. It needs PostgreSQL and the `qxp` program of lqxp: the top of `scripts/e2e-qxp2.mjs` says how.

## Where things are

| Path | What it is |
|---|---|
| `src/shell/`, `src/features/` | The screens |
| `src/ui/` | Our components |
| `src/i18n/` | Every text, one file a language |
| `src/design/tokens.ts` | Colours, sizes, movement |
| `icons/` | Our icons |
| `src/qxp2/` | The worker that runs the core, and the encrypted vault |
| `src/qxp2/wasm/` | The core, built from [lqxp](https://github.com/lqxp/lqxp). Never edited by hand |

## Tests

- A correction comes with a test that fails before it and passes after it.
- No test is removed, weakened or given a longer delay to hide a fault.
- A test that passes one time and fails the next shows a fault. Find it and explain it.

## Cryptography and formats

- No home-made cryptography. We use published standards and the libraries already in the project.
- Hybrid post-quantum stays everywhere it is today: a classical algorithm and a post-quantum one, together.
- A stored, signed or wire format changes only with a new version number, a decision by the maintainers, and fixtures that show the old and the new bytes. Open an issue before you write the code.

## Privacy

- Never use or log an IP address, not even to limit abuse.
- No request to a third party, and no analytics.
- Store nothing that ties an account to its activity.
- No secret in the repository or in the logs: no key, password, token or personal data.

## Interface

- Every text exists in English, French, Spanish, Russian and Polish. They are in `src/i18n/`.
- Speak to people informally: *tu*, *tú*, *ты*, *ty*.
- Use our own components and icons, and SN Pro for text.
- Everything works with the keyboard and a screen reader. Text has a contrast of at least 4.5:1, icons and outlines 3:1. With reduced motion, nothing moves that does not have to.
- Check each screen in light and in dark.
- Write only the text people need. Say what happened and what to do, without exclamation marks or emoji.
- Avoid violet and pink, gradients, glows, coloured shadows, blurred glass, sparkles and magic wands, a shape behind an icon, and cards inside cards.

## Security faults

Never report a security fault in an issue, a pull request or on Discord. Write to [contact@qxch.at](mailto:contact@qxch.at) with "Security" in the subject, in English or French. [What to send, and what happens next](https://getqxchat.com/security/report).

## Licence

Your contribution is published under the [AGPL-3.0](./LICENSE) licence. Third-party material is welcome only with a licence that allows it, named in [`NOTICE`](./NOTICE) with its text in `public/licenses/`.

## Discussions

Be kind and patient, and discuss the work, never the person. Insults and harassment have no place here.
