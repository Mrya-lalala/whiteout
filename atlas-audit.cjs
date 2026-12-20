const fs=require('node:fs'),assert=require('node:assert/strict')
const {vehicles}=require('./api/atlas')
const results={}
for(const id of ['hatch','suv','bus','truck_player','cockpit','rock','tree','zojila','agumbe','yamuna','zuluk','atal']){
 const file=require('./atlas-assets.cjs')(id)
 if(!fs.existsSync(file)){results[id]='proxy';continue}
 const buf=fs.readFileSync(file)
 assert.equal(buf.toString('ascii',0,4),'glTF')
 assert.equal(buf.readUInt32LE(4),2)
 assert.equal(buf.length,buf.readUInt32LE(8))
 const doc=JSON.parse(buf.toString('utf8',20,20+buf.readUInt32LE(12)))
 assert(doc.buffers.every(b=>!b.uri)&&(!doc.images||doc.images.every(t=>!t.uri)))
 const parts=doc.meshes.flatMap(m=>m.primitives),tris=parts.reduce((a,p)=>a+doc.accessors[p.indices??p.attributes.POSITION].count/3,0)
 const r=results[id]={file,bytes:buf.length,parts:parts.length,tris,images:doc.images?.length||0}
 if(vehicles[id]||id==='truck_player'){
  const points=doc.nodes.filter(n=>n.mesh!=null).flatMap(n=>doc.meshes[n.mesh].primitives.map(p=>[doc.accessors[p.attributes.POSITION],n.translation||[0,0,0]]))
  const bounds=r.localBounds=[0,1,2].map(i=>[Math.min(...points.map(([v,t])=>v.min[i]+t[i])),Math.max(...points.map(([v,t])=>v.max[i]+t[i]))])
  if(!['rock','tree'].includes(id)){
   const type=id==='truck_player'?'truck':id
   const [front,rear]=bounds[2]
   const {scale,offset}=r.fit=require('./api/atlas').fitBumpers(type,front,rear)
   assert(Math.abs(bounds[1][0])<.02&&Math.abs(scale-1)<.025&&Math.abs(offset)<.15)
   assert(Math.abs(front*scale+offset)<1e-6&&Math.abs(rear*scale+offset-vehicles[type][9])<1e-6)
   for(const wheel of ['FL','FR','RL','RR'])assert(doc.nodes.some(n=>n.name==='Wheel_'+wheel))
  }
 }
}
fs.writeFileSync('verification/atlas-assets.json',JSON.stringify(results,null,2))
console.table(results)
