// The HTML includes JS and CSS. Validated snapshots serve slow / failed document loads.
const ROOT = new URL('./', self.registration.scope);
const ENTRY = new URL('index.html', ROOT).href;
const PREFIX = 'walk-beyond-factory:' + ROOT.pathname + ':';
const VERSION = 'bc749c5361d0';
const PAGE = PREFIX + 'shell', IMAGES = PREFIX + 'art-' + VERSION;
const deadline = (p, ms) => new Promise((resolve,reject)=>{
  const timer = setTimeout(()=>reject(Error('timeout')), ms);
  p.then(v=>{clearTimeout(timer);resolve(v)},err=>{clearTimeout(timer);reject(err)});
});
async function read(cache,key) {
  try { return await deadline(caches.open(cache).then(c=>c.match(key)), 650) } catch {}
}
async function write(cache,key,response) {
  try { const c=await caches.open(cache);await c.put(key,response) } catch {}
}
async function latest(){
  const r = await deadline(fetch(ENTRY, {cache:'no-store',redirect:'error'}),12000);
  if (r.status!==200 || !/text\/html/i.test(r.headers.get('content-type')||''))throw Error('not an exhibition');
  const text = await deadline(r.clone().text(),10000);
  if(!text.includes('<!--exhibit-ready-->')||!text.includes('id="root"')||!/<\/html>\s*$/i.test(text))throw Error('incomplete response');
  return r;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  try{const r=await latest();await write(PAGE,ENTRY,r)}catch{}
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim();
  try {
    if(!await read(PAGE,ENTRY))return;
    for(const k of await caches.keys())if(k.startsWith(PREFIX+'art-')&&k!==IMAGES)await caches.delete(k);
  }catch{}
})()));
const fallback = () => new Response('<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>走出厂房之后</title><body style="margin:12vh 8%;background:#f7f5ef;color:#26352e;line-height:1.8"><h1>走出厂房之后</h1><p>当前网络无法载入展馆。请连接网络后重试，已保存的印章会保留在这个浏览器里。</p><button style="background:#26352e;color:white;padding:12px 26px;border:0" onclick="location.reload()">重新打开展馆</button></body></html>',{status:503,headers:{'Content-Type':'text/html;charset=UTF-8','Cache-Control':'no-store'}});
self.addEventListener('fetch',e=>{
  const req=e.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==ROOT.origin||!u.pathname.startsWith(ROOT.pathname)||req.headers.has('Range'))return;
  if(req.mode==='navigate' && (u.pathname===ROOT.pathname||u.pathname===new URL(ENTRY).pathname)){
    const recent=latest();
    const saved=read(PAGE,ENTRY);
    const refreshed=recent.then(r=>({fresh:r,copy:r.clone()}));
    e.waitUntil(refreshed.then(({copy})=>write(PAGE,ENTRY,copy)).catch(()=>{}));
    e.respondWith((async()=>{
      const old=await saved;
      try {return (await (old?deadline(refreshed,2100):refreshed)).fresh}
      catch {return old||fallback()}
    })());
    return;
  }
  if(!/\.webp$/i.test(u.pathname) || (u.search&&!/^\?(retry|reconnect)=\d+$/.test(u.search)))return;
  const key=u.origin+u.pathname;
  const image=(async()=>{
    const hit=!u.search&&await read(IMAGES,key);
    if(hit)return {response:hit};
    try{
      const r=await deadline(fetch(req),10000);
      if (r.status===200 && /^image\//.test(r.headers.get('content-type')||''))return {response:r,copy:r.clone()};
      return {response:await read(IMAGES,key)||r}
    }catch{
      const last=await read(IMAGES,key);
      return {response:last||Response.error()};
    }
  })();
  e.respondWith(image.then(o=>o.response));
  e.waitUntil(image.then(async({copy})=>{
    if(!copy)return;
    await write(IMAGES,key,copy);
    const c=await caches.open(IMAGES),keys=await c.keys();
    for(const k of keys.slice(0,Math.max(0,keys.length-160)))await c.delete(k);
  }).catch(()=>{}));
});
