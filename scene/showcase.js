// Local exploration never mutates the seven verified summaries or the recorded pedal.
import {investigate} from './investigate.js'
import {createDebrief} from './debrief.js'
export function studio($,hooks={}){
 const timeline=$('timeline'),pedal=$('pedalTime'),button=$('playTrace')
 let trace,runs,options,road,path,orbit,resetOrbit,custom,playing=false,previous=0,rate=0,angle=0
 const rates=[1,.5,.25,2],angles=['Orbit','Overhead','Track','Director']
 let guided,watched,guidedLabel='',guidedStart=0,savedLayer=null
 const other=()=>custom||guided||runs[1+$('compare').selectedIndex]
 const actual=()=>watched||trace
 const story=createDebrief($,comparison=>{
  playback(false)
  guided=watched=null;guidedLabel='';guidedStart=0
  if(comparison){
   const {input,start}=comparison
   if(savedLayer===null&&hooks.getLayer)savedLayer=hooks.getLayer()
   if(comparison.layer!=null&&hooks.setLayer)hooks.setLayer(comparison.layer)
   guided=AtlasLab.model(road,path,{...options,...input},input.speed).at(input.brake,false)
   watched=AtlasLab.model(road,path,options,trace.summary.speed).at(options.brake,false)
   guidedLabel=comparison.shortLabel||'Experiment'
   guidedStart=start
   timeline.max=replayEnd(watched,guided)
   timeline.value=start
   playback(!matchMedia('(prefers-reduced-motion: reduce)').matches)
  }else{
   if(savedLayer!==null&&hooks.setLayer){hooks.setLayer(savedLayer);savedLayer=null}
   timeline.max=replayEnd(trace,other())
   timeline.value=trace.summary.end
  }
 },t=>{playback(false);timeline.value=t},{
  focus(t,layer,camera){
   playback(false)
   if(layer!=null&&hooks.setLayer)hooks.setLayer(layer)
   if(Number.isFinite(t))timeline.value=Math.max(0,Math.min(+timeline.max,t))
   if(camera&&hooks.focusCamera)hooks.focusCamera(camera)
  },
  openLab(){$('labBtn')?.click()}
 })
 const lab=investigate(compute,t=>{playback(false);timeline.value=t})
 let presetModel,selected
 function playback(value){
  playing=value;previous=0
  button.textContent=playing?'Ⅱ Pause':'▶ Replay'
  button.setAttribute('aria-pressed',String(playing))
 }
 function manual(){angle=0;$('angle').textContent='Camera · Orbit'}
 function reset(){
  guided=watched=null;guidedLabel='';savedLayer=null;story.reset()
  lab.close()
  window.whiteoutLab.release()
  playback(false);custom=null;manual()
  $('lab').hidden=true;$('labBtn').setAttribute('aria-expanded','false')
  rate=0;$('rate').textContent='1×'
 }
 function summary(s){
  if(s.unresolved)return 'Unresolved'
  if(s.hit&&s.stopTime!=null)return s.impact.toFixed(1)+' km/h after stop'
  if(s.hit)return s.impact.toFixed(1)+' km/h impact'
  if(s.passed)return 'Passed clear'
  if(s.stopped)return s.minimum==null?'Stopped':s.minimum.toFixed(s.minimum<.1?3:1)+' m clear'
  return 'Trace ended in motion'
 }
 function delays(model){
  const cue=model.cue,box=$('delays')
  box.replaceChildren()
  if(cue==null)return
  for(const dt of [.25,.5,1,1.5,2]){
   const brake=cue+dt
   if(brake>model.coast.end)break
   const btn=document.createElement('button')
   const result=model.at(brake).summary
   btn.dataset.at=brake
   btn.innerHTML='<strong>+'+dt+' s</strong> '+summary(result)
   btn.classList.toggle('hit',result.hit)
   btn.onclick=()=>window.whiteoutLab.select({reaction:dt})
   box.append(btn)
  }
 }
 function compute(point,model){
  playback(false)
  selected=point
  const {brake}=point
  pedal.max=Math.max(.025,model.coast.end)
  pedal.value=brake??model.coast.end
  if(presetModel!==model){delays(model);presetModel=model}
  for(const b of $('delays').children)b.setAttribute('aria-pressed',String(brake!==null&&Math.abs(+b.dataset.at-brake)<.000001))
  custom=point.result
  const end=replayEnd(trace,custom)
  timeline.max=end
  const cue=model.cue
  $('pedalRead').textContent=brake===null?'No pedal':brake.toFixed(3)+' s'
  $('change').textContent=cue==null?'No cue while coasting':brake===null?'No input before end':Math.abs(brake-cue).toFixed(2)+' s '+(brake>=cue?'after':'before')+' cue'
  const peak=Math.max(...[trace,custom].flatMap(r=>r.frames.map(f=>f.v)),1)
  const curve=(r,color)=>{
   const line=r.frames.map(f=>(800*f.t/end).toFixed(2)+','+(62-59*f.v/peak).toFixed(2)).join(' ')
   return '<polyline fill="none" stroke="'+color+'" stroke-width="2.3" vector-effect="non-scaling-stroke" points="'+line+'"/>'
  }
  const mark=(t,color)=>'<path d="M'+(800*t/end)+' 0v65" stroke="'+color+'" stroke-width="1.5" stroke-dasharray="4 3"/>'
  $('speedPlot').innerHTML=(cue==null?'':mark(cue,'#d7eaff'))+(brake===null?'':mark(brake,'#ffbb55'))+curve(trace,'#93deff')+curve(custom,'#ffbd59')
  $('verdict').innerHTML='<b>Recorded · '+summary(trace.summary)+'</b><span>Browser simulation</span><b>Experiment · '+summary(custom.summary)+'</b>'
 }
 $('labBtn').onclick=()=>{
  playback(false)
  const open=$('lab').hidden
  $('lab').hidden=!open;$('labBtn').setAttribute('aria-expanded',String(open))
  if(open){
   $('details').hidden=true;$('detailsBtn').setAttribute('aria-expanded','false');$('detailsBtn').textContent='Details ▴'
   const input=guided&&story.leave()
   guided=watched=null;guidedLabel=''
   if(savedLayer!==null&&hooks.setLayer){hooks.setLayer(savedLayer);savedLayer=null}
   lab.open(road,path,options,trace)
   if(input)window.whiteoutLab.select(input)
  }else{lab.close();custom=null;timeline.max=replayEnd(trace,other())}
 }
 pedal.oninput=()=>window.whiteoutLab.select({brake:Number(pedal.value)})
 $('playTrace').onclick=()=>{
  if(!playing&&(+timeline.value>=+timeline.max-.001||Math.abs(+timeline.value-trace.summary.end)<.001))timeline.value=guided?guidedStart:0
  playback(!playing)
 }
 $('rate').onclick=()=>{rate=(rate+1)%rates.length;$('rate').textContent=rates[rate]+'×'}
 $('cue').onclick=()=>{playback(false);timeline.value=trace.summary.reveal?.t??0}
 $('angle').onclick=()=>{
  angle=(angle+1)%angles.length
  resetOrbit()
  if(angle===1)Object.assign(orbit,{pitch:.73,yaw:.62,zoom:1.12})
  if(angle===2)Object.assign(orbit,{pitch:-.25,yaw:.45,zoom:.74})
  $('angle').textContent='Camera · '+angles[angle]
 }
 timeline.addEventListener('input',()=>playback(false))
 $('compare').addEventListener('change',()=>playback(false))
 $('speedPlot').onclick=e=>{
  const box=e.currentTarget.getBoundingClientRect()
  playback(false);timeline.value=+timeline.max*(e.clientX-box.left)/box.width
 }
 return {reset,manual,other,actual,label:()=>guided?(guidedLabel||'Experiment'):custom?selected.speed+' km/h · '+$('pedalRead').textContent:$('compare').selectedOptions[0].text,
  begin(a,b,o,c,p,view,home){
   reset();view.started=performance.now();trace=a;runs=b;options=o;road=c;path=p;orbit=view;resetOrbit=home
   pedal.max=Math.max(.025,a.summary.end)
   pedal.value=o.brake==null?(a.summary.reveal?.t??0)+.5:Math.max(0,o.brake-.75)
   $('cue').disabled=!trace.summary.reveal
  },
  tick(now){
   if(playing){
    if(previous)timeline.value=Math.min(+timeline.max,+timeline.value+Math.min(100,now-previous)*rates[rate]/1000)
    previous=now
    if(+timeline.value>=+timeline.max-.000001)playback(false)
   }
   orbit.blend=Math.min(1,(performance.now()-orbit.started)/430)
   if(guided)story.tick(+timeline.value,watched,guided)
   const t=+timeline.value/+timeline.max
   if(custom)$('playhead').style.left=t*100+'%'
   if(angle===3){
    const u=t*t*(3-2*t)
    orbit.yaw=.54-1.1*u;orbit.pitch=-.22+.83*u
    orbit.zoom=.74+.49*u
   }
  }}
}

