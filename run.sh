#!/bin/zsh
set -euo pipefail
cd "$(dirname "$0")"

if command -v node >/dev/null 2>&1; then
  exec npm run dev
fi

NODE_BIN="$PWD/.tools/node-v22.20.0-darwin-x64/bin"
if [ -x "$NODE_BIN/node" ]; then
  export PATH="$NODE_BIN:$PATH"
  exec npm run dev
fi

echo "Node.js 18+ is required. Install Node or restore the bundled .tools/node-v22.20.0-darwin-x64."
exit 1
