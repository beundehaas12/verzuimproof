#!/bin/zsh
set -eu
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
cd -- "${0:A:h}"
if [[ -f verzuimproof/server.mjs ]]; then
  cd verzuimproof
elif [[ ! -f server.mjs && -f "$HOME/Projects/Verzuimproof/verzuimproof/server.mjs" ]]; then
  cd "$HOME/Projects/Verzuimproof/verzuimproof"
fi
echo 'Verzuimproof · productieversie · stoppen met Ctrl+C'
if [[ ! -f node_modules/@stacksjs/ts-webp/dist/index.js ]]; then
  npm install --ignore-scripts --no-fund --no-audit
fi
node build.mjs
node --input-type=module <<'NODE'
import {start} from './server.mjs';
import {execFile} from 'node:child_process';
const {server,url} = await start().catch(error=>{
  if (error.code === 'EADDRINUSE') return start(0);
  throw error;
});
try {
  const page = await fetch(url);
  if (!page.ok || !(await page.text()).includes('Verzuimproof')) throw Error('Startpagina niet geladen.');
  console.log('Gecontroleerd en bereikbaar: '+url);
  execFile('/usr/bin/open',[url],error=>{if(error)console.log('Open '+url+' in je browser.')});
} catch(error) {
  server.close();
  throw error;
}
NODE