export function soundscape($){
 let ctx,master,motor,roadNoise,wind,engine,active=false,enabled=false
 function unlock(){
  if(!enabled||!window.AudioContext)return
  if(ctx){ctx.resume();return}
  ctx=new AudioContext()
  master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination)
  function band(type,freq,level){
   const node=ctx.createBiquadFilter();node.type=type;node.frequency.value=freq
   const gain=ctx.createGain();gain.gain.value=level
   node.connect(gain).connect(master);return node
  }
  engine=band('lowpass',170,.12)
  motor=ctx.createOscillator();motor.type='triangle';motor.frequency.value=45;motor.connect(engine);motor.start()
  const buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate)
  const data=buffer.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  const src=ctx.createBufferSource();src.buffer=buffer;src.loop=true
  roadNoise=band('bandpass',430,.15);wind=band('lowpass',650,.17)
  src.connect(roadNoise);src.connect(wind);src.start()
 }
 function stop(){if(active){master.gain.setTargetAtTime(0,ctx.currentTime,.06);active=false}}
 $('audioBtn').onclick=()=>{
  enabled=!enabled
  $('audioBtn').setAttribute('aria-pressed',String(enabled))
  $('audioBtn').innerHTML='<i>▏▍▎▏</i> Sound '+(enabled?'on':'off')
  if(enabled)unlock();else stop()
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 return {unlock,stop,update(f,c,opt){
  if(!ctx||!enabled||document.hidden)return
  const t=ctx.currentTime
  const wet=c.id==='agumbe'&&!opt.clear,heavy=['truck','bus'].includes(opt.vehicle)
  const tunnel=c.portal&&f.s<90
  motor.frequency.setTargetAtTime((heavy?28:38)+f.v*(heavy?1.6:2.2),t,.09)
  engine.frequency.setTargetAtTime(tunnel?305:155,t,.22)
  roadNoise.frequency.setTargetAtTime(245+f.v*19+f.p*1130,t,.08)
  wind.frequency.setTargetAtTime((wet?2400:300)+f.v*14,t,.22)
  master.gain.setTargetAtTime(Math.min(.78,.22+f.v*.016+f.p*.14),t,.08)
  active=true
 }}
}

