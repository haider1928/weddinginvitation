const J=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
async function sha(t){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const H=env=>({apikey:env.SUPABASE_SERVICE_KEY,...(String(env.SUPABASE_SERVICE_KEY).startsWith('eyJ')?{Authorization:'Bearer '+env.SUPABASE_SERVICE_KEY}:{}),'Content-Type':'application/json'});
const sb=(env,p,o={})=>fetch(env.SUPABASE_URL+'/rest/v1/'+p,{...o,headers:{...H(env),...(o.headers||{})}});
// same guest = same device id, or (if storage was cleared) same fingerprint + same IP hash
async function findGuest(env,dev,fp,ip){
  let r=await(await sb(env,'guests?select=id,opens&device_id=eq.'+encodeURIComponent(dev)+'&limit=1')).json();
  if(!r.length&&fp&&fp.length>8&&ip)r=await(await sb(env,'guests?select=id,opens&fp=eq.'+encodeURIComponent(fp)+'&ip_hash=eq.'+ip+'&order=seq.asc&limit=1')).json();
  return r}
async function track(request,env){
  let b;try{b=await request.json()}catch{return J({error:'bad'},400)}
  const dev=String(b.device_id||'').slice(0,80),fp=String(b.fp||'').slice(0,80);
  if(dev.length<8)return J({error:'bad'},400);
  const ev=['open','map','rsvp','loc'].includes(b.event)?b.event:'open';
  const ip=await sha((request.headers.get('CF-Connecting-IP')||'')+(env.IP_SALT||'salt'));
  const r=await findGuest(env,dev,fp,ip);
  const now=new Date().toISOString();let patch={last_seen:now,fp,ip_hash:ip};
  const lat=Number(b.lat),lng=Number(b.lng);
  if(ev!='open'&&Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180)
    patch={...patch,lat,lng,accuracy:Number(b.acc)||null,maps_url:`https://www.google.com/maps?q=${lat},${lng}`,location_at:now};
  if(ev=='rsvp'){const n=String(b.name||'').trim().slice(0,60);if(n.length<2)return J({error:'name'},400);patch={...patch,name:n,rsvp:true,rsvp_at:now}}
  let seq=null;
  if(r.length){if(ev=='open')patch.opens=(r[0].opens||1)+1;
    const u=await(await sb(env,'guests?id=eq.'+r[0].id,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(patch)})).json();seq=u[0]&&u[0].seq}
  else{const c=await(await sb(env,'guests',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({device_id:dev,...patch})})).json();seq=c[0]&&c[0].seq}
  return J({ok:true,seq})}
async function dua(request,env){
  let b;try{b=await request.json()}catch{return J({error:'bad'},400)}
  const dev=String(b.device_id||'').slice(0,80),fp=String(b.fp||'').slice(0,80);
  if(dev.length<8)return J({error:'bad'},400);
  const n=Math.max(1,Math.min(30,Math.floor(Number(b.n)||0)));
  const ip=await sha((request.headers.get('CF-Connecting-IP')||'')+(env.IP_SALT||'salt'));
  const r=await findGuest(env,dev,fp,ip);let id=r[0]&&r[0].id;
  if(!id){const c=await(await sb(env,'guests',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({device_id:dev,fp,ip_hash:ip})})).json();id=c[0]&&c[0].id}
  if(!id)return J({error:'x'},500);
  const mine=await(await sb(env,'rpc/bump_dua',{method:'POST',body:JSON.stringify({p_id:id,p_n:n})})).json();
  const total=await(await sb(env,'rpc/dua_total',{method:'POST',body:'{}'})).json();
  return J({ok:true,mine:Number(mine)||0,total:Number(total)||0})}
async function count(env,u){
  const c=async f=>{const r=await sb(env,'guests?select=id'+f,{method:'HEAD',headers:{Prefer:'count=exact'}});return +((r.headers.get('content-range')||'0/0').split('/')[1])||0};
  const total=await(await sb(env,'rpc/dua_total',{method:'POST',body:'{}'})).json();
  let mine=null;const d=u.searchParams.get('d');
  if(d&&d.length>=8){const m=await(await sb(env,'guests?select=duas&device_id=eq.'+encodeURIComponent(d.slice(0,80))+'&limit=1')).json();if(m.length)mine=m[0].duas}
  return J({opened:await c(''),confirmed:await c('&rsvp=eq.true'),duas:Number(total)||0,mine})}
const ok=(r,env)=>env.ADMIN_PASSWORD&&r.headers.get('Authorization')==='Bearer '+env.ADMIN_PASSWORD;
async function adminGet(request,env){
  if(!ok(request,env)){await new Promise(r=>setTimeout(r,800));return J({error:'auth'},401)}
  const g=await(await sb(env,'guests?select=seq,name,rsvp,maps_url,opens,duas,first_seen,last_seen,rsvp_at&order=seq.asc')).json();
  const s=await(await sb(env,'settings?key=eq.sent_count')).json();
  return J({guests:g,sent:Number(s[0]&&s[0].value)||0})}
async function adminPost(request,env){
  if(!ok(request,env)){await new Promise(r=>setTimeout(r,800));return J({error:'auth'},401)}
  const b=await request.json();const n=Math.max(0,Math.floor(Number(b.sent)||0));
  await sb(env,'settings',{method:'POST',headers:{Prefer:'resolution=merge-duplicates'},body:JSON.stringify({key:'sent_count',value:String(n)})});
  return J({ok:true,sent:n})}
export default{async fetch(request,env){
  const u=new URL(request.url),m=request.method;
  if(u.pathname=='/api/track'&&m=='POST')return track(request,env);
  if(u.pathname=='/api/dua'&&m=='POST')return dua(request,env);
  if(u.pathname=='/api/count'&&m=='GET')return count(env,u);
  if(u.pathname=='/api/admin'&&m=='GET')return adminGet(request,env);
  if(u.pathname=='/api/admin'&&m=='POST')return adminPost(request,env);
  return env.ASSETS.fetch(request)}}
