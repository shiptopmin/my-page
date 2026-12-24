import { deriveKey, seal, unseal } from './vault.mjs';
const $=i=>document.getElementById(i), KEY='my-page-github';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const link=u=>{try{const x=new URL(u);return /^https?:$/.test(x.protocol)?x:null}catch{return null}};
const host=u=>link(u)?.hostname.replace(/^www\./,'')||'';
const uniq=a=>[...new Set(a.filter(Boolean))];

let sites=[], tab='전체', editing=false, editId=null, timer;
let key=null, head=null, base=0, gh=null, busy=false; // head: vault.json의 salt·iter, gh: {repo,token}
const sorted=()=>[...sites].sort((a,b)=>a.order-b.order);
const starSvg='<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z"/></svg>';
const A=(s,body)=>`<a href="${esc(link(s.url)?.href||'#')}" target="_blank" rel="noopener noreferrer">${body}</a>`;

function draw(){
  const f=document.activeElement?.dataset?.k, all=sorted(), q=$('q').value.trim().toLowerCase();
  const boards=uniq(all.map(s=>s.board));
  if(tab!=='전체'&&!boards.includes(tab))tab='전체';
  const pins=all.filter(s=>s.fav);
  $('pins').innerHTML=pins.map(s=>A(s,`<b>${esc(s.name)}</b><span>${esc(host(s.url))}</span>`)).join('')||'<p>별표를 누르면 자주 보는 사이트가 여기에 고정됩니다.</p>';
  $('tabs').innerHTML=['전체',...boards].map(b=>`<button data-tab="${esc(b)}" data-k="t-${esc(b)}" aria-pressed="${b===tab}">${esc(b)}</button>`).join('');
  $('edit').setAttribute('aria-pressed',editing);$('edit').textContent=editing?'편집 끝':'편집';
  const show=all.filter(s=>(q||tab==='전체'||s.board===tab)&&q.split(/\s+/).every(w=>[s.name,s.desc,s.url,s.group,s.board].join(' ').toLowerCase().includes(w)));
  const row=s=>`<li><div class="row">${A(s,`<b>${esc(s.name)}</b><small>${esc(host(s.url))}</small><p>${esc(s.desc)}</p>`)}<button class="star" data-act="fav" data-id="${esc(s.id)}" data-k="f-${esc(s.id)}" aria-pressed="${!!s.fav}" aria-label="${esc(s.name)} 상단 고정">${starSvg}</button></div>${editing?`<div class="tools">${[['up','위로'],['down','아래로'],['mod','수정'],['del','삭제']].map(([a,t])=>`<button data-act="${a}" data-id="${esc(s.id)}" data-k="${a}-${esc(s.id)}" aria-label="${esc(s.name)} ${t}">${t}</button>`).join('')}</div>`:''}</li>`;
  $('list').innerHTML=uniq(show.map(s=>s.board)).map(b=>{const g=show.filter(s=>s.board===b);return `<section><h2>${esc(b)}</h2><div class="cols">${uniq(g.map(s=>s.group)).map(n=>`<div class="group"><h3>${esc(n)}${editing?`<button data-act="new" data-board="${esc(b)}" data-group="${esc(n)}" aria-label="${esc(n)}에 추가">추가</button>`:''}</h3><ul>${g.filter(s=>s.group===n).map(row).join('')}</ul></div>`).join('')}</div></section>`}).join('')
    ||`<p class="none">${q?'검색 결과가 없습니다.':'아직 사이트가 없습니다. ‘사이트 추가’로 첫 링크를 넣어 보세요.'}</p>`;
  $('boards').innerHTML=boards.map(b=>`<option value="${esc(b)}">`).join('');
  $('groups').innerHTML=uniq(all.map(s=>s.group)).map(b=>`<option value="${esc(b)}">`).join('');
  $('note').textContent=gh?'바꾼 내용은 GitHub에 암호화되어 저장됩니다. 다른 기기에는 1~2분 뒤 보입니다.':'이 기기는 보기 전용입니다. 편집하려면 GitHub을 연결하세요.';
  $('link').textContent=gh?'GitHub 연결 해제':'GitHub 연결';
  if(f)[...document.querySelectorAll('[data-k]')].find(e=>e.dataset.k===f)?.focus();
}
function toast(m,undo){clearTimeout(timer);$('tmsg').textContent=m;$('undo').hidden=!undo;$('undo').onclick=()=>{$('toast').hidden=true;undo?.()};$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,undo?8000:4000)}
const ready=()=>gh?true:(openGh(),false);
/* GitHub 저장소의 vault.json이 원본. 연결된 기기만 고칠 수 있음 */
async function api(g,init={}){
  const r=await fetch('https://api.github.com/repos/'+g.repo+'/contents/vault.json',{cache:'no-store',...init,headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+g.token}});
  if(!r.ok)throw Object.assign(Error('GitHub '+r.status),{status:r.status});
  return r.json();
}
async function pull(g){
  const f=await api(g), box=JSON.parse(atob(f.content.replace(/\s/g,'')));
  if(box.salt!==head.salt)throw Object.assign(Error('salt'),{status:'pw'});
  return {sha:f.sha,...await unseal(key,box)};
}
const why=e=>({401:'토큰이 만료되었거나 잘못되었습니다. GitHub을 다시 연결해 주세요.',403:'토큰에 Contents 쓰기 권한이 없습니다.',404:'저장소를 찾을 수 없습니다. 이름과 토큰 권한을 확인해 주세요.',409:'다른 기기와 동시에 저장했습니다. 다시 시도해 주세요.',pw:'비밀번호가 바뀌었습니다. 새로고침해 주세요.'})[e.status]||'저장하지 못했습니다. 인터넷 연결을 확인해 주세요.';
async function commit(next){
  if(!ready())return false;
  if(busy){toast('저장하는 중입니다. 잠시만 기다려 주세요.');return false}
  busy=true;
  try{
    const cur=await pull(gh);
    if(cur.updated!==base){sites=cur.sites;base=cur.updated;draw();toast('다른 기기에서 바뀐 목록을 불러왔습니다. 방금 한 변경은 다시 해 주세요.');return false}
    const updated=Date.now(), box={v:1,iter:head.iter,salt:head.salt,...await seal(key,{sites:next,updated})};
    await api(gh,{method:'PUT',body:JSON.stringify({message:'Update encrypted list',content:btoa(JSON.stringify(box)+'\n'),sha:cur.sha})});
    sites=next;base=updated;draw();return true;
  }catch(e){console.error(e);toast(why(e));return false}
  finally{busy=false}
}
const put=(...items)=>commit([...sites.filter(x=>!items.some(i=>i.id===x.id)),...items]);
async function drop(s){if(await commit(sites.filter(x=>x.id!==s.id)))toast(s.name+' 삭제됨',()=>put(s))}
const F=['url','name','desc','board','group'];
function open(s,vals){
  editId=s?.id||null;$('dt').textContent=s?'사이트 수정':'사이트 추가';$('err').hidden=true;
  const v=vals||s||{board:tab==='전체'?'':tab};F.forEach(k=>$('f-'+k).value=v[k]||'');
  if(!$('dlg').open)$('dlg').showModal();
}
$('form').onsubmit=async e=>{
  e.preventDefault();
  const v=Object.fromEntries(F.map(k=>[k,$('f-'+k).value.trim()]));
  const fail=(m,k)=>{$('err').textContent=m;$('err').hidden=false;$('f-'+k).focus()};
  const u=link(/^[a-z][a-z\d+.-]*:\/\//i.test(v.url)?v.url:'https://'+v.url);
  if(!v.url||!u||!u.hostname.includes('.'))return fail('주소를 확인해 주세요. 예: example.com','url');
  const dup=sites.find(s=>s.id!==editId&&link(s.url)?.href===u.href);
  if(dup)return fail(`이미 ‘${dup.name}’(으)로 등록된 주소입니다.`,'url');
  const old=sites.find(s=>s.id===editId);
  const s={id:old?.id||'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),fav:old?.fav||false,order:old?.order??Math.max(0,...sites.map(x=>x.order))+10,
    url:u.href,name:v.name||host(u.href),desc:v.desc,board:v.board||'기타',group:v.group||'기타'};
  if(await put(s)){$('dlg').close();toast(`${s.name} 저장됨`)}
  else fail($('tmsg').textContent||'저장하지 못했습니다.','url');
};
$('cancel').onclick=()=>$('dlg').close();
$('add').onclick=()=>ready()&&open();
$('edit').onclick=()=>{if(!editing&&!ready())return;editing=!editing;draw()};
$('tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b){tab=b.dataset.tab;$('q').value='';draw()}};
$('q').oninput=draw;
$('q').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&$('q').value.trim())$('list').querySelector('a')?.click();if(e.key==='Escape'){$('q').value='';draw()}};
addEventListener('keydown',e=>{if(e.key==='/'&&key&&!document.querySelector('dialog[open]')&&!/INPUT/.test(e.target.tagName)){e.preventDefault();$('q').focus()}});
$('list').onclick=e=>{
  const b=e.target.closest('[data-act]');if(!b)return;
  if(b.dataset.act==='new')return ready()&&open(null,b.dataset);
  const s=sites.find(x=>x.id===b.dataset.id),a=b.dataset.act;if(!s)return;
  if(a==='fav')put({...s,fav:!s.fav});
  if(a==='mod'&&ready())open(s);
  if(a==='del')drop(s);
  if(a==='up'||a==='down'){
    const g=sorted().filter(x=>x.board===s.board&&x.group===s.group),o=g[g.indexOf(s)+(a==='up'?-1:1)];
    if(o)put({...s,order:o.order},{...o,order:s.order});
  }
};
/* GitHub 연결: 토큰은 이 기기에만, 비밀번호로 암호화해 보관 */
function openGh(){
  const o=location.hostname.match(/^(.+)\.github\.io$/)?.[1], p=location.pathname.split('/')[1];
  $('g-repo').value=o?o+'/'+(p&&!p.includes('.')?p:o+'.github.io'):'';
  $('g-token').value='';$('gerr').hidden=true;$('gdlg').showModal();
}
$('link').onclick=()=>{
  if(!gh)return openGh();
  try{localStorage.removeItem(KEY)}catch{}
  gh=null;editing=false;draw();toast('이 기기의 GitHub 연결을 해제했습니다.');
};
$('gcancel').onclick=()=>$('gdlg').close();
$('gform').onsubmit=async e=>{
  e.preventDefault();
  const g={repo:$('g-repo').value.trim(),token:$('g-token').value.trim()}, fail=m=>{$('gerr').textContent=m;$('gerr').hidden=false};
  if(!/^[\w.-]+\/[\w.-]+$/.test(g.repo))return fail('저장소를 아이디/저장소이름 형식으로 적어 주세요.');
  if(!g.token)return fail('토큰을 넣어 주세요.');
  try{
    const cur=await pull(g);sites=cur.sites;base=cur.updated;gh=g;
    let kept=true;try{localStorage.setItem(KEY,JSON.stringify(await seal(key,g)))}catch{kept=false}
    $('g-token').value='';$('gdlg').close();draw();toast(kept?'연결되었습니다. 이제 이 기기에서 편집할 수 있습니다.':'연결되었지만 브라우저가 저장을 막아, 다음에 다시 연결해야 합니다.');
  }catch(e){console.error(e);fail(why(e))}
};
/* 잠금 화면 */
$('lock').onclick=()=>location.reload();
$('unlock').onsubmit=async e=>{
  e.preventDefault();
  const b=$('go'), say=m=>{$('perr').textContent=m;$('perr').hidden=!m};
  if(!$('pw').value)return say('비밀번호를 입력해 주세요.');
  b.disabled=true;b.textContent='여는 중';say('');
  try{
    const r=await fetch('vault.json?t='+Date.now(),{cache:'no-store'});
    if(r.status===404)return say('아직 비밀번호가 설정되지 않았습니다.');
    if(!r.ok)throw Error('vault '+r.status);
    const box=await r.json(), k=await deriveKey($('pw').value,box.salt,box.iter);
    let d;try{d=await unseal(k,box)}catch{$('pw').select();return say('비밀번호가 맞지 않습니다.')}
    key=k;head={salt:box.salt,iter:box.iter};sites=d.sites;base=d.updated;$('pw').value='';
    try{const s=JSON.parse(localStorage.getItem(KEY));if(s)gh=await unseal(key,s)}catch{gh=null}
    $('gate').hidden=true;$('app').hidden=false;draw();
    if(gh)try{const c=await pull(gh);sites=c.sites;base=c.updated;draw()}catch(e){console.error(e);toast(why(e))}
  }catch(e){console.error(e);say('불러오지 못했습니다. 인터넷 연결을 확인해 주세요.')}
  finally{b.disabled=false;b.textContent='열기'}
};