// Reproject the console in local front elevation. No hazard data enters this display.
export function instrument(T,cab,road,path){
 let update
 cab.traverse(o=>{
  if(o.material?.name!=='Infotainment_Screen')return
  const screen=document.createElement('canvas')
  screen.width=512;screen.height=256
  const g=screen.getContext('2d'),map=new T.CanvasTexture(screen)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const geo=o.geometry
  geo.computeBoundingBox()
  const {min,max}=geo.boundingBox,points=geo.attributes.position,uv=[]
  for(let i=0;i<points.count;i++)uv.push((points.getX(i)-min.x)/(max.x-min.x),(points.getY(i)-min.y)/(max.y-min.y))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  o.material=new T.MeshBasicMaterial({map,toneMapped:false})
  let last=-1
  update=f=>{
   const d=Math.max(0,Math.min(path.length-1,Math.round(f.s)))
   if(d===last)return
   last=d
   g.fillStyle='#091a2b';g.fillRect(0,0,512,256)
   g.strokeStyle='#17344a';g.lineWidth=2;g.beginPath()
   for(let i=0;i<335;i+=42){g.moveTo(i,0);g.lineTo(i,256);g.moveTo(0,i);g.lineTo(308,i)}
   g.stroke()
   const p=path[d],q=path[Math.min(d+1,path.length-1)],b=path[Math.max(0,d-1)]
   g.save();g.translate(154,183);g.rotate(Math.atan2(q.y-b.y,q.x-b.x)-Math.PI/2)
   g.beginPath()
   for(let j=Math.max(0,d-60);j<=Math.min(d+135,path.length-1);j++)g.lineTo(2.5*(path[j].x-p.x),-2.5*(path[j].y-p.y))
   g.lineWidth=23;g.strokeStyle='#166d88';g.stroke();g.lineWidth=10;g.strokeStyle='#5edeff';g.stroke()
   g.restore();g.fillStyle='#ffbf60';g.beginPath();g.moveTo(154,152);g.lineTo(182,213);g.lineTo(154,202);g.lineTo(126,213);g.fill()
   g.fillStyle='#071320';g.fillRect(307,0,205,256)
   g.fillStyle='#b4eafd';g.font='bold 26px Segoe UI';g.fillText('ROUTE',324,54)
   g.fillStyle='white';g.font='bold 32px Segoe UI';g.fillText(road.name,324,98,173)
   g.fillStyle='#ffc36d';g.font='bold 40px Segoe UI';g.fillText(d+' m',324,168)
   map.needsUpdate=true
  }
 })
 return update
}

// The curved shell protrudes through the flat rear pane. Fit the glass to the shell.
export function hatchGlass(mat){
 mat.customProgramCacheKey=()=> 'atlas-hatch-glass'
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 bodyP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbodyP=position;')
  shader.fragmentShader='varying vec3 bodyP;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   if(bodyP.z>3.32){
    float v=bodyP.y-1.219;
    vec2 d=abs(vec2(bodyP.x,v))-vec2(.561-.19*v,.161);
    float sdf=length(max(d,0.))+min(0.,max(d.x,d.y))-.038;
    float wire=1.-smoothstep(.01,.09,abs(fract(v*21.)-.5));
    vec3 tint=vec3(.005,.021,.036)+wire*vec3(.024,.018,.01);
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(tint,vec3(.003),smoothstep(-.032,-.024,sdf)),1.-smoothstep(-.003,.003,sdf));
   }
  `)
 }
}
