// Offline directed way extraction. Positive IDs follow digitisation, negative reverse.
const fs=require('fs')
function dem(text){
 const lines=text.trim().split(/\r?\n/),head={}
 while(/^[a-z]/i.test(lines[0]?.trim())){
  const [key,v]=lines.shift().trim().split(/\s+/)
  head[key.toLowerCase()]=Number(v)
 }
 const {ncols,nrows,xllcorner,yllcorner,cellsize,nodata_value}=head
 const rows=lines.map(l=>l.trim().split(/\s+/).map(Number))
 if(!Number.isFinite(xllcorner+yllcorner)||!(cellsize>0)||rows.length!==nrows||rows.some(r=>r.length!==ncols))throw Error('WGS84 corner-based ASCII grid required')
 return (lon,lat)=>{
  const x=(lon-xllcorner)/cellsize-.5,y=nrows-.5-(lat-yllcorner)/cellsize
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
  const q=[rows[j]?.[i],rows[j]?.[i+1],rows[j+1]?.[i],rows[j+1]?.[i+1]]
  if(q.some(v=>!Number.isFinite(v)||v===nodata_value)||Math.max(...q)-Math.min(...q)>18)return null
  return (q[0]*(1-a)+q[1]*a)*(1-b)+(q[2]*(1-a)+q[3]*a)*b
 }
}
function extract(data,ids,sample=()=>null){
 const coordinates=[],structures=[]
 for(const id of ids){
  const way=data.elements.find(e=>e.type==='way'&&e.id===Math.abs(id))
  if(!way?.geometry||!way.tags?.highway)throw Error('Missing highway geometry '+id)
  const points=way.geometry.map(({lon,lat})=>[lon,lat,sample(lon,lat)])
  if(id<0)points.reverse()
  if(coordinates.length){
   if(points[0].slice(0,2).join()!=coordinates.at(-1).slice(0,2).join())throw Error('Disconnected way '+id)
   points.shift()
  }
  coordinates.push(...points)
  for(const key of ['bridge','tunnel'])if(way.tags[key]&&way.tags[key]!=='no')structures.push(key)
 }
 return {type:'Feature',properties:{source:'© OpenStreetMap contributors https://www.openstreetmap.org/copyright',license:'ODbL 1.0',ids,reviewedHeights:false,...Object.fromEntries(structures.map(k=>[k,true]))},geometry:{type:'LineString',coordinates}}
}
module.exports={extract,dem}
if(require.main===module){
 const [file,ordered,grid]=process.argv.slice(2)
 const result=extract(JSON.parse(fs.readFileSync(file)),ordered.split(',').map(Number),grid?dem(fs.readFileSync(grid,'utf8')):undefined)
 fs.writeFileSync('candidate.geojson',JSON.stringify(result),{flag:'wx'})
}
