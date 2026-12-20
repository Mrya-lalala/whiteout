import '../api/lab.js'
const emit=(type,data={})=>window.dispatchEvent(new CustomEvent('whiteout:lab',{detail:{type,...data}}))
import '../api/debrief.js'
const status=message=>emit('status',{message})
function worker(data,receive,unavailable){
 let w,live=true
 function cancel(){live=false;w?.terminate()}
 function fail(){
  if(!live)return
  cancel()
  if(unavailable)unavailable()
  else status('Map unavailable · individual browser simulations still active')
 }
 try{
  w=new Worker(new URL('./lab-worker.js',import.meta.url))
  w.onerror=fail
  w.onmessage=e=>{if(live&&receive(e.data))cancel()}
  w.postMessage(data)
 }catch{fail()}
 return cancel
}
export function investigate(render,seek){
 let session,prepared,cache=new Map(),lastRequest=-Infinity
 function release(){
  prepared?.cancel()
  prepared=null
 }
 function prepare(road,path,options,trace){
  if(prepared?.trace===trace){
   if(prepared.analysis)emit('boundary',{analysis:prepared.analysis})
   return
  }
  release()
  const entry=prepared={trace}
  function publish({analysis,story}){
   entry.analysis=analysis
   emit('boundary',{analysis})
   try{emit('debrief',{story:story??DriveStory.explain(road,path,options,analysis)})}
   catch(e){console.warn(e)}
   return true
  }
  entry.cancel=worker({road,path,options},publish,()=>publish({analysis:{
   status:'unavailable',markers:[],intervals:[],latest:null,
   findings:['Boundary worker unavailable. Individual simulations still run in this browser.']
  }}))
 }
 function close(){
  if(!session)return
  const old=session;session=null
  old.map?.();old.abort?.abort()
  emit('close')
 }
 function map(s){
  const {road,path,options,params}=s
  const key=JSON.stringify([road.id,options.vehicle,options.variant,options.mapped,options.hard,params.clear,params.light,params.gear])
  if(key===s.key)return
  s.key=key;s.map?.()
  const speed=s.trace.summary.speed
  const settings={...options,...params}
  const grid=AtlasLab.grid(speed,AtlasLab.model(road,path,settings,speed).coast)
  emit('grid',grid)
  if(cache.has(key)){
   for(const column of cache.get(key))emit('column',column)
   status('Browser · cached 2,500 simulations')
   return
  }
  status('Browser · computing map')
  const columns=[]
  s.map=worker({road,path,options:settings,grid},column=>{
   columns.push(column);emit('column',column)
   if(columns.length===grid.speeds.length){
    cache.set(key,columns)
    if(cache.size>4)cache.delete(cache.keys().next().value)
    status('Browser · 2,500 simulations')
    return true
   }
  })
 }
 function select(input){
  const s=session
  if(!s)return
  const {road,path,options}=s
  const params={...s.params}
  for(const k of ['gear','light','clear'])if(typeof input[k]==='boolean')params[k]=input[k]
  const speed=input.speed??s.speed
  const key=JSON.stringify([speed,params])
  if(key!==s.modelKey){
   s.model=AtlasLab.model(road,path,{...options,...params},speed)
   s.modelKey=key
  }
  const m=s.model
  let point,request
  const holdClock=s.request&&'brake' in s.request&&(s.request.brake===null||s.point.reaction===null||s.point.reaction<0)
  if('brake' in input||(!('reaction' in input)&&holdClock)){
   const brake='brake' in input?input.brake:s.request.brake
   const result=m.at(brake,false)
   point={speed,brake:result.summary.pedal===null?null:brake,result,reaction:brake===null||m.cue===null?null:brake-m.cue,
    metrics:AtlasLab.measure(result.summary,brake,road.start)}
   request={speed,brake}
  }else{
   const reaction=input.reaction??s.delay
   point=m.point(reaction,true)
   request={speed,reaction}
  }
  if('reaction' in request)s.delay=request.reaction
  else if(point.reaction!==null&&point.reaction>=0)s.delay=point.reaction
  s.abort?.abort()
  Object.assign(s,{speed,params,point,request})
  render(point,m)
  emit('selection',{...point,...params})
  map(s)
  return point
 }
 async function verify(){
  const s=session
  function finish(ok,runtime,message){
   const response={ok,runtime,message}
   if(session===s)emit('verify',response)
   return response
  }
  if(!s?.point)return
  if(performance.now()-lastRequest<1500)return finish(false,'browser','Please wait before checking again')
  lastRequest=performance.now()
  const {options,params,point,request,model}=s
  const {id,vehicle,variant,mapped}=options
  const points=[request,{speed:s.speed,reaction:0},{speed:s.speed,reaction:1.5}]
  const expected=[point.metrics,model.point(0),model.point(1.5)]
  const controller=s.abort=new AbortController()
  try{
   const res=await fetch('/analyse',{method:'POST',headers:{'Content-Type':'application/json'},
    signal:AbortSignal.any([controller.signal,AbortSignal.timeout(5000)]),
    body:JSON.stringify({engine:'lab',id,vehicle,variant,mapped,...params,points})})
   if(!res.ok)throw Error()
   const data=await res.json()
   if(controller.signal.aborted)return
   const runtime=data.runtime==='aws-lambda'&&location.protocol==='https:'&&res.headers.get('x-whiteout-runtime')==='aws-lambda'?'aws-lambda':
    ['local-node','sam-local'].includes(data.runtime)?data.runtime:'unknown'
   const ok=JSON.stringify(expected)===JSON.stringify(data.points)
   return finish(ok,runtime,ok?runtime+' · 3 outcomes verified':'Mismatch · browser replay retained')
  }catch{
   if(!controller.signal.aborted)return finish(false,'browser','API unavailable · browser replay retained')
  }
 }
 window.whiteoutLab={select,seek,verify,prepare,release}
 return {close,open(road,path,options,trace){
  close()
  const s=session={road,path,options,trace,speed:trace.summary.speed,delay:.5,
   params:{clear:!!options.clear,light:!!options.light,gear:!!options.gear}}
  emit('open',{road,path,options,trace})
  prepare(road,path,options,trace)
  if(options.brake===null)select({reaction:.5})
  else select({brake:Math.max(0,options.brake-.75)})
 }}
}


