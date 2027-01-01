/**
 * fetch-sources.mjs
 * Downloads the free (CC0) photos, human body and animations listed in
 * tools/sources.json, each from one fixed version, into .sources/.
 */
import fs from 'node:fs';
import path from 'node:path';

const list = JSON.parse(fs.readFileSync(new URL('./sources.json', import.meta.url)));
const jobs = Object.entries(list).flatMap(([folder, { repo, commit, files }]) =>
  files.map((file) => ({ url: `https://raw.githubusercontent.com/${repo}/${commit}/${file}`, out: `.sources/${folder}/${file}` })));

async function get({ url, out }) {
  if (fs.existsSync(out)) return;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, Buffer.from(await res.arrayBuffer()));
      return;
    } catch (e) {
      if (attempt === 4) throw e;
      await new Promise((r) => setTimeout(r, attempt * 1500));
    }
  }
}
while (jobs.length) await Promise.all(jobs.splice(0, 6).map(get));
console.log('sources ready');
