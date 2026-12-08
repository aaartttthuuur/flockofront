const http=require('http'),fs=require('fs'),path=require('path'),express=require('express'),{WebSocketServer}=require('ws');
const app=express();app.use(express.static(path.join(__dirname,'public')));app.get('/healthz',(q,r)=>r.send('ok'));
const server=http.createServer(app),wss=new WebSocketServer({server,maxPayload:2048});
const M=JSON.parse(fs.readFileSync(path.join(__dirname,'public/map.json'))),W=M.w,H=M.h,N=W*H,bits=Buffer.from(M.data,'base64');
const land=new Uint8Array(N);let LAND=0;for(let k=0;k<N;k++){land[k]=(bits[k>>3]>>(k&7))&1;LAND+=land[k]}
const rb=Buffer.from(M.rel,'base64'),rel=new Uint8Array(N);for(let k=0;k<N;k++)rel[k]=(rb[k>>2]>>((k&3)*2))&3;
const TERR=[{sp:1,cost:1},{sp:1.7,cost:1.5},{sp:3,cost:2.5}],PROT=300;
const maxPop=p=>2000+p.tiles*40+p.n[0]*1500;
const BASE=[120,150,100,200,250],ALLY=3000,REQ=300,TRAITOR=3000,RAIL=30,POST=8;
const nb=k=>{const x=k%W,r=[];if(x>0)r.push(k-1);if(x<W-1)r.push(k+1);if(k>=W)r.push(k-W);if(k<N-W)r.push(k+W);return r};
const coast=new Uint8Array(N);for(let k=0;k<N;k++)coast[k]=land[k]&&nb(k).some(j=>!land[j])?1:0;
const DX=[1,-1,0,0,1,1,-1,-1],DY=[0,0,1,-1,1,-1,1,-1],wc=new Int16Array(N).fill(-1),vis=new Int32Array(N),prv=new Int32Array(N),qq=new Int32Array(N),wsz=[],wkc=new Int32Array(N).fill(-2),rc=new Map();let stamp=0;
const wnb=(k,d)=>{const x=k%W+DX[d],y=((k/W)|0)+DY[d];if(x<0||x>=W||y<0||y>=H)return -1;const j=y*W+x;if(land[j])return -1;if(d>=4&&(land[((k/W)|0)*W+x]||land[y*W+k%W]))return -1;return j};
for(let k=0;k<N;k++)if(!land[k]&&wc[k]<0){const id=wsz.length;let n=0,h=0,t=0;qq[t++]=k;wc[k]=id;while(h<t){const c=qq[h++];n++;for(let d=0;d<8;d++){const j=wnb(c,d);if(j>=0&&wc[j]<0){wc[j]=id;qq[t++]=j}}}wsz.push(n)}
function bfs(a,b,lim=1e9){if(a===b)return[];if(a<0||b<0||wc[a]!==wc[b])return null;stamp++;let h=0,t=0,cnt=0;qq[t++]=a;vis[a]=stamp;
 while(h<t){const k=qq[h++];if(++cnt>lim)return null;for(let d=0;d<8;d++){const j=wnb(k,d);if(j<0||vis[j]===stamp)continue;vis[j]=stamp;prv[j]=k;
  if(j===b){const p=[];for(let c=j;c!==a;c=prv[c])p.push(c);return p.reverse()}qq[t++]=j}}return null}
