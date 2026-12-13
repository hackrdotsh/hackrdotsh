#!/usr/bin/env sh
# Installs the Ant release this project pins (the same one flake.nix uses)
# into $ANT_INSTALL_DIR, default ~/.local/bin, for CI machines without Nix.
# Linux only. Does nothing when that version is already there.
set -eu

ANT_VERSION=v17.2.e0ad9358.0

case "$(uname -m)" in
  x86_64)
    target=linux-x64
    sha256=403d8a5f9dea55986515a0de2842264523af56d07a945e45b19cd75a5eefc83d
    ;;
  aarch64 | arm64)
    target=linux-aarch64
    sha256=8788623f5d230970d9cc38fa9e9f6c8dccf23e5f73bfe0785dc31b0f6ba7b870
    ;;
  *)
    echo "No pinned Ant build for $(uname -m)" >&2
    exit 1
    ;;
esac

dir="${ANT_INSTALL_DIR:-$HOME/.local/bin}"
mkdir -p "$dir"

if "$dir/ant" --version-raw 2>/dev/null | grep -q "${ANT_VERSION#v}"; then
  exit 0
fi

url="https://github.com/theMackabu/ant/releases/download/$ANT_VERSION/ant-$target"
curl --fail --location --silent --show-error -o "$dir/ant.new" "$url"
echo "$sha256  $dir/ant.new" | sha256sum --check --quiet
chmod 755 "$dir/ant.new"
mv "$dir/ant.new" "$dir/ant"
echo "Installed Ant $ANT_VERSION in $dir"
