const VER=((document.currentScript&&document.currentScript.src.split('v=')[1])||'1');
(async()=>{
let votes={};
const CATS=[
 {id:'dumping',name:'Dumping or trash',c:'#c0392b'},
 {id:'encampment',name:'Encampment',c:'#7b52ab'},
 {id:'pavement',name:'Unsafe pavement',c:'#d68910'},
 {id:'maintenance',name:'Maintenance needed',c:'#117a8b'},
 {id:'asset',name:'Community asset',c:'#e3b505'},
 {id:'other',name:'Other',c:'#5d6763'}];
// original icon set: a distinct shape per type, lit from the top left
const SHAPES={
 dumping:{base:f=>`<rect x="3" y="3" width="20" height="20" rx="5" fill="${f}" stroke="#3a1410" stroke-width="1.5"/>`,glyph:`<path d="M9 10h8l-.8 8.5H9.8zM8 8.6h10M11.5 8.6V7h3v1.6" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`},
 encampment:{base:f=>`<path d="M13 3 24 22H2z" fill="${f}" stroke="#2c1a45" stroke-width="1.5" stroke-linejoin="round"/>`,glyph:`<path d="M13 11v11M13 11l-3.5 11" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`},
 pavement:{base:f=>`<path d="M13 2 24 13 13 24 2 13z" fill="${f}" stroke="#5a3a02" stroke-width="1.5" stroke-linejoin="round"/>`,glyph:`<path d="M10 8l3.5 4-2.5 2 4 5" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`},
 maintenance:{base:f=>`<circle cx="13" cy="13" r="10.5" fill="${f}" stroke="#06333a" stroke-width="1.5"/>`,glyph:`<path d="M15.8 7.6a3.4 3.4 0 0 0-4.2 4.4l-4 4 1.9 1.9 4-4a3.4 3.4 0 0 0 4.4-4.2l-2 2-1.9-.3-.3-1.9z" fill="#fff"/>`},
 asset:{base:f=>`<path d="M13 2.5l3.1 6.6 7.2.8-5.4 4.9 1.5 7.1L13 18.3l-6.4 3.6 1.5-7.1-5.4-4.9 7.2-.8z" fill="${f}" stroke="#6b5200" stroke-width="1.4" stroke-linejoin="round"/>`,glyph:''},
 other:{base:f=>`<circle cx="13" cy="13" r="10.5" fill="${f}" stroke="#222" stroke-width="1.5"/>`,glyph:`<circle cx="13" cy="13" r="6.5" fill="none" stroke="#222" stroke-width="1.6"/><circle cx="13" cy="13" r="3" fill="#222"/>`,fill:'#f4f4f2'}};
let _g=0;
function icon(cat,size=26){const c=catOf(cat),s=SHAPES[c.id],g='pg'+(++_g);
 return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 26 26" aria-hidden="true" style="overflow:visible;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.4))"><defs><radialGradient id="${g}" cx="35%" cy="28%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>${s.base(s.fill||c.c)}${s.base('url(#'+g+')').replace(/stroke="[^"]*"/,'stroke="none"')}${s.glyph}</svg>`}
const STATUSES=[['new','New'],['verified','Verified'],['referred','Referred'],['scheduled','Workday planned'],['fixed','Fixed']];
const catOf=id=>CATS.find(c=>c.id===id)||CATS[CATS.length-1];
const stName=id=>(STATUSES.find(s=>s[0]===id)||STATUSES[0])[1];
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast=m=>{const t=$('toast');t.textContent=m;t.style.display='block';clearTimeout(toast._t);toast._t=setTimeout(()=>t.style.display='none',3200)};
const setStatus=(m,err)=>{const s=$('status');if(!m){s.hidden=true;return}s.hidden=false;s.textContent=m;s.className='note'+(err?' err':'')};

function decode(str){let i=0,lat=0,lng=0,out=[];while(i<str.length){for(const k of [0,1]){let b,sh=0,r=0;do{b=str.charCodeAt(i++)-63;r|=(b&31)<<sh;sh+=5}while(b>=32);const d=(r&1)?~(r>>1):(r>>1);if(k)lng+=d;else lat+=d}out.push([lat/1e5,lng/1e5])}return out}


const probe=document.createElement('i');probe.hidden=true;document.body.appendChild(probe);
const css=n=>{probe.style.color='var('+n+')';return getComputedStyle(probe).color};
const CFG=window.PR_CONFIG||{};
const map=L.map('map',{minZoom:12,maxZoom:19});
map.attributionControl.setPrefix(false);

// basemaps: live OpenStreetMap tiles, or the simplified drawing used in the first preview
const OSMA='© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const hot=L.tileLayer('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',{subdomains:'abc',maxZoom:19,attribution:OSMA+', style by <a href="https://www.hotosm.org/">Humanitarian OSM Team</a>'});
const osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:OSMA});
const simple=L.layerGroup();
hot.addTo(map);
let G;
try{G=await (await fetch('data/greenway.json?v='+VER)).json()}catch(e){setStatus('Could not load the greenway outline.',true);return}
function drawSimple(){simple.clearLayers();const add=l=>l.addTo(simple);
 const park=css('--park'),st=css('--street'),stc=css('--streetc'),rd=css('--road'),rdc=css('--roadc');
 add(L.polygon(G.park.map(decode),{stroke:false,fillColor:park,fillOpacity:1,interactive:false}));
 const streets=G.streets.map(decode);add(L.polyline(streets,{color:stc,weight:5,interactive:false}));add(L.polyline(streets,{color:st,weight:3,interactive:false}));
 const roads=G.roads.map(r=>decode(r[1]));add(L.polyline(roads,{color:rdc,weight:8,interactive:false}));add(L.polyline(roads,{color:rd,weight:5.5,interactive:false}));}
drawSimple();
// aerial photos (Indiana statewide orthoimagery 2022-25, CC0) shown only inside the study corridor
const AER='https://di-ingov.img.arcgis.com/arcgis/rest/services/DynamicWebMercator/Indiana_Current_Imagery/ImageServer/exportImage';
map.createPane('aerial');const aerPane=map.getPane('aerial');aerPane.style.zIndex=250;aerPane.style.pointerEvents='none';
const AerialLayer=L.TileLayer.extend({getTileUrl(c){const s=this.getTileSize(),crs=L.CRS.EPSG3857,
 nw=crs.project(map.unproject(L.point(c.x*s.x,c.y*s.y),c.z)),se=crs.project(map.unproject(L.point((c.x+1)*s.x,(c.y+1)*s.y),c.z));
 return `${AER}?bbox=${nw.x},${se.y},${se.x},${nw.y}&bboxSR=3857&imageSR=3857&size=${s.x},${s.y}&format=jpg&f=image`}});
