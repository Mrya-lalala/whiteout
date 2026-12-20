const assert=require('node:assert/strict'),lab=require('./api/lab'),{explain,explainExperiment}=require('./api/debrief')
const road=id=>require('./api/scenarios/'+id),profile=id=>require('./api/profiles/'+id)
const {vehicles,run}=require('./api/atlas')
const ids=['yamuna','agumbe','atal','zojila','zuluk']
const counts={},outcomes={},seen=new Set()
let n=0,pairs=0,altChecked=0

function verifyAlternative(c,p,o,speed,original,a){
 const {input,metrics}=a
 const test=run({...c,speed:input.speed},p,{...o,...input,hard:false},{watch:true}).summary
 assert.deepEqual(metrics,lab.measure(test,input.brake,c.start))
 assert(a.start<=Math.max(test.end,original.end))
 assert(['driver','environment','vehicle'].includes(a.category),'valid category '+a.category)
 // Regression: never claim vehicle stopped when it actually passed in motion
 if(metrics.state==='clear'&&metrics.stopTime===null){
  assert.doesNotMatch(a.text,/stops with a minimum gap/i,'passed clear must not say stops: '+a.text)
 }
 if(original.hit&&test.hit){
  assert(test.impact<original.impact)
  assert.doesNotMatch(a.text,/minimum gap|avoided|no contact/)
 }
 if(!test.hit)assert(test.stopped||test.passed)
 if(input.brake!=null&&input.speed===speed&&input.brake!==o.brake&&a.category==='driver'){
  assert(input.brake>=lab.model(c,p,o,speed).cue)
 }
 if(a.category==='environment'){
  assert.match(a.text,/condition|not a driver choice/i,'environment change must not be framed as driver decision')
 }
 altChecked++
}

function check(c,p,o,analysis){
 const before=JSON.stringify(o),s=explain(c,p,o,analysis)
 assert.equal(JSON.stringify(o),before)
 const speed=c.speed+(o.hard?10:0)
 const original=run(c,p,o,{watch:true}).summary
 assert.deepEqual(s.recorded,lab.measure(original,o.brake,c.start))
 assert.equal(s.recorded.state,lab.state(original))
 // Regression: no NaN/Infinity/undefined or fault/guarantee/probability claims
 assert.doesNotMatch(JSON.stringify(s),/NaN|Infinity|undefined|guarantee|your fault|100% safe|injury probability/i)
 assert(s.headline.length>8&&s.why.length>10&&s.takeaway.length>10)
 assert.notEqual(s.why,s.takeaway,'takeaway should not duplicate why')
 assert.notEqual(s.outcomeType,'unavoidable')
 if(s.outcomeType==='timing-limited')assert.equal(analysis?.status,'none-found')
 if(s.recorded.reactionDistance!=null)assert.equal(s.lengths,s.recorded.reactionDistance/vehicles[o.vehicle][9])
 for(const e of s.events)assert(Number.isFinite(e.t)&&Number.isFinite(e.s)&&e.t<=original.end)
 for(const fc of s.factorCards){
  assert(Number.isFinite(fc.focusT)&&Number.isFinite(fc.focusS)&&[0,1,2].includes(fc.layer))
 }
 if(s.recorded.state==='unknown'){
  assert(!s.comparison)
  assert.equal(s.outcomeType,'indeterminate')
 }
 if(s.recorded.state==='late-contact'){
  assert.match(s.headline,/then traffic hit/)
  assert.equal(s.outcomeType,'late-contact')
 }
 if(s.recorded.state==='clear'){
  assert.doesNotMatch(s.headline,/collided/)
  assert(['clear','near-miss'].includes(s.outcomeType))
 }
 for(const k of s.factors)seen.add(k)
 const a=s.comparison
 if(a){
  verifyAlternative(c,p,o,speed,original,a)
  pairs++
 }
 for(const alt of (s.alternatives||[])){
  if(alt!==a)verifyAlternative(c,p,o,speed,original,alt)
 }
 n++
 counts[s.recorded.state]=(counts[s.recorded.state]||0)+1
 outcomes[s.outcomeType]=(outcomes[s.outcomeType]||0)+1
 return s
}

for(const id of ids){
 const c=road(id),p=profile(id)
 for(const vehicle of c.vehicles)for(const variant of [0,1,2]){
  const o={vehicle,variant},base=lab.model(c,p,o,c.speed)
  const a=vehicle===c.vehicle?lab.analyse(c,p,o):null
  for(const brake of [null,0,base.cue,base.cue+.5,Math.min(base.coast.end,base.cue+1.5)])
   check(c,p,{...o,brake},a)
  check(c,p,{...o,brake:null,clear:true,hard:true})
 }
}

// Reference cases & outcome-category regressions
const c=road('yamuna'),p=profile('yamuna'),o={vehicle:'hatch',variant:0,brake:null},a=lab.analyse(c,p,o)
const y=check(c,p,o,a)
assert.equal(y.comparison.input.brake,a.cue+.5)
assert.match(y.comparison.text,/12.3 m/)
assert.match(y.comparison.text,/car lengths/)
assert.deepEqual(y,explain(c,p,o,a))

