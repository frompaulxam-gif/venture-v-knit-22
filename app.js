'use strict';
const secret=new URLSearchParams(location.hash.slice(1)).get('k'),locked=document.getElementById('gate'),wrap=document.getElementById('review'),onResults=location.pathname.endsWith('results.html'),reviewHref='./#k='+secret,resultsHref='results.html#k='+secret;
const enc=s=>new TextEncoder().encode(s),str=b=>new TextDecoder().decode(b);
let key,model;
const loc=['localhost','127.0.0.1'].includes(location.hostname);
async function openBytes(b,id){return crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12),additionalData:enc(id)},key,b.slice(12))}
async function binary(id){
 const res=await fetch('media/'+id+'.bin',{cache:'no-cache',referrerPolicy:'no-referrer'});
 if(!res.ok)throw Error('Load');
 return openBytes(await res.arrayBuffer(),id)
}
async function seal(row){
 let iv=crypto.getRandomValues(new Uint8Array(12)),cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc('vote')},key,enc(JSON.stringify(row))));
 let b='';for(let a of [iv,cipher])for(let i=0;i<a.length;i+=12288)b+=String.fromCharCode(...a.subarray(i,i+12288));return btoa(b)
}
async function readVotes(){
 let db;
 if(loc) db=JSON.parse(localStorage.getItem('vknit22:testing')||'{"submissions":[]}');
 else {
  let ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),8500);
  try{let res=await fetch(model.store,{cache:'no-store',signal:ctrl.signal,referrerPolicy:'no-referrer'});if(!res.ok)throw Error('Read');db=await res.json()}
  finally{clearTimeout(timer)}
 }
 if(!Array.isArray(db?.submissions))throw Error('Invalid ballot');
 let rows=await Promise.all(db.submissions.map(async x=>JSON.parse(str(await openBytes(Uint8Array.from(atob(x),v=>v.charCodeAt(0)),'vote')))));
 if(!rows.every(r=>typeof r?.name==='string'&&r.ids?.join()===model.arr.map(t=>t.id).join()&&Array.isArray(r.answers)&&/^[KFX-]{4}$/.test(r.answers.join(''))&&r.notes&&typeof r.ts==='string'))throw Error('Invalid submission');
 return {db,rows}
}
async function writeVotes(data){
 if(loc){localStorage.setItem('vknit22:testing',JSON.stringify(data));return}
 const controller=new AbortController()
 const timer=setTimeout(()=>controller.abort(),15000)
 try{
  const response=await fetch(model.store,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
   cache:'no-store',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(!response.ok)throw Error('Write failed')
 }finally{clearTimeout(timer)}
}
async function photo(item,crop){
 let b=await binary(item.media),img=new Image();item.web=URL.createObjectURL(new Blob([b],{type:'image/png'}));img.src=item.web;await img.decode();
 let canvas=document.createElement('canvas');canvas.width=crop.width;canvas.height=crop.height;
 canvas.getContext('2d').drawImage(img,-crop.left,-crop.top);
 let detail=await new Promise(ok=>canvas.toBlob(ok,'image/png'));canvas.width=1;canvas.height=1;
 return {web:URL.createObjectURL(detail)}
}
async function start(){
 if(!/^[a-f0-9]{64}$/.test(secret||''))return;
 locked.querySelector('p').textContent='Opening review…';
 try{
 key=await crypto.subtle.importKey('raw',Uint8Array.from(secret.match(/../g),v=>parseInt(v,16)),'AES-GCM',false,['encrypt','decrypt']);
 model=JSON.parse(str(await binary('index')));
 let links=document.querySelectorAll('[data-result]');for(let a of links)a.href=resultsHref;
 if(!onResults){
 let count=0,queue=model.arr.slice();
 await Promise.all([0,1].map(async()=>{while(queue.length){
 let s=queue.shift();[s.beforeCrop,s.afterCrop]=await Promise.all([photo(s.parent,s.crop),photo(s,s.crop)]);
 locked.querySelector('p').textContent='Opening comparisons · '+(++count)+' of 4'
 }}))
 }
 await app();locked.hidden=true;wrap.hidden=false;
 }catch(e){locked.querySelector('p').textContent='Could not open this review. Use the complete link in Apple Notes or try again.';document.getElementById('retry').hidden=false}
}
document.getElementById('retry').onclick=()=>location.reload();
start();
window.addEventListener('hashchange',()=>{
 const incoming=new URLSearchParams(location.hash.slice(1)).get('k');
 if(incoming!==secret&&(/^[a-f0-9]{64}$/.test(incoming||'')||!incoming))location.reload()
});

async function app(){

const $=x=>document.getElementById(x),make=(p,tag,s='',cls='')=>{let e=document.createElement(tag);if(s)e.textContent=s;if(cls)e.className=cls;p.append(e);return e},items=model.arr,byId=new Map(items.map(s=>[s.id,s])),g=$('gallery'),url=s=>s.web;
const K='paulqc:venture-knit-22:v1',opts=new URL(location.href).searchParams,results=onResults,words={K:'Keep',F:'Flag',X:'Kill','-':'Open'};
// This code runs inside app(). Keep the original key, IDs and encrypted row format.
const empty=()=>({answers:{},notes:{},overall:'',name:''})
const newID=()=>crypto.randomUUID()
const who=s=>s.trim().toLowerCase()||'anonymous'
const fields=['name','overall',...items.flatMap(({id})=>[id,'note/'+id])]
const flat=s=>Object.fromEntries(fields.map(f=>[f,f==='name'||f==='overall'?s[f]||'':f.startsWith('note/')?s.notes?.[f.slice(5)]||'':s.answers?.[f]||'-']))
const inflate=f=>({name:f.name,overall:f.overall,answers:Object.fromEntries(items.map(({id})=>[id,f[id]])),notes:Object.fromEntries(items.filter(({id})=>f['note/'+id]).map(({id})=>[id,f['note/'+id]]))})
const blank=flat(empty()), changed=(a,b)=>fields.filter(f=>a[f]!==b[f])
function unpack(r){
 if(!r)return blank
 const a=r.rawChoices||r.answers
 return flat({name:r.name==='Anonymous'?'':r.name,overall:r.overall,notes:r.notes,answers:Object.fromEntries(r.ids.map((id,i)=>[id,a[i]]))})
}
function record(values,id){
 const s=inflate(values),rawChoices=items.map(t=>s.answers[t.id])
 return {rid:id,change:newID(),name:s.name.trim()||'Anonymous',ts:new Date().toISOString(),ids:items.map(t=>t.id),rawChoices,
   answers:items.map((t,i)=>s.notes[t.id]?.trim()&&rawChoices[i]!=='X'?'F':rawChoices[i]),notes:s.notes,overall:s.overall}
}
let memory=null,localOK=true,readOnly=false
function load(){
 if(memory&&!localOK)return memory
 let raw
 try{raw=localStorage.getItem(K)}catch{localOK=false;return memory}
 if(!raw)return memory
 try{
  const d=JSON.parse(raw)
  if(!d||!d.answers||!d.notes)throw Error()
  return d
 }catch{readOnly=true;localOK=false;return memory}
}
const initial=results?null:load()
let doc=initial||empty()
const state=inflate(flat(doc))
function store(next){
 memory=doc=next
 if(readOnly)return
 try{localStorage.setItem(K,JSON.stringify(next));localOK=true}catch{localOK=false}
}
function createMeta(s){
 const data=flat(s),legacy=changed(data,blank)
 return {id:null,had:false,known:false,base:blank,pending:Object.fromEntries(legacy.map(f=>[f,newID()])),legacy:!!legacy.length}
}
function envelope(d){
 const sync=d._sync||createMeta(d)
 return {data:flat(d),sync:JSON.parse(JSON.stringify(sync))}
}
function saveBox(box){
 const d={...inflate(box.data),_sync:box.sync}
 store(d)
}
function render(data){
 const next=inflate(data)
 Object.assign(state,next)
 for(const id of ['overall','name']){
  if($(id).value!==state[id])$(id).value=state[id]
 }
 for(const {id} of items){
  const n=$('img-'+id)?.querySelector('textarea')
  if(!n)continue
  const value=state.notes[id]||''
  if(n.value!==value){n.value=value;if(value)n.closest('details').open=true}
 }
 refresh()
}
function report(short,long=short,kind='pending'){
 const label=$('sync')
 label.textContent=short
 label.dataset.phase=kind
 label.title=long
 $('notice').textContent=long
}
function notSent(){
 if(!localOK)return report('Not saved','Device storage unavailable. Keep this page open or use Copy answers.','failed')
 report(navigator.onLine===false?'Offline':'Retrying…','On this device only. Sync will retry automatically.','failed')
}
function queued(){
 if(!localOK||navigator.onLine===false)return notSent()
 report('Saving…','Saved on this device. Sync pending.')
}
let timer,running=false,again=false,retry=1200
function plan(delay=400){
 clearTimeout(timer)
 timer=setTimeout(flush,delay)
}
function persist(field){
 const box=envelope(load()||doc)
 const value=flat(state)[field]
 // Save only the edited field so a background tab cannot replace another tab's draft.
 box.data[field]=value
 box.sync.pending[field]=newID()
 saveBox(box)
 $('manual').hidden=true
 refresh()
 queued()
 plan(field==='name'?850:320)
}
function locate(rows,box){
 const m=box.sync
 let i=m.id?rows.findIndex(r=>r.rid===m.id):-1
 if(i<0&&m.attempt)i=rows.findIndex(r=>r.change===m.attempt.change)
 if(i<0&&!m.id){
  const label=m.known?m.base.name:box.data.name
  i=rows.findIndex(r=>who(r.name)===who(label))
 }
 return i
}
function conflictUI(box,remote,keys,why){
 const alert=$('alert')
 alert.replaceChildren()
 report('Check changes','A different version exists. Your draft is still here.','conflict')
 make(alert,'p',why||'This device and the saved review differ. Choose which changes to keep.')
 for(const f of keys){
  const t=byId.get(f.replace(/^note\//,''))
  const show=v=>byId.has(f)?words[v]:v||'Empty'
  let name=t?title(t)+(f.startsWith('note/')?' · Note':''):f==='name'?'Name':'Overall notes'
  make(alert,'b',name)
  make(alert,'p','Saved · '+show(remote[f]))
  make(alert,'p','This device · '+show(box.data[f]))
 }
 for(const useLocal of [false,true]){
  const b=make(alert,'button',useLocal?'Use device changes':'Use saved changes')
  b.onclick=()=>{
   const latest=envelope(load()||doc)
   for(const f of keys){
    if(latest.sync.pending[f]!==box.sync.pending[f]){plan(0);return}
   }
   for(const f of keys){
    latest.sync.base[f]=remote[f]
    if(latest.sync.held)delete latest.sync.held[f]
    if(!useLocal){latest.data[f]=remote[f];delete latest.sync.pending[f]}
   }
   latest.sync.legacy=false
   latest.sync.known=true
   saveBox(latest);render(latest.data);alert.replaceChildren();queued();plan(0)
  }
 }
}
function serverMissing(message){
 $('alert').textContent=message
 report('Check changes','The device copy is retained. No remote answer was replaced.','conflict')
}
function finish(box,remote,row){
 box.sync.base=remote
 box.sync.known=true
 box.sync.legacy=false
 box.sync.had=!!row
 box.sync.id=row?.rid||null
 delete box.sync.held
 delete box.sync.attempt
 saveBox(box);render(box.data)
 $('alert').replaceChildren()
 if(Object.keys(box.sync.pending).length){queued();again=true}
 else if(!localOK)report(row?'Saved online':'Storage off','Device storage is unavailable. Keep this page open during edits.',row?'saved':'failed')
 else if(row)report('Saved','All changes saved online.','saved')
 else report('Autosave on','Changes save automatically.','ready')
}
async function transact(){
 if(readOnly)return serverMissing('This device has an unreadable draft. Copy your answers before leaving.')
 const current=await readVotes()
 const {db,rows}=current,box=envelope(load()||doc),m=box.sync
 const captured={...m.pending}
 const position=locate(rows,box),row=rows[position],remote=unpack(row)
 if(rows.filter(r=>who(r.name)===who(row?.name||box.data.name)).length>1)return serverMissing('Several saved entries have this name. They have been left unchanged.')
 if(m.had&&!row)return serverMissing('The saved entry changed or was removed. The device copy is safe.')
 if(row&&m.attempt?.change&&m.attempt.change===row.change){
  // A previous POST may have succeeded after the page closed or its response was lost.
  for(const f of fields)if(m.pending[f]===m.attempt.pending[f]){
   delete m.pending[f];box.data[f]=remote[f]
  }
  finish(box,remote,row);return
 }
 if(m.legacy&&row){
  // Old manual drafts carry no base revision. Never infer that they postdate a server row.
  const sameEffective=items.every((t,i)=>row.answers[i]===(box.data['note/'+t.id]?.trim()&&box.data[t.id]!=='X'?'F':box.data[t.id]))
  if(sameEffective&&!row.rawChoices){
   for(const t of items)if(box.data['note/'+t.id]===remote['note/'+t.id])remote[t.id]=box.data[t.id]
  }
  for(const f of changed(box.data,remote))m.pending[f]??=newID()
 }
 const collisions=[]
 for(const f of fields){
  if(!m.pending[f]||box.data[f]===remote[f]){
   box.data[f]=remote[f];delete m.pending[f]
  }else if(row&&(m.legacy||m.held?.[f]||remote[f]!==m.base[f]))collisions.push(f)
 }
 if(collisions.length){
  m.held=Object.fromEntries(collisions.map(f=>[f,true]))
  m.id=row.rid||null
  m.had=true
  m.known=true
  for(const f of fields)if(!collisions.includes(f)||f==='name')m.base[f]=remote[f]
  m.legacy=false
  saveBox(box);render(box.data);conflictUI(box,remote,collisions);return
 }
 if(!Object.keys(m.pending).length){finish(box,remote,row);return}
 if(rows.some((r,i)=>i!==position&&who(r.name)===who(box.data.name)))return serverMissing('That name already has saved answers. Choose a different name to keep both.')
 queued()
 const outgoing=record(box.data,row?.rid||m.id||newID())
 const blob=await seal(outgoing)
 // The store replaces a document. Recheck the complete source immediately before writing.
 const newer=await readVotes()
 if(JSON.stringify(db)!==JSON.stringify(newer.db)){again=true;return}
 const now=envelope(load()||doc)
 if(JSON.stringify(now.sync.pending)!==JSON.stringify(captured)){again=true;return}
 const prior=db.submissions.filter((_,i)=>i!==position)
 now.sync.attempt={change:outgoing.change,pending:captured}
 saveBox(now)
 await writeVotes({...db,submissions:[blob,...prior]})
 const verified=await readVotes()
 const accepted=verified.rows.find(r=>r.change===outgoing.change)
 if(!accepted||!verified.db.submissions.includes(blob)||!prior.every(x=>verified.db.submissions.includes(x)))throw Error('Unconfirmed')
 const latest=envelope(load()||doc),confirmed=unpack(accepted)
 for(const f of fields)if(latest.sync.pending[f]===captured[f]){
  delete latest.sync.pending[f];latest.data[f]=confirmed[f]
 }
 finish(latest,confirmed,accepted)
}
async function flush(){
 clearTimeout(timer)
 if(running){again=true;return}
 if(navigator.onLine===false){notSent();return}
 running=true;again=false
 try{
  if(navigator.locks?.request)await navigator.locks.request(K+':sync',transact)
  else await transact()
  retry=1200
 }catch{
  notSent();plan(retry);retry=Math.min(30000,retry*2)
 }finally{running=false;if(again)plan(180)}
}
function autoStart(){
 if(initial&&!initial._sync){
  try{if(!localStorage.getItem(K+':legacy'))localStorage.setItem(K+':legacy',JSON.stringify(initial))}catch{}
 }
 if(initial&&!initial._sync)saveBox(envelope(initial))
 const old=new URL(location.href)
 if(old.searchParams.has('votes')){
  old.searchParams.delete('votes');history.replaceState(null,'',old)
 }
 $('sync').onclick=()=>{if($('alert').textContent)$('alert').scrollIntoView();else flush()}
 window.addEventListener('online',()=>plan(0))
 window.addEventListener('offline',()=>{if(Object.keys(envelope(doc).sync.pending).length)notSent()})
 window.addEventListener('pageshow',e=>{if(e.persisted)plan(0)})
 window.addEventListener('storage',e=>{if(e.key===K&&e.newValue){
  const b=envelope(load()||doc);render(b.data)
  if(Object.keys(b.sync.pending).length){queued();plan(1100)}
  else if(b.sync.had){$('alert').replaceChildren();report('Saved','All changes saved online.','saved')}
 }})
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)plan(0)
  else if(Object.keys(envelope(doc).sync.pending).length)flush()
 })
 if(Object.keys(envelope(doc).sync.pending).length)queued()
 else report('Checking…','Checking saved answers.')
 flush()
}

const verdict=id=>state.notes[id]?.trim()&&state.answers[id]!=='X'?'F':state.answers[id]||'-',title=s=>[model.G[s.round],s.group,s.label].join(' / '),keyOrder=items.map(t=>t.id),link=(p,name,href,blank=false)=>{let a=make(p,'a',name);a.href=href;if(blank){a.target='_blank';a.rel='noopener'}return a};
function refresh(){
 let total=items.filter(s=>verdict(s.id)!=='-').length;$('count').textContent=total+' / '+items.length;$('next').disabled=total===items.length;
 for(let b of g.querySelectorAll('[data-v]'))b.setAttribute('aria-pressed',verdict(b.closest('figure').dataset.item)===b.dataset.v);
 for(let e of g.querySelectorAll('[data-count]')){let list=items.filter(s=>s.round===e.dataset.count);e.textContent=list.filter(s=>verdict(s.id)!=='-').length+' / '+list.length+' reviewed'}
}

function showPic(s){
 let big=$('large'),canvas=big.parentNode;big.src=url(s);big.alt=title(s);$('viewerName').textContent=s.group+' · '+s.label;$('full').href=url(s);$('zoom').textContent='100%';canvas.classList.remove('native');document.querySelector('dialog').showModal();canvas.scrollTo(0,0)
}
function card(grid,s,custom){
 let f=make(grid,'figure');f.id='img-'+s.id;f.dataset.item=s.id;
 let photo=link(f,'',url(s),true);photo.className='photo';photo.title='Open original size';let im=make(photo,'img');im.alt=title(s);im.width=s.width;im.height=s.height;im.loading='eager';im.src=url(s);
 let cap=make(f,'figcaption'),row=make(cap,'div','','row');make(row,'b',custom||s.label);let files=make(row,'div','','meta');
 let zoom=make(files,'button','Zoom','zoom');zoom.onclick=()=>showPic(s);
 let open=link(files,'Full size',url(s),true);open.title=s.width+' × '+s.height;
 if(s.master)link(files,'Master',url(s.master),true);
 let pick=make(cap,'div','','pick');pick.setAttribute('role','group');pick.setAttribute('aria-label',title(s));
 for(let key of ['K','F','X']){let b=make(pick,'button',words[key]);b.dataset.v=key;b.onclick=()=>{state.answers[s.id]=state.answers[s.id]===key?'-':key;persist(s.id)}}
 let foot=make(cap,'div','','row'),det=make(foot,'details','','caption');det.style.flex='1';make(det,'summary','Note');let n=make(det,'textarea');n.rows=2;n.setAttribute('aria-label','Note for '+title(s));n.value=state.notes[s.id]||'';det.open=!!n.value;
 n.oninput=()=>{state.notes[s.id]=n.value;persist('note/'+s.id)};
 let meta=make(foot,'div','','meta');meta.style.alignSelf='flex-start';meta.style.paddingTop='7px';if(s.source)link(meta,s.source.file.endsWith('.JPG')?'Camera':'Catalogue',url(s.source),true);
 let dl=link(meta,'PNG',url(s));dl.download=s.id+'.png';
}
let details=false;
function display(){
 for(let [round,name] of Object.entries(model.G)){
 let sec=make(g,'section');sec.id=round;let titleBox=make(sec,'div','','row title');make(titleBox,round==='blue'?'h1':'h2',name);
 let stat=make(titleBox,'span','','muted');stat.dataset.count=round;
 for(let s of items.filter(t=>t.round===round)){
 let grp=make(sec,'div','','group'),line=make(grp,'div','','line');grp.id='pair-'+s.id;make(line,'h3',s.group);
 make(line,'span',round==='blue'?'Black carpenter trousers':'Washed black denim','muted');
 let grid=make(grp,'div','','grid pair'),f=make(grid,'figure'),before={...s,...s.parent,label:'Earlier fit'};
 let photo=link(f,'',url(before),true);photo.className='photo';let im=make(photo,'img');im.alt=title(before);im.width=s.width;im.height=s.height;im.src=url(before);
 let cap=make(f,'figcaption'),row=make(cap,'div','','row');make(row,'b',before.label);let files=make(row,'div','','meta');
 let zoom=make(files,'button','Zoom','zoom');zoom.onclick=()=>showPic(details?{...before,...s.beforeCrop}:before);
 link(files,'Full size',url(before),true);card(grid,s);
 let later=$('img-'+s.id);later.querySelector('.zoom').onclick=()=>showPic(details?{...s,...s.afterCrop}:s);
 for(let a of grid.querySelectorAll('.photo'))a.onclick=e=>{if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();a.parentElement.querySelector('.zoom').click()}}
 }
 }fit(false);refresh()
}
function fit(d){
 let ref=Array.from(g.querySelectorAll('.group')).find(el=>el.getBoundingClientRect().bottom>document.querySelector('header').offsetHeight);
 let y=ref?.getBoundingClientRect().top;details=d;
 $('all').setAttribute('aria-pressed',!d);$('compare').setAttribute('aria-pressed',d);
 for(let s of items){let imgs=$('pair-'+s.id).querySelectorAll('.photo img'),refs=d?[s.beforeCrop,s.afterCrop]:[s.parent,s];
 imgs.forEach((im,i)=>{im.width=d?s.crop.width:s.width;im.height=d?s.crop.height:s.height;im.src=url(refs[i]);im.parentElement.href=im.src})}
 if(ref)window.scrollBy(0,ref.getBoundingClientRect().top-y)
}
function go(hash,replace=false){
 let u=new URL(location.href);u.hash='k='+secret+'&view='+encodeURIComponent(hash);try{history[replace?'replaceState':'pushState'](null,'',u)}catch{}
 navigate(hash)
}
function navigate(hash){if(!hash)window.scrollTo(0,0);else $(hash)?.scrollIntoView({block:'start'})}
const dialog=document.querySelector('dialog'),canvas=document.querySelector('.canvas'),big=$('large');
function zoom(x=.5,y=.5){let native=canvas.classList.toggle('native');$('zoom').textContent=native?'Fit':'100%';canvas.scrollTo(x*big.clientWidth-canvas.clientWidth/2,y*big.clientHeight-canvas.clientHeight/2)}
$('zoom').onclick=()=>zoom();big.onclick=e=>{let b=big.getBoundingClientRect();zoom((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)};$('close').onclick=()=>dialog.close();dialog.onclose=()=>big.removeAttribute('src');
async function saved(){
 $('actions').hidden=$('notes').hidden=true;$('bar').replaceChildren();link($('bar'),'Back to review',reviewHref);let reload=make($('bar'),'button','Refresh','link');reload.onclick=()=>location.reload();g.className='results';make(g,'h1','Saved answers');let rows;try{rows=(await readVotes()).rows}catch{make(g,'p','Could not check answers. Refresh to try again.','intro');return}
 if(rows.length)bindCopy(()=>rows);else make(g,'p','No answers saved yet.','intro');
 for(let r of rows){let sec=make(g,'section');make(sec,'h2',r.name);make(sec,'small',new Date(r.ts).toLocaleString('en-GB'));make(sec,'h3',['K','F','X','-'].map(k=>words[k]+' '+r.answers.filter(v=>v===k).length).join(' · '));
 if(r.overall)make(sec,'p',r.overall,'overall');let tab=make(sec,'table'),tr=make(tab,'tr');for(let h of ['Image','Choice','Note'])make(tr,'th',h);
 r.ids.forEach((id,i)=>{let s=byId.get(id);if(!s)return;let row=make(tab,'tr');link(make(row,'td'),title(s),reviewHref+'&view=pair-'+id);make(row,'td',words[r.answers[i]]);make(row,'td',r.notes[id]||'')})
 }
}
function init(){
 let menu=$('menu'),last='';
 for(let s of items){if(s.round!==last){make(menu,'b',model.G[s.round]);last=s.round}link(menu,s.group+' · Compare','#pair-'+s.id);link(menu,s.group+' · Earlier',url(s.parent),true);link(menu,s.group+' · Baggy',url(s),true)}
  document.addEventListener('click',e=>{let a=e.target.closest('a[href^="#"]');if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();go(a.hash.slice(1))}if(!e.target.closest('#files summary'))$('files').open=false});
 $('all').onclick=()=>fit(false);$('compare').onclick=()=>fit(true);$('next').onclick=()=>{let s=items.find(t=>verdict(t.id)==='-');if(s)go('pair-'+s.id)};
 window.addEventListener('popstate',()=>navigate(new URLSearchParams(location.hash.slice(1)).get('view')));
 for(let input of ['name','overall']){$(input).value=state[input];$(input).oninput=()=>{state[input]=$(input).value;persist(input)}}
 let entry=()=>({name:state.name.trim()||'Anonymous',ts:new Date().toISOString(),ids:keyOrder,answers:keyOrder.map(verdict),notes:state.notes,overall:state.overall});

 bindCopy(()=>[entry()]);
 display();requestAnimationFrame(()=>navigate(new URLSearchParams(location.hash.slice(1)).get('view')))
}
// Only format displayed answer fields. The sync envelope and link targets stay private.
function cleanCopy(value){
 let s=String(value??'')
 for(const privateValue of [secret,model.store,model.store.split('/').pop()]){
  if(privateValue)s=s.split(privateValue).join('[removed]')
 }
 return s.replace(/(?:[a-z][a-z\d+.\-]*:\/\/|www\.|(?:mailto|data|applenotes|blob):|(?:[a-z\d-]+\.)+[a-z]{2,}(?=\/|\?|#)|\/\/|https?%3a%2f%2f)[^\s<>]*/gi,'[link removed]')
  .replace(/(?:[?#&]|\b)(?:k|[\w-]*(?:key|token|secret|password|signature|credential|authorization))["']?\s*(?::|=|%3d)\s*["']?(?:bearer\s+)?[^\s&"']+/ig,'[removed]')
  .replace(/\bbearer\s+\S+|\b[a-f\d]{32,}\b|[a-z\d_-]{28,}(?:\.[a-z\d_-]+)*/gi,'[removed]')
  .trim()
}
function copyText(rows){
 const mode=results?'Saved answers':$('sync').dataset.phase==='saved'?'Saved answers':'Current answers on this device'
 const lines=['⭐[22] Venture Archives · D · V knit','Baggy trousers · '+mode]
 for(const r of rows){
  lines.push('',cleanCopy(r.name)||'Anonymous')
  r.ids.forEach((id,i)=>{
   const s=byId.get(id)
   if(!s)return
   const score=r.scores?.[id]??r.scores?.[i],note=cleanCopy(r.notes[id])
   let line=title(s)+' · '+words[r.answers[i]]+' ['+id+']'
   if(typeof score==='number'||typeof score==='string'&&score.trim())line+=' · Score '+cleanCopy(score)
   lines.push(line)
   if(note)lines.push('  '+note.replace(/\n/g,'\n  '))
  })
  const overall=cleanCopy(r.overall)
  if(overall)lines.push('Overall · '+overall)
 }
 return lines.join('\n')
}
function bindCopy(getRows){
 const controls=results?[$('copyTop')]:[$('copyTop'),$('copy')]
 const modal=$('copyDialog'),field=$('manual')
 let reset
 function selectText(){
  field.focus()
  field.select()
  field.setSelectionRange(0,field.value.length)
  field.scrollTop=0
 }
 function label(message){for(const control of controls)control.textContent=message}
 async function copy(){
  const text=copyText(getRows())
  clearTimeout(reset)
  try{
   await navigator.clipboard.writeText(text)
   label('Copied')
   reset=setTimeout(()=>label('Copy answers'),2200)
  }catch{
   label('Copy answers')
   field.value=text
   field.hidden=false
   if(!modal.open)modal.showModal()
   selectText()
  }
 }
 $('selectText').onclick=selectText
 $('closeCopy').onclick=()=>modal.close()
 modal.onclose=()=>{field.value='';field.hidden=true}
 for(const control of controls){control.disabled=false;control.onclick=copy}
}

if(results)await saved();else {init();autoStart()}

}