const aerial=new AerialLayer('',{pane:'aerial',maxZoom:19,maxNativeZoom:19,attribution:'Aerial imagery: <a href="https://www.in.gov/gis/">Indiana Geographic Information Office</a> (CC0)'});
let studyRings=null;
function clipAerial(){if(!studyRings){aerPane.style.clipPath='polygon(0 0,0 0,0 0)';return}
 const d=studyRings.map(r=>'M'+r.map(ll=>{const p=map.latLngToLayerPoint(ll);return p.x.toFixed(1)+' '+p.y.toFixed(1)}).join('L')+'Z').join(' ');
 aerPane.style.clipPath=`path(evenodd,'${d}')`;aerPane.style.opacity=''}
map.on('zoomstart',()=>{aerPane.style.opacity='0'});map.on('zoomend viewreset',clipAerial);
clipAerial();aerial.addTo(map);
// fade everything outside the study corridor with a 50% white veil
map.createPane('veil');map.getPane('veil').style.zIndex=300;map.getPane('veil').style.pointerEvents='none';
fetch('data/studyarea.json?v='+VER).then(r=>r.json()).then(g=>{
 const flip=ring=>ring.map(([x,y])=>[y,x]);
 const holes=(g.type==='MultiPolygon'?g.coordinates:[g.coordinates]).flatMap(poly=>[flip(poly[0])]);
 studyRings=holes;clipAerial();
 L.polygon([[[89,-179.9],[89,179.9],[-89,179.9],[-89,-179.9]],...holes],{pane:'veil',stroke:false,fillColor:'#ffffff',fillOpacity:.5,interactive:false}).addTo(map);
 L.polygon(holes,{pane:'veil',color:'#1f8a55',weight:1.2,opacity:.5,dashArray:'6 5',fill:false,interactive:false}).addTo(map);
}).catch(()=>{});
const greenway=L.layerGroup().addTo(map);
const trailLines=G.trail.map(decode);
function drawGreenway(){greenway.clearLayers();
 L.polyline(G.creek.map(decode),{color:css('--creek'),weight:4,opacity:.9,interactive:false}).addTo(greenway);
 L.polyline(trailLines,{color:'#fff',weight:10,opacity:.9,interactive:false}).addTo(greenway);
 L.polyline(trailLines,{color:css('--trail'),weight:5.5,interactive:false,lineCap:'round'}).addTo(greenway);}
drawGreenway();
L.control.scale({metric:false,imperial:true,position:'bottomright',maxWidth:140}).addTo(map);
const layerCtl=L.control.layers({'Community map (Humanitarian OSM)':hot,'OpenStreetMap standard':osm,'Simple drawing':simple},{'Aerial photos in the study area':aerial},{position:innerWidth<=760?'topleft':'bottomleft',collapsed:innerWidth>760}).addTo(map);
{const lc=document.querySelector('.leaflet-control-layers'),lt=lc.querySelector('.leaflet-control-layers-toggle');if(innerWidth<=760){lc.classList.remove('leaflet-control-layers-expanded');lt.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();{lc.classList.add('leaflet-control-layers-expanded');const lg=document.querySelector('.legendbox');if(innerWidth<=760&&lg&&!lg.classList.contains('closed'))lg.querySelector('.legtog').click()}});map.on('click',()=>lc.classList.remove('leaflet-control-layers-expanded'))}}
let tileFails=0;hot.on('tileerror',()=>{if(++tileFails===6&&map.hasLayer(hot)){map.removeLayer(hot);osm.addTo(map);greenway.eachLayer(l=>l.bringToFront())}});

// parcels within 500 ft of the trail (Indianapolis parcels + 2025 current land use); vacant land highlighted
const parcelsAll=L.layerGroup(),parcelsVacant=L.layerGroup().addTo(map),parcelsCheck=L.layerGroup().addTo(map);
map.createPane('parcels');map.getPane('parcels').style.zIndex=350;
const ANS={vacant:'Still vacant',built:'Built / in use',unsure:'Not sure',comment:'Comment'};
const checks={};// parcel id -> newest approved check
const pendingChecks={},comments={},pendComments=[];// parcel id -> newest pending check (editors only)
const parcelLayers={};// parcel id -> leaflet layer
const fmtD=s=>{const d=new Date(s);return isNaN(d)?'':d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})};
function effective(p){const c=checks[p.id];if(c&&c.answer==='vacant')return 'cvac';if(c&&c.answer==='built')return 'built';if(c&&c.answer==='unsure')return 'unsure';return p.vac||''}
const PSTYLE={cvac:{color:'#7a3e00',weight:3,opacity:1,dashArray:null,fillColor:'#e8891c',fillOpacity:.8},vacant:{color:'#d9822b',weight:1,dashArray:null,fillColor:'#f2a33a',fillOpacity:.5},check:{color:'#d9822b',weight:1.6,dashArray:'4 3',fillColor:'#f2a33a',fillOpacity:.12},built:{color:'#4a545e',weight:2.5,opacity:1,dashArray:null,fillColor:'#7b8794',fillOpacity:.55},unsure:{color:'#6d4bb3',weight:2.5,opacity:1,dashArray:'5 4',fillColor:'#b9a6e6',fillOpacity:.35},'':{color:'#8a949e',weight:.6,opacity:.8,dashArray:null,fill:true,fillColor:'#000',fillOpacity:0}};
function place(id){const l=parcelLayers[id];if(!l)return;const st=effective(l.feature.properties);l.setStyle(PSTYLE[st]);
 const grp=st==='cvac'||st==='vacant'?parcelsVacant:(st==='check'||st==='built'||st==='unsure')?parcelsCheck:parcelsAll;
 for(const g of [parcelsVacant,parcelsCheck,parcelsAll])if(g!==grp&&g.hasLayer(l))g.removeLayer(l);if(!grp.hasLayer(l))grp.addLayer(l)}
