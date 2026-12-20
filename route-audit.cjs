// Keep derived ODbL geometry separate from authored assets and grade profiles.
const fs=require('fs'),dir='docs/references/osm_leads/'
const targets={agumbe:[77345332],zuluk:[243754227],yamuna:[1531385409,1531385410],zojila:[27265314,971194467],atal:[-406136392,-42274835]}
fs.mkdirSync('api/mapped',{recursive:true})
for(const [id,ways] of Object.entries(targets)){
 const file=dir+id+'_osm_lead.geojson'
 if(!fs.existsSync(file))continue
 const c=require('./api/scenarios/'+id)
 const features=JSON.parse(fs.readFileSync(file)).features
 const points=[]
 let portal
 const references=ways.map(way=>{
  const f=features.find(v=>v.properties.osm_id===Math.abs(way))
  if(!f||!['trunk','motorway'].includes(f.properties.tags.highway))throw Error('Inspect '+file)
  const coords=f.geometry.coordinates.slice()
  if(way<0)coords.reverse()
  if(points.length){
   if(points.at(-1).join()!==coords[0].join())throw Error('Disconnected '+id)
   if(id==='atal')portal=points.length-1
   coords.shift()
  }
  points.push(...coords)
  return {way,source:f.properties.source,name:f.properties.tags.name,ref:f.properties.tags.ref}
 })
 const xscale=111320*Math.cos(c.lat*Math.PI/180)
 const p=points.map(([lon,lat])=>[(lon-c.lon)*xscale,(lat-c.lat)*111132])
 let nearest=Infinity,station=0
 const distance=[0]
 for(let i=1;i<p.length;i++){
  const [x,y]=p[i-1],dx=p[i][0]-x,dy=p[i][1]-y,len=Math.hypot(dx,dy)
  if(!len)throw Error('Repeated vertex')
  const t=Math.min(1,Math.max(0,-(x*dx+y*dy)/len**2)),d=Math.hypot(x+t*dx,y+t*dy)
  if(d<nearest){nearest=d;station=distance.at(-1)+t*len}
  distance.push(distance.at(-1)+len)
 }
 const start=id==='atal'?distance[portal]-90:Math.max(0,Math.min(station-300,distance.at(-1)-600))
 if(distance.at(-1)<600)throw Error('Short way')
 let j=1
 const coordinates=Array.from({length:601},(_,s)=>{
  while(distance[j]<start+s)j++
  return p[j-1].map((a,k)=>[c.lon,c.lat][k]+(a+(p[j][k]-a)*(start+s-distance[j-1])/(distance[j]-distance[j-1]))/[xscale,111132][k])
 })
 const properties={references,license:'ODbL 1.0 https://opendatacommons.org/licenses/odbl/1-0/',credit:'© OpenStreetMap contributors https://www.openstreetmap.org/copyright',status:'Resampled horizontal reference. No surveyed heights. Direction chosen for demonstration.',nearestAnchorMetres:nearest,startStationMetres:start}
 const base=require('./'+c.route)
 const xy=coordinates.map(([a,b])=>[(a-coordinates[0][0])*xscale,(b-coordinates[0][1])*111132])
 const get=i=>xy[Math.max(0,Math.min(600,i))]
 const route=xy.map(([x,y],s)=>{
  const a=get(s-5),b=get(s+5)
  // Triangular smoothing on digitised corners to avoid ribbon foldovers.
  const w=Math.min(5,s,600-s)
  x=y=0
  for(let j=-w;j<=w;j++){
   const weight=(w+1-Math.abs(j))/(w+1)**2
   x+=get(s+j)[0]*weight;y+=get(s+j)[1]*weight
  }
  return {...base[s],x,y,heading:Math.atan2(b[0]-a[0],b[1]-a[1])}
 })
 route.forEach((r,i)=>{
  const a=route[Math.max(0,i-4)],b=route[Math.min(600,i+4)],d=b.heading-a.heading
  r.k=Math.atan2(Math.sin(d),Math.cos(d))/(b.s-a.s)
 })
 properties.processing='1 m resampling, local route smoothed within 5 m. All Z and slope values hypothetical. Local x east, y north, z up in metres.'
 fs.writeFileSync('api/mapped/'+id+'.json',JSON.stringify({type:'Feature',properties,geometry:{type:'LineString',coordinates},route}))
 console.log(id,ways,'offset',nearest.toFixed(1),'m, max curvature',Math.max(...route.map(r=>Math.abs(r.k))))
}
