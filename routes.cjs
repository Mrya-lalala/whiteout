// Offline input: ordered WGS84 LineString Feature, optional reviewed heights.
const fs=require('fs'),T=Math.PI/180
for(const file of fs.readdirSync('api/scenarios')){
 const c=require('./api/scenarios/'+file),d='data/routes/'+c.id+'/',input=d+'input.geojson'
 fs.mkdirSync(d,{recursive:true})
 const put=(p,a)=>fs.writeFileSync(d+p,JSON.stringify(a))
 const X=111320*Math.cos(c.lat*T),Y=111132
 let raw=[],h=c.id==='atal'?Math.PI:0,x=0,y=0,z=0
 for(let i=0;i<=660;i++){
  raw.push([x,y,z])
  h+=(c.turns[Math.floor(i/16)%c.turns.length]||0)/1000
  x+=Math.sin(h);y+=Math.cos(h);z+=c.grade*(1+.28*Math.sin(i/34))
 }
 const imported=fs.existsSync(input),src=imported?JSON.parse(fs.readFileSync(input)):null
 if(src){
  if(src.geometry.type!=='LineString'||!src.properties.source||!src.properties.license)throw Error(input)
  const coords=src.geometry.coordinates,[a,b]=coords[0]
  raw=coords.map(([u,v,w])=>[(u-a)*X,(v-b)*Y,Number.isFinite(w)?w:NaN])
 }
 const dist=[0]
 raw.slice(1).forEach(([x,y],i)=>dist.push(dist[i]+Math.hypot(x-raw[i][0],y-raw[i][1])))
 if(!(dist.at(-1)>=600)||dist.some((v,i)=>i&&v<=dist[i-1]))throw Error('Need 600 m of directed alignment without repeated nodes')
 const pts=[],elev=[]
 let j=1
 for(let s=0;s<=600;s++){
  while(dist[j]<s)j++
  const p=raw[j-1],q=raw[j],t=(s-dist[j-1])/(dist[j]-dist[j-1])
  const [x,y,w]=p.map((a,i)=>a+(q[i]-a)*(t||0))
  const bad=imported&&(!src.properties.reviewedHeights||src.properties.tunnel||src.properties.bridge||!Number.isFinite(w)||Math.abs(q[2]-p[2])>.15*(dist[j]-dist[j-1]))
  const z=s?pts[s-1].z+(bad||!Number.isFinite(elev.at(-1).sample)?c.grade:w-elev.at(-1).sample):0
  pts.push({s,x,y,z:Number.isFinite(z)?z:pts[s-1].z+c.grade})
  elev.push({s,sample:w,z:pts[s].z,quality:bad?'rejected / estimated':imported?'reviewed':'synthetic'})
 }
 const at=i=>pts[Math.max(0,Math.min(i,600))]
 for(const p of pts){
  const a=at(p.s-4),b=at(p.s+4)
  p.heading=Math.atan2(b.x-a.x,b.y-a.y);p.grade=(b.z-a.z)/(b.s-a.s)
 }
 for(const p of pts){
  const a=at(p.s-3),b=at(p.s+3),dh=b.heading-a.heading
  p.k=Math.atan2(Math.sin(dh),Math.cos(dh))/(b.s-a.s)
  if(!Number.isFinite(p.k+p.grade+p.x+p.y)||Math.abs(p.k)>.08)throw Error('Inspect alignment '+p.s)
 }
 const meta={anchor:[c.lon,c.lat],source:c.source,alignment:src?.properties||'synthetic',origin:src?.geometry.coordinates[0]||[c.lon,c.lat],units:'m, radians, uphill fraction'}
 put('metadata.json',meta);put('centreline.json',pts);put('elevation.json',elev)
 put('route.geojson',{type:'Feature',properties:meta,geometry:{type:'LineString',coordinates:pts.map(p=>[meta.origin[0]+p.x/X,meta.origin[1]+p.y/Y])}})
 fs.writeFileSync(d+'sources.md','# '+c.corridor+'\n\n'+c.source+'\n\nBrief anchor only. '+(src?JSON.stringify(src.properties):'Illustrative local geometry, no survey or DEM. Authored curvature and variable grades.')+' See elevation quality per sample. Traffic, surfaces and visibility hypothetical.')
 // Compact Lambda profile
 fs.mkdirSync('api/profiles',{recursive:true})
 fs.writeFileSync('api/profiles/'+c.id+'.json',JSON.stringify(pts.map(p=>[p.grade,p.k])))
}
