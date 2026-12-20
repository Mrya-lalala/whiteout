const assert=require('node:assert/strict')
const lab=require('./api/lab'),{run,csv}=require('./api/atlas'),{handler}=require('./api/index')
const {replayPair}=require('./scene/replay')
const road=id=>require('./api/scenarios/'+id),path=id=>require('./api/profiles/'+id)
const c=road('yamuna'),p=path(c.id),o={vehicle:'hatch',variant:0}
const request=body=>handler({body:JSON.stringify(body)})
const approx=(a,b,eps=.05)=>assert(Math.abs(a-b)<eps,a+' vs '+b)
const timed=(fn)=>{const t=performance.now(),value=fn();return [value,+(performance.now()-t).toFixed(2)]}
async function main(){
 const original=run(c,p,o),before=JSON.stringify(original)
 const m=lab.model(c,p,o,96)
 assert.equal(m.coast.end,6.3);approx(m.coast.impact,89.1)
 const early=m.point(.5,true),late=m.point(1.5,true)
 assert.equal(early.metrics.end,8.125);approx(early.metrics.minimum,12.3)
 approx(late.metrics.impact,40.6)
 assert.equal(replayPair(original,early.result,20).alternative.v,0)
 assert.equal(replayPair(original,early.result,20).actual.s,original.summary.distance)
 assert.equal(csv(original),csv(run(c,p,o)))
 assert.equal(csv(early.result),csv(run(c,p,{...o,brake:m.cue+.5})))
 assert.deepEqual(m.point(.5,true),early)
 const [analysis,boundaryMs]=timed(()=>lab.analyse(c,p,o))
 assert.equal(analysis.latest,3.675);assert.equal(analysis.margin,null)
 assert.deepEqual(analysis.clockComparison.speeds,[104,105])
 assert.equal(analysis.clockComparison.fixed.state,'contact')
 assert.equal(analysis.clockComparison.right.state,'clear')
 assert.equal(analysis.edge.next.state,'contact')
 assert.equal(analysis.edge.edge.state,'clear')
 assert.equal(analysis.intervals.at(-1).endS,m.at(analysis.latest).summary.pedal)
 assert.equal(m.at(analysis.latest).summary.hit,false)
 assert.equal(m.at(analysis.latest+1/120).summary.hit,true)
 const delayed=lab.analyse(c,p,{...o,brake:m.cue+1.5})
 assert(delayed.margin<0&&delayed.metres<0)
 assert.deepEqual(lab.scan(0,9,t=>[2,3,7,9].includes(Math.round(t*120))?'clear':'contact').intervals.map(x=>[x.start,x.end].map(t=>Math.round(t*120))),[[2,3],[7,7],[9,9]])
 assert(lab.scan(0,2000,t=>t>3?'unknown':'contact').unknown)
 // Synthetic fixtures with the real lateral merge, traffic and tyre solver.
 // A hatch enters the lane while a second stationary hatch blocks it farther on.
 const merge=(s,at)=>({...c,speed:72,traffic:[[
  {...c.traffic[2][0],s,v:36,x:0,at,delay:1.2},{...c.traffic[2][0],s:140}
 ]]})
 const split=lab.analyse(merge(30,68),p,o)
 assert.equal(split.intervals.length,2)
 const choose=lab.model(merge(30,68),p,o,72)
 for(const [t,state] of [[0,'clear'],[2.5,'contact'],[4,'clear'],[6,'contact']])
  assert.equal(choose.point(t).state,state)
 const later=lab.analyse(merge(11,28),p,o)
 assert.equal(later.immediate,'contact')
 assert(later.avoidable&&later.intervals[0].start>0)
 const caught=lab.model(merge(11,28),p,o,72).point(2.5,true)
 assert.equal(caught.metrics.state,'late-contact')
 assert(caught.metrics.impact>0)
 assert.equal(caught.result.summary.stopStation,caught.result.summary.distance)
 assert.notEqual(m.cue,lab.model(c,p,o,110).cue)
 assert.notEqual(m.cue,lab.model(c,p,{...o,clear:true},96).cue)
 assert.equal(lab.model(c,p,o,150).cue,0)
 assert.equal(m.point(0).reactionDistance,0)
 const hidden={...c,sight:0,traffic:[[{...c.traffic[2][0],v:100}]]}
 const no=lab.model(hidden,p,o,40)
 assert.equal(no.cue,null);assert.equal(no.point(1).state,'no-cue')
 assert.equal(lab.state(no.coast),'unknown')
 assert.equal(lab.analyse(hidden,p,o).status,'no-cue')
 const oncoming={...c,traffic:[[{...c.traffic[2][0],v:-30,s:135}]]}
 const held=lab.model(oncoming,p,o,50).point(.1,true)
 assert.equal(held.metrics.state,'late-contact')
 assert(held.metrics.stopTime<held.metrics.end)
 const bus=lab.model(road('agumbe'),path('agumbe'),{vehicle:'bus'},38).point(.3,true)
 assert.equal(bus.metrics.state,'late-contact')
 assert.equal(bus.metrics.impact,22)
 assert(bus.metrics.stopTime<bus.metrics.end)
 const wide={...oncoming,traffic:[[{...oncoming.traffic[0][0],x:4,to:4}]]}
 assert.equal(lab.analyse(wide,p,o).status,'unnecessary')
 assert.equal(lab.analyse(road('zuluk'),path('zuluk'),{vehicle:'truck'}).status,'none-found')
 assert(lab.grid(38,m.coast).speeds.every(Number.isInteger))
 const grid=lab.grid(96,m.coast)
 const [cells,gridMs]=timed(()=>grid.speeds.map(speed=>{
  const model=lab.model(c,p,o,speed)
  return grid.reactions.map(r=>model.point(r))
 }))
 for(let i=0;i<50;i++){
  const j=(i*7)%50
  assert.deepEqual(cells[i][j],lab.model(c,p,o,grid.speeds[i]).point(grid.reactions[j],true).metrics)
 }
 assert.equal(JSON.stringify(original),before)
 const body={engine:'lab',id:c.id,...o,points:[{speed:96,reaction:.5}]}
 for(const bad of [{id:'../'},{mapped:'true'},{vehicle:'tree'},{variant:4},{points:[]},{points:Array(17).fill(body.points[0])},
  {points:[null]},{points:[{speed:96,reaction:null}]},{points:[{speed:90,brake:null,reaction:1}]},{points:[{speed:151,reaction:1}]},{points:[{speed:90,reaction:-1}]},{extra:'x'.repeat(5000)}]){
  assert.equal((await request({...body,...bad})).statusCode,400)
 }
 const sam=process.env.AWS_SAM_LOCAL
 process.env.AWS_SAM_LOCAL='true'
 assert.equal(JSON.parse((await request(body)).body).runtime,'sam-local')
 if(sam===undefined)delete process.env.AWS_SAM_LOCAL;else process.env.AWS_SAM_LOCAL=sam
 const lambda=process.env.AWS_LAMBDA_FUNCTION_NAME
 process.env.AWS_LAMBDA_FUNCTION_NAME='test-only'
 const event={requestContext:{requestId:'test',apiId:'test'},isBase64Encoded:true,body:Buffer.from(JSON.stringify(body)).toString('base64')}
 assert.equal((await handler(event)).headers['x-whiteout-runtime'],'aws-lambda')
 assert.equal(JSON.parse((await request(body)).body).runtime,'unknown')
 if(lambda===undefined)delete process.env.AWS_LAMBDA_FUNCTION_NAME;else process.env.AWS_LAMBDA_FUNCTION_NAME=lambda
 let cases=0
 for(const id of ['yamuna','agumbe','atal','zojila','zuluk']){
  const roadData=road(id)
  for(const vehicle of roadData.vehicles)for(const variant of [0,1,2]){
   const options={engine:'lab',id,vehicle,variant,clear:variant===1,gear:vehicle==='truck',light:vehicle==='bus',mapped:variant===2}
   const profile=options.mapped?require('./api/mapped/'+id).route.map(r=>[r.grade,r.k]):path(id)
   const points=[{speed:10,reaction:0},{speed:roadData.speed,reaction:.75},{speed:150,reaction:90},{speed:55,brake:null}]
   const res=await request({...options,points})
   assert.equal(res.statusCode,200)
   const data=JSON.parse(res.body)
   for(const [i,pt] of points.entries()){
    const model=lab.model(roadData,profile,options,pt.speed)
    const expected=i===3?lab.measure(model.at(null,false).summary,null,roadData.start):model.point(pt.reaction,true).metrics
    assert.deepEqual(data.points[i],expected);cases++
   }
  }
 }
 console.log({cases,boundaryMs,gridMs,samples:analysis.samples,latest:analysis.latest})
}
main()


