import {studio,soundscape} from './scene/showcase.js'
import {create} from './world.js'
import {createWindshieldRainOverlay} from './scene/atlas_fx.js'
import {createLabelRenderer,LAYER_NAMES,LAYER_HINTS} from './scene/atlas_labels.js'
import {createBrakeLabUI} from './scene/brake_lab_ui.js'
const drawRainFX=createWindshieldRainOverlay(1349)
const labelRenderer=createLabelRenderer()
const $=id=>document.getElementById(id),show=(id,v)=>$(id).hidden=!v,txt=(id,v)=>$(id).textContent=v
async function catalog(){
 try{return await (await fetch('catalog.json',{signal:AbortSignal.timeout(10000)})).json()}
 catch{txt('loading','Catalog unavailable.');show('reloadScene',true);$('reloadScene').onclick=()=>location.reload();throw Error('Catalog unavailable')}
}
const {list,assets}=await catalog()
const sequence=['zojila','agumbe','yamuna','atal','zuluk']
list.sort((a,b)=>sequence.indexOf(a.id)-sequence.indexOf(b.id))
let routeRequest,loadingRoute=false,ready=false
let c,path,profileData,world,serial=0,mode='menu',trace,results,opt,start,elapsed=0,intervals=[],previous=0,mapped=false
const replay=studio($,{
 getLayer:()=>labelRenderer.getLayer(),
 setLayer(idx){labelRenderer.setLayer(idx);syncLayerUI()},
 focusCamera(target){
  if(target==='peakTemp'){orbit.pitch=.38;orbit.yaw=-.35;orbit.zoom=.82}
  else if(target==='cue'){orbit.pitch=.52;orbit.yaw=.15;orbit.zoom=.95}
 }
})
const sound=soundscape($)
let tickCtx=null
function playBoundaryTick(kind){
 if($('audioBtn')?.getAttribute('aria-pressed')!=='true'||!window.AudioContext)return
 try{
  tickCtx??=new AudioContext()
  if(tickCtx.state==='suspended')tickCtx.resume()
  const now=tickCtx.currentTime,osc=tickCtx.createOscillator(),g=tickCtx.createGain()
  osc.type='sine';osc.frequency.setValueAtTime(kind==='clear'?540:310,now)
  g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.045,now+.008);g.gain.exponentialRampToValueAtTime(.0001,now+.07)
  osc.connect(g).connect(tickCtx.destination);osc.start(now);osc.stop(now+.08)
 }catch{}
}
const brakeLabUI=createBrakeLabUI({
 $,
 onLayerChange(idx){labelRenderer.setLayer(idx);syncLayerUI()},
 onSoundTick:playBoundaryTick,
 onCameraFocus(target){
  if(target==='peakTemp'){orbit.pitch=.38;orbit.yaw=-.35;orbit.zoom=.82}
  else if(target==='cue'){orbit.pitch=.52;orbit.yaw=.15;orbit.zoom=.95}
 }
})
let finishColor='#e93219'
for(const [name,hex] of Object.entries({'Canyon red':finishColor,'Glacier blue':'#198dc3','Pearl white':'#edece7','Graphite':'#404955','Saffron':'#f99b13'})){
 const btn=document.createElement('button')
 btn.title=name;btn.setAttribute('aria-label',name);btn.style.setProperty('--paint',hex)
 btn.setAttribute('aria-pressed',String(hex===finishColor))
 if(hex===finishColor)txt('paintName',name)
 btn.onclick=()=>{
  $('paints').querySelector('[aria-pressed=true]').setAttribute('aria-pressed','false')
  btn.setAttribute('aria-pressed','true');txt('paintName',name)
  finishColor=hex;world?.repaint?.(hex)
 }
 $('paints').append(btn)
}
let intro=0
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const orbit={yaw:0,pitch:0,zoom:1}
let drag=null
const fmt=(v,u='')=>v==null?'—':v.toFixed(1)+u
function resetOrbit(){orbit.yaw=0;orbit.pitch=0;orbit.zoom=1;drag=null}
function syncLayerUI(){
 const cur=labelRenderer.getLayer()
 const next=(cur+1)%LAYER_NAMES.length
 txt('layerBtn',LAYER_NAMES[next]+' →')
 txt('layerHint',LAYER_HINTS[cur])
 brakeLabUI.syncLayerPills(cur)
}
function options(id,items){$(id).replaceChildren(...items.map((label,i)=>new Option(label,i)))}
function settings(){
 return {engine:'atlas',id:c.id,mapped,vehicle:$('vehicle').value,variant:$('variant').selectedIndex,clear:!!$('weather').selectedIndex,hard:!!$('speed').selectedIndex,brake:null}
}
function rebuild(reuse=false){
 paint=0
 if(reuse&&world&&world.attach){
  opt=settings();trace=run(c,profileData,opt)
  world.attach($(mode==='menu'?'preview':'view'))
  intervals=[];previous=0
  return
 }
 world?.dispose();world=null
 opt=settings()
 trace=run(c,profileData,opt)
 txt('skyName',$('weather').selectedOptions[0].text)
 txt('sightName',Math.round(trace.frames[0].sight)+' m initial sight')
 ready=false;$('launch').disabled=true;show('reloadScene',false)
 const tier=$('quality').selectedIndex
 txt('tier',['Adaptive resolution · 1K shadows','Contact AO · 2K shadows · 2× MSAA','70% scale · simplified weather','Scattering · 4K shadows · 4× MSAA','1.5× minimum scale · 4K shadows · 4× MSAA'][tier])
 $('film').disabled=tier===2
 const version=serial
 const current=world=create(c,path,opt,assets,$(mode==='menu'?'preview':'view'),tier,msg=>{if(version===serial)txt('loading',msg)},$('film').checked)
 current.repaint?.(finishColor)
 show('paints',!!current.repaint)
 current.ready.then(msg=>{
  if(world!==current||serial!==version)return
  show('paints',!!current.repaint?.(finishColor))
  if(msg?.startsWith('2D')){$('film').disabled=true;txt('tier','Schematic view')}
  ready=true;$('launch').disabled=false;txt('loading',msg||'Ready');show('reloadScene',!!msg)
 }).catch(()=>{if(world===current&&serial===version){txt('loading','Preparation failed. Retry or choose Low.');show('reloadScene',true)}})
 intervals=[];previous=0
}
async function select(r,keep=false){
 const n=++serial
 routeRequest?.abort();routeRequest=new AbortController()
 loadingRoute=true;ready=false;txt('loading','Loading route…')
 show('reloadScene',false);$('reloadScene').onclick=()=>select(r,keep||r===c)
 try{
 $('launch').disabled=true
 const url=mapped?'api/mapped/'+r.id+'.json':r.route
 const raw=await (await fetch(url,{signal:AbortSignal.any([routeRequest.signal,AbortSignal.timeout(10000)])})).json(),data=mapped?raw.route:raw
 if(n!==serial)return
 c=r;path=data;profileData=data.map(p=>[p.grade,p.k])
 $('source').href=url;show('credit',mapped)
 if(mapped){
  const x=data.map(p=>p.x),y=data.map(p=>-p.y)
  const left=Math.min(...x),top=Math.min(...y),w=Math.max(...x)-left,h=Math.max(...y)-top
  const scale=106/Math.max(w,h)
  for(const p of data)p.plan=[60+scale*(p.x-left-w/2),60+scale*(-p.y-top-h/2)]
  $('plan').innerHTML='600 m　↑ N<svg viewBox="0 0 120 120"><polyline fill="none" stroke="#96bcd1" stroke-width="2" points="'+data.map(p=>p.plan.join(',')).join(' ')+'"/><circle id="cursor" r="4" fill="#ffc06a"/></svg>Mapped road'
 }
 $('alignment').setAttribute('aria-pressed',String(mapped))
 txt('alignment',mapped?'Mapped road　→　Show Blender scene':'Blender scene　→　Show mapped road')
 document.querySelectorAll('.pin').forEach((b,i)=>b.classList.toggle('on',list[i]===c))
 txt('region',c.region+'　/　'+c.lat.toFixed(2)+'° N')
 txt('title',c.name)
 intro=performance.now()
 $('menu').dataset.road=c.id
 txt('routeIndex','0'+(list.indexOf(c)+1)+' / 05')
 const icon=d=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'
 $('facts').innerHTML='<span>'+icon('M6 17a5 5 0 1 1 1-10 6 6 0 0 1 11 2 4 4 0 1 1 0 8H6M8 20l-1 2m5-2-1 2m5-2-1 2')+'<b id="skyName"></b></span><span>'+icon('M2 12Q12 -2 22 12Q12 26 2 12ZM15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0')+'<b id="sightName"></b></span>'
 if(innerWidth<=950)$('routes').scrollLeft=document.querySelector('.pin.on').offsetLeft-$('routes').offsetLeft
 if(!keep){
 options('variant',c.incidents);options('weather',[c.weather,'Improved visibility'])
 options('speed',[c.speed+' km/h',c.speed+10+' km/h · hard'])
 $('vehicle').value=c.vehicle
 }
 const h=Math.max(1,...data.map(p=>Math.abs(p.z)))
 $('profile').innerHTML='<svg viewBox="0 0 600 36" preserveAspectRatio="none"><path d="M0 36 L'+data.map(p=>p.s+' '+(2-30*p.z/h)).join(' L')+' V36Z" fill="#253e50" stroke="#88aec2" stroke-width="2"/></svg>600 m　 /　 '+fmt(data.at(-1).z,' m')+' relative elevation · estimated'
 txt('note',(mapped?'OSM alignment · estimated grades. ':'Illustrative scene. ')+(c.temperature>100?'Short descent · preheated to '+c.temperature+' °C. Automatic brake pulses. ':'')+'Space applies full brakes. Hypothetical incident and conditions. No real-world safety threshold.')
 loadingRoute=false;rebuild()
 }catch(e){if(n===serial){txt('loading','Scene unavailable. Retry or select another road.');show('reloadScene',true)}}
}
$('alignment').onclick=()=>{if(c){mapped=!mapped;select(c,true)}}
list.forEach((r,i)=>{
 const card=document.createElement('button')
 card.className='pin';card.innerHTML='<em>0'+(i+1)+'</em><span>'+r.name+'</span>'
 card.style.setProperty('--frame','url("scene/cards/'+r.id+'.jpg")')
 card.onclick=()=>select(r);$('routes').append(card)
 const b=document.createElement('button');b.textContent=r.name
 b.style.left=((r.lon-66.275)*18.173/6)+'%';b.style.top=((38.220-r.lat)*19.600/6.4)+'%'
 b.onclick=()=>{$('locator').close();select(r)};$('map').append(b)
})
$('mapBtn').onclick=()=>$('locator').showModal()
$('closeMap').onclick=()=>$('locator').close()
$('menu').onchange=()=>{if(c&&!loadingRoute)rebuild()}
function launch(){
 if(!ready)return
 sound.unlock();replay.reset();brakeLabUI.onReset();$('p6ImpactFlash')?.classList.remove('active');serial++;results=null;mode='drive';elapsed=0;resetOrbit()
 $('drive').classList.remove('orbiting','dragging')
 show('menu',false);show('drive',true);show('report',false);show('details',false);show('brake',true);show('cab',true);show('hud',true)
 $('detailsBtn').setAttribute('aria-expanded','false');txt('detailsBtn','Details ▴')
 txt('brake','BRAKE　 /　 SPACE')
 rebuild(true);start=performance.now()
 show('plan',mapped)
 $('cab').classList.toggle('truck',opt.vehicle==='truck')
 $('cab').dataset.vehicle=opt.vehicle
}
$('launch').onclick=$('retry').onclick=launch
function brake(){
 if(mode!=='drive'||opt.brake!==null)return
 opt.brake=Math.min((performance.now()-start)/1000,trace.summary.end)
 trace=run(c,profileData,opt);txt('brake','BRAKING')
}
$('brake').onpointerdown=brake;$('brake').onclick=brake
function back(){
 if(mode==='menu')return
 sound.stop();replay.reset();brakeLabUI.onReset();$('p6ImpactFlash')?.classList.remove('active');serial++;mode='menu';resetOrbit();$('drive').classList.remove('orbiting','dragging')
 show('plan',false);show('menu',true);show('drive',false);rebuild(true)
}
$('back').onclick=back
$('layerBtn').onclick=()=>{labelRenderer.nextLayer();syncLayerUI()}
$('detailsBtn').onclick=()=>{
 const open=$('details').hidden
 if(open&&!$('lab').hidden)$('labBtn').click()
 show('details',open)
 $('detailsBtn').setAttribute('aria-expanded',String(open))
 txt('detailsBtn',open?'Details ▾':'Details ▴')
}
window.onkeydown=e=>{
 if(e.code==='Space'&&mode==='drive'){e.preventDefault();brake()}
 if(e.code==='KeyL'&&mode==='report'&&!e.target.closest('input,select')){labelRenderer.nextLayer();syncLayerUI()}
 if(e.code==='KeyB'&&mode==='report'&&!e.target.closest('input,select')){$('labBtn').click()}
 if((e.code==='ArrowLeft'||e.code==='ArrowRight')&&mode==='report'&&!e.target.closest('input,select')){
  e.preventDefault()
  const step=(e.shiftKey?.025:.1)*(e.code==='ArrowRight'?1:-1)
  const tl=$('timeline')
  tl.value=Math.max(0,Math.min(+tl.max,+tl.value+step))
  tl.dispatchEvent(new Event('input'))
 }
 if(e.code==='Escape')back()
 if(e.code==='Space'&&mode==='report'&&!e.target.closest('button,select,input')){e.preventDefault();$('playTrace').click()}
}
// Interactive orbit + zoom in reconstruction view
addEventListener('pointerdown',e=>{
 if(mode!=='report'||e.button!==0)return
 if(e.target.closest('.report-dock,.report-top,#details,button,select,input,a'))return
 replay.manual()
 drag={x:e.clientX,y:e.clientY,yaw:orbit.yaw,pitch:orbit.pitch}
 $('drive').classList.add('dragging')
})
addEventListener('pointermove',e=>{
 if(!drag||mode!=='report')return
 const w=Math.max(320,innerWidth),h=Math.max(320,innerHeight)
 orbit.yaw=drag.yaw-(e.clientX-drag.x)*4.2/w
 orbit.pitch=Math.max(-.35,Math.min(.78,drag.pitch+(e.clientY-drag.y)*2.4/h))
})
for(const ev of ['pointerup','pointercancel','blur'])addEventListener(ev,()=>{
 if(drag){drag=null;$('drive').classList.remove('dragging')}
})
addEventListener('wheel',e=>{
 if(mode!=='report')return
 if(e.target.closest('.report-dock,.report-top,#details,select'))return
 e.preventDefault()
 replay.manual()
 orbit.zoom=Math.max(.45,Math.min(2.2,orbit.zoom*Math.exp(e.deltaY*.0011)))
},{passive:false})
addEventListener('dblclick',e=>{
 if(mode!=='report'||e.target.closest('.report-dock,.report-top,#details,button,select,input'))return
 replay.manual();resetOrbit()
})
$('diag').onclick=()=>show('perf',$('perf').hidden)
$('export').onclick=()=>{
 const a=document.createElement('a')
 a.download=c.id+'-'+opt.vehicle+'.csv'
 a.href=URL.createObjectURL(new Blob([csv(trace)],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
const outcome=r=>r.unresolved?'Unresolved after stop':r.hit?(r.stopTime!=null?'Contact after stop':'Contact')+' · '+fmt(r.impact,' km/h relative'):r.passed?'Passed without contact':r.stopped?'Stopped · '+(r.minimum!=null&&r.minimum<.1?r.minimum.toFixed(3)+' m min gap':fmt(r.minimum,' m min gap')):'Trace limit · still moving'
function finish(){
 mode='report';show('report',true);show('hud',false);show('details',false)
 $('detailsBtn').setAttribute('aria-expanded','false');txt('detailsBtn','Details ▴')
 $('drive').classList.add('orbiting')
 labelRenderer.setLayer(0);syncLayerUI()
 results=compare(c,profileData,opt)
 const n=serial,r=trace.summary
 txt('outcome',outcome(r))
 $('outcome').classList.toggle('hit',!!r.hit)
 $('outcome').classList.toggle('clear',!r.hit&&(r.stopped||r.passed))
 const cues=[
  r.pressure==null?'No emergency pressure before the trace ended.':'Emergency pressure began at '+fmt(r.pressure,' m')+'.',
  r.contacts?'Traffic struck the queue in sequence.':'',
  trace.frames.some(f=>f.over)?'Bend demand exceeded grip. The model holds the lane and leaves no braking grip on those steps.':'',
  c.temperature>100?'Heat reduced available brake capacity to '+Math.round(100*Math.min(...trace.frames.map(f=>f.fade)))+'% at peak temperature.':'',
  c.portal&&r.distance>=90?'Snow reduced grip at 90 m. Glare shortened sight for 38 m.':'',
  r.reveal?'The first hazard cue appeared at '+fmt(r.reveal.s,' m')+'.':''
 ]
 txt('lesson',cues.filter(Boolean).join(' '))
 const reaction=r.pedal==null||!r.reveal?'—':r.pedal<r.reveal.s?'early':fmt(r.pedal-r.reveal.s,' m')
 txt('summary',(r.stopped?'Stop':'Travel')+' '+fmt(r.distance,' m')+' · Reaction '+reaction+' · From pressure '+fmt(r.pressure==null?null:r.distance-r.pressure,' m')+' · Traffic contacts '+r.contacts+' · Payload '+r.payload+' kg')
 const updateRange=()=>{$('timeline').max=replayEnd(trace,results[1+$('compare').selectedIndex])}
 $('compare').onchange=updateRange;updateRange();$('timeline').value=r.end
 replay.begin(trace,results,opt,c,profileData,orbit,resetOrbit)
 brakeLabUI.onFinish(c,profileData,opt,trace)
 txt('server','Local simulation')
 fetch('/analyse',{method:'POST',body:JSON.stringify(opt),headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(4000)}).then(async response=>{
  if(!response.ok)return
  const data=await response.json()
  const rt=response.headers.get('x-whiteout-runtime')
  const aws=location.protocol==='https:'&&rt==='aws-lambda'
  const sam=rt==='sam-local'
  const badge=aws?'AWS backend verified':sam?'SAM local verified':location.hostname==='127.0.0.1'||location.hostname==='localhost'?'Local API verified':'API verified · host unknown'
  if(serial===n)txt('server',JSON.stringify(data)===JSON.stringify(results.map(a=>a.summary))?badge+' · 7 traces':'API mismatch · local replay')
 }).catch(()=>{})
}
let paint=0
function frame(now){
 requestAnimationFrame(frame)
 if(!world)return
 if(mode==='menu'&&now-paint<(reduced.matches?150:30))return
 paint=now
 if(mode==='drive'&&previous){intervals.push(now-previous);if(intervals.length>180)intervals.shift()}
 previous=now
 if(!$('perf').hidden){
  const mb=performance.getEntriesByType('resource').reduce((s,x)=>s+x.transferSize,0)/1048576
  txt('perf',world.info()+'\n'+fmt(intervals.reduce((s,x)=>s+x,0)/Math.max(1,intervals.length),' ms mean')+' • '+fmt(1000/([...intervals].sort((a,b)=>b-a)[Math.floor(intervals.length*.01)]||Infinity),' fps p99')+' • '+fmt(mb,' MiB session transfer'))
 }
 if(mode==='menu'){
  const t=reduced.matches?0:Math.max(0,now-intro)*.001
  const pose=sample(trace,Math.min(1.8,trace.summary.end))
  world.draw({...pose,t},.5,null,true,{pan:Math.sin(t*.28),dolly:Math.sin(t*.22)});return
 }
 elapsed=Math.max(0,(now-start)/1000)
 const end=trace.summary.end
 if(mode==='drive'&&elapsed>=end){
  mode='lift';show('brake',false)
  if(trace.summary.hit&&!reduced.matches){
   const fl=$('p6ImpactFlash')
   if(fl){fl.classList.add('active');setTimeout(()=>fl.classList.remove('active'),340)}
  }
 }
 const liftDur=reduced.matches?.4:1.95
 const u=Math.min(1,Math.max(0,(elapsed-end)/liftDur)),lift=u*u*(3-2*u)
 if(lift===1&&mode==='lift')finish()
 if(mode==='report')replay.tick(now)
 const raw=+$('timeline').value
 const scrub=mode==='report'&&Math.abs(raw-+$('timeline').max)<1e-6?replayEnd(replay.actual(),replay.other()):raw
 const pair=mode==='report'?replayPair(replay.actual(),replay.other(),scrub):null
 const f=pair?.actual||sample(trace,elapsed)
 if(mapped){
  const [x,y]=path[Math.round(f.s)].plan
  $('cursor').setAttribute('cx',x);$('cursor').setAttribute('cy',y)
 }
 let alt=null,altSummary=null,altTrace=null,compareLabel=''
 if(mode==='report'){
  const other=replay.other()
  altTrace=other
  alt=pair.alternative
  altSummary=other.summary
  compareLabel=replay.label()
  txt('alt',(alt.v*3.6).toFixed(2)+' km/h'+(scrub>=other.summary.end?' · held':' · final outcome')+' · '+outcome(other.summary)+' · '+fmt(other.summary.distance,' m travel')+' · '+fmt(Math.abs(f.s-alt.s),' m separation'))
  $('timeline').setAttribute('aria-valuetext',pair.t.toFixed(3)+' seconds')
  brakeLabUI.updateLiveStats($('stats'),pair,f,end)
  if(!$('lab').hidden)brakeLabUI.drawTelemetry(pair.t)
 }
 show('cab',lift<.15&&!world.hasCab?.())
 if(mode==='report')$('stats').title=$('stats').textContent
 $('rim').style.transform='rotate('+Math.max(-55,Math.min(55,f.k*1900))+'deg)'
 txt('dial',Math.round(f.v*3.6))
 $('needle').setAttribute('transform','rotate('+f.v*3.6*1.45+' 264 211)')
 $('glare').style.opacity=c.portal&&f.s>=90?(1-lift)*Math.max(0,.78-(f.s-90)/42):0
 const rc=$('rainfx')
 if(rc){
  const showRain=!(world.glass&&world.hasWipers?.())&&c.id==='agumbe'&&!opt.clear&&lift<.14&&mode!=='menu'
  if(showRain){
   const rw=innerWidth,rh=innerHeight
   if(rc.width!==rw||rc.height!==rh){rc.width=rw;rc.height=rh}
   const rctx=rc.getContext('2d')
   rctx.clearRect(0,0,rw,rh)
   rctx.save()
   if(world.hasCab?.()){rctx.beginPath();rctx.rect(0,rh*.16,rw*.85,rh*.5);rctx.clip()}
   drawRainFX(rctx,rw,rh,f.t,f.v*3.6,true,world.hasWipers?.())
   rctx.restore()
  }else if(rc.width&&rc.height){
   rc.width=0;rc.height=0
  }
 }
 if(mode==='drive'){
  const hazard=trace.summary.reveal&&f.t>=trace.summary.reveal.t
  txt('speedNow',Math.round(f.v*3.6))
  txt('situation',(hazard?'HAZARD':c.name)+(f.p>0?' · BRAKING':''))
  txt('instruments','Brakes '+Math.round(f.temp)+' °C  ·  Sight '+Math.round(f.sight)+' m')
  $('hud').classList.toggle('alarm',!!hazard)
  $('velocity').style.setProperty('--speed',Math.min(100,f.v*3)+'%')
 }
 if(mode==='drive')sound.update(f,c,opt);else sound.stop()
 const labState=brakeLabUI.getState()
 orbit.lab=mode==='report'&&!$('lab').hidden
 orbit.labPanel=orbit.lab&&labState.open
 orbit.lab3d=(mode==='report'||mode==='lift')?{mode,lift,f,alt,trace,altTrace,analysis:labState.analysis,layer:labelRenderer.getLayer()}:null
 world.draw(f,lift,alt,false,mode==='report'||mode==='lift'?orbit:null)
 labelRenderer.draw($('labels'),{mode,lift,world,f,clock:pair?.t,alt,altSummary,compareLabel,trace,c,opt,vehiclesMap:vehicles,labOpen:orbit.labPanel,guided:!!$('debrief')?.hasAttribute('data-guided'),analysis:labState.analysis})
}
await select(list.find(r=>r.id==='zojila'))
requestAnimationFrame(frame)
