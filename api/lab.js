// One implementation for classic scripts, workers and Node. SI except entry/impact km/h.
;(function(root,simulate){
 const tick=1/120
 const state=s=>s.hit?(s.stopTime!=null?'late-contact':'contact'):
  s.unresolved?'unknown':s.passed||s.stopped?'clear':'unknown'
 function model(c,path,o,speed){
  if(!Number.isFinite(speed)||speed<10||speed>150)throw Error('speed')
  const road={...c,speed},options={...o,hard:false,delta:0}
  function at(brake,compact=true){
   return simulate(road,path,{...options,brake},{compact,watch:true})
  }
  const coast=at(null).summary,cue=coast.reveal?.t??null
  function point(reaction,full=false){
   if(!Number.isFinite(reaction)||reaction<0||reaction>90)throw Error('reaction')
   const scheduled=cue===null?null:cue+reaction
   const brake=scheduled!==null&&scheduled<=coast.end?scheduled:null
   const result=full?at(brake,false):null
   const s=result?.summary??(brake===null?coast:at(brake).summary)
   const metrics=measure(s,brake,c.start)
   if(cue===null)metrics.state='no-cue'
   return full?{speed,reaction:cue===null?null:reaction,brake,result,metrics}:metrics
  }
  return {at,point,coast,cue}
 }
 function measure(s,brake,start){
  const applied=s.pedal!==null?brake:null
  return {state:state(s),impact:s.hit?s.impact:null,minimum:s.minimum,
   stopDistance:s.stopStation==null?null:s.stopStation-start,stopTime:s.stopTime,pressureTime:s.pressureTime,
   end:s.end,cue:s.reveal?.t??null,brake:applied,peak:s.peak,
   reactionDistance:applied!==null&&s.reveal&&applied>=s.reveal.t?s.pedal-s.reveal.s:null,
   pressureDistance:s.pressure===null?null:(s.stopStation??s.distance)-s.pressure}
 }
 // Exhaustive on the model clock for ordinary windows. Longer runs get
 // a bounded survey, then subdivide every observed change to adjacent ticks.
 function scan(first,last,classify){
  const stride=Math.max(1,Math.ceil((last-first)/720)),samples=new Map()
  function visit(i){
   if(!samples.has(i))samples.set(i,classify(i*tick))
   return samples.get(i)
  }
  function refine(a,b){
   if(b-a<=1||visit(a)===visit(b))return
   const m=Math.floor((a+b)/2)
   visit(m);refine(a,m);refine(m,b)
  }
  visit(first)
  for(let a=first;a<last;a+=stride){
   const b=Math.min(last,a+stride)
   visit(b);refine(a,b)
  }
  const intervals=[]
  let active=null,unknown=false
  for(const [i,v] of [...samples].sort((a,b)=>a[0]-b[0])){
   if(v==='unknown')unknown=true
   if(v!=='clear'){active=null;continue}
   if(!active){active={start:i*tick,end:i*tick};intervals.push(active)}
   active.end=i*tick
  }
  return {intervals,unknown,resolution:stride*tick,samples:samples.size}
 }
 function analyse(c,path,o){
  const actual=o.brake??null,speed=c.speed+(o.hard?10:0)
  const {at,coast,cue,point}=model(c,path,o,speed)
  const recorded=at(actual).summary
  const markers=[],findings=[]
  if(cue!==null)markers.push({label:'Cue',t:cue,s:coast.reveal.s})
  if(recorded.pedal!==null)markers.push({label:'Pedal',t:actual,s:recorded.pedal})
  if(recorded.pressure!==null)markers.push({label:'Pressure',t:recorded.pressureTime,s:recorded.pressure})
  if(recorded.stopTime!==null)markers.push({label:'Stop',t:recorded.stopTime,s:recorded.stopStation})
  if(recorded.hit)markers.push({label:'Contact',t:recorded.end,s:recorded.distance})
  const report={cue,actual,latest:null,window:null,margin:null,metres:null,avoidable:null,
   intervals:[],resolution:tick,samples:0,markers,findings,recordedState:state(recorded),coastState:state(coast)}
  const describe=m=>m.state==='clear'?(m.minimum===null?'clear':m.minimum.toFixed(m.minimum<.1?3:1)+' m minimum gap'):
   m.impact!==null?m.impact.toFixed(1)+' km/h relative impact':m.state==='no-cue'?'no cue':'unresolved'
  if(recorded.stopTime!==null&&recorded.hit)findings.push('Approaching traffic reaches the stopped vehicle at '+recorded.end.toFixed(2)+' s.')
  if(cue!==null){
   const instant=point(0)
   report.immediate=instant.state
   findings.push('Pedal at the cue → '+describe(instant)+'.')
   const delay=actual===null?.5:Math.max(0,actual-cue)
   const lower=model(c,path,o,speed-10).point(delay)
   const same=point(delay)
   if(lower.state!=='no-cue')findings.push('At +'+delay.toFixed(2)+' s from each cue, '+speed+' km/h → '+describe(same)+' · '+(speed-10)+' km/h → '+describe(lower)+'.')
   if(c.temperature>260){
    const cold=model({...c,temperature:28},path,o,speed).point(delay)
    findings.push('Starting at 28 °C instead of '+c.temperature+' °C at that delay → '+describe(cold)+'.')
   }
   // A change in the first cue can reverse an adjacent speed comparison.
   // Find the actual integer speed pair and hold absolute pedal time fixed
   // for a third run to isolate the clock change.
   for(let k=Math.max(10,speed-30);k<speed+19;k++){
    if(!c.traffic[o.variant??0].some(r=>r.s-c.start<=coast.reveal.sight&&k-r.v<=10.8&&k+1-r.v>10.8))continue
    const a=model(c,path,o,k),b=model(c,path,o,k+1)
    if(a.cue===null||a.cue<=0||b.cue!==0)continue
    const left=a.point(1.5),right=b.point(1.5)
    if(left.brake===null||left.state!=='contact'||right.state!=='clear')continue
    const fixed=measure(b.at(left.brake).summary,left.brake,c.start)
    report.clockComparison={speeds:[k,k+1],left,right,fixed}
    findings.push('At +1.5 s, '+k+' km/h gives '+describe(left)+' but '+(k+1)+' km/h gives '+describe(right)+'. The closing-speed cue moves to launch. Keeping the '+left.brake.toFixed(2)+' s pedal clock at '+(k+1)+' km/h gives '+describe(fixed)+'.')
    break
   }
  }
  if(state(coast)==='clear')return {...report,status:'unnecessary'}
  if(cue===null)return {...report,status:'no-cue'}
  const survey=scan(Math.round(cue/tick),Math.round(coast.end/tick),t=>state(at(t).summary))
  Object.assign(report,survey)
  for(const span of report.intervals){
   span.startS=at(span.start).summary.pedal
   span.endS=at(span.end).summary.pedal
  }
  const latest=survey.intervals.at(-1)?.end
  if(latest!==undefined)report.avoidable=true
  if(survey.unknown||state(coast)==='unknown')return {...report,status:'indeterminate'}
  if(latest===undefined){
   if(survey.resolution===tick)report.avoidable=false
   return {...report,status:'none-found'}
  }
  const station=report.intervals.at(-1).endS
  const edge=measure(at(latest).summary,latest,c.start)
  const next=measure(at(latest+tick).summary,latest+tick,c.start)
  report.edge={edge,next}
  findings.unshift('At '+latest.toFixed(3)+' s → '+describe(edge)+'. One tick later (8.33 ms) → '+describe(next)+'.')
  markers.push({label:'Latest sampled',t:latest,s:station})
  return {...report,status:'window',latest,window:latest-cue,
   margin:actual===null?null:latest-actual,
   metres:recorded.pedal===null?null:station-recorded.pedal}
 }
 function grid(speed,coast){
  const range=(a,b)=>Array.from({length:50},(_,i)=>+(a+(b-a)*i/49).toFixed(4))
  const first=Math.max(10,speed-30)
  return {speeds:range(first,first+49),
   reactions:range(0,Math.max(2,Math.min(8,coast.end-(coast.reveal?.t??0))))}
 }
 const api={model,analyse,scan,grid,measure,state}
 if(typeof module!=='undefined')module.exports=api
 else root.AtlasLab=api
})(globalThis,typeof module!=='undefined'?require('./atlas').run:run)

