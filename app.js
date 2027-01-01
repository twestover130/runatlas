const $=id=>document.getElementById(id), map=L.map('map',{worldCopyJump:true}).setView([25,0],2);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
const overlay=L.layerGroup().addTo(map);
let start=null,marker=null,picking=false,run=0,locationRequest=0,options=[],unit='mi',searchShape='loop',busy=false;
const moreRoutes=$('more-routes');
let routeSearch=null;
function setSearching(searching){
 busy=searching;
 $('find').disabled=searching;
 $('build-route').disabled=searching;
 moreRoutes.disabled=searching;
}
function el(tag,txt){const n=document.createElement(tag);if(txt)n.textContent=txt;return n}
function link(label,url){const a=el('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
const liveLayer=L.layerGroup().addTo(map);
let runningMap=false,followRunner=true,watchId=null,lastFix=null,dot=null,accuracyRing=null,wakeLock=null;
async function keepMapAwake(){
 if(!runningMap||document.hidden||wakeLock||!navigator.wakeLock)return;
 try{
  const lock=await navigator.wakeLock.request('screen');
  if(!runningMap||wakeLock){await lock.release();return}
  wakeLock=lock;lock.addEventListener('release',()=>{if(wakeLock===lock)wakeLock=null});
 }catch{}
}
document.addEventListener('visibilitychange',keepMapAwake);
map.on('dragstart',()=>{if(runningMap)followRunner=false});
function refreshMapSize(){requestAnimationFrame(()=>map.invalidateSize({pan:false}))}
$('start-run-map').onclick=()=>{
 if(runningMap)return;
 runningMap=true;followRunner=true;lastFix=null;
 if(busy){
  run++;
  setSearching(false);
  moreRoutes.hidden=!routeSearch;
  $('status').textContent='Route search paused.';
 }
 document.body.classList.add('running');$('run-controls').hidden=false;
 $('gps-status').textContent='Locating you…';refreshMapSize();keepMapAwake();
 const session=++locationRequest;
 if(!navigator.geolocation){$('gps-status').textContent='Location unavailable. Pan the map to follow your route.';return}
 watchId=navigator.geolocation.watchPosition(position=>{
  if(!runningMap||session!==locationRequest)return;
  const {latitude,longitude,accuracy}=position.coords,first=!lastFix;
  lastFix=[latitude,longitude];
  if(!dot){
   accuracyRing=L.circle(lastFix,{radius:accuracy,stroke:false,color:'#2675df',fillOpacity:.12}).addTo(liveLayer);
   dot=L.circleMarker(lastFix,{radius:8,color:'#fff',weight:3,fillColor:'#1764d6',fillOpacity:1}).addTo(liveLayer);
  }else{dot.setLatLng(lastFix);accuracyRing.setLatLng(lastFix).setRadius(accuracy)}
  if(followRunner)map.setView(lastFix,first?17:map.getZoom(),{animate:false});
  $('gps-status').textContent='GPS accuracy ±'+Math.round(accuracy)+' m';
 },error=>{
  if(runningMap&&session===locationRequest)$('gps-status').textContent=error.code===1?'Allow location in site settings to see your position.':'GPS signal unavailable. Your map is still open.';
 },{enableHighAccuracy:true,maximumAge:2000,timeout:15000});
};
$('recenter').onclick=()=>{followRunner=true;if(lastFix)map.setView(lastFix,17,{animate:false})};
$('exit-run').onclick=()=>{
 runningMap=false;if(watchId!==null)navigator.geolocation.clearWatch(watchId);watchId=null;
 liveLayer.clearLayers();lastFix=null;dot=null;accuracyRing=null;
 if(wakeLock){wakeLock.release().catch(()=>{});wakeLock=null}
 document.body.classList.remove('running');$('run-controls').hidden=true;refreshMapSize();$('start-run-map').focus();
};
function clearResults(){endRemix();run++;setSearching(false);routeSearch=null;moreRoutes.hidden=true;options=[];overlay.clearLayers();$('routes').replaceChildren();$('sources').replaceChildren();$('status').textContent='Set your starting point and distance to see routes here.'}
function choose(p,label){clearResults();locationRequest++;start=p;picking=false;$('chosen').textContent=label;$('places').replaceChildren();$('mapstate').textContent='Start selected';map.setView(p,15);if(marker)marker.remove();marker=L.circleMarker(p,{radius:7,color:'#163a31',fillColor:'#fac47c',weight:3,fillOpacity:1}).bindTooltip('Start / finish').addTo(map)}
$('pick').onclick=()=>{picking=true;$('mapstate').textContent='Tap your starting point';$('map').scrollIntoView({behavior:'smooth',block:'center'})};
map.on('click',e=>{
 const point=[e.latlng.lat,e.latlng.wrap().lng];
 if(draft)addWaypoint(point);
 else if(picking&&!runningMap)choose(point,'Pinned start');
});
$('gps').onclick=()=>{const id=++locationRequest;$('chosen').textContent='Locating you…';if(!navigator.geolocation){$('chosen').textContent='Location unavailable. Enter a street address or pick on map.';return}
 navigator.geolocation.getCurrentPosition(p=>{if(id===locationRequest)choose([p.coords.latitude,p.coords.longitude],'Current location')},()=>{if(id===locationRequest)$('chosen').textContent='Location unavailable. Enter a street address or pick on map.'},{enableHighAccuracy:true,timeout:15000,maximumAge:30000})};
const locateMap=$('map-location'), mapLocationStatus=$('map-location-status');
let currentLocationMarker;
locateMap.onclick=()=>{
 const unavailable=()=>{locateMap.disabled=false;mapLocationStatus.textContent='Location unavailable'};
 if(!navigator.geolocation){unavailable();return}
 locateMap.disabled=true;
 mapLocationStatus.textContent='Locating you…';
 let viewMoved=false;
 const markMoved=()=>{viewMoved=true};
 map.on('movestart',markMoved);
 navigator.geolocation.getCurrentPosition(({coords})=>{
  map.off('movestart',markMoved);
  const point=[coords.latitude,coords.longitude];
  if(currentLocationMarker){currentLocationMarker.setLatLng(point)}else{
   currentLocationMarker=L.circleMarker(point,{radius:5,color:'#fff',fillColor:'#1673bd',weight:2,fillOpacity:1,interactive:false}).addTo(map);
  }
  if(!viewMoved&&!draft&&!runningMap)map.setView(point,Math.max(16,map.getZoom()));
  locateMap.disabled=false;
  mapLocationStatus.textContent='Location found';
 },()=>{map.off('movestart',markMoved);unavailable()},{enableHighAccuracy:true,timeout:15000,maximumAge:30000});
};
async function lookup(afterChoose){const q=$('place').value.trim();if(!q)return $('place').focus();
 const coords=q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
 if(coords&&Math.abs(+coords[1])<=85&&Math.abs(+coords[2])<=180){choose([+coords[1],+coords[2]],'Coordinate start');afterChoose?.();return}
 const id=++locationRequest;$('places').textContent='Searching…';
 try{const data=await json('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=4&q='+encodeURIComponent(q));if(id!==locationRequest)return;$('places').replaceChildren();
 for(const hit of data){const b=el('button',hit.display_name);b.type='button';b.onclick=()=>{choose([+hit.lat,+hit.lon],hit.display_name);afterChoose?.()};$('places').append(b)}
 if(!data.length)$('places').textContent='No places found. Try a city or pick on map.'}catch{if(id===locationRequest)$('places').textContent='Place search unavailable. Use GPS or pick on map.'}};
$('lookup').onclick=()=>lookup();
$('place').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('lookup').click()}};
function fmt(m){return (m/(unit==='mi'?1609.344:1000)).toFixed(2)+' '+unit}
const draftLayer=L.layerGroup().addTo(map);
let draft=null;

