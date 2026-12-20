const assert=require('node:assert/strict'),fs=require('fs')
const {forces,run,compare,csv,vehicles}=require('./api/atlas')
const {handler}=require('./api/index')
const {extract,dem}=require('./extract.cjs')
const sample=dem('ncols 2\nnrows 2\nxllcorner 0\nyllcorner 0\ncellsize 1\nNODATA_value -9999\n12 13\n10 11')
assert.equal(sample(1,1),11.5);assert.equal(sample(0,0),null)
const data={elements:[[1,2],[3,2]].map((xs,i)=>({type:'way',tags:{highway:'primary'},id:i+1,geometry:xs.map(lon=>({lat:1,lon}))}))}
assert.deepEqual(extract(data,[1,-2]).geometry.coordinates.map(p=>p[0]),[1,2,3])
assert.throws(()=>extract(data,[1,2]))
const F=(g,k=0,t=22)=>forces(vehicles.truck,17000,15,g,k,.4,t,1,false)
assert(F(.07).a<F(-.07).a);assert(F(0,.014).F<F(0).F)
assert(F(0,0,400).F<F(0).F);assert(F(0,.03).over)
assert(Math.abs(F(0).N+F(0).rear-17000*9.81)<1e-6)
async function main(){
 const files=fs.readdirSync('api/scenarios')
 assert.equal(files.length,5)
 for(const file of files){
  const c=require('./api/scenarios/'+file),p=require('./api/profiles/'+file),route=require('./'+c.route)
  const geo=JSON.parse(fs.readFileSync('data/routes/'+c.id+'/route.geojson')).geometry.coordinates
  const mapped=require('./api/mapped/'+file)
  assert.equal(mapped.route.length,601)
  const mp=mapped.route.map(r=>[r.grade,r.k])
  assert(mapped.properties.nearestAnchorMetres<150)
  for(const [i,m] of mapped.route.entries()){
   if(!i)continue
   const prev=mapped.route[i-1]
   assert(Math.hypot(m.x-prev.x,m.y-prev.y)<=1.001&&Math.abs(m.k)<.2)
   assert((m.x-prev.x)*Math.sin(m.heading)+(m.y-prev.y)*Math.cos(m.heading)>.4)
  }
  const input={engine:'atlas',id:c.id,vehicle:c.vehicle,mapped:true,brake:2}
  const response=await handler({body:JSON.stringify(input)})
  assert.deepEqual(JSON.parse(response.body),compare(c,mp,input).map(a=>a.summary))
  assert.equal(route.length,601);assert.equal(c.incidents.length,3)
  for(const [i,r] of route.entries()){
   assert.equal(i,r.s);assert.deepEqual(p[i],[r.grade,r.k])
   assert(Math.abs((geo[i][0]-c.lon)*111320*Math.cos(c.lat*Math.PI/180)-r.x)<.001)
   assert(Math.abs((geo[i][1]-c.lat)*111132-r.y)<.001)
   if(!i)continue
   const a=route[i-1],x=r.x-a.x,y=r.y-a.y
   assert(Math.abs(Math.hypot(x,y)-1)<.001&&Math.abs(r.z-a.z)<.15)
   assert(x*Math.sin(a.heading)+y*Math.cos(a.heading)>.98)
  }
  for(const vehicle of c.vehicles)for(let variant=0;variant<3;variant++){
   const o={engine:'atlas',id:c.id,vehicle,variant}
   const base=run(c,p,o),early=run(c,p,{...o,brake:.45})
   assert((base.summary.hit||variant===2&&c.id==='zuluk'&&base.summary.passed)&&early.summary.stopped,c.id+vehicle+variant)
   assert(base.frames.every(f=>Number.isFinite(f.s+f.temp+f.a)&&f.v>=0))
   assert.equal(csv(early).split('\n').length,early.frames.length+1)
   if(variant||vehicle!==c.vehicle)continue
   assert.deepEqual(base,run(c,p,o))
   const r=compare(c,p,o)
   assert.deepEqual(base,r[0]);assert.equal(r[1].summary.speed,c.speed-10)
   const api=await handler({body:JSON.stringify(o)})
   assert.equal(api.statusCode,200);assert.deepEqual(JSON.parse(api.body),r.map(a=>a.summary))
   if(c.id==='yamuna'){
    assert(base.summary.contacts>=2)
    assert(base.frames.some(f=>f.cars[2].lit&&!f.cars[0].lit))
    assert(!base.frames[0].cars.at(-1).visible)
   }
   if(c.id==='zuluk'){
    assert(base.summary.peak>330)
    assert(base.frames.some((f,i)=>i&&f.temp<base.frames[i-1].temp))
   }
   if(c.portal)assert(base.summary.reveal.s>90&&base.frames.some(f=>f.sight<30))
  }
  console.log(c.id,'12 combinations + API parity passed')
 }
 assert.equal((await handler({body:'{"engine":"atlas","id":"../index"}'})).statusCode,400)
}
main().catch(e=>{console.error(e);process.exitCode=1})