function parcelPopup(p){const d=document.createElement('div');d.className='pinfo';const st=effective(p),c=checks[p.id];
 const badge=st==='cvac'?'<span class="vac">Confirmed vacant</span>':st==='vacant'?'<span class="vac">Likely vacant</span>':st==='check'?'<span class="vac chk">Needs a look</span>':st==='built'?'<span class="vac blt">Team says built / in use</span>':st==='unsure'?'<span class="vac uns">Team not sure yet</span>':'';
 d.innerHTML=`<b></b>${badge?'<div>'+badge+'</div>':''}<div class="w" style="margin-top:4px"></div><div class="u" style="margin-top:4px"></div><div class="c"></div><div class="tc" style="margin-top:6px"></div><div class="mute" style="color:#6b7680;margin-top:4px"></div><div class="cm"></div><div class="ask"></div>`;
 d.querySelector('b').textContent=p.addr||'Parcel';
 d.querySelector('.w').textContent=(st==='check'||st===p.vac)?(p.why||''):'';
 d.querySelector('.u').textContent='Land use (2025): '+(p.lu||'unknown')+(p.ac?` · ${p.ac} acres`:'');
 d.querySelector('.c').textContent=p.cls?'Assessor (Jan 2026): '+p.cls:'';
 const pc=canEdit&&pendingChecks[p.id];
 if(c){d.querySelector('.tc').textContent=`Team check: ${ANS[c.answer]} · ${c.checker_name||'a contributor'} · ${fmtD(c.created_at)}${c.note?' · “'+c.note+'”':''}`}
 d.querySelector('.mute').textContent='Parcel '+p.id+(p.bsf?` · building footprint about ${p.bsf.toLocaleString()} sq ft`:'');
 const ask=d.querySelector('.ask'),cm=d.querySelector('.cm');
 const cl=comments[p.id]||[],pcl=canEdit?pendComments.filter(x=>x.parcel_id===p.id):[];
 if(cl.length||pcl.length){cm.innerHTML='<div style="font-weight:700;margin-top:8px">Comments</div>';
  for(const x of [...cl,...pcl]){const row=document.createElement('div');row.className='cmt';row.textContent=`“${x.note}” · ${x.checker_name||'a neighbor'} · ${fmtD(x.created_at)}`;
   if(x.approved===false){const t=document.createElement('div');t.style.marginTop='3px';t.innerHTML='<span class="pend">Waiting for review</span> <button type="button" class="approve">Approve</button> <button type="button" class="rej">Dismiss</button>';
    t.querySelector('.approve').onclick=async()=>{const {error}=await sb.from('parcel_checks').update({approved:true}).eq('id',x.id);if(error){toast('Could not approve');return}x.approved=true;pendComments.splice(pendComments.indexOf(x),1);(comments[p.id]=comments[p.id]||[]).push(x);map._popup&&map._popup.setContent(parcelPopup(p));drawCommentPins();render();toast('Approved')};
    t.querySelector('.rej').onclick=async()=>{const {error}=await sb.from('parcel_checks').delete().eq('id',x.id);if(error){toast('Could not dismiss');return}pendComments.splice(pendComments.indexOf(x),1);map._popup&&map._popup.setContent(parcelPopup(p));drawCommentPins();render();toast('Dismissed')};
    t.querySelectorAll('button').forEach(b=>b.style.cssText='font-size:13px;min-height:30px;padding:0 10px;cursor:pointer');row.appendChild(t)}
   else if(canEdit){const del=document.createElement('button');del.type='button';del.textContent='Delete';del.className='cdel';del.setAttribute('aria-label','Delete this comment');
    del.onclick=()=>{const dl=$('confirmDlg');$('confirmTxt').textContent='Delete this comment? This can’t be undone.';
     $('confirmYes').onclick=async()=>{dl.close();const {error}=await sb.from('parcel_checks').delete().eq('id',x.id);if(error){toast('Could not delete: '+error.message);return}
      comments[p.id]=(comments[p.id]||[]).filter(y=>y.id!==x.id);if(!comments[p.id].length)delete comments[p.id];map._popup&&map._popup.setContent(parcelPopup(p));drawCommentPins();toast('Comment deleted')};
     $('confirmNo').onclick=()=>dl.close();dl.showModal()};row.appendChild(del)}
   cm.appendChild(row)}}
 const vacantish=['vacant','check','cvac','unsure'].includes(st)||['vacant','check'].includes(p.vac||'');
 if(canWrite&&!vacantish){ask.innerHTML='<label style="display:block;margin-top:8px;font-size:13px;font-weight:600">Add a comment<textarea maxlength="500" rows="2" placeholder="e.g. overgrown lot behind the fence, trash piling up" style="display:block;margin-top:3px;width:100%;font-size:14px;padding:6px 8px;min-height:56px"></textarea></label><button type="button" class="send approve" disabled style="margin-top:6px;width:100%">Send comment</button>';
  const ta=ask.querySelector('textarea'),sb2=ask.querySelector('.send');ta.addEventListener('input',()=>{sb2.disabled=!ta.value.trim()});
  ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(ta.value.trim())sb2.click()}});
  sb2.addEventListener('click',async()=>{const note=ta.value.trim();if(!note)return;sb2.disabled=true;let nm='';try{nm=localStorage.getItem('pr_name')||''}catch(e){}
   const row={id:crypto.randomUUID(),parcel_id:p.id,answer:'comment',note,checker_name:(me&&me.display_name)||nm||null};
   const {error}=await sb.from('parcel_checks').insert(row);
   if(error){toast(/check constraint|answer/i.test(error.message)?'Comments aren’t switched on yet.':'Could not save: '+error.message);sb2.disabled=false;return}
   if(!canEdit){ask.innerHTML='<div style="margin-top:8px;font-weight:600">Thanks! The team will review your comment.</div>';toast('Thanks! The team will review it.');return}
   (comments[p.id]=comments[p.id]||[]).push({...row,approved:true,created_at:new Date().toISOString()});map._popup&&map._popup.setContent(parcelPopup(p));drawCommentPins();toast('Comment added')})}
 if(pc){const pd=document.createElement('div');pd.style.marginTop='6px';pd.innerHTML='<span class="pend">Waiting for review</span> <span class="pt"></span> <button type="button" class="approve">Approve</button> <button type="button" class="rej">Dismiss</button>';
  pd.querySelector('.pt').textContent=`${ANS[pc.answer]} · ${pc.checker_name||'a neighbor'} · ${fmtD(pc.created_at)}${pc.note?' · “'+pc.note+'”':''}`;
  pd.querySelector('.approve').onclick=async()=>{const {error}=await sb.from('parcel_checks').update({approved:true}).eq('id',pc.id);if(error){toast('Could not approve: '+error.message);return}checks[p.id]={...pc,approved:true};delete pendingChecks[p.id];place(p.id);map._popup&&map._popup.setContent(parcelPopup(p));render();toast('Approved')};
  pd.querySelector('.rej').onclick=async()=>{const {error}=await sb.from('parcel_checks').delete().eq('id',pc.id);if(error){toast('Could not dismiss');return}delete pendingChecks[p.id];map._popup&&map._popup.setContent(parcelPopup(p));render();toast('Dismissed')};
  d.querySelector('.tc').after(pd)}
 if(canWrite&&vacantish){ask.innerHTML='<div style="font-weight:700;margin-top:8px">Is it still vacant?</div><div class="tools" style="margin-top:4px"><button type="button" data-a="vacant">Yes, vacant</button><button type="button" data-a="built">Built / in use</button><button type="button" data-a="unsure">Not sure</button></div><label style="display:block;margin-top:8px;font-size:13px;font-weight:600">Note (optional)<input type="text" maxlength="500" placeholder="e.g. used as a community garden" enterkeyhint="send" style="display:block;margin-top:3px;width:100%;font-size:14px;padding:6px 8px"></label><button type="button" class="send approve" disabled style="margin-top:8px;width:100%">Pick an answer above</button>';
  let pick=null;const send=ask.querySelector('.send'),note=ask.querySelector('input');
  ask.querySelectorAll('button[data-a]').forEach(x=>x.addEventListener('click',()=>{pick=x.dataset.a;ask.querySelectorAll('button[data-a]').forEach(y=>y.setAttribute('aria-pressed',y===x));send.disabled=false;send.textContent='Send answer'}));
  note.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(pick)send.click();else toast('Pick Yes, Built or Not sure first')}});
  send.addEventListener('click',async()=>{if(!pick)return;const b=send;b.disabled=true;
   let nm='';try{nm=localStorage.getItem('pr_name')||''}catch(e){}
   const row={id:crypto.randomUUID(),parcel_id:p.id,answer:pick,note:ask.querySelector('input').value.trim()||null,checker_name:(me&&me.display_name)||nm||null};
   const {error}=await sb.from('parcel_checks').insert(row);
   if(error){toast('Could not save: '+error.message);b.disabled=false;return}
   if(!canEdit){ask.innerHTML='<div style="margin-top:8px;font-weight:600;color:#1f8a55">Thanks! The team will review your answer.</div>';toast('Thanks! The team will review it.');return}
   const data={...row,approved:true,created_at:new Date().toISOString()};checks[p.id]=data;place(p.id);const pop=map._popup;if(pop){pop.setContent(parcelPopup(p))}toast(`Saved: ${ANS[data.answer]}. The parcel now shows as ${data.answer==='vacant'?'dark orange':data.answer==='built'?'grey':'purple dashed'}.`)})}
 return d}