function drawDraft(){
 const {stops,displayUnit}=draft;
 const last=stops.at(-1);
 const failed=stops.find(stop=>stop.failed);
 const distance=stops.reduce((sum,stop)=>sum+stop.distance,0);
 const ready=!!last?.line;
 draftLayer.clearLayers();
 for(const [index,stop] of stops.entries()){
  if(index){
   const points=stop.line||[stops[index-1].point,stop.point];
   const style={interactive:false,color:'#247849',weight:5};
   if(!stop.line||stop.direct)style.dashArray='7 7';
   if(stop.failed)style.color='#a13c27';
   L.polyline(points,{...style,color:'#fff',weight:9}).addTo(draftLayer);
   L.polyline(points,style).addTo(draftLayer);
  }
  L.marker(stop.point,{
   interactive:false,keyboard:false,
   icon:L.divIcon({className:'route-dot'+(index?'':' origin'),html:String(index+1),iconSize:[26,26]})
  }).addTo(draftLayer);
 }
 $('build-distance').textContent=(distance/(displayUnit==='mi'?1609.344:1000)).toFixed(2)+' '+displayUnit;
 if(draft.target){
  $('branch-control').hidden=stops.length!==2||!stops[1].recorded;
  $('branch-length').textContent=fmt(stops[1]?.distance||0);
  $('build-distance').textContent+=' / '+fmt(draft.target);
 }
 $('undo-point').disabled=!last||!!last.recorded;
 $('close-loop').disabled=!ready||meters(last.point,stops[0].point)<2;
 $('finish-build').disabled=!ready||distance===0;
 $('direct-leg').hidden=!failed;
 $('build-gps').hidden=!!last;
 $('build-status').textContent=failed?'Couldn’t find a path to point '+(stops.indexOf(failed)+1)+'. Undo or connect it directly.':
  !last?'Tap the map to set your start.':stops.length===1?'Tap the map to add your next point.':
  !ready?'Finding a path…':stops.length+' points · Tap to add another point or finish.';
}