function route(a,b){const key=a*N+b;if(rc.has(key))return rc.get(key);if(rc.size>400)rc.clear();const p=bfs(a,b);rc.set(key,p);return p}
function wkOf(k){if(wkc[k]!==-2)return wkc[k];let best=-1,bs=-1;for(let d=0;d<4;d++){const j=wnb(k,d);if(j>=0&&wsz[wc[j]]>bs){bs=wsz[wc[j]];best=j}}return wkc[k]=bs>=40?best:-1}
const cheb=(a,b)=>Math.max(Math.abs(a%W-b%W),Math.abs((a/W|0)-(b/W|0)));
const A1=['Givre','Blizzard','Aurore','Cristal','Neo','Tundra','Polaire','Zephyr','Nova','Alpha','Brume','Eclat'],A2=['Loup','Renard','Ours','Faucon','Lynx','Hibou','Yeti','Cerf','Orque','Morse'];
const MODES={duel:['Monde · Duel',8],rapide:['Monde · Partie rapide',20],grande:['Monde · Grande bataille',40]};
const rooms=new Map();let nextId=1;
const chatClean=s=>String(s||'').replace(/[<>&"`\u0000-\u001f]/g,'').trim().slice(0,80);
const clean=s=>String(s||'').replace(/[<>&"'`]/g,'').trim().slice(0,16);
const send=(ws,o)=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(o))};

class Room{
 constructor(name,size,pub,code){this.id=nextId++;this.name=name;this.size=size;this.pub=pub;this.code=code;this.phase='lobby';this.clients=new Set();this.host=null;this.startAt=0;this.created=Date.now();this.sm=new Map();this.ships=[];this.sid=0;this.al=new Map();this.rq=[]}
 humans(){return[...this.clients]}
 add(ws){this.clients.add(ws);ws.room=this;if(!this.host)this.host=ws;if(this.pub&&!this.startAt)this.startAt=Date.now()+25000;if(this.clients.size>=this.size)this.startAt=Date.now()+500}
 remove(ws){this.clients.delete(ws);ws.room=null;
  if(this.phase==='lobby'){if(this.host===ws)this.host=[...this.clients][0]||null;if(!this.clients.size){this.pub?this.startAt=0:this.destroy()}}
  else{const p=this.P.find(p=>p&&p.ws===ws);if(p){p.ws=null;p.human=false}if(![...this.clients].length)this.destroy()}}
 destroy(){clearInterval(this.timer);rooms.delete(this.id);if(this.pub)ensurePublic()}
 begin(){
  this.phase='spawn';this.left=150;const used=new Set(),hs=this.humans();this.P=[null];this.sm=new Map();this.ships=[];this.sid=0;this.al=new Map();this.rq=[];this.own=new Uint8Array(N);this.attacks=[];this.ch=[];this.tick=0;
  hs.forEach(ws=>{ws.muted=new Set();used.add(ws.name);this.P.push(mk(this.P.length,ws.name,true,ws))});
  while(this.P.length-1<Math.max(this.size,2)){let n;do{n=A2[Math.random()*A2.length|0]+A1[Math.random()*A1.length|0]+(Math.random()<.4?(Math.random()*99|0):'')}while(used.has(n));used.add(n);this.P.push(mk(this.P.length,n,false,null))}
  for(let i=hs.length+1;i<this.P.length;i++){let t=0,s;do{s=Math.random()*N|0;t++}while((!land[s]||this.near(s,12))&&t<8000);this.claim(i,s)}
  if(this.pub)ensurePublic();
  hs.forEach(ws=>send(ws,{t:'start',you:this.P.find(p=>p&&p.ws===ws).id,players:this.P.slice(1).map(p=>({id:p.id,name:p.name})),left:this.left}));
  this.bcast(Buffer.concat([Buffer.from([2]),Buffer.from(this.own)]));
  this.timer=setInterval(()=>this.loop(),100)}
 near(s,r){const sx=s%W,sy=s/W|0;for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const x=sx+dx,y=sy+dy;if(x>=0&&x<W&&y>=0&&y<H&&this.own[y*W+x])return true}return false}
 claim(id,s){const sx=s%W,sy=s/W|0;for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const x=sx+dx,y=sy+dy,k=y*W+x;if(x>=0&&x<W&&y>=0&&y<H&&land[k]&&!this.own[k]&&dx*dx+dy*dy<=9)this.set(k,id)}this.P[id].spawned=true}
 set(k,id){const o=this.own[k];if(o)this.P[o].tiles--;this.own[k]=id;this.P[id].tiles++;this.ch.push(k,id);
  const st=this.sm.get(k);if(st&&st.owner!==id){const old=this.P[st.owner];st.owner=id;this.recalc(old);this.recalc(this.P[id]);this.sdirty=true}}
 cost(p,ty){return ty===4?Math.round(BASE[4]*Math.pow(1.25,this.ships.filter(s=>s.type===1&&s.owner===p.id&&!s.dead).length)):Math.round(BASE[ty]*Math.pow(1.35,p.n[ty]))}
 recalc(p){p.n=[0,0,0,0];p.gr=0;const mine=[...this.sm.values()].filter(s=>s.owner===p.id);for(const s of mine)p.n[s.type]++;
  p.gr=p.n[1]*.1;for(const f of mine)if(f.type===3){let c=0;for(const s of mine)if(s.type!==3&&Math.hypot((s.k%W)-(f.k%W),((s.k/W)|0)-((f.k/W)|0))<=RAIL)c++;p.gr+=c*.03}}
 build(p,ty,k){
  if(!p.alive||this.phase!=='play'||!Number.isInteger(ty)||ty<0||ty>3||!Number.isInteger(k)||k<0||k>=N||this.tick<p.bcd)return false;
  if(!land[k]||this.own[k]!==p.id||this.sm.has(k)||(ty===1&&!coast[k])){send(p.ws,{t:'err',msg:ty===1&&!coast[k]?'Un port doit être sur la côte.':'Emplacement invalide.'});return false}
  const c=this.cost(p,ty);if(p.gold<c){send(p.ws,{t:'err',msg:'Pas assez d’or.'});return false}
  p.gold-=c;p.bcd=this.tick+5;this.sm.set(k,{k,type:ty,owner:p.id});this.recalc(p);this.sdirty=true;return true}
 posted(k,t){for(const s of this.sm.values())if(s.type===2&&s.owner===t){const dx=(s.k%W)-(k%W),dy=((s.k/W)|0)-((k/W)|0);if(dx*dx+dy*dy<=POST*POST)return true}return false}
 botBuild(p){const tot=p.troops+p.workers,ty=tot>maxPop(p)*.8?0:[1,2,3,0][Math.random()*4|0];if(p.gold<this.cost(p,ty))return;
  const s0=Math.random()*N|0;for(let i=0;i<N;i++){const k=(s0+i)%N;if(this.own[k]===p.id&&(ty!==1||coast[k])&&!this.sm.has(k)){this.build(p,ty,k);return}}}
 bcast(b){for(const ws of this.clients)if(ws.readyState===1)ws.send(b)}
 jb(o){const s=JSON.stringify(o);for(const ws of this.clients)if(ws.readyState===1)ws.send(s)}
 launch(p,t,ratio){
  if(!p.alive||this.phase!=='play'||this.tick<p.cd||p.troops<10||!(ratio>=.05&&ratio<=1)||!Number.isInteger(t)||t<0||t>=this.P.length||t===p.id||(t&&!this.P[t].alive))return false;
  if(t&&this.allied(p.id,t)){send(p.ws,{t:'err',msg:'Tu ne peux pas attaquer un allié. Romps l’alliance d’abord.'});return false}
  if(t&&this.tick-this.t0<PROT){send(p.ws,{t:'err',msg:'Protection de départ : pas d’attaque entre joueurs pendant 30 s.'});return false}
  p.cd=this.tick+3;let amt=p.troops*ratio,at=this.attacks.find(a=>a.p===p&&a.t===t);if(amt<5)return false;
  if(!at){if(this.attacks.filter(a=>a.p===p).length>=4)return false;const fr=this.frontier(p.id,t);if(!fr.length){send(p.ws,{t:'err',msg:'Cette cible n’est pas à ta frontière.'});return false}at={p,t,troops:0,fr,rescan:false}}
  p.troops-=amt;
  const opp=t?this.attacks.find(a=>a.p===this.P[t]&&a.t===p.id):null;
  if(opp){const c=Math.min(opp.troops,amt);opp.troops-=c;amt-=c;if(opp.troops<1){opp.p.troops+=opp.troops;this.attacks.splice(this.attacks.indexOf(opp),1)}if(amt<1)return true}
  at.troops+=amt;if(!this.attacks.includes(at))this.attacks.push(at);return true}
 frontier(pid,t){const f=[];for(let k=0;k<N;k++)if(land[k]&&this.own[k]===t)for(const j of nb(k))if(this.own[j]===pid){f.push(k);break}return f}
 owners(p){const s=new Set();for(let k=0;k<N;k++)if(this.own[k]===p.id)for(const j of nb(k))if(land[j]&&this.own[j]!==p.id)s.add(this.own[j]);return[...s]}
 loop(){
  if(this.phase==='spawn'){this.left--;if(this.left<=0){
   for(const p of this.P){if(p&&p.human&&!p.spawned){let s,t=0;do{s=Math.random()*N|0;t++}while((!land[s]||this.own[s]||this.near(s,8))&&t<8000);this.claim(p.id,s)}}
   this.phase='play';this.t0=this.tick;this.jb({t:'phase',phase:'play',prot:PROT/10})}}
  else if(this.phase==='play')this.step();
  if(this.ch.length){const n=this.ch.length/2,b=Buffer.alloc(1+3*n);b[0]=1;for(let i=0;i<n;i++){b.writeUInt16LE(this.ch[2*i],1+3*i);b[3+3*i]=this.ch[2*i+1]}this.bcast(b);this.ch=[]}
  if(this.tick%2===0){const has=this.ships.length>0;if(has||this.shipsOn){this.jb({t:'ships',s:this.ships.map(x=>[x.id,x.type,x.owner,x.k])});this.shipsOn=has}}
  if(this.sdirty){this.sdirty=false;this.jb({t:'sd',s:[...this.sm.values()].map(s=>[s.k,s.type,s.owner])})}
  if(this.tick%10===0)for(const p of this.P.slice(1))if(p.ws)send(p.ws,{t:'dip',al:this.allies(p).map(a=>[a[0],Math.max(0,Math.ceil((a[1]-this.tick)/10))]),inc:this.rq.filter(r=>r.to===p.id).map(r=>r.from),out:this.rq.filter(r=>r.from===p.id).map(r=>r.to)});
  if(this.tick%5===0)for(const p of this.P.slice(1))if(p.ws)send(p.ws,{t:'costs',c:[0,1,2,3,4].map(i=>this.cost(p,i))});
  if(++this.tick%5===0)this.jb({t:'stats',p:this.P.slice(1).map(p=>[p.id,p.troops|0,p.workers|0,p.gold|0,p.tiles,p.alive?1:0,maxPop(p),p.traitorUntil>this.tick?1:0,p.betray])})}


 akey(a,b){return a<b?a+'-'+b:b+'-'+a}
 allied(a,b){return !!a&&!!b&&this.al.has(this.akey(a,b))}
 allies(p){const r=[];for(const[k,u]of this.al){const[a,b]=k.split('-').map(Number);if(a===p.id)r.push([b,u]);else if(b===p.id)r.push([a,u])}return r}
 ev(m){this.jb({t:'ev',msg:m})}
 sendAll(m,from){const j=JSON.stringify(m);for(const ws of this.clients)if(ws.readyState===1&&!(ws.muted&&ws.muted.has(from)))ws.send(j)}
 makeAlliance(a,b){this.al.set(this.akey(a,b),this.tick+ALLY);this.rq=this.rq.filter(r=>!((r.from===a&&r.to===b)||(r.from===b&&r.to===a)));
  this.attacks=this.attacks.filter(x=>{if((x.p.id===a&&x.t===b)||(x.p.id===b&&x.t===a)){x.p.troops+=x.troops;return false}return true});
  this.ev('🤝 '+this.P[a].name+' et '+this.P[b].name+' sont alliés')}
 botAccept(b,asker){return asker.traitorUntil<=this.tick&&asker.betray<2&&this.allies(b).length<3&&Math.random()<.6}
 expire(){for(const[k,u]of [...this.al]){if(u>this.tick)continue;this.al.delete(k);const[a,b]=k.split('-').map(Number);this.note(this.P[a],'Ton alliance avec '+this.P[b].name+' est terminée.');this.note(this.P[b],'Ton alliance avec '+this.P[a].name+' est terminée.')}
  this.rq=this.rq.filter(r=>r.until>this.tick&&this.P[r.from].alive&&this.P[r.to].alive)}
 botDip(p){const r=Math.random();
  if(r<.08){const o=this.owners(p).filter(t=>t&&this.P[t].alive&&!this.allied(p.id,t)&&this.P[t].traitorUntil<=this.tick);if(o.length)this.dip(p,{t:'ally',to:o[Math.random()*o.length|0]})}
  else if(r<.09){const a=this.allies(p);if(a.length){const id=a[Math.random()*a.length|0][0];if(this.P[id].troops<p.troops*.5)this.dip(p,{t:'break',to:id})}}}
 dip(p,m){const T=m.t,err=x=>{send(p.ws,{t:'err',msg:x})};
  if(T==='chat'||T==='emoji'){if(this.tick<p.ccd)return;
   if(T==='chat'){const x=chatClean(m.text);if(!x)return;p.ccd=this.tick+30;this.sendAll({t:'chat',from:p.id,text:x},p.id)}
   else{const e=m.e|0;if(!(e>=0&&e<12))return;p.ccd=this.tick+20;this.sendAll({t:'emoji',from:p.id,e},p.id)}return}
  if(this.phase!=='play'||!p.alive)return;
  if(T==='ally'){const o=this.P[m.to|0];if(!o||!o.alive||o===p||this.tick<p.dcd)return;p.dcd=this.tick+20;
   if(this.allied(p.id,o.id))return err('Vous êtes déjà alliés.');
   if(this.allies(p).length>=3||this.allies(o).length>=3)return err('3 alliances au maximum par joueur.');
   if(this.rq.some(r=>r.from===p.id&&r.to===o.id))return;
   if(this.rq.some(r=>r.from===o.id&&r.to===p.id))return this.makeAlliance(p.id,o.id);
   if(!o.human){if(this.botAccept(o,p))this.makeAlliance(p.id,o.id);else this.note(p,o.name+' refuse l’alliance.');return}
   this.rq.push({from:p.id,to:o.id,until:this.tick+REQ});this.note(o,p.name+' te propose une alliance.');this.note(p,'Demande envoyée à '+o.name+'.')}
  else if(T==='allyReply'){const i=this.rq.findIndex(r=>r.from===(m.from|0)&&r.to===p.id);if(i<0)return;const r=this.rq.splice(i,1)[0],o=this.P[r.from];if(!o||!o.alive)return;
   if(m.accept){if(this.allies(p).length>=3||this.allies(o).length>=3)return err('3 alliances au maximum par joueur.');this.makeAlliance(p.id,o.id)}else this.note(o,p.name+' refuse l’alliance.')}
  else if(T==='break'){const o=this.P[m.to|0];if(!o||!this.allied(p.id,o.id))return;this.al.delete(this.akey(p.id,o.id));p.traitorUntil=this.tick+TRAITOR;p.betray++;this.ev('⚠ '+p.name+' a trahi '+o.name+' !')}
  else if(T==='gift'){const o=this.P[m.to|0],pct=+m.pct,k=m.kind==='gold'?'gold':m.kind==='troops'?'troops':null;
   if(!o||!o.alive||!k||!this.allied(p.id,o.id)||!(pct>=.05&&pct<=1)||this.tick<p.gcd)return;const amt=Math.floor(p[k]*pct);if(amt<10)return err('Montant trop faible.');
   p.gcd=this.tick+30;p[k]-=amt;o[k]+=amt;const u=k==='gold'?' or':' troupes';this.note(p,'Tu as donné '+amt+u+' à '+o.name+'.');this.note(o,p.name+' t’a donné '+amt+u+'.')}}
 note(p,msg){if(p)send(p.ws,{t:'note',msg})}
 landing(k,t){let best=-1,bd=1e9;const x0=k%W,y0=(k/W)|0;for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){const x=x0+dx,y=y0+dy;if(x<0||x>=W||y<0||y>=H)continue;const j=y*W+x;
  if(land[j]&&coast[j]&&this.own[j]===t&&wkOf(j)>=0&&dx*dx+dy*dy<bd){bd=dx*dx+dy*dy;best=j}}return best}
 launchBoat(p,k,ratio){
  const e=m=>{send(p.ws,{t:'err',msg:m});return false};
  if(!p.alive||this.phase!=='play'||this.tick<p.cd||p.troops<10||!(ratio>=.05&&ratio<=1)||!Number.isInteger(k)||k<0||k>=N||!land[k]||this.own[k]===p.id)return false;
  const t=this.own[k];if(t&&this.allied(p.id,t))return e('Tu ne peux pas attaquer un allié. Romps l’alliance d’abord.');
  if(t&&(!this.P[t].alive||this.tick-this.t0<PROT))return e('Protection de départ : pas d’attaque entre joueurs pendant 30 s.');
  if(this.ships.filter(s=>s.owner===p.id&&s.type===0&&!s.dead).length>=3)return e('3 bateaux de troupes en mer au maximum.');
  const L=this.landing(k,t);if(L<0)return e('Aucune côte accessible près de cette cible.');const wL=wkOf(L);
  let port=null,pd=1e9;for(const s of this.sm.values())if(s.type===1&&s.owner===p.id){const w=wkOf(s.k);if(w>=0&&wc[w]===wc[wL]){const d=Math.hypot(s.k%W-L%W,(s.k/W|0)-(L/W|0));if(d<pd){pd=d;port=s}}}
  if(!port)return e('Il te faut un port sur la même mer que la cible.');
  const path=route(wkOf(port.k),wL);if(!path)return e('Aucune route maritime vers cette cible.');
  const amt=p.troops*ratio;if(amt<5)return false;p.troops-=amt;p.cd=this.tick+3;
  this.ships.push({id:++this.sid,type:0,owner:p.id,k:wkOf(port.k),path,pi:0,troops:amt,target:L,spd:2,hp:1});return true}
 buyWarship(p,k){
  const s=this.sm.get(k);if(!p.alive||this.phase!=='play'||this.tick<p.bcd||!s||s.type!==1||s.owner!==p.id||wkOf(k)<0)return false;
  if(this.ships.filter(x=>x.type===1&&x.owner===p.id&&!x.dead).length>=5){send(p.ws,{t:'err',msg:'5 navires de guerre au maximum.'});return false}
  const c=this.cost(p,4);if(p.gold<c){send(p.ws,{t:'err',msg:'Pas assez d’or.'});return false}
  p.gold-=c;p.bcd=this.tick+5;const w=wkOf(k);this.ships.push({id:++this.sid,type:1,owner:p.id,k:w,path:[],pi:0,hp:100,spd:2,home:w});return true}
 arrive(sh){const p=this.P[sh.owner];if(!p||!p.alive)return;const L=sh.target,t=this.own[L];
  if(t===p.id){p.troops+=sh.troops;return}
  const tp=t?this.P[t]:null;if(tp&&(!tp.alive||this.allied(p.id,t))){p.troops+=sh.troops;return}
  const dens=tp?tp.troops/Math.max(1,tp.tiles):0,cost=(t?2+dens*1.2:2.5)*TERR[rel[L]].cost*(t&&this.posted(L,t)?1.6:1)*2;
  if(sh.troops<cost){this.note(p,'Débarquement raté : trop peu de troupes.');return}
  sh.troops-=cost;if(tp)tp.troops=Math.max(0,tp.troops-dens*.6);this.set(L,p.id);
  const fr=nb(L).filter(j=>land[j]&&this.own[j]===t),at=this.attacks.find(a=>a.p===p&&a.t===t);
  if(at){at.troops+=sh.troops;at.fr.push(...fr)}else if(this.attacks.filter(a=>a.p===p).length<6)this.attacks.push({p,t,troops:sh.troops,fr,rescan:false});else p.troops+=sh.troops}
 dock(sh){const d=this.sm.get(sh.dest),p=this.P[sh.owner];if(!d||d.type!==1||!p||!p.alive)return;const g=Math.round(sh.path.length*.6);p.gold+=g;
  if(d.owner!==p.id&&this.P[d.owner].alive)this.P[d.owner].gold+=Math.round(g*.5)}
 sunk(w,e){const o=this.P[e.owner];if(e.type===0)this.note(o,'Ton bateau de troupes a été coulé.');else if(e.type===1)this.note(o,'Un de tes navires de guerre a été coulé.');else this.P[w.owner].gold+=20}
 trade(){for(const s of this.sm.values()){if(s.type!==1)continue;if(s.nt===undefined)s.nt=this.tick+100+Math.random()*300;if(this.tick<s.nt)continue;s.nt=this.tick+250+Math.random()*250;
  const a=wkOf(s.k);if(a<0||this.ships.filter(x=>x.type===2&&x.owner===s.owner&&!x.dead).length>=6)continue;
  const c=[...this.sm.values()].filter(o=>o!==s&&o.type===1&&wkOf(o.k)>=0&&wc[wkOf(o.k)]===wc[a]&&cheb(o.k,s.k)>=10);if(!c.length)continue;
  const d=c[Math.random()*c.length|0],path=route(a,wkOf(d.k));if(!path||path.length<5)continue;
  this.ships.push({id:++this.sid,type:2,owner:s.owner,k:a,path,pi:0,dest:d.k,spd:3,hp:1})}}
 warAI(sh){let best=null,bd=99;for(const e of this.ships){if(e.dead||e.owner===sh.owner||this.allied(e.owner,sh.owner))continue;const d=cheb(e.k,sh.k);if(d<bd){bd=d;best=e}}
  if(best&&bd<=10){if(bd<=2){if(best.type!==1){best.dead=true;this.sunk(sh,best)}else if(this.tick%5===0){best.hp-=25;if(best.hp<=0){best.dead=true;this.sunk(sh,best)}}}
   else if(this.tick%6===0){const p=bfs(sh.k,best.k,1500);if(p){sh.path=p;sh.pi=0}}return}
  if(sh.pi>=sh.path.length&&this.tick%20===0)for(let i=0;i<6;i++){const x=(sh.home%W)+(Math.random()*41|0)-20,y=((sh.home/W)|0)+(Math.random()*41|0)-20;if(x<0||x>=W||y<0||y>=H)continue;
   const k2=y*W+x;if(!land[k2]&&wc[k2]===wc[sh.k]){const p=bfs(sh.k,k2,2000);if(p&&p.length){sh.path=p;sh.pi=0;break}}}}
 moveShips(){if(this.tick%10===0)this.trade();if(!this.ships.length)return;
  for(const sh of this.ships){if(sh.dead)continue;if(sh.type===1)this.warAI(sh);if(sh.dead||this.tick%sh.spd)continue;
   if(sh.pi<sh.path.length)sh.k=sh.path[sh.pi++];else if(sh.type!==1){if(sh.type===0)this.arrive(sh);else this.dock(sh);sh.dead=true}}
  this.ships=this.ships.filter(x=>!x.dead)}
 botSea(p){if(!p.n[1]||Math.random()<.6)return;
  if(Math.random()<.4){if(p.gold>=this.cost(p,4)){const pt=[...this.sm.values()].find(s=>s.type===1&&s.owner===p.id);if(pt)this.buyWarship(p,pt.k)}return}
  for(let i=0;i<300;i++){const k=Math.random()*N|0;if(land[k]&&coast[k]&&this.own[k]!==p.id){this.launchBoat(p,k,.3);return}}}
 step(){
  if(this.tick%10===0)this.expire();
  for(let i=1;i<this.P.length;i++){const p=this.P[i];if(!p.alive)continue;
   const tot=p.troops+p.workers,cap=maxPop(p);
   if(tot>cap){const f=1-.002;p.troops*=f;p.workers*=f}else{const g=Math.max(0,(2+tot*.003)*(1-tot/cap));p.troops+=g*p.ratio;p.workers+=g*(1-p.ratio)}
   const lim=tot*.003+1,mv=Math.max(-lim,Math.min(lim,(p.troops+p.workers)*p.ratio-p.troops)),m=Math.max(-p.troops,Math.min(p.workers,mv));p.troops+=m;p.workers-=m;
   p.gold+=p.workers*.004+p.gr;
   if(!p.human&&--p.next<=0){p.next=20+Math.random()*30;this.botBuild(p);this.botSea(p);this.botDip(p);const o=this.owners(p);
    if(o.length){const t=o.includes(0)&&Math.random()<.6?0:o[Math.random()*o.length|0];if(!t||this.P[t].troops<p.troops*1.5)this.launch(p,t,.3+Math.random()*.3)}}}
  this.moveShips();
  for(const at of this.attacks.slice()){
   const{p,t}=at,tp=t?this.P[t]:null;let budget=8+at.troops/40,stop=false;
   while(budget>0&&at.troops>=2&&!stop){
    if(!at.fr.length){if(at.rescan){stop=true;break}at.rescan=true;at.fr=this.frontier(p.id,t);if(!at.fr.length){stop=true;break}}
    const i=Math.random()*at.fr.length|0,k=at.fr[i];at.fr[i]=at.fr[at.fr.length-1];at.fr.pop();
    if(this.own[k]!==t||!nb(k).some(j=>this.own[j]===p.id))continue;
    const T=TERR[rel[k]],dens=tp?tp.troops/Math.max(1,tp.tiles):0,pd=t&&this.posted(k,t),cost=(t?2+dens*1.2:2.5)*T.cost*(pd?1.6:1);
    if(at.troops<cost){stop=true;break}
    at.troops-=cost;budget-=T.sp*(pd?1.5:1);if(tp)tp.troops=Math.max(0,tp.troops-dens*.6);this.set(k,p.id);at.rescan=false;
    for(const j of nb(k))if(land[j]&&this.own[j]===t)at.fr.push(j)}
   if(stop||at.troops<2){p.troops+=at.troops;this.attacks.splice(this.attacks.indexOf(at),1)}}
  for(const p of this.P.slice(1))if(p.alive&&p.tiles<=0){p.alive=false;this.ships.forEach(x=>{if(x.owner===p.id)x.dead=true});for(const k of [...this.al.keys()])if(k.split('-').map(Number).includes(p.id))this.al.delete(k);this.rq=this.rq.filter(r=>r.from!==p.id&&r.to!==p.id);this.attacks=this.attacks.filter(a=>{if(a.p===p||a.t===p.id){a.p.troops+=a.troops;return false}return true});send(p.ws,{t:'dead'})}
  const top=this.P.slice(1).filter(p=>p.alive).sort((a,b)=>b.tiles-a.tiles)[0];
  if(!top||top.tiles/LAND>.6||this.P.slice(1).filter(p=>p.alive).length===1){this.phase='over';this.jb({t:'over',winner:top?top.id:0});clearInterval(this.timer);setTimeout(()=>{for(const ws of this.clients)ws.room=null;this.clients.clear();rooms.delete(this.id)},15000)}}
}
const mk=(id,name,human,ws)=>({id,name,human,ws,ccd:0,dcd:0,gcd:0,traitorUntil:0,betray:0,n:[0,0,0,0],gr:0,bcd:0,troops:250,workers:250,gold:0,ratio:.5,cd:0,tiles:0,alive:true,spawned:false,next:20+Math.random()*30});
function ensurePublic(){for(const m in MODES)if(![...rooms.values()].some(r=>r.mode===m&&r.phase==='lobby')){const r=new Room(MODES[m][0],MODES[m][1],true);r.mode=m;rooms.set(r.id,r)}}
ensurePublic();
const code=()=>Math.random().toString(36).slice(2,6).toUpperCase();
function join(ws,r){if(ws.room||!r||r.phase!=='lobby'||r.clients.size>=r.size)return send(ws,{t:'err',msg:'Impossible de rejoindre cette partie.'});r.add(ws)}
wss.on('connection',ws=>{
 ws.name='Joueur';ws.alive=true;ws.on('pong',()=>ws.alive=true);ws.room=null;
 ws.on('message',d=>{let m;try{m=JSON.parse(d)}catch(e){return}
  const r=ws.room;
  if(m.t==='hello')ws.name=clean(m.name)||'Joueur';
  else if(m.t==='join')join(ws,rooms.get(m.id));
  else if(m.t==='create'||m.t==='solo'){if(ws.room)return;const x=new Room(m.t==='solo'?'Solo':'Partie privée',Math.min(40,Math.max(4,m.size|0||20)),false,code());rooms.set(x.id,x);x.add(ws);if(m.t==='solo')x.startAt=Date.now()+800}
  else if(m.t==='code'){join(ws,[...rooms.values()].find(x=>x.code&&x.code===String(m.code).toUpperCase().trim()))}
  else if(m.t==='go'&&r&&r.phase==='lobby'&&r.host===ws&&!r.pub)r.startAt=Date.now()+300;
  else if(m.t==='leave'&&r)r.remove(ws);
  else if(m.t==='spawn'&&r&&r.phase==='spawn'){const p=r.P.find(p=>p&&p.ws===ws),k=m.k|0;
   if(p&&!p.spawned&&k>=0&&k<N&&land[k]&&!r.own[k]&&!r.near(k,6))r.claim(p.id,k);else send(ws,{t:'err',msg:'Emplacement invalide ou trop proche.'})}
  else if(m.t==='ratio'&&r&&r.P){const p=r.P.find(p=>p&&p.ws===ws),v=+m.v;if(p&&v>=0&&v<=1)p.ratio=v}
  else if(['ally','allyReply','break','gift','chat','emoji'].includes(m.t)&&r&&r.P&&(r.phase==='play'||r.phase==='spawn')){const p=r.P.find(p=>p&&p.ws===ws);if(p)r.dip(p,m)}
  else if(m.t==='mute'){if(!ws.muted)ws.muted=new Set();const id=m.id|0;if(m.on&&ws.muted.size<100)ws.muted.add(id);else ws.muted.delete(id)}
  else if(m.t==='boat'&&r&&r.phase==='play'){const p=r.P.find(p=>p&&p.ws===ws);if(p)r.launchBoat(p,m.k|0,+m.ratio)}
  else if(m.t==='warship'&&r&&r.phase==='play'){const p=r.P.find(p=>p&&p.ws===ws);if(p)r.buyWarship(p,m.k|0)}
  else if(m.t==='build'&&r&&r.phase==='play'){const p=r.P.find(p=>p&&p.ws===ws);if(p)r.build(p,m.type,m.k)}
  else if(m.t==='attack'&&r&&r.phase==='play'){const p=r.P.find(p=>p&&p.ws===ws);if(p)r.launch(p,m.target|0,+m.ratio)}});
 ws.on('close',()=>{if(ws.room)ws.room.remove(ws)});
 ws.on('error',()=>{});
});
setInterval(()=>{
 for(const r of rooms.values())if(r.phase==='lobby'&&r.startAt&&Date.now()>=r.startAt&&r.clients.size)r.begin();
 const list=[...rooms.values()].filter(r=>r.pub).map(r=>({id:r.id,name:r.name,n:r.clients.size,max:r.size,st:r.phase,in:r.startAt&&r.phase==='lobby'?Math.max(0,Math.ceil((r.startAt-Date.now())/1000)):null}));
 for(const ws of wss.clients){if(ws.room){const r=ws.room;if(r.phase==='lobby')send(ws,{t:'room',name:r.name,code:r.code||null,host:r.host===ws,players:[...r.clients].map(c=>c.name),max:r.size,in:r.startAt?Math.max(0,Math.ceil((r.startAt-Date.now())/1000)):null})}else send(ws,{t:'lobbies',list})}
},1000);
setInterval(()=>{for(const ws of wss.clients){if(!ws.alive)return ws.terminate();ws.alive=false;ws.ping()}},25000);
if(require.main===module)server.listen(process.env.PORT||3000,()=>console.log('Flocko Wars sur le port',process.env.PORT||3000,'-',LAND,'tuiles de terre'));
else module.exports={Room,mk,land,rel,coast,W,N,LAND,server,wss,TERR,maxPop,bfs,wc,wkOf,wsz,ALLY,TRAITOR};