fetch('data/parcels.json?v='+VER).then(r=>r.json()).then(fc=>{
 L.geoJSON(fc,{pane:'parcels',style:f=>PSTYLE[f.properties.vac||''],onEachFeature:(ft,l)=>{parcelLayers[ft.properties.id]=l;
  l.on('click',e=>{if(adding)return;L.popup({maxWidth:300,autoPanPaddingTopLeft:[20,innerWidth<=760?70:20],autoPanPaddingBottomRight:[innerWidth<=760?20:280,20]}).setLatLng(e.latlng).setContent(parcelPopup(ft.properties)).openOn(map)})}});
 for(const id in parcelLayers)place(id);
 const showAll=()=>{const want=map.getZoom()>=15&&parcelToggle.all;if(want&&!map.hasLayer(parcelsAll))parcelsAll.addTo(map);if(!want&&map.hasLayer(parcelsAll))map.removeLayer(parcelsAll)};
 map.on('zoomend',showAll);showAll();window._showAllParcels=showAll;drawCommentPins();
}).catch(e=>console.error(e));
async function loadChecks(){const {data,error}=await sb.from('parcel_checks').select('id,parcel_id,answer,note,checker_name,approved,created_at').order('created_at',{ascending:true}).limit(10000);if(error)return;
 for(const k in checks)delete checks[k];for(const k in pendingChecks)delete pendingChecks[k];for(const k in comments)delete comments[k];pendComments.length=0;
 for(const c of data){if(c.answer==='comment'){if(c.approved===false)pendComments.push(c);else(comments[c.parcel_id]=comments[c.parcel_id]||[]).push(c);continue}if(c.approved===false)pendingChecks[c.parcel_id]=c;else{checks[c.parcel_id]=c;delete pendingChecks[c.parcel_id]}}for(const id in parcelLayers)place(id);drawCommentPins();render()}
const parcelToggle={all:true,comments:true};
// parcels with comments get a small speech-bubble pin (closer zooms only, so the map stays light)
const BUBBLE='<svg width="22" height="20" viewBox="0 0 22 20" aria-hidden="true"><path d="M3 1.5h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-4.5 4v-4H3a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z" fill="#fff" stroke="#231f20" stroke-width="1.6" stroke-linejoin="round"/><path d="M6 6.5h10M6 10h7" stroke="#231f20" stroke-width="1.5" stroke-linecap="round"/></svg>';
const commentLayer=L.layerGroup();
function drawCommentPins(){commentLayer.clearLayers();const ids=new Set([...Object.keys(comments),...(canEdit?pendComments.map(x=>x.parcel_id):[])]);
 for(const id of ids){const l=parcelLayers[id];if(!l)continue;const n=(comments[id]||[]).length,pn=canEdit?pendComments.filter(x=>x.parcel_id===id).length:0;
  const c=l.getBounds().getCenter();const m=L.marker(c,{icon:L.divIcon({className:'cmtpin'+(n?'':' pend'),html:BUBBLE+(n+pn>1?`<b>${n+pn}</b>`:''),iconSize:[22,20],iconAnchor:[11,18]}),title:(n+pn)+' comment'+(n+pn>1?'s':''),keyboard:true});
  m.on('click',()=>{if(adding)return;L.popup({maxWidth:300,autoPanPaddingTopLeft:[20,innerWidth<=760?70:20],autoPanPaddingBottomRight:[innerWidth<=760?20:280,20]}).setLatLng(c).setContent(parcelPopup(l.feature.properties)).openOn(map)});m.addTo(commentLayer)}
 showComments();updateHeat()}
// density heatmaps (off by default; switch on in the layers button)
const HEAT={radius:30,blur:24,minOpacity:.3,maxZoom:17};
const heatC=L.heatLayer?L.heatLayer([],{...HEAT,gradient:{.3:'#a5d6ee',.6:'#0092d1',1:'#23305f'}}):L.layerGroup();
const heatR=L.heatLayer?L.heatLayer([],{...HEAT,gradient:{.3:'#fad980',.6:'#f08a24',1:'#d7282f'}}):L.layerGroup();
function updateHeat(){if(!L.heatLayer)return;
 const pc=[];let mc=1;for(const id in comments){const l=parcelLayers[id];if(!l)continue;const n=comments[id].length;mc=Math.max(mc,n);const c=l.getBounds().getCenter();pc.push([c.lat,c.lng,n])}
 heatC.setOptions({max:Math.max(2,mc)});heatC.setLatLngs(pc);
 heatR.setOptions({max:2});heatR.setLatLngs(reports.filter(r=>r.approved!==false||canEdit).map(r=>[r.lat,r.lng,1]))}
