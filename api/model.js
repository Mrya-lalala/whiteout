'use strict';
// All units SI except the initial speed. Flat road, instantaneous constant braking.
function analyse({speed,grip,delay}){
 if(![42,54,66].includes(speed)||![0.22,0.32,0.48].includes(grip)||
    !(delay===null||Number.isFinite(delay)&&delay>=0&&delay<=10))throw Error('Invalid run');
 const range=55,a=9.81*grip;
 function run(k){
  const v=k/3.6,brake=v*v/(2*a),reaction=delay===null?null:v*delay;
  const margin=reaction===null?null:range-reaction-brake;
  const impact=delay===null||reaction>=range?v:Math.sqrt(Math.max(0,v*v-2*a*(range-reaction)));
  const hit=margin===null||margin<0;
  const end=delay===null||reaction>=range?range/v:delay+(v-impact)/a;
  return {k,v,brake,reaction,margin,hit,end,impactKmh:impact*3.6}
 }
 return {range,a,delay,actual:run(speed),slower:run(speed-12)}
}
if(typeof module!=='undefined')module.exports={analyse};
