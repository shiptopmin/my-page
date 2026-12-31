// add.json에 적힌 사이트를 한꺼번에 넣습니다:  node add-sites.mjs
// 이미 있는 주소는 건너뜁니다. 비밀번호와 기기 연결은 그대로입니다.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { deriveKey, seal, unseal } from './vault.mjs';
import { ask } from './ask.mjs';
process.chdir(import.meta.dirname);
const git = (...a) => execFileSync('git', a, { stdio: 'inherit' });
let remote = false;
try { remote = !!execFileSync('git', ['remote'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch {}

const add = JSON.parse(readFileSync('add.json', 'utf8'));
if (remote) git('pull', '--ff-only');
const box = JSON.parse(readFileSync('vault.json', 'utf8'));
const key = await deriveKey(await ask('비밀번호: '), box.salt, box.iter);
let sites;
try { ({ sites } = await unseal(key, box)) } catch { console.error('비밀번호가 맞지 않습니다. 바뀐 것은 없습니다.'); process.exit(1) }

const have = new Set(sites.map(s => new URL(s.url).href));
let order = Math.max(0, ...sites.map(s => s.order)), n = 0;
for (const a of add) {
  const url = new URL(a.url).href;
  if (have.has(url)) { console.log(`건너뜀 (이미 있음): ${a.name}`); continue }
  have.add(url); n++;
  sites.push({ id: 's' + crypto.randomUUID().slice(0, 13), name: a.name, url, desc: a.desc || '', board: a.board || '기타', group: a.group || '기타', fav: false, order: order += 10 });
}
if (!n) { console.log('새로 넣을 사이트가 없습니다.'); process.exit(0) }
writeFileSync('vault.json', JSON.stringify({ v: 1, iter: box.iter, salt: box.salt, ...await seal(key, { sites, updated: Date.now() }) }) + '\n');
console.log(`${n}개를 넣었습니다. 모두 ${sites.length}개입니다.`);
if (remote) {
  git('commit', '-q', '-m', 'Update encrypted list', '--', 'vault.json'); git('push');
  console.log('올렸습니다. 1~2분 뒤 페이지에 반영됩니다.');
}
