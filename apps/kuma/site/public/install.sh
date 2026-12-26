#!/bin/bash
# Installs Kuma, or updates it:
#
#   curl -fsSL https://kuma.monsieurtis.com/install.sh | bash
#
# It opens the browser to sign in with a MonsieurTis account, downloads the disk
# image of the last version, checks it against the release's checksum, and
# copies the app to Applications. No sudo.
set -euo pipefail

SITE="${KUMA_SITE:-https://kuma.monsieurtis.com}"
ISSUER="${KUMA_ISSUER_URL:-https://oauth.monsieurtis.com}"
# Kuma's own way back from the sign-in: see src/main/auth.ts.
PORT=54218
REDIRECT="http://localhost:$PORT/auth/callback"

fail() {
    echo "Kuma: $1" >&2
    exit 1
}

# Base64, as addresses take it.
url64() { base64 | tr '+/' '-_' | tr -d '=\n'; }

# Opens the address, and prints the code that the browser brings back.
# shellcheck disable=SC2016
WAIT='
use strict;
use IO::Select;
use IO::Socket::INET;
my ($port, $state, $url) = @ARGV;
my $server = IO::Socket::INET->new(
    LocalAddr => "127.0.0.1", LocalPort => $port, Listen => 8, ReuseAddr => 1,
) or exit 3;
system("/usr/bin/open", $url) unless $ENV{KUMA_NO_BROWSER};
$SIG{ALRM} = sub { exit 4 };
$SIG{PIPE} = "IGNORE";
alarm 300;
while (1) {
    my $client = $server->accept or next;
    my $text = "";
    # Browsers also open connections that they do not use.
    while ($text !~ /\n/ && IO::Select->new($client)->can_read(2)) {
        sysread($client, $text, 4096, length $text) or last;
    }
    my ($query) = $text =~ m{^GET /auth/callback\?(\S+) } or do { close $client; next };
    my %got = map { my ($k, $v) = split /=/, $_, 2; ($k, $v // "") } split /&/, $query;
    if (($got{state} // "") ne $state) { close $client; next }
    my $code = $got{code} // "";
    $code =~ s/%([0-9A-Fa-f]{2})/chr hex $1/ge;
    my $said = $code =~ /^[\w.~-]+$/ ? "You can go back to the terminal." : "Sign-in failed";
    print $client "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\n\r\n"
        . "<!doctype html><title>Kuma</title><body style=\"font:16px system-ui;display:grid;place-items:center;height:90vh\">$said</body>";
    close $client;
    exit 5 unless $code =~ /^[\w.~-]+$/;
    print $code;
    exit 0;
}
'

# Prints an access token. Nothing secret is ever an argument: any program of
# this Mac can read those.
sign_in() {
    local state verifier challenge url code status=0
    state=$(openssl rand -hex 32)
    verifier=$(openssl rand -hex 32)
    challenge=$(printf %s "$verifier" | openssl dgst -sha256 -binary | url64)
    url="$ISSUER/oauth2/auth?response_type=code&client_id=kuma&scope=openid&state=$state"
    url="$url&code_challenge=$challenge&code_challenge_method=S256"
    url="$url&redirect_uri=http%3A%2F%2Flocalhost%3A$PORT%2Fauth%2Fcallback"
    {
        echo "Sign in with your MonsieurTis account, in the browser. If it didn't open:"
        echo "$url"
    } >&2
    code=$(/usr/bin/perl -e "$WAIT" "$PORT" "$state" "$url") || status=$?
    case $status in
        0) ;;
        3) fail "port $PORT is in use: quit Kuma, then run this again" ;;
        4) fail "nobody signed in" ;;
        *) fail "the sign-in failed" ;;
    esac
    printf 'grant_type=authorization_code&client_id=kuma&redirect_uri=%s&code=%s&code_verifier=%s' \
        "$REDIRECT" "$code" "$verifier" |
        curl -fsS --data-binary @- "$ISSUER/oauth2/token" |
        plutil -extract access_token raw -o - - ||
        fail "the sign-in could not be verified"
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

    curl -fsSL -o "$work/latest.json" "$SITE/releases/latest" ||
        fail "there is nothing to download right now"
    local version sha256
    version=$(plutil -extract version raw -o - "$work/latest.json")
    sha256=$(plutil -extract "sha256.$arch" raw -o - "$work/latest.json")
    [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ && "$sha256" =~ ^[0-9a-f]{64}$ ]] ||
        fail "the release can't be read"

    local token
    token=$(sign_in)
    echo "Downloading Kuma $version…"
    # The file is on another host: curl drops the token on the way.
    printf 'Authorization: Bearer %s' "$token" |
        curl -fL --progress-bar -H @- -o "$work/Kuma.dmg" "$SITE/releases/$version/$arch" ||
        fail "the download failed: does your account have access to Kuma?"
    echo "$sha256  $work/Kuma.dmg" | shasum -a 256 -c --status ||
        fail "the download isn't the released file"

    mkdir "$work/image"
    hdiutil attach -quiet -nobrowse -readonly -mountpoint "$work/image" "$work/Kuma.dmg" ||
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