// Near miss (1.65 cm margin)
const near=check(c,p,{...o,brake:a.latest},a)
assert.equal(near.outcomeType,'near-miss')
assert.match(near.headline,/0.016 m/)
assert.equal(near.comparison.metrics.state,'contact')
assert.equal(near.comparison.input.brake,a.latest+1/120)

// No tested post-warning pedal timing worked with the original setup.
const unav=check(c,p,{vehicle:'hatch',variant:2,brake:null},lab.analyse(c,p,{vehicle:'hatch',variant:2,brake:null}))
assert.equal(unav.outcomeType,'timing-limited')
assert.match(unav.why,/no tested brake pedal timing/i)
assert(unav.factors.includes('immediate'))

// Brake overheating + engine braking rescue (Zuluk default truck)
const zu=road('zuluk'),zp=profile('zuluk'),zo={vehicle:'truck',variant:0,brake:null}
const zStory=check(zu,zp,zo,lab.analyse(zu,zp,zo))
assert.equal(zStory.outcomeType,'timing-limited')
assert.equal(zStory.comparison.input.speed,zu.speed)
assert.match(zStory.why,/tested.*pedal/i)
for(const status of ['unavailable','indeterminate','window']){
 const fallback=explain(zu,zp,zo,{status})
 assert.notEqual(fallback.outcomeType,'timing-limited')
 assert.doesNotMatch(fallback.why,/no tested/i)
}
// Change only starting temperature. A different cue must never move the pedal.
const coldRoad={...zu,temperature:28}
const coldCoast=run(coldRoad,zp,zo,{watch:true}).summary
assert(coldCoast.hit)
assert.equal(coldCoast.impact.toFixed(1),'29.6')
assert.match(zStory.insights[0],/no pedal.*29\.6 km\/h/i)
assert.doesNotMatch(zStory.insights[0],/stopped|stops|21\.2 m/i)
const pedal={...zo,brake:zStory.recorded.cue+.5}
const coldPedal=run(coldRoad,zp,pedal,{watch:true}).summary
assert(coldPedal.stopped && !coldPedal.hit)
assert.equal(coldPedal.reveal,null)
const fixedClock=explain(zu,zp,pedal)
assert(fixedClock.insights[0].includes(coldPedal.minimum.toFixed(1)+' m'))
assert.match(fixedClock.insights[0],/same pedal time/i)
assert(zStory.factors.includes('heat'))
assert.equal(zStory.comparison.input.gear,true)
assert.equal(zStory.comparison.metrics.state,'clear')
assert.match(zStory.takeaway,/engine braking/i)

// Tunnel glare + snow (Atal Tunnel portal traffic)
const at=road('atal'),atp=profile('atal'),ato={vehicle:'hatch',variant:0,brake:null}
const aStory=check(at,atp,ato,lab.analyse(at,atp,ato))
assert(aStory.factors.includes('glare'))

// Oncoming traffic pass-vs-stop accuracy (Zoji La blind curve)
const zj=road('zojila'),zjp=profile('zojila'),zjo={vehicle:'hatch',variant:0,brake:null}
const zjStory=check(zj,zjp,zjo,lab.analyse(zj,zjp,zjo))
assert.match(zjStory.comparison.text,/passes clear/i)

// Late contact after stopping (Agumbe bus 38 km/h +0.30 s)
const ag=road('agumbe'),ap=profile('agumbe'),bus={vehicle:'bus',variant:0}
const late=check({...ag,speed:38},ap,{...bus,brake:lab.model(ag,ap,bus,38).cue+.3})
assert.equal(late.recorded.state,'late-contact')
assert.equal(late.outcomeType,'late-contact')

// Indeterminate / no-cue timeout
const none=check({...c,sight:0,traffic:[[{...c.traffic[2][0],v:120}]]},p,o)
assert.equal(none.recorded.cue,null)
assert.equal(none.recorded.state,'unknown')
assert.equal(none.outcomeType,'indeterminate')

// Live Brake Lab experiment translator (explainExperiment) checks
const origRun=run(c,p,o,{watch:true}).summary
const sel105=lab.model(c,p,o,105).point(1.5,true)
const ex105=explainExperiment(c,p,o,origRun,{...sel105,clear:false,light:false,gear:false})
assert.equal(ex105.tone,'clear')
assert.match(ex105.note,/warning itself shifts/i,'explains Yamuna 105 km/h cue shift honestly')
const selWeather=lab.model(c,p,{...o,clear:true},96).point(0.5,true)
const exWeather=explainExperiment(c,p,o,origRun,{...selWeather,clear:true,light:false,gear:false})
assert.match(exWeather.kind,/outside driver control/i)

for(const k of ['queue','reaction','early','immediate','grip','slope','heat','oncoming','visibility','bend','merge','glare','speed']){
 assert(seen.has(k),'missing factor '+k)
}
for(const ot of ['clear','near-miss','late-contact','timing-limited','no-brake','late-brake','indeterminate']){
 assert(outcomes[ot]>0,'missing outcomeType '+ot)
}
console.log({n,pairs,altChecked,counts,outcomes,seen:[...seen]})