layerCtl.addOverlay(heatC,'Heatmap: parcel comments');layerCtl.addOverlay(heatR,'Heatmap: problem reports');
function showComments(){const want=parcelToggle.comments&&map.getZoom()>=14;if(want&&!map.hasLayer(commentLayer))commentLayer.addTo(map);if(!want&&map.hasLayer(commentLayer))map.removeLayer(commentLayer)}
map.on('zoomend',showComments);window._updateHeat=updateHeat;
map.on('baselayerchange',()=>greenway.eachLayer(l=>l.bringToFront()));
const tb=L.latLngBounds(trailLines.flat()).extend([39.7270,-86.1761]);// includes the creek west of Garfield Park to the White River
map.fitBounds(tb,innerWidth>760?{paddingTopLeft:[20,20],paddingBottomRight:[270,20]}:{paddingTopLeft:[16,70],paddingBottomRight:[16,150]});
map.setMaxBounds(tb.pad(0.6));


// state
const sb=(window.supabase&&CFG.supabaseUrl)?window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey):null;
let session=null,me=null,canWrite=true,canEdit=false,myId=null,channel=null;
let reports=[],adding=false,draft=null,draftMarker=null,pickCat=null,pickSev=null;
const active=new Set(CATS.map(c=>c.id));let statusF='';
const markers=L.layerGroup().addTo(map);

const Legend=L.Control.extend({options:{position:'topright'},onAdd(){const d=L.DomUtil.create('div','legendbox');
 d.innerHTML=`<button type="button" class="legtog" aria-expanded="true"><span>Legend</span><span class="chev" aria-hidden="true">▾</span></button><div class="legbody"><div class="leggrp">Reports</div>${CATS.map(c=>`<label><input type="checkbox" checked data-c="${c.id}">${icon(c.id,20)}<span>${c.name}</span><b data-n="${c.id}"></b></label>`).join('')}<div class="legnote">Bigger icon = more serious or more 👍. <span class="halo-key"></span> red ring = severity 3 or 4.</div><div class="leggrp">Trail and land</div><div class="legsub"><span class="sw tr"></span>Pleasant Run Trail</div><div class="legsub"><span class="sw cr"></span>Pleasant Run creek</div><label class="legsub2"><input type="checkbox" checked data-layer="vacant"><span class="sw vac"></span><span>Vacant (likely or confirmed)</span></label><label class="legsub2"><input type="checkbox" checked data-layer="check"><span class="sw chk"></span><span>Vacancy needs a look</span></label><div class="legsub"><span class="sw cvac"></span>Team: confirmed vacant</div><div class="legsub"><span class="sw blt"></span>Team: built / in use</div><div class="legsub"><span class="sw uns"></span>Team: not sure</div><label class="legsub2"><input type="checkbox" checked data-layer="parcels"><span class="sw par"></span><span>Parcels (zoom in)</span></label><label class="legsub2"><input type="checkbox" checked data-layer="comments"><span class="sw bub">${BUBBLE}</span><span>Parcel comments (zoom in)</span></label><div class="legsub" style="padding-left:0;margin-top:4px">Heatmaps and aerial photos: layers button, ${innerWidth<=760?'top':'bottom'} left</div></div>`;
 L.DomEvent.disableClickPropagation(d);L.DomEvent.disableScrollPropagation(d);
 d.addEventListener('change',e=>{const ly=e.target.dataset.layer;
  if(ly==='vacant'){e.target.checked?parcelsVacant.addTo(map):map.removeLayer(parcelsVacant);return}
  if(ly==='check'){e.target.checked?parcelsCheck.addTo(map):map.removeLayer(parcelsCheck);return}
  if(ly==='comments'){parcelToggle.comments=e.target.checked;showComments();return}
  if(ly==='parcels'){parcelToggle.all=e.target.checked;window._showAllParcels&&window._showAllParcels();return}
  const c=e.target.dataset.c;if(!c)return;e.target.checked?active.add(c):active.delete(c);render()});
 const t=d.querySelector('.legtog');t.addEventListener('click',()=>{const open=!d.classList.toggle('closed');t.setAttribute('aria-expanded',open);if(open){d.querySelector('.legbody').style.maxHeight='0px';requestAnimationFrame(fit);document.querySelector('.leaflet-control-layers')?.classList.remove('leaflet-control-layers-expanded')}});
 if(innerWidth<=760||matchMedia('(pointer:coarse)').matches){d.classList.add('closed');t.setAttribute('aria-expanded','false')}
 const fit=()=>{const b=d.querySelector('.legbody');if(d.classList.contains('closed'))return;const mr=map.getContainer().getBoundingClientRect(),btn=$('addBtn'),br=btn&&getComputedStyle(btn).display!=='none'?btn.getBoundingClientRect():null;let limit=mr.bottom-40;if(innerWidth<=760&&br&&br.top>mr.top)limit=Math.min(limit,br.top-14);b.style.maxHeight=Math.max(120,limit-b.getBoundingClientRect().top)+'px'};map.on('resize',fit);addEventListener('resize',fit);new MutationObserver(()=>requestAnimationFrame(fit)).observe(document.body,{attributes:true,attributeFilter:['class']});setTimeout(fit);setTimeout(fit,600);
 return d}});
new Legend().addTo(map);
$('statusF').innerHTML+=STATUSES.map(s=>`<option value="${s[0]}">${s[1]}</option>`).join('');
$('statusF').addEventListener('change',e=>{statusF=e.target.value;render()});
$('catPick').innerHTML=CATS.map(c=>`<button type="button" class="chip" aria-pressed="false" data-c="${c.id}">${icon(c.id,20)}${c.name}</button>`).join('');
$('sevPick').innerHTML=[1,2,3,4].map(n=>`<button type="button" class="chip" aria-pressed="false" data-s="${n}">${n}</button>`).join('');
$('catPick').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;pickCat=b.dataset.c;[...$('catPick').children].forEach(x=>x.setAttribute('aria-pressed',x===b));$('encNote').hidden=pickCat!=='encampment';if(draftMarker)draftMarker.setIcon(pinIcon(pickCat,'draft'))});
$('sevPick').addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;pickSev=+b.dataset.s;[...$('sevPick').children].forEach(x=>x.setAttribute('aria-pressed',x===b))});

// importance: severity sets size, net thumbs-up adds a little; open trouble spots at 3+ get a red halo
const rankOf=r=>{const v=votes[r.id]||{up:0,down:0};return (r.severity||2)+Math.min(2,Math.max(0,(v.up-v.down)/2))};
const pinIcon=(cat,st,r)=>{let z=28,cls='';if(r){const k=rankOf(r);z=Math.round(20+(k-1)*7);if(st!=='fixed'&&cat!=='asset'&&k>=3)cls=k>=4?' hot hot2':' hot'}if(st==='fixed')z=Math.min(z,24);
 return L.divIcon({className:'pinwrap'+cls+(st==='fixed'?' fixed':'')+(st==='draft'?' draft':''),html:icon(cat,z),iconSize:[z,z],iconAnchor:[z/2,z/2],popupAnchor:[0,-z/2+2]})};
