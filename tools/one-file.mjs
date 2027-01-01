/**
 * one-file.mjs
 * Packs the whole game into a single HTML file that opens without a server.
 * Usage: node tools/one-file.mjs <output.html>
 */
import fs from 'node:fs';

const read = (f) => fs.readFileSync(`public/${f}`);
const type = { jpg: 'image/jpeg', json: 'application/json', bin: 'application/octet-stream' };
const pack = {};
for (const f of fs.readdirSync('public/assets')) pack[f] = `data:${type[f.split('.').pop()]};base64,${read(`assets/${f}`).toString('base64')}`;

const js = read('game.js').toString().replace(/<\/script/g, '<\\/script');
const html = read('index.html').toString()
  .replace('<link rel="stylesheet" href="style.css">', () => `<style>${read('style.css')}</style>`)
  .replace('<script src="game.js" defer></script>', () => `<script>window.ONA_ASSETS=${JSON.stringify(pack)}</script>\n<script>${js}</script>`);
fs.writeFileSync(process.argv[2], html);
console.log((html.length / 1048576).toFixed(1), 'MB');
