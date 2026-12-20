function sample(r,t){
 const a=r.frames,i=Math.min(a.length-1,Math.floor(t*30)),b=a[i],d=a[i+1]
 if(!d||t>=r.summary.end)return a.at(-1)
 const u=(t-b.t)/(d.t-b.t)
 const lerp=(x,y)=>x+(y-x)*u
 const blendCar=(p,q)=>({...p,s:lerp(p.s,q.s),v:lerp(p.v,q.v),x:lerp(p.x,q.x)})
 return {
  ...b,t,
  s:lerp(b.s,d.s),v:lerp(b.v,d.v),
  temp:lerp(b.temp,d.temp),fade:lerp(b.fade,d.fade),
  mu:lerp(b.mu,d.mu),sight:lerp(b.sight,d.sight),
  grade:lerp(b.grade,d.grade),k:lerp(b.k,d.k),
  F:lerp(b.F,d.F),R:lerp(b.R,d.R),E:lerp(b.E,d.E),
  N:lerp(b.N,d.N),rear:lerp(b.rear,d.rear),
  cars:b.cars.map((p,j)=>blendCar(p,d.cars[j]))
 }
}

function replayEnd(a,b){return Math.max(a.summary.end,b.summary.end)}
function replayPair(a,b,seconds){
 const end=replayEnd(a,b)
 const t=Math.min(end,Math.max(0,seconds))
 return {t,end,actual:sample(a,t),alternative:sample(b,t)}
}
if(typeof module!=='undefined')module.exports={sample,replayEnd,replayPair}
