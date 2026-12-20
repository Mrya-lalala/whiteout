// Deterministic, local plain-language explanations derived strictly from simulated traces.
// Every numerical statement and counterfactual matches AtlasLab / whiteoutLab.select(input).
;(function(root,lab,{vehicles,forces}){
 const fixed=(n,d=1)=>Number(n.toFixed(d)).toString()
 const metres=x=>x>0&&x<.001?'under 0.001 m':fixed(x,x<1?3:1)+' m'
 const seconds=x=>x>0&&x<.001?'under 0.001 s':fixed(x,x<1?3:2)+' s'
 const impact=x=>(x>0&&x<.05?'under 0.1':fixed(x))+' km/h'
 const names={hatch:'car',suv:'SUV',truck:'truck',bus:'bus',rock:'rock',tree:'fallen tree'}
 const unitNames={hatch:'car',suv:'SUV',truck:'truck',bus:'bus'}
 const contact=m=>m.state==='contact'||m.state==='late-contact'

 function vehicleLengths(dist,vehicleType){
  if(dist==null||!Number.isFinite(dist)||dist<=0)return null
  const len=vehicles[vehicleType]?.[9]||3.86
  return dist/len
 }
 function humanDist(dist,vehicleType){
  if(dist==null||!Number.isFinite(dist))return ''
  const base=metres(dist)
  if(dist<.1)return base+' (under '+Math.max(1,Math.ceil(dist*100))+' cm)'
  const n=vehicleLengths(dist,vehicleType)
  if(n!=null&&n>=0.8){
   const u=unitNames[vehicleType]||'car'
   const rounded=n<1.15?'about 1 '+u+' length':'about '+fixed(n,1)+' '+u+' lengths'
   return base+' ('+rounded+')'
  }
  return base
 }
 function outcomeText(m,vehicleType){
  if(m.state==='late-contact')return 'stopped first, then hit by traffic at '+impact(m.impact)+' relative speed'
  if(m.state==='contact')return 'contact at '+impact(m.impact)+' relative speed'
  if(m.state!=='clear')return 'the outcome remains uncertain'
  if(m.minimum==null)return 'passes clear without contact'
  return (m.stopTime!=null?'stops':'passes clear')+' with a minimum gap of '+humanDist(m.minimum,vehicleType)
 }
 function shortInputLabel(input,origSpeed,origBrake,altCue,origOpt){
  const parts=[]
  if(input.speed!==origSpeed)parts.push(input.speed+' km/h')
  if(input.gear&&!origOpt.gear)parts.push('engine brake')
  if(input.clear&&!origOpt.clear)parts.push('clearer road')
  if(input.light&&!origOpt.light)parts.push('empty load')
  if(input.brake===null){
   if(!parts.length||origBrake!==null)parts.push('no brake')
  }else if(altCue!=null&&input.brake>=altCue-1e-6){
   const dt=Math.max(0,input.brake-altCue)
   parts.push(dt<0.005?'brake at warning':'+'+fixed(dt,dt<0.1?3:2)+' s brake')
  }else if(input.brake!==origBrake){
   parts.push('brake '+fixed(input.brake,2)+' s')
  }
  return 'What if · '+(parts.join(' · ')||'alternative')
 }
 function buildNarration(actual,alt,actualBrake,altInput,origOpt,vehicleType){
  const beats=[]
  const cue=actual.reveal?.t??null
  const startParts=[]
  if(altInput.speed!==actual.speed)startParts.push('enters at '+altInput.speed+' km/h instead of '+actual.speed+' km/h')
  if(altInput.gear&&!origOpt.gear)startParts.push('uses engine braking from the start')
  if(altInput.clear&&!origOpt.clear)startParts.push('runs on clearer, higher-grip road conditions')
  if(altInput.light&&!origOpt.light)startParts.push('carries no extra payload')
  if(startParts.length){
   beats.push({t:0,text:'Amber '+startParts.join(' and ')+'.'})
  }
  if(cue!=null){
   beats.push({t:cue,text:'Warning appears ('+metres(actual.reveal.sight)+' visibility).'})
  }
  if(altInput.brake!=null&&(actualBrake===null||altInput.brake<actualBrake-0.001)){
   const why=actualBrake===null?'while your drive keeps coasting':'sooner than your drive'
   beats.push({t:altInput.brake,text:'Amber presses the brake here, '+why+'.'})
  }else if(altInput.brake!=null&&actualBrake!=null&&altInput.brake>actualBrake+0.001){
   beats.push({t:actualBrake,text:'Your drive brakes here; Amber waits '+seconds(altInput.brake-actualBrake)+' longer.'})
  }
  if(alt.pressureTime!=null){
   beats.push({t:alt.pressureTime,text:'Amber’s brakes build full pressure and slow hard.'})
  }
  if(actual.hit&&!contact(alt)){
   const verb=alt.stopTime!=null?'stops':'passes clear'
   if(alt.end>actual.end+0.15){
    beats.push({t:actual.end,text:'Your drive makes contact at '+impact(actual.impact)+' relative speed while Amber avoids it.'})
   }
   beats.push({t:Math.max(actual.end,alt.end),text:'Amber '+verb+(alt.minimum!=null?' with '+humanDist(alt.minimum,vehicleType)+' to spare':'')+'.'})
  }else if(actual.hit&&contact(alt)){
   beats.push({t:Math.min(actual.end,alt.end),text:'Both runs reach contact, but Amber lowers closing speed from '+impact(actual.impact)+' to '+impact(alt.impact)+'.'})
  }else if(!actual.hit&&contact(alt)){
   beats.push({t:alt.end,text:'That extra delay turns a safe stop into contact at '+impact(alt.impact)+' relative speed.'})
  }
  beats.sort((a,b)=>a.t-b.t)
  return beats
 }

 function chooseAlternatives(c,path,o,m,actual,a,factors,hazardEndS){
  const speed=actual.speed,brake=o.brake??null,cue=m.cue,veh=o.vehicle
  const trials=[]
  const seenKey=new Set()
  function test(label,category,model,at,speedUsed=speed,overrides={}){
   if(at!=null&&(at>model.coast.end||at<0))return null
   const gear=overrides.gear??!!o.gear
   const clear=overrides.clear??!!o.clear
   const light=overrides.light??!!o.light
   const key=[speedUsed,at==null?'null':at.toFixed(6),gear,clear,light].join('|')
   if(seenKey.has(key))return null
   seenKey.add(key)
   const s=model.at(at).summary
   const metrics=lab.measure(s,at,c.start)
   if(metrics.state==='unknown')return null
   const input={speed:speedUsed,brake:at,gear,light,clear}
   const first=Math.min(...[actual.reveal?.t,metrics.cue,brake,at,actual.end,s.end].filter(Number.isFinite))
   const preferredLayer=(gear&&!o.gear)||factors.includes('heat')||factors.includes('bend')||factors.includes('grip')?2:
    factors.includes('visibility')||factors.includes('glare')||factors.includes('reaction')?1:0
   const item={
    input,metrics,label,category,
    shortLabel:shortInputLabel(input,speed,brake,metrics.cue,o),
    start:Math.max(0,first-.75),
    layer:preferredLayer,
    strip:buildStrip(s,at,c.start,hazardEndS),
    text:label+' → '+outcomeText(metrics,veh)+'.',
    narration:buildNarration(actual,metrics,brake,input,o,veh)
   }
   trials.push(item)
   return item
  }
  if(lab.state(actual)==='unknown'||actual.unresolved)return {primary:null,alternatives:[]}

  // Case 1: User avoided contact — show how thin or comfortable the margin was via a tested later response
  if(!actual.hit){
   if(brake===null)return {primary:null,alternatives:[]}
   let primary=null
   const choices=[brake+1/120,brake+.1,brake+.5,brake+1]
   for(const t of choices){
    if(cue!==null&&t>=cue){
     const item=test('Braking '+seconds(t-brake)+' later','driver',m,t)
     if(item&&contact(item.metrics)){primary=item;break}
    }
   }
   if(!primary){
    const coast=test('Without pressing the brake','driver',m,null)
    if(coast?.input.brake===null)primary=coast
   }
   // Optional second comparison for near-miss: what if you entered 10 km/h slower?
   const alternatives=primary?[primary]:[]
   if(primary&&actual.minimum!=null&&actual.minimum<2.5&&speed-10>=10){
    const slower=lab.model(c,path,o,speed-10)
    const delay=cue==null?0:Math.max(0,brake-cue)
    if(slower.cue!=null){
     const sec=test('Entering at '+(speed-10)+' km/h with the same reaction time','driver',slower,slower.cue+delay,speed-10)
     if(sec&&sec.metrics.state==='clear'&&(sec.metrics.minimum??0)>(actual.minimum??0)+2){
      alternatives.push(sec)
     }
    }
   }
   return {primary,alternatives}
  }

  // Case 2: Contact occurred
  if(cue==null)return {primary:null,alternatives:[]}
  const driverTrials=[]
  function testDriver(label,model,at,speedUsed=speed,overrides={}){
   const item=test(label,'driver',model,at,speedUsed,overrides)
   if(item)driverTrials.push(item)
   return item
  }
  if(brake===null||brake>cue){
   if(brake===null||brake>cue+.5){
    testDriver(brake===null?'Braking half a second after the first warning':'Braking '+seconds(brake-(cue+.5))+' sooner',m,cue+.5)
   }
   testDriver('Braking at the first warning',m,cue)
  }
  if(a?.intervals?.length&&!driverTrials.some(t=>t.metrics.state==='clear')){
   const span=a.intervals[0],t=span.start
   if(t!==brake&&t!==cue)testDriver('Braking '+seconds(t-cue)+' after the warning',m,t)
  }
  const delay=brake==null?0:brake-cue
  for(const slower of [speed-10,speed-20]){
   if(slower<10)continue
   const other=lab.model(c,path,o,slower)
   if(brake===null)testDriver('Starting at '+slower+' km/h without pressing the brake',other,null,slower)
   if(other.cue===null)continue
   if(delay<0)testDriver('Starting at '+slower+' km/h with the same pedal time',other,brake,slower)
   else testDriver('Starting at '+slower+' km/h and braking '+(delay===0?'at the first warning':seconds(delay)+' after its warning'),other,other.cue+delay,slower)
  }
  if(!o.gear){
   const engine=lab.model(c,path,{...o,gear:true},speed)
   testDriver('Using engine braking from the start'+(brake==null?' without pressing the pedal':' with the same pedal time'),engine,brake,speed,{gear:true})
   if(engine.cue!=null&&engine.cue>=cue){
    const engBrake=brake==null?engine.cue:delay>=0?engine.cue+delay:brake
    if(engBrake>=cue&&engBrake<=engine.coast.end){
     testDriver('Using engine braking from the start and braking '+(brake==null||delay===0?'at the first warning':seconds(delay)+' after its warning'),engine,engBrake,speed,{gear:true})
    }
   }
  }

  const primary=driverTrials.find(t=>t.metrics.state==='clear')||
   driverTrials.filter(t=>contact(t.metrics)&&t.metrics.impact<actual.impact-.1)
    .sort((x,y)=>x.metrics.impact-y.metrics.impact)[0]||null

  // Pick one meaningful secondary comparison (distinct mechanism: driver, vehicle, or environment)
  const alternatives=primary?[primary]:[]
  if(primary){
   const isSameMechanism=cand=>{
    if(!cand||cand===primary)return true
    if(cand.input.speed===primary.input.speed&&cand.input.gear===primary.input.gear&&cand.input.clear===primary.input.clear&&cand.input.light===primary.input.light)return true
    return false
   }
   let secondary=driverTrials.find(t=>!isSameMechanism(t)&&t.metrics.state==='clear')||
    driverTrials.filter(t=>!isSameMechanism(t)&&contact(t.metrics)&&t.metrics.impact<actual.impact-5)
     .sort((x,y)=>x.metrics.impact-y.metrics.impact)[0]||null

   // If conditions (weather/visibility/grip) or payload were decisive and no clear driver option existed (or as helpful contrast), test condition change explicitly tagged 'environment' / 'vehicle'
   if((!secondary||contact(primary.metrics))&&!o.clear){
    const clearModel=lab.model(c,path,{...o,clear:true},speed)
    const clearAt=clearModel.cue!=null?(delay<0?brake:clearModel.cue+Math.max(0,delay)):brake
    const envTrial=test('Under clearer visibility and drier grip (road condition, not a driver choice)','environment',clearModel,clearAt,speed,{clear:true})
    if(envTrial&&(envTrial.metrics.state==='clear'||(contact(envTrial.metrics)&&envTrial.metrics.impact<actual.impact-5))){
     if(!secondary||contact(primary.metrics))secondary=envTrial
    }
   }
   if(!secondary&&!o.light&&vehicles[veh][1]>=2000){
    const lightModel=lab.model(c,path,{...o,light:true},speed)
    const lightAt=lightModel.cue!=null?(delay<0?brake:lightModel.cue+Math.max(0,delay)):brake
    const vehTrial=test('With an empty payload ('+vehicles[veh][1]+' kg lighter)','vehicle',lightModel,lightAt,speed,{light:true})
    if(vehTrial&&(vehTrial.metrics.state==='clear'||(contact(vehTrial.metrics)&&vehTrial.metrics.impact<actual.impact-5))){
     secondary=vehTrial
    }
   }
   if(secondary)alternatives.push(secondary)
  }
  return {primary,alternatives}
 }

 function buildStrip(summary,brake,start,hazardStation){
  const startS=start??0
  const cueS=summary.reveal?.s??null
  const pedalS=summary.pedal??null
  const pressureS=summary.pressure??null
  const endS=summary.stopStation??summary.distance
  const total=Math.max(1,endS-startS)
  return {
   startS,cueS,pedalS,pressureS,endS,
   hazardS:hazardStation??endS,
   totalM:total,
   reactionM:pedalS!=null&&cueS!=null&&pedalS>cueS?pedalS-cueS:0,
   actuationM:pressureS!=null&&pedalS!=null&&pressureS>pedalS?pressureS-pedalS:0,
   brakingM:pressureS!=null&&endS>pressureS?endS-pressureS:0,
   minimum:summary.minimum,
   hit:summary.hit,
   stopped:summary.stopped,
   passed:summary.passed,
   impact:summary.impact
  }
 }

 function explain(c,path,o,a){
  const speed=c.speed+(o.hard?10:0),V=vehicles[o.vehicle],spec=c.traffic[o.variant??0]
  const vehName=names[o.vehicle]||'vehicle'
  const m=lab.model(c,path,o,speed),brake=o.brake??null
  const {summary:s,frames}=m.at(brake,false),last=frames.at(-1)
  const recorded=lab.measure(s,brake,c.start),cue=s.reveal?.t??null
  const facts=[],factors=[],factorCards=[],events=[]
  const evidence={}
  const add=(kind,text,card)=>{
   if(!factors.includes(kind))factors.push(kind)
   evidence[kind]=text
   facts.push(text)
   if(card)factorCards.push({id:kind,...card,detail:text})
  }
  const event=(label,t,station)=>{if(t!=null&&station!=null)events.push({label,t,s:station})}
  event('First warning',cue,s.reveal?.s)
  event('Pedal pressed',recorded.brake,s.pedal)
  event('Brakes respond',s.pressureTime,s.pressure)
  event('Stopped',s.stopTime,s.stopStation)
  if(s.hit)event('Contact',s.end,s.distance)
  events.sort((x,y)=>x.t-y.t)

  const target=last.cars.findIndex((r,i)=>Math.abs(r.s-last.s)<.001&&Math.abs(r.x-c.lane)<(vehicles[spec[i].type][10]+V[10])/2)
  const leadIdx=target>=0?target:0
  const moving=last.cars[target],object=spec[target]
  const leadMoving=last.cars[leadIdx],leadObject=spec[leadIdx]
  const targetName=object?names[object.type]:'another road user'
  const noun=object?(moving.v<0?'an oncoming ':object.type==='suv'?'an ':'a ')+targetName:'another road user'
  const speedMps=speed/3.6
  const perSecondLengths=speedMps/V[9]

  // Classify outcome cleanly across all 13 categories (A–M)
  let outcomeType='clear'
  const isNearMiss=!s.hit&&recorded.state==='clear'&&((s.minimum!=null&&s.minimum<2.0)||(a?.margin!=null&&a.margin>=0&&a.margin<.25))
  if(recorded.state==='unknown')outcomeType='indeterminate'
  else if(recorded.state==='late-contact')outcomeType='late-contact'
  else if(!s.hit&&recorded.state==='clear')outcomeType=isNearMiss?'near-miss':'clear'

  let headline=s.hit?'You collided with '+noun+'.':s.passed?'You passed clear of the oncoming traffic.':'You stopped without contact.'
  if(recorded.state==='late-contact')headline='You stopped, then traffic hit you at '+impact(s.impact)+'.'
  if(recorded.state==='unknown')headline='The simulation ended before the outcome was clear.'
  if(!s.hit&&recorded.state==='clear'&&s.minimum!=null){
   if(isNearMiss)headline='Narrow '+(s.stopped?'stop':'pass')+' — only '+humanDist(s.minimum,o.vehicle)+' to spare.'
   else headline=(s.stopped?'You stopped':'You passed')+' with a minimum gap of '+humanDist(s.minimum,o.vehicle)+'.'
  }

  const distance=recorded.reactionDistance
  const lengths=distance==null?null:distance/V[9]
  const cueT=cue??0,cueS=s.reveal?.s??c.start

  // 1. Traffic / hazard factors
  if(s.contacts>0){
   add('queue','Vehicles ahead piled up as the traffic queue braked in sequence.',{
    label:'Queue pile-up',category:'traffic',focusT:cueT,focusS:cueS,layer:0
   })
  }else if(object?.v>0&&moving?.v===0){
   add('queue','The '+targetName+' ahead came to a complete stop in your lane.',{
    label:'Stopped ahead',category:'traffic',focusT:cueT,focusS:cueS,layer:0
   })
  }
  if(moving?.v<0){
   add('oncoming','The oncoming '+targetName+' was moving toward you, closing the gap from both sides.',{
    label:'Oncoming traffic',category:'traffic',focusT:cueT,focusS:cueS,layer:0
   })
  }
  if(moving?.v>0&&last.v>moving.v){
   add('closing','You closed in on a slower '+targetName+' moving at '+fixed(moving.v*3.6)+' km/h.',{
    label:'Slower traffic',category:'traffic',focusT:cueT,focusS:cueS,layer:0
   })
  }
  if(object&&Math.abs(object.x-c.lane)>=(vehicles[object.type][10]+V[10])/2){
   add('merge','The '+targetName+' drifted into your lane ahead of you.',{
    label:'Lane intrusion',category:'traffic',focusT:cueT,focusS:cueS,layer:0
   })
  }

  // 2. Contact speed (distinct vehicle speed vs relative closing speed, never redundant)
  if(s.hit){
   if(recorded.state==='late-contact'){
    facts.push('Your '+vehName+' was already stationary (0 km/h) when the oncoming '+targetName+' arrived at '+impact(s.impact)+'.')
   }else if(Math.abs(s.finalSpeed-s.impact)<.05){
    facts.push('At contact your '+vehName+' was moving at '+impact(s.finalSpeed)+' into a stationary '+targetName+'.')
   }else if(moving?.v<0){
    facts.push('Your '+vehName+' was moving at '+impact(s.finalSpeed)+' while the oncoming '+targetName+' closed the gap, making the relative impact speed '+impact(s.impact)+'.')
   }else{
    facts.push('Your '+vehName+' was moving at '+impact(s.finalSpeed)+', giving a relative closing speed of '+impact(s.impact)+' against the slower '+targetName+'.')
   }
  }

  // 3. Visibility & sightline cue
  if(cue!=null){
   const glareAtCue=c.portal&&s.reveal.s>=c.portal&&s.reveal.s<=c.portal+40
   facts.push('The simulation first detected the hazard '+seconds(cue)+' into the drive with '+metres(s.reveal.sight)+' of sight'+(glareAtCue?' right at the tunnel-exit snow glare zone':'')+'. At '+speed+' km/h, every second covers '+metres(speedMps)+' (about '+fixed(perSecondLengths,1)+' '+vehName+' lengths).')
   if(glareAtCue){
    add('glare','Snow glare exiting the tunnel cut visibility between '+c.portal+' m and '+(c.portal+38)+' m, delaying when the hazard could be seen.',{
     label:'Tunnel glare',category:'environment',focusT:cue,focusS:s.reveal.s,layer:1,camera:'cue'
    })
   }
  }

  // 4. Driver timing & reaction travel
  if(distance!=null&&distance>0){
   add('reaction','While you reacted, your '+vehName+' travelled '+humanDist(distance,o.vehicle)+' before the brake pedal was pressed.',{
    label:'Reaction · '+metres(distance),category:'driver',focusT:cueT,focusS:cueS,layer:1,camera:'cue'
   })
  }
  if(s.pressure!=null&&s.pedal!=null){
   const actM=Math.max(0,s.pressure-s.pedal)
   if(actM>0.05)facts.push('After the pedal was pressed, brake actuation delay used another '+metres(actM)+' before emergency braking began.')
  }
  if(s.hit&&recorded.brake!=null&&s.pressure===null){
   add('response','Contact happened before the brakes finished building pressure after your pedal input.',{
    label:'Brake lag',category:'vehicle',focusT:recorded.brake,focusS:s.pedal??s.distance,layer:1
   })
  }
  if(brake!==null&&m.cue!==null&&brake<m.cue){
   add('early','You pressed the brake '+seconds(m.cue-brake)+' before the unbraked run’s first warning.',{
    label:'Early braking',category:'driver',focusT:brake,focusS:s.pedal??c.start,layer:0
   })
  }

  // A failed immediate response alone cannot rule out later braking windows.
  const immediate=m.cue===null?null:m.point(0)
  if(s.hit&&immediate&&contact(immediate)){
   add('immediate','Even braking the instant the hazard became detectable still led to contact at '+speed+' km/h.',{
    label:'Braking at the warning',category:'environment',focusT:m.cue,focusS:m.coast.reveal?.s??c.start,layer:1,camera:'cue'
   })
  }
  if(s.hit&&m.cue!==null&&m.cue>0&&object?.v===0&&spec.length===1){
   const more=lab.model({...c,sight:c.sight*1.65},path,o,speed)
   if(immediate?.state==='contact'&&more.cue!=null&&more.cue<m.cue&&more.point(0).state==='clear'){
    add('visibility','With better visibility, the warning about the '+targetName+' came '+seconds(m.cue-more.cue)+' earlier. Braking at that earlier warning avoided contact.',{
     label:'Limited sight',category:'environment',focusT:m.cue,focusS:m.coast.reveal?.s??c.start,layer:1,camera:'cue'
    })
   }
  }

  // 6. Physics-verified vehicle & road factors (recomputed on actual frames, never guessed!)
  const press=frames.filter(f=>f.v>0&&f.p>0)
  function brakeForce(f,k=f.k,mu=f.mu,temp=f.temp){
   const r=forces(V,s.mass,f.v,f.grade,k,mu,temp,f.p,!!o.gear)
   return r.F+r.R
  }
  const hotFrames=press.filter(f=>f.fade<1&&brakeForce(f,f.k,f.mu,22)>f.F+f.R+1)
  if(hotFrames.length){
   const worstHot=hotFrames.reduce((best,f)=>f.temp>best.temp?f:best,hotFrames[0])
   const pct=Math.round(worstHot.fade*100)
   const repeated=c.id==='zuluk'||c.temperature>100
   add('heat',(repeated?'Repeated braking heated your brakes to ':'Your brakes reached ')+Math.round(worstHot.temp)+' °C, cutting their braking strength to '+pct+'% of cool brakes.',{
    label:'Hot brakes · '+Math.round(worstHot.temp)+' °C',category:'vehicle',focusT:worstHot.t,focusS:worstHot.s,layer:2,camera:'peakTemp'
   })
  }
  const bendFrames=press.filter(f=>brakeForce(f,0)>f.F+f.R+1)
  if(bendFrames.length){
   const worstBend=bendFrames.reduce((best,f)=>(brakeForce(f,0)-(f.F+f.R))>(brakeForce(best,0)-(best.F+best.R))?f:best,bendFrames[0])
   const saturated=frames.some(f=>f.over)
   add('bend','Your tyres were already using grip to get around the bend, leaving '+(saturated?'almost none':'less grip')+' for braking.',{
    label:'Cornering grip',category:'environment',focusT:worstBend.t,focusS:worstBend.s,layer:2
   })
  }
  const gripFrames=press.filter(f=>f.mu<.85&&brakeForce(f,f.k,.85)>f.F+f.R+1)
  if(gripFrames.length){
   const worstGrip=gripFrames.reduce((best,f)=>f.mu<best.mu?f:best,gripFrames[0])
   const portalSnow=c.portal&&c.surfaces.length>1&&worstGrip.s>=c.portal
   const surfaceWord=portalSnow?'snow outside the tunnel':worstGrip.mu<=.35?'snow or ice':worstGrip.mu<=.56?'wet or low-grip pavement':'the road surface'
   add('grip','Reduced tyre grip on '+surfaceWord+' limited how hard your '+vehName+' could slow down.',{
    label:'Low grip (μ '+fixed(worstGrip.mu,2)+')',category:'environment',focusT:worstGrip.t,focusS:worstGrip.s,layer:2
   })
  }
  const downhillFrames=frames.filter(f=>f.grade<-0.005&&f.a>0&&f.v>0)
  if(downhillFrames.length){
   const steepest=downhillFrames.reduce((best,f)=>f.grade<best.grade?f:best,downhillFrames[0])
   const gradePct=fixed(Math.abs(steepest.grade)*100,1)
   add('slope','The downhill slope ('+gradePct+'% grade) pushed your '+vehName+' forward and added speed before braking.',{
    label:'Downhill · '+gradePct+'%',category:'environment',focusT:steepest.t,focusS:steepest.s,layer:2
   })
  }

  // 7. Counterfactual intelligence (1–2 verified, replayable comparisons)
  const hazardEndS=leadMoving?.s??s.distance
  const {primary:comparison,alternatives}=chooseAlternatives(c,path,o,m,s,a,factors,hazardEndS)
  if(s.hit&&outcomeType==='clear'){
   if(factors.includes('immediate')&&a?.status==='none-found')outcomeType='timing-limited'
   else if(brake===null)outcomeType='no-brake'
   else outcomeType='late-brake'
  }
  if(s.hit&&comparison&&comparison.input.speed<speed&&comparison.metrics.state==='clear'&&factors.includes('immediate')){
   if(!factors.includes('speed')){
    factors.push('speed')
    factorCards.push({
     id:'speed',label:'Entry speed · '+speed+' km/h',category:'driver',
     focusT:0,focusS:c.start,layer:0,
     detail:'Entering at '+speed+' km/h left too little stopping room once the hazard appeared; '+comparison.input.speed+' km/h avoided contact.'
    })
   }
  }

  // Non-selectable physics insight for hot brakes (28 °C reference) if relevant
  const insights=[]
  if(s.hit&&c.temperature>260){
   // Temperature can shift or remove the cue. Replay the actual input on the drive clock.
   const coldRun=lab.model({...c,temperature:28},path,o,speed).at(recorded.brake).summary
   const cool=lab.measure(coldRun,recorded.brake,c.start)
   const input=recorded.brake===null?'no pedal press':'the same pedal time ('+seconds(recorded.brake)+' from the start)'
   const setup='With brakes starting at 28 °C instead of '+c.temperature+' °C and '+input+', '
   if(cool.state==='clear'){
    const gap=cool.minimum==null?' without contact':' with a minimum gap of '+humanDist(cool.minimum,o.vehicle)
    insights.push(setup+'your '+vehName+(coldRun.stopped?' stopped':' passed clear')+gap+'.')
   }else if(contact(cool)&&cool.impact<s.impact-3){
    insights.push(setup+'your '+vehName+' still collided'+(cool.state==='late-contact'?' after stopping':'')+'. Relative impact speed fell from '+impact(s.impact)+' to '+impact(cool.impact)+'.')
   }
  }

  const whyFor=k=>factors.includes(k)?evidence[k]:null
  if(s.hit&&comparison&&contact(comparison.metrics)){
   facts.push('None of the tested driver changes alone avoided contact. This option lowered relative impact speed from '+impact(s.impact)+' to '+impact(comparison.metrics.impact)+'.')
  }
  if(s.hit&&!comparison&&m.cue!=null){
   facts.push('None of the tested alternatives produced a clear stop, a clear pass, or a lower impact speed.')
  }

  // 8. Natural-language WHY & TAKEAWAY
  let why,takeaway
  if(outcomeType==='indeterminate'){
   why='The simulation reached its end before traffic cleared, so a reliable outcome cannot be confirmed.'
   takeaway='When a scenario stays unresolved, treat the margin as unknown rather than safe.'
  }else if(outcomeType==='late-contact'){
   why='Your '+vehName+' stopped in time, but the oncoming '+targetName+' was still moving and reached your stopped position.'
   takeaway='Coming to a full stop does not protect you if moving traffic is still entering your path.'
  }else if(outcomeType==='near-miss'){
   why=whyFor('early')?'Early braking just barely gave you enough road to avoid contact.':'Your braking avoided contact, but only by a razor-thin margin.'
   takeaway='At '+speed+' km/h, a fraction of a second is the entire difference between clearing and colliding.'
  }else if(outcomeType==='clear'){
   if(whyFor('early')){
    why=whyFor('early')
    takeaway='Slowing down before danger fully appears creates the largest safety margin.'
   }else if(brake==null){
    why='No emergency braking was needed in this run.'
    takeaway='Always check the closest gap during the drive, not just the space left at the end.'
   }else if(comparison&&contact(comparison.metrics)){
    why='Your timely braking left enough road to stop safely'+(s.minimum!=null?' with '+humanDist(s.minimum,o.vehicle)+' to spare':'')+'.'
    takeaway='Acting promptly after a warning preserves the road your brakes need to shed speed.'
   }else{
    why='Your '+vehName+' slowed smoothly without coming close to contact.'
    takeaway='Matching entry speed to visibility keeps stopping well inside your sightline.'
   }
  }else if(outcomeType==='timing-limited'){
   const leadCause=whyFor('heat')||whyFor('oncoming')||whyFor('visibility')||whyFor('bend')||whyFor('grip')||whyFor('glare')
   why=(leadCause?leadCause+' ':'')+'With your original settings, no tested brake pedal timing from the first warning onward avoided contact.'
   if(whyFor('heat')){
    takeaway='On steep descents, repeated foot braking overheats pads and fades stopping power — use engine braking and a lower speed early.'
   }else if(whyFor('oncoming')){
    takeaway='When traffic comes toward you, both vehicles close the gap at once.'
   }else if(whyFor('visibility')||whyFor('glare')){
    takeaway='When fog or glare shortens sightlines, you must slow down before danger appears — reacting later cannot recover lost road.'
   }else if(whyFor('bend')){
    takeaway='Tyres share one pool of grip for turning and braking — slow down before entering a tight bend.'
   }else if(whyFor('grip')){
    takeaway='Snow and wet roads sharply lengthen stopping distance — entry speed must drop before the hazard is visible.'
   }else{
    takeaway='Once entry speed outruns visibility, even an instant reaction cannot leave enough road to stop.'
   }
  }else{
   // Describe the recorded input without inferring a timing boundary.
   const main=['response','reaction','queue','merge','closing','oncoming','heat','bend','grip','slope'].map(whyFor).find(Boolean)
   if(whyFor('immediate')){
    why=whyFor('immediate')
   }else if(brake===null){
    if(object&&(object.type==='tree'||object.type==='rock')){
     why='A '+targetName+' blocked your lane ahead'+(whyFor('slope')?' on a downhill stretch':'')+', and no brake was applied before contact.'
    }else if(main){
     why=main+' No brake was applied before contact.'
    }else{
     why='No brake was applied before your '+vehName+' reached the '+targetName+'.'
    }
   }else{
    why=main||'Your '+vehName+' was still moving when the gap to the '+targetName+' closed.'
   }
   if(whyFor('response')){
    takeaway='Brakes need a brief moment to build pressure after you touch the pedal — every fraction of a second counts.'
   }else if(whyFor('heat')){
    takeaway='Hot brakes lose stopping power on long descents — combine lower speed with engine braking early.'
   }else if(whyFor('bend')){
    takeaway='Turning uses tyre grip that would otherwise slow you down — brake before the bend whenever possible.'
   }else if(whyFor('reaction')||whyFor('queue')){
    takeaway='Your '+vehName+' keeps covering ground while you react — at '+speed+' km/h, one second is '+metres(speedMps)+'.'
   }else if(whyFor('grip')){
    takeaway='Low-grip surfaces need gentler speeds and earlier braking to stop inside the visible road.'
   }else if(whyFor('slope')){
    takeaway='Downhill slopes fight your brakes and build speed quickly — leave extra margin before hazards.'
   }else{
    takeaway='Visibility and road grip set a strict budget for how much time you have to respond.'
   }
  }
  if(s.hit&&comparison&&contact(comparison.metrics)){
   why=why.trim()+' Even the tested changes still reached contact, though at lower speed.'
  }

  // Deduplicate factorCards (cap to 4 most informative for crisp UI)
  const seenCard=new Set()
  const topFactors=factorCards.filter(fc=>{
   if(seenCard.has(fc.id))return false
   seenCard.add(fc.id);return true
  }).slice(0,4)

  // Proportional distance strips for visual comparison (zero extra solver work)
  const actualStrip=buildStrip(s,brake,c.start,hazardEndS)
  const altStrip=comparison?.strip||null

  return {
   headline,
   why:why.trim(),
   facts,
   factors,
   factorCards:topFactors,
   comparison,
   alternatives,
   insights,
   takeaway,
   events,
   recorded,
   lengths,
   outcomeType,
   humanScale:{
    speed,
    speedMps,
    perSecondLengths,
    vehicleName:vehName,
    vehicleLength:V[9],
    reactionLengths:lengths,
    clearanceLengths:vehicleLengths(s.minimum,o.vehicle)
   },
   strip:{actual:actualStrip,alt:altStrip},
   limits:'Hypothetical simulation only. A warning marks when the model first detects danger — it cannot measure real human perception or legal fault.'
  }
 }

 // Live plain-language translation for any Brake Lab selection (fast, pure, zero side effects)
 function explainExperiment(c,path,o,recordedSummary,sel){
  if(!c||!o||!recordedSummary||!sel||!sel.metrics)return null
  const veh=o.vehicle,vehName=names[veh]||'vehicle'
  const origSpeed=recordedSummary.speed
  const origCue=recordedSummary.reveal?.t??null
  const m=sel.metrics
  const changes=[],tags=[]
  if(sel.speed!==origSpeed){
   const diff=sel.speed-origSpeed
   changes.push(Math.abs(diff)+' km/h '+(diff<0?'slower':'faster')+' entry ('+sel.speed+' km/h)')
   tags.push('driver')
  }
  if(sel.brake===null){
   changes.push('coasting without braking')
   tags.push('driver')
  }else if(sel.reaction!=null){
   changes.push(sel.reaction<0.005?'braking immediately at the warning':'braking '+seconds(sel.reaction)+' after the warning')
   tags.push('driver')
  }else{
   changes.push('braking at '+seconds(sel.brake))
   tags.push('driver')
  }
  if(sel.gear!==!!o.gear){
   changes.push(sel.gear?'engine braking enabled':'engine braking off')
   tags.push('driver')
  }
  if(sel.light!==!!o.light){
   changes.push(sel.light?'empty payload':'full payload')
   tags.push('vehicle')
  }
  if(sel.clear!==!!o.clear){
   changes.push(sel.clear?'improved visibility & grip (road condition)':'default weather')
   tags.push('environment')
  }

  let verdict='',tone='neutral'
  if(m.state==='clear'){
   tone='clear'
   const verb=m.stopTime!=null?'stops':'passes clear'
   if(recordedSummary.hit){
    verdict='Avoids the collision — '+(m.minimum==null?'passes clear':verb+' with '+humanDist(m.minimum,veh)+' to spare')+'.'
   }else{
    verdict='Stays clear — '+(m.minimum==null?'passes safely':verb+' with '+humanDist(m.minimum,veh)+' of space')+'.'
   }
  }else if(m.state==='late-contact'){
   tone='warn'
   verdict='Your '+vehName+' stops first, but oncoming traffic still reaches it at '+impact(m.impact)+' relative speed.'
  }else if(m.state==='contact'){
   tone='hit'
   if(recordedSummary.hit){
    const delta=recordedSummary.impact-m.impact
    if(delta>1)verdict='Still makes contact, but lowers closing speed by '+impact(delta)+' (down to '+impact(m.impact)+').'
    else if(delta<-1)verdict='Increases closing speed by '+impact(-delta)+' (up to '+impact(m.impact)+').'
    else verdict='Reaches contact at a similar '+impact(m.impact)+' relative speed.'
   }else{
    verdict='Turns your clear drive into contact at '+impact(m.impact)+' relative speed.'
   }
  }else if(m.state==='no-cue'){
   verdict='No hazard warning triggered while coasting at '+sel.speed+' km/h.'
  }else{
   verdict='Outcome remains unresolved within the simulated road length.'
  }

  let note=''
  if(m.reactionDistance!=null&&m.reactionDistance>0){
   note='Reaction travel: '+humanDist(m.reactionDistance,veh)+'.'
  }
  if(sel.speed!==origSpeed&&origCue!=null&&m.cue!=null&&Math.abs(m.cue-origCue)>0.2){
   note+=(note?' ':'')+'Note: at '+sel.speed+' km/h the warning itself shifts to '+seconds(m.cue)+' (was '+seconds(origCue)+'), which changes when reaction timing starts.'
  }
  const kind=tags.includes('environment')?'Condition test · outside driver control':tags.includes('vehicle')?'Vehicle setup test':'Driver choice test'
  return {
   kind,
   tone,
   setup:changes.length?changes[0][0].toUpperCase()+changes[0].slice(1)+(changes.length>1?' · '+changes.slice(1).join(' · '):''):'Current experiment',
   verdict,
   note
  }
 }

 const api={explain,explainExperiment,humanDist,vehicleLengths}
 if(typeof module!=='undefined')module.exports=api
 else root.DriveStory=api
})(globalThis,typeof module!=='undefined'?require('./lab'):AtlasLab,typeof module!=='undefined'?require('./atlas'):{vehicles,forces})
