const fs=require('fs'),http=require('http'),path=require('path')
process.chdir(__dirname)
const list=fs.readdirSync('api/scenarios').map(f=>require('./api/scenarios/'+f))
const source=require('./atlas-assets.cjs')
for(const c of list)c.environment=source(c.id)
const files=['showcase.css','scene/showcase.js','atlas.html','atlas.css','drive.js','world.js','api/atlas.js','vendor/three/LICENSE',...list.map(c=>c.route)]
function include(dir,ext){
 for(const f of fs.readdirSync(dir,{recursive:true}))if(f.endsWith(ext))files.push(dir+'/'+f.replaceAll('\\','/'))
}
include('vendor/three','.js')
include('api/mapped','.json')
files.push('api/debrief.js','scene/debrief.js','debrief.css')
files.push('phase6.css','scene/brake_lab_ui.js','scene/brake_lab_3d.js','api/lab.js','scene/investigate.js','scene/lab-worker.js')
files.push('scene/replay.js','scene/optics.js','scene/sky.rgb','scene/atmosphere.js','scene/atlas_fx.js','scene/atlas_labels.js')
for(const f of [
 'assets/baked_textures/road_hd_diffuse.jpg',
 'assets/baked_textures/road_hd_normal.jpg',
 'assets/baked_textures/road_hd_roughness.jpg',
 'assets/baked_textures/road_concrete_diffuse.jpg',
 'assets/baked_textures/road_concrete_normal.jpg',
 'assets/baked_textures/road_concrete_roughness.jpg',
 'assets/sources/textures/asphalt_02/asphalt_02_diffuse_2k.jpg',
 'assets/baked_textures/road_normal.jpg',
 'assets/baked_textures/road_roughness.jpg',
 'assets/sources/hdris/lago_disola_2k.hdr',
 'assets/sources/hdris/cloudy_cliffside_road_2k.hdr',
 'assets/sources/hdris/belfast_open_field_2k.hdr',
 'assets/sources/hdris/snowy_hillside_02_2k.hdr'
])if(fs.existsSync(f))files.push(f)
for(const name of [...list.map(r=>r.id),'hatch','suv','bus','truck_player','cockpit','tree','rock']){
 const f=source(name)
 if(fs.existsSync(f))files.push(f)
}
for(const f of [...list.map(c=>'assets/baked_textures/RoadMask_'+c.id+'.png'),...['hatch','suv','truck','bus'].map(id=>'assets/glb/cockpit_'+id+'.glb')])if(fs.existsSync(f))files.push(f)
for(const c of list){
 const full='assets/glb/'+c.id+'.glb',lite='assets/atlas-lod/'+c.id+'.glb'
 if(fs.existsSync(full))c.full=full
 if(fs.existsSync(lite))c.lite=lite
 for(const path of [c.full,c.lite])if(path&&!files.includes(path))files.push(path)
}
for(const c of list){
 const f='scene/cards/'+c.id+'.jpg'
 if(fs.existsSync(f))files.push(f)
}
const config=JSON.stringify({list,assets:files.filter(f=>f.startsWith('assets/'))})
if(process.argv.includes('--site')){
 for(const f of files){
  const to='release/atlas/'+(f==='atlas.html'?'index.html':f)
  fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(f,to)
 }
 fs.writeFileSync('release/atlas/catalog.json',config)
}else{
 const server=http.createServer(async(req,res)=>{
 try{
  if(req.method==='POST'&&req.url==='/analyse'){
   let body=''
   for await(const b of req){body+=b;if(body.length>4096)return res.writeHead(413).end()}
   if(process.argv.includes('--sam')){
    const upstream=await fetch('http://127.0.0.1:3000/analyse',{method:'POST',redirect:'error',
     body,headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(4500)})
    const headers={'content-type':'application/json'}
    if(upstream.headers.get('x-whiteout-runtime')==='sam-local')headers['x-whiteout-runtime']='sam-local'
    return res.writeHead(upstream.status,headers).end(await upstream.text())
   }
   const r=await require('./api/index').handler({body})
   return res.writeHead(r.statusCode,r.headers).end(r.body)
  }
  if(req.url==='/catalog.json')return res.writeHead(200,{'Content-Type':'application/json'}).end(config)
  if(req.url==='/favicon.ico')return res.writeHead(204).end()
  const f=req.url==='/'?'atlas.html':req.url.slice(1)
  if(!files.includes(f)||!fs.existsSync(f))return res.writeHead(404).end()
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.glb':'model/gltf-binary','.png':'image/png','.jpg':'image/jpeg','.hdr':'application/octet-stream'})[path.extname(f)]||'text/plain')
  if(f.startsWith('assets/'))res.setHeader('Cache-Control','private,max-age=600')
  fs.createReadStream(f).on('error',()=>res.destroy()).pipe(res)
 }catch{res.writeHead(500).end()}
 })
 server.listen(0,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+server.address().port+'/'
 console.log(url)
 if(process.platform==='win32'&&!process.argv.includes('--quiet'))require('child_process').execFile('explorer.exe',[url],()=>{})
 })
}