// Each stop owns the leg leading to it. Undo can discard a pending leg safely.
async function connectStops(editor){
 if(editor.routing)return;
 editor.routing=true;
 try{
  while(draft===editor){
   const index=editor.stops.findIndex((stop,i)=>i>0&&!stop.line);
   if(index<0)return;
   const stop=editor.stops[index];
   if(stop.failed)return;
   const previous=editor.stops[index-1];
   const from=previous.line?.at(-1)||previous.point;
   const to=stop.closesLoop?editor.stops[1].line[0]:stop.point;
   let line;
   if(stop.direct){
    line=[from,to];
   }else{
    try{
     const trip=await walk([from,to]);
     line=trip?.lines.flat();
    }catch{line=null}
    if(draft!==editor)return;
    if(editor.stops[index]!==stop)continue;
   }
   if(!line||!lengthOf(line)||meters(line.at(-1),to)>100){
    stop.failed=true;
    drawDraft();
    return;
   }
   // Preserve the join in both the displayed distance and exported track.
   if(index>1&&meters(from,line[0])>0)line.unshift(from);
   if(stop.closesLoop&&meters(line.at(-1),to)>0)line.push(to);
   stop.line=line;
   stop.distance=lengthOf(line);
   drawDraft();
  }
 }finally{editor.routing=false}
}
function addWaypoint(point,closesLoop=false){
 const stops=draft.stops;
 if(stops.some(stop=>stop.failed))return;
 if(stops.length&&meters(stops.at(-1).point,point)<2)return;
 locationRequest++;
 $('build-gps').disabled=false;
 stops.push({point,closesLoop,direct:!$('follow-paths').checked,distance:0});
 if(stops.length===1&&map.getZoom()<13)map.setView(point,15);
 drawDraft();
 connectStops(draft);
}
$('build-route').onclick=()=>beginDraft();
function beginDraft(seed){

 if(busy||draft||runningMap)return;
 locationRequest++;
 picking=false;
 draft={stops:[],displayUnit:$('unit').value,center:map.getCenter(),zoom:map.getZoom()};
 if(marker)map.removeLayer(marker);
 map.removeLayer(overlay);
 document.body.classList.add('building');
 $('builder-head').hidden=$('builder-tools').hidden=false;
 $('follow-paths').checked=true;
 $('build-gps').disabled=false;
 refreshMapSize();
 if(seed){
  draft.target=seed.target;
  draft.track=seed.original;
  $('branch-control').hidden=false;
  $('branch').max=String(lengthOf(seed.original));
  $('branch').value=String(lengthOf(seed.points));
  draft.displayUnit=unit;
  draft.stops=[
   {point:seed.points[0],distance:0},
   {point:seed.points.at(-1),line:seed.points,distance:lengthOf(seed.points),recorded:true}
  ];
  draft.reference=L.polyline(seed.original,{color:'#855421',weight:4,dashArray:'5 7',interactive:false}).addTo(map);
  map.fitBounds(draft.reference.getBounds(),{padding:[24,24],maxZoom:17,animate:false});
  drawDraft();
 }else if(start){
  map.setView(start,Math.max(15,map.getZoom()),{animate:false});
  addWaypoint(start);
 }else drawDraft();
 $('map').focus({preventScroll:true});
};
$('build-gps').onclick=()=>{
 const id=++locationRequest;
 const unavailable=()=>{
  if(id!==locationRequest)return;
  $('build-gps').disabled=false;
  $('build-status').textContent='Location unavailable. Tap the map to set your start.';
 };
 if(!navigator.geolocation)return unavailable();
 $('build-gps').disabled=true;
 $('build-status').textContent='Locating you…';
 navigator.geolocation.getCurrentPosition(({coords})=>{
  if(id!==locationRequest)return;
  const point=[coords.latitude,coords.longitude];
  map.setView(point,16,{animate:false});
  addWaypoint(point);
 },unavailable,{enableHighAccuracy:true,timeout:15000,maximumAge:30000});
};
$('branch').oninput=()=>{
 const line=shorten(draft.track,$('branch').valueAsNumber);
 draft.stops[1]={point:line.at(-1),line,distance:lengthOf(line),recorded:true};
 drawDraft();
};
$('undo-point').onclick=()=>{
 draft.stops.pop();
 drawDraft();
};
$('direct-leg').onclick=()=>{
 const stop=draft.stops.find(stop=>stop.failed);
 stop.failed=false;
 stop.direct=true;
 connectStops(draft);
};
$('close-loop').onclick=()=>addWaypoint(draft.stops[0].point,true);
function closeBuilder(){
 locationRequest++;
 draftLayer.clearLayers();
 draft.reference?.remove();
 $('branch-control').hidden=true;
 draft=null;
 document.body.classList.remove('building');
 $('builder-head').hidden=$('builder-tools').hidden=true;
 overlay.addTo(map);
 if(marker)marker.addTo(map);
 map.invalidateSize({pan:false});
}
$('cancel-build').onclick=()=>{
 const {center,zoom}=draft;
 closeBuilder();
 map.setView(center,zoom,{animate:false});
 if(remix){
  previewRemix();
  $('edit-path').focus();
  return;
 }
 $('mapstate').textContent=start?'Start selected':'Choose your start';
 $('build-route').focus();
};
$('finish-build').onclick=()=>{
 const {stops,displayUnit}=draft;
 const points=stops.flatMap(stop=>stop.line||[]);
 const distance=lengthOf(points);
 const credit=stops.some(stop=>stop.line&&stop.direct)?'Includes straight-line segments':
  draft.target?'Based on a previous run':'Pedestrian paths';
 closeBuilder();
 choose(points[0],'Custom start');
 unit=displayUnit;
 searchShape='custom';
 options=[{name:'Custom route',kind:'Custom route',shape:'custom',credit,fromStart:0,points,distance}];
 render();
 $('status').textContent='Custom route · '+fmt(distance);
 $('mapstate').textContent='Custom route';
 $('map').scrollIntoView({block:'center'});
};
function localLinks(p,items,failed){
 const block=$('sources');block.replaceChildren(el('h3','Local running sources'));
 block.append(el('p',failed?'Live map lookup unavailable. Nearby parkrun venues are listed when available.':items.length?items.length+' nearby running venues.':'No nearby running courses or tracks found in the map data.'));
 block.append(link('parkrun event directory · Nov 2026','https://www.parkrun.com/events/'));items.slice(0,4).forEach(e=>block.append(link(e.name,e.url)));
 block.append(link('Strava heatmap','https://www.strava.com/maps/global-heatmap?sport=Run#14/'+p[0]+'/'+p[1]),link('Nearby running clubs','https://www.google.com/maps/search/running+club/@'+p.join(',')+',14z'));
}
function show(i){overlay.clearLayers();const o=options[i];
 if(remix){
  L.polyline(remix.source.points,{color:'#855421',weight:4,dashArray:'5 7',interactive:false}).addTo(overlay);
 }
 L.polyline(o.points,{color:'#fff',weight:9}).addTo(overlay);const line=L.polyline(o.points,{color:'#247849',weight:5}).addTo(overlay);const bounds=line.getBounds();
 if(remix)bounds.extend(L.latLngBounds(remix.source.points));
 map.fitBounds(bounds,{padding:[25,25],maxZoom:17,animate:!remix});
 if(o.turn)L.circleMarker(o.turn,{radius:7,color:'#754918',fillColor:'#ffc479',fillOpacity:1}).bindTooltip('Turnaround').addTo(overlay);
 if(o.shape==='custom')L.circleMarker(o.points.at(-1),{radius:6,color:'#163a31',fillColor:'#fff',fillOpacity:1}).bindTooltip('Finish').addTo(overlay);else if(o.kind)L.circleMarker(o.points[0],{radius:6,color:'#247849'}).bindTooltip('Course start').addTo(overlay);else if((o.shape||searchShape)==='back')L.circleMarker(o.points[(o.points.length-1)/2],{radius:6,color:'#754918',fillColor:'#ffc479',fillOpacity:1}).bindTooltip('Turnaround').addTo(overlay);marker.bringToFront();Array.from($('routes').children).forEach((n,j)=>{n.classList.toggle('active',i===j);n.firstChild.setAttribute('aria-pressed',String(i===j))})}