const fmtDate=s=>{const d=new Date(s);return isNaN(d)?'':d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})};

function visible(){return reports.filter(r=>active.has(catOf(r.category).id)&&(!statusF||(statusF==='pending'?r.approved===false:(r.status||'new')===statusF&&r.approved!==false)))}
function render(){
 markers.clearLayers();if(window._updateHeat)window._updateHeat();if(window.sheetLabel)setTimeout(sheetLabel);
 const vis=visible();
 for(const r of vis){const m=L.marker([r.lat,r.lng],{opacity:r.approved===false?.55:1,icon:pinIcon(r.category,r.status,r),zIndexOffset:r.status==='fixed'?-2000:Math.round(rankOf(r)*1000),title:catOf(r.category).name+' · severity '+(r.severity||'?')+' of 4',riseOnHover:true});m.bindPopup(()=>popup(r),{maxWidth:300,autoPanPaddingTopLeft:[20,innerWidth<=760?70:20],autoPanPaddingBottomRight:[innerWidth<=760?20:280,20]});m.on('popupopen',()=>{try{history.replaceState(null,'','#r-'+r.id)}catch(e){}});m._rid=r.id;m.addTo(markers)}
 const t=CATS.map(c=>[c,reports.filter(r=>catOf(r.category).id===c.id&&r.status!=='fixed').length]);
 $('tally').innerHTML=t.slice(0,4).map(([c,n])=>`<div>${icon(c.id,20)}<b>${n}</b>${c.name}</div>`).join('');
 t.forEach(([c,n])=>{const el=document.querySelector('[data-n="'+c.id+'"]');if(el)el.textContent=n||''});
 const pend=reports.filter(r=>r.approved===false).length+Object.values(pendingChecks).length+pendComments.length;$('pendNote').hidden=!(canEdit&&pend);$('pendNote').textContent=`${pend} new submission${pend===1?'':'s'} waiting for your review. Choose “Waiting for review” below to see pins; pending vacancy checks show in parcel pop-ups.`;
 $('listH').textContent=vis.length===reports.length?`Reports (${reports.length})`:`Reports (${vis.length} of ${reports.length})`;
 const list=vis.slice().sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
 $('list').innerHTML=list.length?list.map(r=>`<li><button type="button" data-id="${esc(r.id)}">${icon(r.category,22)}<span class="t">${esc(catOf(r.category).name)} · ${r.approved===false?'Waiting for review':esc(stName(r.status))}${r.severity?' · severity '+esc(r.severity):''}</span><span class="d">${esc(r.description||'No description')}</span></button></li>`).join(''):`<li class="mute">${reports.length?'No reports match these filters.':'No issues mapped yet. Tap “Map your issue!” to add the first one.'}</li>`;
 $('list').querySelectorAll('li').forEach(li=>{const b=li.querySelector('button[data-id]');const r=b&&reports.find(x=>x.id===b.dataset.id);if(r&&r.approved!==false){li.classList.add('hasv');li.appendChild(voteBar(r,true))}});
}
$('list').addEventListener('click',e=>{const b=e.target.closest('button[data-id]');if(b)openReport(b.dataset.id)});
function openReport(id){const r=reports.find(x=>x.id===id);if(!r)return;map.setView([r.lat,r.lng],Math.max(map.getZoom(),17));markers.eachLayer(m=>{if(m._rid===id)m.openPopup()});if(mob())sheet(false)}

function popup(r){
 const el=document.createElement('div');el.className='pop';
 const mine=r.reporter===myId;
 el.innerHTML=`<b>${esc(catOf(r.category).name)}</b><div class="meta">${r.severity?`Severity ${esc(r.severity)} of 4 · `:''}${esc(stName(r.status))} · ${esc(fmtDate(r.created_at))} · ${esc(r.reporter_name||'A neighbor')}</div><div class="desc" style="margin-top:6px;white-space:pre-wrap"></div>`;
 el.querySelector('.desc').textContent=r.description||'';
 if(r.photo_path){const img=document.createElement('img');img.alt='Photo of the reported problem';el.appendChild(img);
  sb.storage.from('report-photos').createSignedUrl(r.photo_path,3600).then(({data})=>{if(data&&data.signedUrl)img.src=data.signedUrl})}
 if(r.approved!==false)el.appendChild(voteBar(r));
 const tools=document.createElement('div');tools.className='tools';
 if(canEdit&&r.approved===false){const pb=document.createElement('div');pb.innerHTML='<span class="pend">Waiting for review</span>';el.insertBefore(pb,el.children[1]);
  const ap=document.createElement('button');ap.type='button';ap.textContent='Approve';ap.className='approve';ap.onclick=async()=>{const {error}=await sb.from('reports').update({approved:true}).eq('id',r.id);if(error){toast('Could not approve: '+error.message);return}r.approved=true;map.closePopup();render();toast('Approved. It’s now public.')};tools.appendChild(ap)}
 if(canEdit){const s=document.createElement('select');s.setAttribute('aria-label','Status');s.innerHTML=STATUSES.map(x=>`<option value="${x[0]}">${x[1]}</option>`).join('');s.value=r.status||'new';
  s.onchange=async()=>{const {error}=await sb.from('reports').update({status:s.value}).eq('id',r.id);toast(error?'Could not update status':'Status updated');if(!error){r.status=s.value;render()}};tools.appendChild(s)}
 if(canEdit){const d=document.createElement('button');d.type='button';d.textContent='Delete';d.onclick=()=>confirmDel(r);tools.appendChild(d)}
 const c=document.createElement('button');c.type='button';c.textContent='Copy link';c.onclick=async()=>{try{await navigator.clipboard.writeText(location.href.split('#')[0]+'#r-'+r.id);toast('Link copied')}catch(e){toast('Copy not allowed here')}};tools.appendChild(c);
 el.appendChild(tools);
 return el;
}
function confirmDel(r){const d=$('confirmDlg');$('confirmTxt').textContent=`Delete this ${catOf(r.category).name.toLowerCase()} report? This can't be undone.`;
 $('confirmYes').onclick=async()=>{d.close();const {error}=await sb.from('reports').delete().eq('id',r.id);if(error){toast('Could not delete');return}
  if(r.photo_path)await sb.storage.from('report-photos').remove([r.photo_path]);reports=reports.filter(x=>x.id!==r.id);map.closePopup();render();toast('Report deleted')};
 $('confirmNo').onclick=()=>d.close();d.showModal()}

