const fs=require('node:fs'),assert=require('node:assert/strict'),lab=require('./api/lab')
const {handler}=require('./api/index')
async function profile(){
 const rows=[]
 for(const id of ['yamuna','atal','agumbe','zojila','zuluk']){
  const c=require('./api/scenarios/'+id),p=require('./api/profiles/'+id)
  const o={vehicle:c.vehicle,variant:0}
  const start=performance.now()
  const a=lab.analyse(c,p,o)
  const t=performance.now()
  const {speeds,reactions}=lab.grid(c.speed,lab.model(c,p,o,c.speed).coast)
  const counts={},durations=[]
  for(const speed of speeds){
   const m=lab.model(c,p,o,speed)
   for(const reaction of reactions){
    const {state}=m.point(reaction)
    counts[state]=(counts[state]||0)+1
   }
  }
  const total=performance.now()-t
  for(const speed of speeds){
   const now=performance.now()
   const m=lab.model(c,p,o,speed)
   m.point(.5,true)
   durations.push(performance.now()-now)
  }
  durations.sort((a,b)=>a-b)
  const points=speeds.slice(0,16).map(speed=>({speed,reaction:.5}))
  const apiStart=performance.now()
  const res=await handler({body:JSON.stringify({engine:'lab',id,...o,points})})
  const apiMs=performance.now()-apiStart
  assert.equal(res.statusCode,200)
  rows.push({id,vehicle:o.vehicle,status:a.status,cue:a.cue,latest:a.latest,samples:a.samples,
   boundaryMs:Math.round(t-start),gridMs:Math.round(total),selectionP95Ms:+durations[47].toFixed(2),
   api16Ms:+apiMs.toFixed(2),bytes:Buffer.byteLength(res.body),counts})
 }
 console.table(rows)
 fs.mkdirSync('verification/phase6',{recursive:true})
 fs.writeFileSync('verification/phase6/profile.json',JSON.stringify({node:process.version,cpu:require('os').cpus()[0].model,rows},null,2))
}
profile()