function routeTitle(o,i){return o.name||(fmt(o.distance)+((o.shape||searchShape)==='back'?' out & back':' loop'))}
function xmlText(t){return String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function routeFile(points,index,title,credit=''){
 const track=points.map(([lat,lon])=>'<trkpt lat="'+lat+'" lon="'+lon+'"/>').join('');
 const name=xmlText('Run Atlas · '+(title||'Route '+(index+1)));
 const gpx='<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Run Atlas" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>'+name+'</name>'+ (credit?'<desc>'+xmlText(credit)+'</desc>':'')+'</metadata><trk><name>'+name+'</name><trkseg>'+track+'</trkseg></trk></gpx>';
 return new File([gpx],'run-atlas-'+(index+1)+'.gpx',{type:'application/gpx+xml'});
}
// Google encoded polyline (5 decimals), dropping points under 3 m apart, so the whole route fits in a link
function encodePoly(points){let out='',pa=0,po=0,last=null;const put=v=>{v=v<0?~(v<<1):v<<1;while(v>=32){out+=String.fromCharCode((32|(v&31))+63);v>>=5}out+=String.fromCharCode(v+63)};
 points.forEach(([lat,lon],k)=>{if(last&&k<points.length-1&&Math.hypot((lat-last[0])*111195,(lon-last[1])*111195*Math.cos(lat*Math.PI/180))<3)return;last=[lat,lon];const a=Math.round(lat*1e5),o=Math.round(lon*1e5);put(a-pa);put(o-po);pa=a;po=o});return out}
// Opens the route in Tripace Pro for turn-by-turn voice directions; without Tripace Pro (or an older one) Chrome opens its Play page instead
function tripaceLink(points,title){
 return 'intent://route?n='+encodeURIComponent('Run Atlas · '+title)+'&p='+encodeURIComponent(encodePoly(points))
  +'#Intent;scheme=tripace;package=app.tripace;S.browser_fallback_url='+encodeURIComponent('https://play.google.com/store/apps/details?id=app.tripace')+';end';
}
const isAndroid=/Android/i.test(navigator.userAgent);
const conventionCourses=conventionRoutes.map(route=>{
 const outward=route.line||decode(route.shape);
 const line=outward.concat(outward.slice(0,-1).reverse());
 return {city:route.city,mapIds:route.mapIds,venue:route.venue,line,name:route.dest+' out & back',kind:'Planned from '+route.venue,credit:'Local running guide',url:route.source};
});
const citySelect=$('convention-city');
for(const city of [...new Set(conventionCourses.map(course=>course.city))].sort()){
 citySelect.add(new Option(city,city));
}
citySelect.onchange=()=>{
 const city=citySelect.value;
 const routes=conventionCourses.filter(course=>course.city===city);
 if(!routes.length)return;
 const first=routes[0];
 choose(first.line[0],first.venue);
 unit=$('unit').value;
 options=routes.map(course=>({...course,fromStart:meters(first.line[0],course.line[0]),points:course.line,distance:lengthOf(course.line)}));
 render();
 $('status').textContent=city+' · planned pedestrian routes. Check current crossings and access.';
 $('routes').scrollIntoView({behavior:'smooth',block:'nearest'});
 citySelect.value='';
};
function parseRunRequest(text){
 const distance=text.match(/\b(\d+(?:\.\d+)?)\s*[- ]?\s*(kilomet(?:er|re)s?|km|k|miles?|mi)\b/i);
 const place=text.match(/\b(?:starting (?:at|from)|from|near)\s+(.+)$/i);
 if(!distance)return null;
 const unit=/^(k)/i.test(distance[2])?'km':'mi';
 const value=Number(distance[1]);
 const meters=value*(unit==='mi'?1609.344:1000);
 if(meters<500||meters>42200)return null;
 return {value,unit,shape:/out[\s-]*(?:and|&)[\s-]*back/i.test(text)?'back':'loop',place:place?.[1].trim()};
}
$('request-run').onsubmit=async event=>{
 event.preventDefault();
 const request=parseRunRequest($('run-request').value);
 const status=$('request-status');
 if(!request){status.textContent='Enter a distance between 0.5 and 42.2 km (or the equivalent in miles).';return}
 clearResults();
 $('distance').value=request.value;
 $('unit').value=request.unit;
 document.querySelector('[name=shape][value='+request.shape+']').checked=true;
 const search=()=>{status.textContent='';$('planner').requestSubmit()};
 if(request.place){
  $('place').value=request.place;
  status.textContent='Choose the matching starting address below to begin your search.';
  await lookup(search);
 }else if(start){search()}else{status.textContent='Select a starting point below, then tap Find running routes.'}
};
const savedKey='runatlas.saved.routes.v1';
function readSaved(){return JSON.parse(localStorage.getItem(savedKey)||'[]')}
function listSaved(){
 const list=$('saved-list');list.replaceChildren();
 const picker=$('source-list');
 picker.replaceChildren(new Option('Choose saved route…',''));
 try{
  const records=readSaved();
  picker.hidden=!records.length;
  if(!records.length)list.append(el('p','Routes you save on this device appear here.'));
  for(const item of records){
   const amount=item.route.distance/(item.unit==='mi'?1609.344:1000);
   picker.add(new Option(item.route.name+' · '+amount.toFixed(2)+' '+item.unit,item.id));
   const row=el('p'),open=el('button',item.route.name+' · '+(item.route.distance/1000).toFixed(1)+' km'),remove=el('button','Remove');
   open.onclick=()=>{
    choose(item.start,item.label);unit=item.unit;searchShape=item.shape;
    options=[item.route];render();$('status').textContent='Saved route';$('map').scrollIntoView({block:'center'});
   };
   remove.onclick=()=>{
    try{localStorage.setItem(savedKey,JSON.stringify(readSaved().filter(r=>r.id!==item.id)));listSaved();if(options.length)render()}
    catch{list.append(el('p','Could not update saved routes on this device.'))}
   };
   row.append(open,remove);list.append(row);
  }
 }catch{list.append(el('p','Saved routes are unavailable in this browser.'))}
}
function saveButton(o,title){
 const button=el('button','Save route');
 button.onclick=async()=>{
  const original=remix?.source===o;
  const label=original?title:$('chosen').textContent;
  const origin=(original?o.points[0]:start).slice();
  const shape=original?(o.shape||'custom'):searchShape;
  const displayUnit=unit;
  try{
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(o.points)));
   const id=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
   const records=readSaved();
   if(!records.some(r=>r.id===id)){
    const route={points:o.points,distance:o.distance,shape:o.shape,turn:o.turn,name:o.name||title+' · '+label,kind:o.kind,credit:o.credit,url:o.url,mapIds:o.mapIds,fromStart:o.fromStart,crossings:o.crossings,evidence:o.evidence?{name:o.evidence.name,url:o.evidence.url}:null};
    records.unshift({id,route,start:origin,label,shape,unit:displayUnit});
    localStorage.setItem(savedKey,JSON.stringify(records));
   }
   button.textContent='Saved on this device';listSaved();
  }catch{button.textContent='Could not save · download GPX instead'}
 };
 return button;
}
listSaved();
function parseGpx(text,filename){
 const doc=new DOMParser().parseFromString(text,'application/xml');
 if(doc.documentElement.localName!=='gpx')throw Error('Choose a valid GPX file.');
 const segments=Array.from(doc.getElementsByTagNameNS('*','trkseg'));
 const paths=segments.length?segments:Array.from(doc.getElementsByTagNameNS('*','rte'));
 if(paths.length!==1)throw Error('Choose a file with one continuous track or route.');
 const path=paths[0],tag=segments.length?'trkpt':'rtept';
 const points=Array.from(path.children).filter(n=>n.localName===tag).map(n=>{
  const lat=n.getAttribute('lat'),lon=n.getAttribute('lon');
  if(!lat?.trim()||!lon?.trim()||!Number.isFinite(+lat)||!Number.isFinite(+lon)||Math.abs(+lat)>90||Math.abs(+lon)>180)throw Error('The GPX contains invalid coordinates.');
  return [+lat,+lon];
 });
 const distance=lengthOf(points);
 if(points.length<2||!distance)throw Error('This file has no usable route path.');
 const parent=segments.length?path.parentNode:path;
 const name=Array.from(parent.children).find(n=>n.localName==='name')?.textContent.trim()||filename.replace(/\.gpx$/i,'');
 return {name,points,distance,fromStart:0,kind:'Imported GPX',credit:'Personal file'};
}
$('source-list').onchange=event=>{
 try{
  const record=readSaved().find(item=>item.id===event.target.value);
  if(record)startRemix(record.route,record.unit);
 }catch{$('source-error').textContent='Could not open the saved run.'}
 event.target.value='';
};
$('pick-track').onclick=()=>$('build-file').click();
$('build-file').onchange=$('import-gpx').onchange=async event=>{
 const file=event.target.files[0];if(!file)return;
 const build=event.target.id==='build-file';
 const request=++locationRequest;
 $('source-error').textContent='';
 try{
  if(file.size>12*1024*1024)throw Error('Choose a GPX file smaller than 12 MB.');
  const route=parseGpx(await file.text(),file.name);
  if(request!==locationRequest||draft||runningMap)return;
  if(build){startRemix(route,$('unit').value);return}
  choose(route.points[0],route.name);unit=$('unit').value;
  options=[route];render();$('status').textContent='Imported route · '+fmt(route.distance);
  $('import-status').textContent='Route opened. Select Save route to keep it.';
  $('map').scrollIntoView({block:'center'});
 }catch(error){$(build?'source-error':'import-status').textContent=error.message}
 finally{event.target.value=''}
};
function render(first=0){const root=$('routes');if(first===0)root.replaceChildren();options.slice(first).forEach((o,index)=>{const i=first+index;const card=el('div');card.className='card';const b=el('button',fmt(o.distance)+' · '+(o.name||'Route '+(i+1)));b.setAttribute('aria-pressed','false');b.onclick=()=>{show(i);$('map').scrollIntoView({behavior:'smooth',block:'center'})};card.append(b);
 const note=el('p');note.className='evidence';if(o.shape==='custom')note.textContent=o.credit;else if(o.kind){note.append(o.kind+' · starts '+fmt(o.fromStart)+' away · ',o.url?link(o.credit,o.url):(o.credit||''));}else if(o.evidence){note.append('Passes within 75 m of ',link(o.evidence.name,o.evidence.url))}else note.textContent='Pedestrian route · running activity unverified';card.append(note);for(const [j,id] of (o.mapIds||[]).entries()){card.append(link('Guide map on MapMyRun'+(o.mapIds.length>1?' '+(j+1):''),'https://www.mapmyrun.com/routes/view/'+id))}card.append(el('p',o.crossings==null?'Mapped crossing estimate unavailable':'Nearby mapped crossing visits: '+o.crossings));
 const title=routeTitle(o,i),file=routeFile(o.points,i,title,o.credit);
 if(isAndroid && o.credit!=='Tripace Pro' && tripaceLink(o.points,title).length<12000){const open=el('a','Open in Tripace Pro');open.className='tripace';open.href=tripaceLink(o.points,title);card.append(open)}
 const download=el('a','Download GPX');
 download.href='#';
 download.onclick=event=>{
  event.preventDefault();
  const url=URL.createObjectURL(file);
  const link=el('a');
  link.href=url;
  link.download=file.name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
 };
 if(navigator.share){
  const share=el('button','Share GPX');
  share.type='button';
  share.onclick=async()=>{
   const payload={files:[file]};
   const fallback='Use Download GPX, then open the file in Tripace Pro.';
   try{
    if(navigator.canShare && !navigator.canShare(payload)){ $('status').textContent=fallback; return; }
    await navigator.share(payload);
   }catch(error){if(error.name!=='AbortError')$('status').textContent=fallback}
  };
  card.append(share);
 }
 card.append(download,saveButton(o,title));
 if(!remix){
  const build=el('button','Build a run');
  build.type='button';
  build.className='use-track';
  build.onclick=()=>startRemix({...o,name:title},unit);
  card.append(build);
 }
 root.append(card)});if(first===0&&options.length)show(0)}
