#!/bin/sh
# Installs `tis`, the command line of MonsieurTis:
#   curl -fsSL https://monsieurtis.com/install.sh | sh
# Run it again to update. TIS_INSTALL_DIR changes where it goes.
set -eu

main() {
    url="${TIS_RELEASE_URL:-https://github.com/paul-clavier/monsieurtis/releases/download/tis-cli}"
    dir="${TIS_INSTALL_DIR:-$HOME/.local/bin}"

    case "$(uname -s)" in
        Darwin) os=apple-darwin ;;
        Linux) os=unknown-linux-musl ;;
        *) fail "tis runs on macOS and Linux." ;;
    esac
    case "$(uname -m)" in
        arm64 | aarch64) arch=aarch64 ;;
        x86_64 | amd64) arch=x86_64 ;;
        *) fail "There is no tis for $(uname -m)." ;;
    esac
    file="tis-$arch-$os.tar.gz"

    tmp="$(mktemp -d)"
    trap 'rm -rf "$tmp"' EXIT
    curl -fsSL "$url/$file" -o "$tmp/$file" || fail "Can't download $url/$file"
    curl -fsSL "$url/SHA256SUMS.txt" -o "$tmp/sums" || fail "Can't download $url/SHA256SUMS.txt"

    expected="$(awk -v file="$file" '$2 == file { print $1 }' "$tmp/sums")"
    actual="$( (sha256sum "$tmp/$file" 2>/dev/null || shasum -a 256 "$tmp/$file") | cut -d' ' -f1)"
    if [ -z "$expected" ] || [ "$expected" != "$actual" ]; then
        fail "The download isn't the file that was released. A new version may be on its way: try again in a minute."
    fi

    tar -xzf "$tmp/$file" -C "$tmp"
    mkdir -p "$dir"
    mv -f "$tmp/tis" "$dir/tis"

    echo "tis is in $dir."
    case ":$PATH:" in
        *":$dir:"*) echo "Next: tis login" ;;
        *) echo "Add it to your PATH, then run \`tis login\`:"
           echo "  export PATH=\"$dir:\$PATH\"" ;;
    esac
}

fail() {
    echo "$1" >&2
    exit 1
}

# At the end: a download cut short runs nothing.
main
