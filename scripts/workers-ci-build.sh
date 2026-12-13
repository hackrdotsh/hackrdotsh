#!/usr/bin/env sh
# The build command for Cloudflare Workers Builds. Set
# SKIP_DEPENDENCY_INSTALL=1 there: Workers Builds can't install with Ant, so
# this script fetches the pinned Ant and installs from ant.lock itself.
#
# vinext build writes dist/ and .wrangler/deploy/config.json, which points the
# default deploy command (`npx wrangler deploy`) at the generated
# configuration.
set -eu

sh scripts/install-ant.sh
ant="${ANT_INSTALL_DIR:-$HOME/.local/bin}/ant"
"$ant" install --frozen-lockfile

# Convex functions deploy only from the production branch, and only when the
# build has a deploy key.
if [ "${WORKERS_CI_BRANCH:-}" = main ]; then
  if [ -n "${CONVEX_DEPLOY_KEY:-}" ]; then
    node_modules/.bin/convex deploy --yes
  else
    cat >&2 <<'EOF'

CONVEX_DEPLOY_KEY is not set, so Convex functions were NOT deployed. Add it
under Settings > Build > Build variables and secrets, or run
`npx convex deploy` yourself when convex/ changes.

EOF
  fi
fi

node_modules/.bin/vinext build

# A build without the production backend URL would deploy a broken site.
convex_url=$(sed -n 's/^NEXT_PUBLIC_CONVEX_URL=//p' .env.production | tr -d '[:space:]')
if [ -z "$convex_url" ]; then
  echo ".env.production has no NEXT_PUBLIC_CONVEX_URL" >&2
  exit 1
fi
if ! grep -rqF --include='*.js' "$convex_url" dist/client; then
  echo "The built site does not reference $convex_url. Refusing to continue." >&2
  exit 1
fi
