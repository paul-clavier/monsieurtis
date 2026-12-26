#!/bin/bash
# Installs Kuma, or updates it:
#
#   curl -fsSL https://kuma.monsieurtis.com/install.sh | bash
#
# It downloads the disk image of the latest release, checks it against the
# release's checksums, and copies the app to Applications. No sudo.
set -euo pipefail

RELEASE="${KUMA_RELEASE:-https://github.com/paul-clavier/monsieurtis/releases/latest/download}"

fail() {
    echo "Kuma: $1" >&2
    exit 1
}

# In a function, so that a download cut halfway runs nothing.
main() {
    [ "$(uname -s)" = Darwin ] || fail "it only runs on a Mac"
    local arch
    arch=x64
    # A terminal under Rosetta says x86_64 on Apple Silicon too.
    [ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = 1 ] && arch=arm64

    local folder="${KUMA_APPLICATIONS:-/Applications}"
    [ -w "$folder" ] || folder="$HOME/Applications"
    mkdir -p "$folder"
    local app="$folder/Kuma.app"
    if pgrep -f "^$app/Contents/MacOS/Kuma" >/dev/null; then
        fail "quit Kuma first, then run this again"
    fi

    work=$(mktemp -d)
    trap 'hdiutil detach -quiet "$work/image" 2>/dev/null || true; rm -rf "$work"' EXIT
    local name="Kuma-$arch.dmg"
    echo "Downloading Kuma…"
    curl -fL --progress-bar -o "$work/$name" "$RELEASE/$name" ||
        fail "the download failed"
    curl -fsSL -o "$work/SHA256SUMS.txt" "$RELEASE/SHA256SUMS.txt" ||
        fail "the checksums could not be downloaded"
    (cd "$work" && grep "  $name\$" SHA256SUMS.txt | shasum -a 256 -c --status) ||
        fail "the download isn't the released file"

    mkdir "$work/image"
    hdiutil attach -quiet -nobrowse -readonly -mountpoint "$work/image" "$work/$name" ||
        fail "the disk image can't be opened"
    # Next to the old one first: a copy that fails leaves it in place.
    rm -rf "$app.new"
    ditto "$work/image/Kuma.app" "$app.new"
    rm -rf "$app"
    mv "$app.new" "$app"

    echo "Kuma is in $folder."
    [ -n "${KUMA_NO_OPEN:-}" ] || open "$app"
}

main
