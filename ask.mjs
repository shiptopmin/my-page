// 터미널에서 비밀번호를 가려서 입력받기
export function ask(label) {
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
