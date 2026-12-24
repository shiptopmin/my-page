// 비밀번호를 정하거나 바꿉니다:  node set-password.mjs
// 비밀번호를 잊었을 때(sites.json의 처음 목록으로 되돌아감):  node set-password.mjs --reset
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { deriveKey, seal, unseal, newSalt, ITER } from './vault.mjs';
process.chdir(import.meta.dirname);

function ask(label) {
  const i = process.stdin;
  if (!i.isTTY) { console.error('터미널 창에서 직접 실행해 주세요.'); process.exit(1) }
  return new Promise(done => {
    let v = '';
    process.stdout.write(label); i.setRawMode(true); i.setEncoding('utf8'); i.resume();
    const on = s => {
      for (const c of s) {
        if (c === '\u0003') { i.setRawMode(false); console.log(); process.exit(1) }
        if (c === '\r' || c === '\n') { i.off('data', on); i.setRawMode(false); i.pause(); console.log(); return done(v) }
        if (c === '\b' || c === '\u007f') { if (v) { v = v.slice(0, -1); process.stdout.write('\b \b') } }
        else if (c >= ' ') { v += c; process.stdout.write('*') }
      }
    };
    i.on('data', on);
  });
}
const git = (...a) => execFileSync('git', a, { stdio: 'inherit' });
let remote = false;
try { remote = !!execFileSync('git', ['remote'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch {}

let sites;
if (existsSync('vault.json') && !process.argv.includes('--reset')) {
  if (remote) git('pull', '--ff-only');
  const old = JSON.parse(readFileSync('vault.json', 'utf8'));
  try { sites = (await unseal(await deriveKey(await ask('지금 비밀번호: '), old.salt, old.iter), old)).sites }
  catch { console.error('비밀번호가 맞지 않습니다.'); process.exit(1) }
} else sites = JSON.parse(readFileSync('sites.json', 'utf8')).map((s, i) => ({ ...s, order: (i + 1) * 10 }));

const pw = await ask('새 비밀번호 (10자 이상): ');
if (pw.length < 10) { console.error('10자 이상으로 정해 주세요. 바뀐 것은 없습니다.'); process.exit(1) }
if (pw !== await ask('한 번 더: ')) { console.error('두 번이 서로 다릅니다. 바뀐 것은 없습니다.'); process.exit(1) }
const salt = newSalt();
writeFileSync('vault.json', JSON.stringify({ v: 1, iter: ITER, salt, ...await seal(await deriveKey(pw, salt), { sites, updated: Date.now() }) }) + '\n');
console.log(`사이트 ${sites.length}개를 암호화했습니다.`);
if (remote) {
  git('add', 'vault.json'); git('commit', '-m', 'Update encrypted list', '--', 'vault.json'); git('push');
  console.log('올렸습니다. 1~2분 뒤 페이지에 반영됩니다.');
}