$('planner').onsubmit=async e=>{e.preventDefault();if(!start){$('chosen').textContent='Use GPS, search for a place, or tap Pick on map first.';return}
 clearResults();const id=run,p=start.slice();unit=$('unit').value;const target=+$('distance').value*(unit==='mi'?1609.344:1000);
 if(target<500||target>42200){$('status').textContent='Choose a distance from 0.5 to 42 km (0.32 to 26.2 mi).';return}
 searchShape=document.querySelector('[name=shape]:checked').value;setSearching(true);$('status').textContent='Looking for nearby running courses and tracks…';$('status').scrollIntoView({behavior:'smooth',block:'center'});
 const races=p[0]>24&&p[0]<47&&p[1]>122&&p[1]<147?json('./race-courses.json'):[];
 const [mapped,events,crossings,catalog,parkruns]=await Promise.allSettled([courses(p,target),json('./events.json'),mappedCrossings(p,target),races,target>=3500&&target<=8100?json('./parkrun-courses.json'):null]);
 const failed=mapped.status==='rejected';
 const items=mapped.status==='fulfilled'?mapped.value:[];
 if(events.status==='fulfilled')for(const [name,lat,lon,url] of events.value){
  const closest=[lat,lon];if(meters(p,closest)<Math.min(12000,target/2+1500))items.push({closest,points:[closest],name:name+' start',url});
 }
 items.sort((a,b)=>meters(p,a.closest)-meters(p,b.closest));if(id!==run)return;localLinks(p,items,failed);
 const anchor=items.find(x=>meters(p,x.closest)>100&&meters(p,x.closest)<target*.6)?.closest;
 const initial=anchor?Math.atan2((anchor[1]-p[1])*Math.cos(p[0]*rad),anchor[0]-p[0]):Math.PI/5;
 const recorded=(catalog.value||[]).map(r=>({name:r.name,line:r.points,url:r.source,credit:'kekomat · CC0 GPX',kind:'Recorded race track'}));
 const entries=(parkruns.value?.routes||[]).map(r=>({...r,line:r.points,credit:'© OpenStreetMap contributors · ODbL'})).concat(items,recorded,searchShape==='back'?conventionCourses:[]);
 const community=nearbyCourses(p,target,entries,crossings.value);
 if(community.length){options=community;render();$('status').textContent='Showing nearby courses.'}
 routeSearch={point:p,target,shape:searchShape,items,crossings:crossings.value,angle:initial,scale:1,pending:[]};
 await searchRoutes(routeSearch,id,{community,entries});
};
moreRoutes.onclick=()=>{
 if(!routeSearch||busy)return;
 setSearching(true);
 $('status').textContent='Looking for more routes…';
 return searchRoutes(routeSearch,++run);
};
function routesOverlap(routeCells,otherCells){
 let shared=0;
 for(const cell of routeCells)if(otherCells.has(cell))shared++;
 return shared>0&&shared>=.72*Math.min(routeCells.size,otherCells.size);
}
async function searchRoutes(search,id,firstSearch){
 const {point,target,shape,items,crossings,pending}=search;
 const firstAngle=search.angle;
 let errors=0;
 for(let k=0;k<7;k++){
  if(id!==run)return;
  $('status').textContent=(firstSearch?'Checking route ':'Checking more routes · ')+(k+1)+' of 7';
  const angle=search.angle;
  search.angle=(angle+2.4)%(2*Math.PI);
  try{
   const route=await candidate(point,target,shape,angle,search.scale,items);
   if(id!==run)return;
   if(route){
    search.scale=Math.max(.55,Math.min(1.8,search.scale*target/route.distance));
    route.crossings=crossingVisits(route.points,crossings);
    pending.push(route);
   }
  }catch{if(id!==run)return;if(++errors>=3)break}
  if(k<6)await new Promise(resolve=>setTimeout(resolve,1100));
 }
 if(id!==run)return;
 const near=route=>Math.abs(route.distance-target)<=target*.22;
 if(firstSearch&&shape==='loop'&&!firstSearch.community.length&&!pending.some(near)){
  for(const turn of [0,2.4,4.8]){
   $('status').textContent='Looking for a shorter return path or an out-and-back alternative…';
   try{
    const route=await candidate(point,target,'back',firstAngle+turn,1,items);
    if(id!==run)return;
    if(route){
     route.shape='back';
     route.name=(route.name||'Pedestrian route')+' · out & back';
     route.crossings=crossingVisits(route.points,crossings);
     pending.push(route);
     if(near(route))break;
    }
   }catch{if(id!==run)return;errors++}
  }
 }
 if(firstSearch&&!firstSearch.community.length&&!pending.length){
  options=nearbyCourses(point,target,firstSearch.entries,crossings,true);
  render();
 }
 const deviation=route=>Math.abs(route.distance-target)/target;
 pending.sort((a,b)=>Number(near(b))-Number(near(a))||
  (!near(a)?deviation(a)-deviation(b):0)||
  (a.crossings??Infinity)-(b.crossings??Infinity)||
  Number(!!b.evidence)-Number(!!a.evidence)||deviation(a)-deviation(b));
 const first=options.length;
 const shown=firstSearch?[]:options.map(route=>route.cells||cells(route.points));
 while(pending.length&&options.length-first<3){
  const route=pending.shift();
  if(shown.some(other=>routesOverlap(route.cells,other)))continue;
  options.push(route);
  shown.push(route.cells);
 }
 const added=options.length-first;
 if(added)render(first);
 setSearching(false);
 moreRoutes.hidden=false;
 if(!firstSearch){
  $('status').textContent=added?'Found '+added+' more '+(added===1?'route.':'routes.'):
   errors>=3?'Pedestrian routing service unavailable. Retry in a moment.':'No additional distinct routes found this time.';
  return;
 }
 $('status').textContent=options.length?options.length+' option'+(options.length===1?'':'s')+' for your '+fmt(target)+' request. '+(options.some(near)?'':'Closest available distance: '+fmt(options.reduce((a,b)=>deviation(a)<deviation(b)?a:b).distance)+'. ')+(options.some(o=>o.shape==='back')?'Out-and-back alternatives are labeled. ':'')+'Check current access and crossings.':errors>=3?'Pedestrian routing service unavailable. Retry in a moment.':'No walkable path found from this start. Try a nearby trail entrance or street.';
}
for(const n of document.querySelectorAll('#distance,#unit,[name=shape]'))n.addEventListener('input',clearResults);
// Tripace Pro's "Run Atlas map" button during a workout opens #run=<encoded polyline>&n=<name>&u=<mi|km>:
// show that route and go straight to the running map. The link stays on this device (a #fragment is never sent to the server).
function openRunLink(){
 const h=new URLSearchParams(location.hash.slice(1)),poly=h.get('run');
 if(!poly)return;
 history.replaceState(null,'',location.pathname+location.search); // a reload, or the same link again, starts fresh
 let points;
 // decode() reads 6-decimal polylines; links use 5 decimals, like encodePoly
 try{
  // Each coordinate uses one or more 5-bit chunks ending in a low character.
  if(poly.length>100000||!/^([_-~]{0,5}[?-^][_-~]{0,5}[?-^])+$/.test(poly))throw Error();
  points=decode(poly).map(([a,o])=>[a*10,o*10]);
  if(points.length<2||points.some(([a,o])=>Math.abs(a)>90||Math.abs(o)>180)||!lengthOf(points))throw Error();
 }catch{
  $('from-workout').open=true;
  $('source-error').textContent='Could not read this route. Export the GPX from Tripace and import it here.';
  return;
 }
 const name=(h.get('n')||'Route from Tripace Pro').slice(0,120);
 if(runningMap)$('exit-run').click();
 if(draft)closeBuilder();
 if(h.get('build')==='1'){
  startRemix({name,points,distance:lengthOf(points),fromStart:0,kind:'Completed run',credit:'Tripace Pro'},h.get('u'));
  return;
 }
 choose(points[0],name);
 if(h.get('u')==='km'||h.get('u')==='mi'){$('unit').value=h.get('u');}
 unit=$('unit').value;
 options=[{name,points,distance:lengthOf(points),fromStart:0,kind:'From your Tripace Pro workout',credit:'Tripace Pro'}];
 render();
 $('status').textContent='Route from Tripace Pro · '+fmt(options[0].distance)+'. Tripace keeps tracking your workout.';
 $('start-run-map').click();
}

