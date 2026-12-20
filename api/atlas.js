// SI, signed traffic velocity. Bumper stations increase along the player's route.
const vehicles={
 // tare, payload, wheelbase, CG height, static front share, bias, N, J/K, engine N, length,width,height,drag
 hatch:[950,200,2.45,.53,.6,.72,11500,16000,550,3.86,1.74,1.52,.38],
 suv:[1680,340,2.75,.72,.55,.68,18600,24000,940,4.52,1.89,1.8,.54],
 truck:[8000,9000,4.8,1.25,.5625,.6,54000,85000,11500,8.4,2.5,3.97,4],
 bus:[9500,4200,5.6,1.18,.43,.53,66000,77000,8300,11,2.55,3.4,3.6],
 rock:[0,0,0,0,0,0,0,0,0,2,2,1.4],tree:[0,0,0,0,0,0,0,0,0,1,4,.7]
}
function fitBumpers(type,front,rear){
 const scale=vehicles[type][9]/(rear-front)
 return {scale,offset:-front*scale}
}
function profile(path,s){
 const i=Math.max(0,Math.min(path.length-2,Math.floor(s))),f=Math.min(1,Math.max(0,s-i))
 return path[i].map((v,j)=>v+(path[i+1][j]-v)*f)
}
function forces(V,m,v,grade,k,mu,temp,p,gear){
 const [,,L,h,share,bias,cap,,, ,,,drag]=V
 const normal=m*9.81/Math.hypot(1,grade),roll=.009*normal
 const lateral=m*v*v*Math.abs(k),grip=Math.sqrt(Math.max(0,mu**2-(lateral/normal)**2))
 const fade=Math.max(.22,1-Math.max(0,temp-260)*.0048)
 const demand=p*cap*fade,engine=gear?V[8]*Math.min(1,v/4):0
 let a=0,b=demand+engine,F,R,E,N
 for(let i=0;i<28;i++){
  const B=(a+b)/2
  N=Math.min(normal,normal*share+(B+roll)*h/L)
  F=Math.min(N*grip,demand*bias)
  E=Math.min((normal-N)*grip,engine)
  R=Math.min((normal-N)*grip-E,demand*(1-bias))
  if(B<F+R+E)a=B;else b=B
 }
 return {F,R,E,N,rear:normal-N,fade,over:lateral>normal*mu,a:(-grade*normal-roll-drag*v*v-F-R-E)/m}
}
function run(c,path,o,{compact=false,watch=false}={}){
 const {vehicle,variant=0,brake=null,clear=false,light=false,gear=false,hard=false,delta=0}=o
 if(!c.vehicles.includes(vehicle)||![0,1,2].includes(variant)||![0,10,20].includes(delta)||
 ![clear,light,gear,hard].every(x=>typeof x==='boolean')||
 !(brake===null||Number.isFinite(brake)&&brake>=0&&brake<=90))throw Error('settings')
 const V=vehicles[vehicle],payload=light?0:V[1],mass=V[0]+payload
 const speed=c.speed+(hard?10:0)-delta,dt=1/120
 let s=c.start,v=speed/3.6,temp=c.temperature,minimum=Infinity,contacts=0,hit=false,impact=0,reveal=null,pedal=null,pressure=null,peak=temp
 const cars=c.traffic[variant].map(r=>({...r,v:r.v/3.6,wait:null,stuck:false,lit:false}))
 const frames=[]
 let stopTime=null,stopStation=null,pressureTime=null,unresolved=false
 for(let tick=0;tick<=10800;tick++){
  const t=tick*dt,[grade,k]=profile(path,s)
  const glare=c.portal&&s>=c.portal&&s<c.portal+38
  const sight=(clear?c.sight*1.65:c.sight)*(glare?.32:c.id==='zuluk'?.85+.15*Math.sin(s/20):1)
  const wet=c.id==='agumbe'?.075*Math.sin(s/13)**2:0
  const mu=Math.min(.85,c.surfaces.filter(r=>s>=r[0]).at(-1)[1]+(clear?.16:-wet))
  if(brake!==null&&t>=brake&&pedal===null)pedal=s
  const p=brake===null?0:Math.max(0,Math.min(1,(t-brake-.18)/.32))
  if(p>0&&pressure===null){pressure=s;pressureTime=t}
  const cycle=c.id==='zuluk'&&tick%480<280&&v>8?.65:0
  const force=forces(V,mass,v,grade,k,mu,temp,Math.max(p,cycle),gear)
  let ttc=null,gap=null,closing=0
  for(const r of cars){
   const d=r.s-s,overlap=Math.abs(r.x-c.lane)<(vehicles[r.type][10]+V[10])/2
   r.visible=d<=sight&&d>=-vehicles[r.type][9]
   if(reveal===null&&r.visible&&(r.v<=0||r.lit||v-r.v>3))reveal={s,t,sight}
   if(!overlap||d< -vehicles[r.type][9])continue
   minimum=Math.min(minimum,Math.max(0,d))
   if(gap===null||d<gap){gap=d;closing=v-r.v}
   if(d<=0){
    hit=true
    if(stopTime!==null)impact=Math.abs(r.v)*3.6
    else{impact=Math.max(0,v-r.v)*3.6;s=Math.max(0,r.s)}
   }
  }
  if(closing>0)ttc=Math.max(0,gap)/closing
  const passed=cars.every(r=>r.v<0&&r.s+vehicles[r.type][9]<s-V[9])
  // Keep the same lateral and overlap tests through an oncoming pass or
  // while a moving participant behind the held station could merge into it.
  if(watch&&v===0&&!hit&&stopTime===null){stopTime=t;stopStation=s}
  const approaching=stopTime!==null&&cars.some(r=>r.v<0?r.s+vehicles[r.type][9]>=s-V[9]:r.v>0&&r.s<=s)
  unresolved=approaching&&!hit&&tick===10800
  const end=hit||passed||(v===0&&!approaching)||s>=550||tick===10800
  if(compact){
   if(end)frames.push({t,s,v})
  }else if(tick%4===0||end)frames.push({t,s,v,temp,grade,k,mu,sight,ttc,p:Math.max(p,cycle),...force,cars:cars.map(({s,v,x,visible,lit})=>({s,v,x,visible,lit}))})
  if(end)break
  // Traffic is ordered from following to leading vehicle. Propagate cues one tick at a time.
  cars.forEach((r,i)=>{
   const lead=cars[i+1],len=vehicles[r.type][9]
   if(r.v>0&&lead&&lead.s-r.s-len<sight&&(lead.lit||lead.v<r.v-2))r.wait??=t+r.delay
   if(r.wait!==null&&t>=r.wait){r.lit=true;r.v=Math.max(0,r.v-dt*Math.min(6,mu*9.81))}
   r.s+=r.v*dt
   const u=Math.max(0,Math.min(1,(r.v<0?r.at-r.s:r.s-r.at)/14))
   const origin=c.traffic[variant][i].x
   r.x=origin+(r.to-origin)*u
  })
  for(let i=cars.length-2;i>=0;i--){
   const r=cars[i],lead=cars[i+1],limit=lead.s-vehicles[r.type][9]
   if(!r.stuck&&r.s>=limit){contacts++;r.s=limit;r.v=lead.v;r.lit=r.stuck=true}
  }
  const next=stopTime===null?Math.max(0,v+force.a*dt):0,dx=(v+next)*dt/2
  temp+=((force.F+force.R)*dx/V[7]-(temp-22)*dt*(.001+.00016*v))
  peak=Math.max(temp,peak);v=next;s+=dx
 }
 const last=frames.at(-1)
 const passed=!hit&&last.v>0&&last.s<550&&last.t<90
 return {frames,summary:{...(watch?{stopTime,stopStation,pressureTime,unresolved}:{}),speed,mass,payload,hit,passed,impact,contacts,minimum:Number.isFinite(minimum)?minimum:null,reveal,pedal,pressure,peak,end:last.t,distance:last.s,stopped:last.v===0&&!hit,finalSpeed:last.v*3.6}}
}
function compare(c,path,o){
 const base=run(c,path,o),b=o.brake
 const changes=[{delta:10},{delta:20},{brake:b==null?(base.summary.reveal?.t??0)+.5:Math.max(0,b-.75)},{clear:!o.clear},{light:!o.light},{gear:!o.gear}]
 return [base,...changes.map(x=>run(c,path,{...o,...x}))]
}
function csv(r){
 const keys=Object.keys(r.frames[0]).filter(k=>k!=='cars')
 return [keys.join(','),...r.frames.map(f=>keys.map(k=>f[k]).join(','))].join('\n')
}
if(typeof module!=='undefined')module.exports={run,compare,vehicles,forces,csv,fitBumpers}

