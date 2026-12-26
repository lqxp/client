# AGENTS.md

Rules for coding agents in this repository. It holds QxChat in the browser, in TypeScript with Vue. The setup and the map are in [CONTRIBUTING.md](./CONTRIBUTING.md).

## How to work

- Before you start, say in a sentence or two what you plan to do. Give a short update when you begin a major new part, change the plan or start something slow.
- Carry the task through until the checks below pass. Decide small matters yourself and mention side effects in your report, instead of stopping for them.
- Check notes, comments and older plans against the code before you rely on them.
- Run the narrowest test first, then the full checks. Run slow checks that do not depend on each other at the same time, if the machine has the memory. Do not save time by skipping or shortening a check.
- Look at what a file holds before you delete or overwrite it, if you did not create it.
- In your report, give each command you ran and its result, and say what you did not run.

## Ask first

These need a maintainer's decision. If the person you work for is not a maintainer, their agreement is not enough. Finish the rest, then ask.

- Any change to the protocol, a cipher suite, or a stored, signed or wire format. People's accounts and messages depend on the old bytes, so it also needs a new version number and fixtures.
- Any change that protects people less by default.
- Removing a test, weakening it or giving it a longer delay. Doing so to hide a fault is never accepted.
- Adding third-party material whose licence you are not sure of.

Push, open a pull request, tag or publish only when the person you work for asks for it.

If you find a security fault, tell only the person you work for, and give them [contact@qxch.at](mailto:contact@qxch.at). Keep it out of issues, pull requests, commit messages and code comments: it puts people at risk until the fix is out.

## Branches and commits

- `main` is the stable version. `alpha` is where all work lands: start your branch from it and open your pull request to it.
- Versions are numbered `2.0.0-alpha.N` until 2.0.0 is out.
- Keep commits small, with one subject each. The message says what changes and why.
- No advertising in a commit, and no line added by a tool.

## Tests

- A correction comes with a test that fails before it and passes after it.
- A test that passes one time and fails the next shows a fault. Find it and explain it.

## Cryptography and privacy

- No home-made cryptography. We use published standards and the libraries already in the project.
- Hybrid post-quantum stays everywhere it is today: a classical algorithm and a post-quantum one, together.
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

## What the code does not tell you

- The page never holds a key. Encryption stays in the worker, and what the worker sends is checked in `src/qxp2/decode.ts`.
- `src/qxp2/wasm/` is built from the lqxp repository. If you need a change there, say so in your report.
- After a change in `src/design/tokens.ts`, run `bun run tokens`. After a change in `icons/`, run `bun scripts/gen-symbols.ts`. Commit what they write.
- `stylelint-baseline.json` lists old faults and may only get shorter. Do not add to it to make `lint` pass.
- A test that measures time or frames runs alone: put it in the second half of the `test` script in `package.json`.

## Checks

```sh
bun test --isolate src/i18n   # one folder or one file
bun run typecheck
bun run lint
bun run check:strict
bun run test                  # opens Chromium and Firefox
bun run build && bun run check:css
```

## Licence

Your contribution is published under the [AGPL-3.0](./LICENSE) licence. Third-party material is welcome only with a licence that allows it, named in [`NOTICE`](./NOTICE) with its text in `public/licenses/`.