$('goal-unit').onchange=()=>{
 const oldScale=unit==='mi'?1609.344:1000;
 unit=$('unit').value=$('goal-unit').value;
 if($('goal').value){
  $('goal').value=($('goal').valueAsNumber*oldScale/(unit==='mi'?1609.344:1000)).toFixed(3);
 }
 previewRemix();
};
$('goal').oninput=previewRemix;
$('pattern').onchange=previewRemix;
$('reverse').onchange=previewRemix;
$('remix').onsubmit=event=>{
 event.preventDefault();
 if(options.length)$('map').scrollIntoView({block:'center'});
};
$('end-remix').onclick=()=>{
 const {source,label}=remix;
 const route=options[0]||source;
 choose(route.points[0],label);
 searchShape=route.shape||'custom';
 options=[route];
 render();
 $('mapstate').textContent='Route selected';
 $('status').textContent=fmt(route.distance);
 $('map').scrollIntoView({block:'center'});
};
$('edit-path').onclick=()=>{
 if(!remix||!options.length)return;
 const {source}=remix;
 const track=$('reverse').checked?source.points.slice().reverse():source.points;
 const target=options[0].distance;
 // Keep the first half for a shorter loop. For longer runs, continue
 // from the original finish. The remaining distance is visible while drawing.
 const points=target<remix.distance-1?shorten(track,target/2):track;
 beginDraft({points,target,original:track});
};
openRunLink();
addEventListener('hashchange',openRunLink);
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
