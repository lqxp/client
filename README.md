<img src=".github/assets/banner.png" alt="client" width="100%">

<img src=".github/assets/picture.png" alt="A group chat in the web app" width="100%">

Work in progress, not reviewed yet: do not use it for anything that matters.

QxChat in your browser, with nothing to install.

```sh
bun install --frozen-lockfile --ignore-scripts
bun run dev
```

The emoji pictures have to be fetched first: [CONTRIBUTING.md](./CONTRIBUTING.md) says how. The core in `src/qxp2/wasm/` is built from [lqxp](https://github.com/lqxp/lqxp).

`alpha` is this branch: every change arrives here, one commit at a time. `main` is the stable version.

[AGPL-3.0](./LICENSE), Copyright (C) 2026 QxChat. [Contribute](./CONTRIBUTING.md).
