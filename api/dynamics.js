'use strict'
// Illustrative straight-line solver. SI internally. Road falls with positive downhill %.
// A fixed 120 Hz clock is split at exact control transitions and contact.
function incident({speed,grip,delay,mass=12000,grade=0,lag=.18,ramp=.32,range=55}){
 if(![42,54,66].includes(speed)||![.22,.32,.48].includes(grip)||
 ![8000,12000,18000].includes(mass)||![0,4,8].includes(grade)||
 !(delay===null||Number.isFinite(delay)&&delay>=0&&delay<=10)||
 !(Number.isFinite(range)&&range>=55&&range<=200)||
 ![lag,ramp].every(x=>Number.isFinite(x)&&x>=0&&x<=1))throw Error('Invalid run')
 const angle=Math.atan(grade/100),normal=mass*9.81*Math.cos(angle)
 // Hypothetical geometry, not vehicle calibration. Distances in m, forces in N.
 // CG 2.1 m behind front axle gives 56.25% static front load on level ground.
 const model={wheelbase:4.8,cgFromFront:2.1,cgHeight:1.25,frontBrakeBias:.6,maxBrakeForce:54000}
 const rolling=.009*normal,downhill=mass*9.81*Math.sin(angle)
 const staticFront=normal*(model.wheelbase-model.cgFromFront)/model.wheelbase
 function axles(pressure){
  const demand=model.maxBrakeForce*pressure
  const frontDemand=demand*model.frontBrakeBias,rearDemand=demand-frontDemand
  // Quasi-static pitch balance: rolling and braking act at road height;
  // aerodynamic drag acts at CG. Parked downhill load shifts forward by G*h/L;
  // its inertial downhill-acceleration term cancels when expressed in B + R.
  // No suspension transients, ABS cycling, lateral forces, or thermal fade.
  function loads(brake){
   const front=Math.max(0,Math.min(normal,staticFront+(brake+rolling)*model.cgHeight/model.wheelbase))
   return [front,normal-front]
  }
  // Solve B = sum(min(axle demand, grip * axle normal load(B))).
  // Transfer slope * grip < 1 for supported inputs: unique fixed point.
  // 44 bisections of the requested-force bracket resolve well below 1e-8 N.
  let low=0,high=demand
  for(let i=0;i<44;i++){
   const brake=(low+high)/2,[front,rear]=loads(brake)
   const available=Math.min(frontDemand,grip*front)+Math.min(rearDemand,grip*rear)
   if(brake<available)low=brake;else high=brake
  }
  const [frontNormal,rearNormal]=loads((low+high)/2)
  return [Math.min(frontDemand,grip*frontNormal),Math.min(rearDemand,grip*rearNormal),frontNormal,rearNormal]
 }
 const brakeOn=delay===null?Infinity:delay+lag
 function simulate(k){
  const initial=k/3.6
  let t=0,x=0,v=initial,hit=false,atPedal=null,atPressure=null
  // Indices 0–4: time (s), distance (m), speed (m/s), pressure (0–1), a (m/s²).
  // 5–8: front/rear brake force, front/rear normal load (N). Endpoint telemetry
  // describes the preceding substep, like acceleration; initial a stays zero.
  const frames=[[0,0,v,0,0,...axles(0)]]
  const maxTicks=range>55?7200:3600
  for(let tick=1;tick<=maxTicks&&!hit&&v>0;tick++){
   let target=tick/120
   while(t<target-1e-10&&!hit&&v>0){
    let end=target
    for(const event of [delay,brakeOn,brakeOn+ramp]){
     if(event!==null&&event>t+1e-10&&event<end)end=event
    }
    if(delay!==null&&t>=delay-1e-10&&atPedal===null)atPedal=x
    if(t>=brakeOn-1e-10&&atPressure===null)atPressure=x
    const m=(t+end)/2
    const pressure=m<brakeOn?0:ramp===0?1:Math.min(1,(m-brakeOn)/ramp)
    const axle=axles(pressure),brake=axle[0]+axle[1]
    const a=(downhill-rolling-4*v*v-brake)/mass
    let dt=end-t
    if(a<0) dt=Math.min(dt,v/-a)
    let dx=dt*(v+.5*a*dt)
    if(x+dx>=range){
     dx=range-x
     dt=2*dx/(v+Math.sqrt(Math.max(0,v*v+2*a*dx)))
     hit=true
    }
    t+=dt;x+=dx;v=Math.max(0,v+a*dt)
    if(v<1e-8)v=0
    frames.push([t,x,v,pressure,a,...axle])
   }
  }
  if(!hit&&v>0)throw Error('Scenario ran beyond the time limit')
  return {k,v:initial,hit,end:t,impactKmh:hit?v*3.6:0,margin:range-x,reaction:atPedal,pressureAt:atPressure,frames}
 }
 return {range,delay,mass,grade,grip,lag,ramp,model,actual:simulate(speed),slower:simulate(speed-12)}
}
function sampleRun(run,t){
 const f=run.frames
 if(t<=0)return f[0]
 if(t>=run.end)return f[f.length-1]
 let lo=0,hi=f.length-1
 while(hi-lo>1){let mid=(lo+hi)>>1;if(f[mid][0]<=t)lo=mid;else hi=mid}
 const [time,x,v]=f[lo],a=f[hi][4],dt=t-time
 return [t,x+dt*(v+.5*a*dt),v+a*dt,f[hi][3],a,...f[hi].slice(5)]
}
if(typeof module!=='undefined')module.exports={incident,sampleRun}
