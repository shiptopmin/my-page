// 안드로이드 공유를 받아 추가 창으로 넘깁니다. 공유한 주소는 서버로 보내지 않습니다.
addEventListener('install',()=>skipWaiting());
addEventListener('activate',e=>e.waitUntil(clients.claim()));
addEventListener('fetch',e=>{
  if(e.request.method!=='POST'||!new URL(e.request.url).pathname.endsWith('/share'))return;
  e.respondWith((async()=>{
    const f=await e.request.formData(), d={};
    for(const k of ['title','text','url'])d[k]=String(f.get(k)||'');
    return Response.redirect(new URL('./#add='+encodeURIComponent(JSON.stringify(d)),registration.scope).href,303);
  })());
});