// adding flow
const mob=()=>innerWidth<=760;
window.sheetLabel=sheetLabel;function sheetLabel(){const t=adding?(draft?'Finish your report':'Tap the map where you spotted it'):!$('loginBox').hidden?'Team sign-in':!$('nameBox').hidden?'Your name':(visible().length+(visible().length===1?' report':' reports')+' on the map');$('sheetLbl').textContent=t;$('sheetSub').hidden=!!(adding||$('browse').hidden)}
function sheet(open){document.body.classList.toggle('sheet-open',open);document.body.classList.toggle('sheet-min',!open);$('sheetBtn').setAttribute('aria-expanded',open);if(open)$('side').scrollTop=0;sheetLabel()}
{const h=$('howto');let seen=false;try{seen=localStorage.getItem('pr_howto')==='1'}catch(e){}h.hidden=seen;$('howtoOk').addEventListener('click',()=>{h.hidden=true;try{localStorage.setItem('pr_howto','1')}catch(e){}})}
$('sheetBtn').addEventListener('click',()=>sheet(!document.body.classList.contains('sheet-open')));
{let y0=null;const h=$('sheetBtn');h.addEventListener('touchstart',e=>{y0=e.touches[0].clientY},{passive:true});h.addEventListener('touchend',e=>{if(y0==null)return;const dy=e.changedTouches[0].clientY-y0;y0=null;if(Math.abs(dy)>30){e.preventDefault();sheet(dy<0)}})}
sheet(!mob());
function panel(which){for(const id of ['formBox','browse','loginBox','nameBox'])$(id).hidden=id!==which;if(mob()&&which!=='browse'&&!(which==='formBox'&&adding&&!draft))sheet(true);sheetLabel()}
function startAdd(){adding=true;draft=null;pickCat=null;pickSev=null;$('form').reset();[...$('catPick').children,...$('sevPick').children].forEach(x=>x.setAttribute('aria-pressed','false'));$('encNote').hidden=true;try{$('yourName').value=localStorage.getItem('pr_name')||''}catch(e){}
 panel('formBox');document.body.classList.add('adding');$('where').textContent='Tap the map where you spotted it. You can drag the pin to adjust.';$('addBtn').disabled=true;map.closePopup();if(mob())sheet(false);sheetLabel()}
function endAdd(){adding=false;draft=null;if(draftMarker){map.removeLayer(draftMarker);draftMarker=null}panel('browse');document.body.classList.remove('adding');$('addBtn').disabled=false;if(mob())sheet(false)}
function nearestM(ll,lines){let best=1e9;for(const line of lines)for(const p of line){const d=map.distance(ll,p);if(d<best)best=d}return best}
const creekLines=G.creek.map(decode);
map.on('click',e=>{if(!adding)return;draft=e.latlng;
 if(!draftMarker){draftMarker=L.marker(draft,{draggable:true,icon:pinIcon(pickCat||'other','draft'),zIndexOffset:1000}).addTo(map);draftMarker.on('dragend',()=>{draft=draftMarker.getLatLng();whereText()})}else draftMarker.setLatLng(draft);
 whereText();if(mob()){sheet(true);const h=map.getSize().y;if(map.latLngToContainerPoint(draft).y>h*.3){map.setView(draft,Math.max(map.getZoom(),15),{animate:false});map.panBy([0,h*.3],{animate:false})}}sheetLabel()});
function fmtFt(m){const ft=m*3.28084;if(ft<1000)return (Math.round(ft/10)*10).toLocaleString()+' ft';const mi=(ft/5280).toFixed(ft<52800?1:0);return mi+(mi==='1.0'?' mile':' miles')}
function whereText(){const t=nearestM(draft,trailLines),c=nearestM(draft,creekLines);$('where').textContent=`Pin placed about ${fmtFt(Math.min(t,c))} from the ${t<=c?'trail':'creek'}. Drag it to adjust.`}
$('addBtn').addEventListener('click',startAdd);
$('cancelBtn').addEventListener('click',endAdd);

async function shrink(file){
 const bmp=await createImageBitmap(file).catch(()=>null);if(!bmp)return file;
 const k=Math.min(1,1600/Math.max(bmp.width,bmp.height));const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
 return await new Promise(res=>c.toBlob(b=>res(b||file),'image/jpeg',.82));
}
$('form').addEventListener('submit',async e=>{e.preventDefault();
 if(!draft){toast('Tap the map to place the pin first');return}
 if(!pickCat){toast('Choose a problem type');return}
 const btn=$('saveBtn');btn.disabled=true;btn.textContent='Saving…';
 try{let photo_path=null;const f=$('photo').files[0];
  if($('website').value){endAdd();toast('Thanks!');return}
  if(f){btn.textContent='Uploading photo…';const path=`public/${crypto.randomUUID()}.jpg`;const {error}=await sb.storage.from('report-photos').upload(path,await shrink(f),{contentType:'image/jpeg'});if(error)throw error;photo_path=path}
  const nm=$('yourName').value.trim().slice(0,60);try{localStorage.setItem('pr_name',nm)}catch(e){}
  const row={id:crypto.randomUUID(),lat:+draft.lat.toFixed(6),lng:+draft.lng.toFixed(6),category:pickCat,severity:pickSev,description:$('desc').value.trim().slice(0,1000)||null,photo_path,reporter_name:nm||(me&&me.display_name)||null};
  const {error}=await sb.from('reports').insert(row);if(error)throw error;
  // saved: from here on, a display hiccup must never read as a failed save
  try{if(canEdit){reports.push({...row,status:'new',approved:true,created_at:new Date().toISOString()});render()}}catch(e2){console.error(e2)}
  try{endAdd()}catch(e2){console.error(e2)}
  toast(canEdit?'Thanks! Your issue is on the map.':'Thanks! The team will review it, then it appears on the map.')
 }catch(err){console.error(err);toast('Could not save: '+(err.message||'try again'))}
 finally{btn.disabled=false;btn.textContent='Send it in'}
});

