# hackr.sh

Personal portfolio built with Next.js, React, Tailwind CSS, and GSAP.

## Stack

- **Next.js** — App Router
- **React**
- **Tailwind CSS** — CSS-first config via `@theme inline`
- **@hackr/design** — tokens, dither styles, and components, from the
  [ants.land](https://ants.land) registry (set in `.npmrc`)
- **GSAP** — animations
- **Biome** — linting and formatting
- **Nix** — dev shell via `flake.nix`
- **Ant** — package management (`ant.lock`)

## Getting Started

With Nix, `direnv allow` (or `nix develop`) provides [Ant](https://antjs.org),
Node.js 24, and Biome. Without Nix, install Ant v17.2.e0ad9358.0 (on Linux,
`sh scripts/install-ant.sh` puts it in `~/.local/bin`), Node.js 24, and
Biome.

```bash
ant install
ant run dev
```

Open [http://localhost:3002](http://localhost:3002) in your browser.

Ant installs the packages; vinext, Vite, `tsc`, vitest, and wrangler run on
Node, and the Worker runs on workerd.

## Cloudflare builds

Workers Builds deploys every push to `main` on GitHub. It can't install with
Ant, so its own install step is switched off and the build command does it:

- Build variable `SKIP_DEPENDENCY_INSTALL` = `1`.
- Build command `sh scripts/workers-ci-build.sh`. It fetches the pinned Ant,
  runs `ant install --frozen-lockfile`, deploys Convex (see below), and runs
  `vinext build`.
- The default deploy command (`npx wrangler deploy`) picks up the generated
  configuration.
- Production's public Convex URLs come from the committed `.env.production`.
  Dev values belong in `.env.development.local`, which production builds never
  read.
- Set `CONVEX_DEPLOY_KEY` (a production deploy key) under Settings > Build >
  Build variables and secrets so each build also deploys the Convex functions.
  Without it the build warns and deploys the site only.
- Cloudflare selects Node 24 from `.node-version`. Remove any older
  `NODE_VERSION` override.

To deploy by hand, run `ant run build` and then `ant run deploy`.

Run `ant run audit` to review dependency advisories. See `SECURITY.md` for the
remaining Better Auth compatibility constraint.

## Scripts

| Command             | Description                                   |
| ------------------- | --------------------------------------------- |
| `ant run dev`       | Start dev server                              |
| `ant run build`     | Deploy Convex, then build the site            |
| `ant run start`     | Start production server                       |
| `ant run lint`      | Run Biome linter                              |
| `ant run format`    | Format with Biome                             |
| `ant run typecheck` | Type check                                    |
| `ant run test`      | Run the tests                                 |
| `ant run audit`     | Check `ant.lock` against security advisories  |

`node_modules/.bin/vinext build` builds the site without deploying Convex.

## Project Structure

```
src/
  app/             # App Router pages and layout
  components/      # React components
  lib/             # Utilities
public/            # Static assets
```

Internal imports use the `~/` path alias mapped to `./src/*`.

---

*more things to come~!*
