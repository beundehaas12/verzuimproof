#!/bin/zsh
set -eu
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
cd -- "${0:A:h}"
echo 'Open het volgende adres op je telefoon via dezelfde wifi. Stop de server met Ctrl+C.'
exec node server.mjs --dev --lan