$('csvBtn').textContent='Download CSV';
$('csvBtn').addEventListener('click',()=>{const cols=['id','category','severity','status','created_at','reporter','lat','lng','description','has_photo'];
 const q=v=>{v=String(v??'');return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const rows=reports.map(r=>[r.id,catOf(r.category).name,r.severity||'',stName(r.status),r.created_at||'',r.reporter_name||'',r.lat,r.lng,r.description||'',r.photo_path?'yes':'']);
 const blob=new Blob([[cols,...rows].map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`pleasant-run-reports-${new Date().toLocaleDateString('en-CA')}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)});

$('chkCsvBtn').addEventListener('click',()=>{const q=v=>{v=String(v??'');return /[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
 const rows=[...Object.values(checks),...Object.values(comments).flat()].map(c=>{const l=parcelLayers[c.parcel_id],p=l?l.feature.properties:{};return [c.parcel_id,p.addr||'',ANS[c.answer],c.note||'',c.checker_name||'',c.created_at,p.vac==='vacant'?'likely vacant':p.vac==='check'?'needs a look':'',p.cls||'',p.lu||'']});
 const blob=new Blob([[['parcel','address','team_answer','note','checked_by','checked_at','data_status','assessor_class','land_use_2025'],...rows].map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'});
 const a2=document.createElement('a');a2.href=URL.createObjectURL(blob);a2.download=`pleasant-run-vacancy-checks-${new Date().toLocaleDateString('en-CA')}.csv`;a2.click();setTimeout(()=>URL.revokeObjectURL(a2.href),1000)});
// sign in
$('signBtn').addEventListener('click',async()=>{if(session){await sb.auth.signOut();return}panel('loginBox');$('loginMsg').textContent='';$('email').focus()});
$('loginCancel').addEventListener('click',()=>panel('browse'));
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();const email=$('email').value.trim(),pw=$('pw').value;if(!email){$('email').focus();return}
 const b=$('sendLink');b.disabled=true;$('loginMsg').textContent='';
 if(pw){const {error}=await sb.auth.signInWithPassword({email,password:pw});b.disabled=false;
  if(error){$('loginMsg').textContent=/invalid/i.test(error.message)?'That email and password don’t match an editor account.':'Could not sign in: '+error.message;return}
  $('pw').value='';panel('browse');toast('Signed in');return}
 const {error}=await sb.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});
 b.disabled=false;
 $('loginMsg').textContent=error?(/signups? not allowed/i.test(error.message)?'Team sign-in is only for map editors. You don’t need an account to map an issue.':'Could not send the link: '+error.message):'Check your email for a sign-in link.'});
$('nameForm').addEventListener('submit',async e=>{e.preventDefault();const n=$('dispName').value.trim();if(!n){$('dispName').focus();return}
 const {error}=await sb.from('members').update({display_name:n}).eq('user_id',myId);if(error){toast('Could not save your name');return}me.display_name=n;showWho();panel('browse')});
function showWho(){$('who').textContent=session?((me&&me.display_name)||session.user.email):'';$('signBtn').textContent=session?'Sign out':'Team sign-in'}

// thumbs up / down: one per device per report
const voterId=(()=>{try{let v=localStorage.getItem('pr_voter');if(!v){v=crypto.randomUUID();localStorage.setItem('pr_voter',v)}return v}catch(e){return crypto.randomUUID()}})();
async function loadVotes(){const {data,error}=await sb.rpc('report_vote_totals',{p_voter:voterId});if(error)return;votes={};for(const v of data)votes[v.report_id]=v;render()}
function voteBar(r,compact){const w=document.createElement('div');w.className='votes'+(compact?' compact':'');w.dataset.rid=r.id;
 const draw=w._draw=()=>{const v=votes[r.id]||{up:0,down:0,mine:null};w.innerHTML=`${compact?'':'<span class="vq">Seen it too?</span>'}<button type="button" data-v="1" aria-pressed="${v.mine===1}" aria-label="Thumbs up: I see this too">👍 <b>${v.up}</b></button><button type="button" data-v="-1" aria-pressed="${v.mine===-1}" aria-label="Thumbs down: not accurate or already fixed">👎 <b>${v.down}</b></button>`};
 draw();L.DomEvent.disableClickPropagation(w);w.onclick=async e=>{L.DomEvent.stop(e);const b=e.target.closest('button');if(!b)return;const cur=(votes[r.id]||{}).mine,want=+b.dataset.v,send=cur===want?0:want;
  w.querySelectorAll('button').forEach(x=>x.disabled=true);
  const {data,error}=await sb.rpc('vote_report',{p_report:r.id,p_voter:voterId,p_vote:send});
  if(error){toast(/function|schema cache/i.test(error.message)?'Voting isn’t switched on yet.':error.message);draw();return}
  const t=data&&data[0]||{up:0,down:0};votes[r.id]={report_id:r.id,up:t.up,down:t.down,mine:send||null};document.querySelectorAll(`.votes[data-rid="${r.id}"]`).forEach(x=>x._draw&&x._draw());toast(send?'Thanks for weighing in':'Vote removed')};
 return w}
async function loadReports(){
 const {data,error}=await sb.from('reports').select('id,lat,lng,category,severity,description,photo_path,status,reporter,reporter_name,approved,created_at,updated_at').order('created_at',{ascending:false}).limit(5000);
 if(error){setStatus('Reports couldn’t be loaded: '+error.message,true);return}
 reports=data;render();loadVotes();
 const h=location.hash.match(/^#r-([\w-]+)$/);if(h&&!openReport._done){openReport._done=true;openReport(h[1])}
}
function subscribe(){if(channel)return;const onChg=p=>{
 if(p.table==='parcel_checks'){loadChecks();return}
 if(p.eventType==='DELETE')reports=reports.filter(r=>r.id!==p.old.id);else{const i=reports.findIndex(r=>r.id===p.new.id);if(i>=0)reports[i]=p.new;else reports.push(p.new)}render()};channel=sb.channel('reports-live').on('postgres_changes',{event:'*',schema:'public',table:'reports'},onChg).on('postgres_changes',{event:'*',schema:'public',table:'parcel_checks'},onChg).subscribe()}

async function onSession(s){if(s){const {error:ue}=await sb.auth.getUser();if(ue){await sb.auth.signOut();toast('Your sign-in expired. Please sign in again.');return}}
 session=s;myId=s?s.user.id:null;me=null;canEdit=false;canWrite=true;
 if(s){const {data}=await sb.from('members').select('*').eq('user_id',myId).maybeSingle();me=data;canEdit=!!(me&&me.role==='editor')}
 showWho();$('addBtn').hidden=false;$('addBtn').disabled=false;$('teamTools').hidden=!canEdit;$('pubNote').hidden=canEdit;
 $('statusF').querySelector('option[value=pending]').hidden=!canEdit;
 setStatus(s&&!canEdit?'Signed in as '+s.user.email+'. Only editors get review tools; anyone can map issues without signing in.':null);
 if(canEdit)subscribe();else if(channel){sb.removeChannel(channel);channel=null}
 await loadReports();loadChecks();
}
if(!sb){setStatus('The map is not connected to its database yet (see js/config.js).',true);render();return}
sb.auth.onAuthStateChange((ev,s)=>{if(ev==='INITIAL_SESSION'||ev==='SIGNED_IN'||ev==='SIGNED_OUT')setTimeout(()=>onSession(s),0)});
render();
})();
