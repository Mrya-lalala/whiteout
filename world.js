import {instrument,hatchGlass} from './scene/showcase.js'
import {optics} from './scene/optics.js'
import * as T from 'three'
import {GLTFLoader} from './vendor/three/examples/jsm/loaders/GLTFLoader.js'
import {RGBELoader} from './vendor/three/examples/jsm/loaders/RGBELoader.js'
import {BIOME_LIGHTING,applyBiomeGrading,enhanceRoadMaterial,createTunnelExposureController,createBrakeHaloSprite} from './scene/atlas_fx.js'
import {createBrakeLab3D} from './scene/brake_lab_3d.js'
const V=T.Vector3,box=new T.BoxGeometry(),cone=new T.ConeGeometry(.5,1,8),loader=new GLTFLoader(),rgbeLoader=new RGBELoader()
const pmremCache=new Map(),pmremPending=new Map()
let renderer,pmremGen,failures=0
function dispose(root){
 const seen=new Set()
 root.traverse(n=>{
  if(n.geometry&&![box,cone].includes(n.geometry))n.geometry.dispose()
  n.material?.uniforms?.pano?.value?.dispose?.()
  if(n.isInstancedMesh)n.dispose()
  for(const m of [n.material].flat())if(m&&!seen.has(m)){
   seen.add(m)
   for(const [k,t] of Object.entries(m))if(k!=='envMap'&&t?.isTexture)t.dispose()
   m.dispose()
  }
 })
}
function applyAniso(root,maxAniso){
 root.traverse(o=>{
  for(const m of [o.material].flat()){
   if(!m)continue
   for(const k of ['map','normalMap','roughnessMap','metalnessMap','emissiveMap','aoMap']){
    const t=m[k]
    if(t&&t.isTexture){t.anisotropy=maxAniso;t.needsUpdate=true}
   }
  }
 })
}
function applyDistantFogBlend(mat){
 if(!mat||mat.userData?._distantPatched)return
 mat.userData={...(mat.userData||{}),_distantPatched:true}
 mat.customProgramCacheKey=()=>'whiteout-distant-peak'
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace(
   '#include <fog_fragment>',
   `#ifdef USE_FOG
     float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
     fogFactor = min(fogFactor, 0.84);
     gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
   #endif`
  )
 }
 mat.needsUpdate=true
}
export function create(c,path,opt,assets,host,quality,progress=()=>{},film=true){
 const low=quality===2,high=!low&&quality>0,ultra=quality>=3
 const tasks=[],controller=new AbortController()
 let sealed=false,completed=0,compileMs=0,scale=low?.7:quality===4?Math.max(1.5,devicePixelRatio):high?Math.min(2,devicePixelRatio):1
 function track(url,promise,accept,discard){
  tasks.push(promise.then(value=>{
   if(dead||sealed)return discard?.(value)
   accept(value)
  }).catch(()=>{if(!dead&&!sealed)missing.push(url.split('/').pop())}).finally(()=>{
   if(!dead&&!sealed)progress('Assets '+(++completed)+' / '+tasks.length)
  }))
 }
 let dead=false,loaded=[],missing=[],seed=c.seed
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(64,1,.06,1400)
 const highway=c.id==='yamuna',rain=c.id==='agumbe',width=highway?5.25:3.5
 const route=new T.CatmullRomCurve3(path.map(p=>new V(p.x,p.z,-p.y)))
 function pos(s,x=0,y=0){
  const u=T.MathUtils.clamp(s/600,0,1),a=route.getPoint(u),t=route.getTangent(u)
  return a.addScaledVector(new V(-t.z,0,t.x).normalize(),x).addScaledVector(t,s-u*600).add(new V(0,y,0))
 }
 const lab3d=createBrakeLab3D(T,scene,pos,c,opt,vehicles)
 const specs=c.traffic[opt.variant],model=vehicles[opt.vehicle]
 if(!renderer){
  const canvas=document.createElement('canvas'),context=location.hash==='#cpu'?null:canvas.getContext('webgl2',{antialias:true})
  if(context){
   renderer=new T.WebGLRenderer({canvas,context,antialias:true})
   renderer.shadowMap.type=T.PCFSoftShadowMap
   pmremGen=new T.PMREMGenerator(renderer)
   pmremGen.compileEquirectangularShader()
   const ext=context.getExtension('WEBGL_debug_renderer_info')
   renderer.adapter=ext?context.getParameter(ext.UNMASKED_RENDERER_WEBGL):'WebGL2'
   canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();location.hash='cpu';location.reload()})
  }
 }
 if(!renderer){
  failures++
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d')
  host.replaceChildren(canvas)
  let lastS=0
  return {ready:Promise.resolve('2D fallback · WebGL unavailable'),attach(target){target.replaceChildren(canvas)},dispose(){dead=true;canvas.remove()},info:()=>'2D fallback × '+failures,
   project(s,x=0){
    const w=canvas.width||innerWidth,h=canvas.height||innerHeight
    return {x:w*(.5+.25*x/width),y:h*(.85-(s-lastS)/140),z:0,ok:true}
   },
   draw(f,lift,ghost){
    lastS=f.s
    canvas.width=canvas.clientWidth;canvas.height=canvas.clientHeight
    const w=canvas.width,h=canvas.height
    g.fillStyle='#274050';g.fillRect(0,0,w,h)
    g.fillStyle='#101d28';g.fillRect(w*.25,0,w*.5,h)
    const car=(s,x,color)=>{g.fillStyle=color;g.fillRect(w*(.5+.25*x/width)-12,h*(.85-(s-f.s)/140),24,24)}
    car(f.s,c.lane,'white');if(ghost)car(ghost.s,c.lane,'orange')
    f.cars.forEach(r=>{if(lift||r.visible)car(r.s,r.x,'red')})
    g.fillStyle='white';g.fillText('2D fallback • '+c.name,14,25)
   }}
 }
 const canvas=renderer.domElement
 host.replaceChildren(canvas)
 const maxAniso=Math.min(ultra?16:high?8:4,renderer.capabilities.getMaxAnisotropy())
 const shadowsOn=quality!==2
 renderer.shadowMap.enabled=shadowsOn
 renderer.shadowMap.type=T.PCFSoftShadowMap
 const biomeCfg=BIOME_LIGHTING[c.id]||BIOME_LIGHTING.zojila
 const sky=new T.Color(biomeCfg.skyHex)
 scene.background=sky;scene.fog=new T.Fog(biomeCfg.fogHex,10,120)
 const hdriUrl=biomeCfg.hdri
 if(!low&&assets.includes(hdriUrl)){
  if(!pmremPending.has(hdriUrl)&&!pmremCache.has(hdriUrl)){
   const pending=fetch(hdriUrl,{signal:AbortSignal.timeout(12000)}).then(r=>r.arrayBuffer()).then(data=>{
    const raw=rgbeLoader.parse(data),tex=new T.DataTexture(raw.data,raw.width,raw.height,T.RGBAFormat,raw.type)
    tex.flipY=true;tex.needsUpdate=true;tex.colorSpace=T.LinearSRGBColorSpace
    // Match the prefiltered sky's brightest upper-hemisphere lobe to the key azimuth.
    let max=0,azimuth=0
    for(let y=8;y<raw.height*.49;y+=4)for(let x=0;x<raw.width;x+=4){
     const k=4*(x+y*raw.width)
     const green=T.DataUtils.fromHalfFloat(raw.data[k+1])
     if(green>max){max=green;azimuth=(x/raw.width-.5)*Math.PI*2}
    }
    const rt=pmremGen.fromEquirectangular(tex);tex.dispose()
    rt.azimuth=azimuth
    pmremCache.set(hdriUrl,rt);return rt
   }).finally(()=>pmremPending.delete(hdriUrl))
   pmremPending.set(hdriUrl,pending)
  }
  track(hdriUrl,pmremPending.get(hdriUrl)||Promise.resolve(pmremCache.get(hdriUrl)),rt=>{
   scene.environment=rt.texture
   scene.environmentRotation.y=rt.azimuth-Math.atan2(sunOffset.z,sunOffset.x)
  })
 }else if(!low)missing.push('HDR')
 const sunOffset=new V(...biomeCfg.sunOffset)
 const post=optics(renderer,c,opt,quality,sunOffset,cam,film)
 if(post)scene.fog=null
 const sun=new T.DirectionalLight(biomeCfg.sunHex,biomeCfg.sunIntensity)
 sun.position.copy(sunOffset)
 const sunTarget=new T.Object3D()
 sun.target=sunTarget
 if(shadowsOn){
  sun.castShadow=true
  const size=ultra?4096:high?2048:1024;sun.shadow.mapSize.set(size,size)
  sun.shadow.bias=-.00045
  sun.shadow.normalBias=.03
  sun.shadow.camera.near=12
  sun.shadow.camera.far=260
  const sd=ultra?56:high?43:34
  sun.shadow.camera.left=-sd;sun.shadow.camera.right=sd
  sun.shadow.camera.top=sd;sun.shadow.camera.bottom=-sd
 }
 const hemi=new T.HemisphereLight(biomeCfg.hemiSky,biomeCfg.hemiGround,biomeCfg.hemiIntensity)
 const headLight=new T.SpotLight(0xffe9c7,quality===2?0:28,72,Math.PI*.28,.65,1.4)
 const headTarget=new T.Object3D()
 headLight.target=headTarget
 scene.add(sun,sunTarget,hemi,headLight,headTarget)
 const pools=[]
 if(c.portal&&!low){
  for(let i=0;i<(high?3:2);i++){
   const lamp=new T.PointLight(0xffe6bd,32,9,2)
   pools.push(lamp);scene.add(lamp)
  }
 }
 const updateExposure=createTunnelExposureController(c.id)
 const temp=new T.Group();scene.add(temp)
 function ribbon(left,right,color,parent=scene,dashed=false,recvShadow=false){
  const p=[],uv=[]
  for(let i=-14;i<600;i++){
   if(dashed&&((i+20)%9)>3)continue
   const a=left(i),b=right(i),d=left(i+1),e=right(i+1)
   for(const v of [a,b,d,b,e,d])p.push(...v.toArray())
   if(parent===scene)for(const [u,v] of [[0,0],[1,0],[0,1],[1,0],[1,1],[0,1]])uv.push(u,(i+v)/(width*2))
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.computeVertexNormals()
  if(uv.length)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const material=new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:rain?.24:.78})
  const mesh=new T.Mesh(geo,material)
  mesh.receiveShadow=recvShadow
  parent.add(mesh)
  return material
 }
 const asphalt=ribbon(i=>pos(i,-width),i=>pos(i,width),rain?0x24313a:highway?0x6e757c:0x39434c,scene,false,shadowsOn)
 applyBiomeGrading(T,renderer,scene,sun,hemi,asphalt,c.id)
 if(quality!==2){
  enhanceRoadMaterial(T,asphalt,c.id,opt.clear,high)
  const pick=candidates=>candidates.find(f=>assets.includes(f))
  const diffUrl=highway
   ?pick(['assets/baked_textures/road_concrete_diffuse.jpg','assets/baked_textures/road_hd_diffuse.jpg','assets/sources/textures/asphalt_02/asphalt_02_diffuse_2k.jpg'])
   :pick(['assets/baked_textures/road_hd_diffuse.jpg','assets/sources/textures/asphalt_02/asphalt_02_diffuse_2k.jpg'])
  const normUrl=highway
   ?pick(['assets/baked_textures/road_concrete_normal.jpg','assets/baked_textures/road_hd_normal.jpg','assets/baked_textures/road_normal.jpg'])
   :pick(['assets/baked_textures/road_hd_normal.jpg','assets/baked_textures/road_normal.jpg'])
  const roughUrl=highway
   ?pick(['assets/baked_textures/road_concrete_roughness.jpg','assets/baked_textures/road_hd_roughness.jpg','assets/baked_textures/road_roughness.jpg'])
   :pick(['assets/baked_textures/road_hd_roughness.jpg','assets/baked_textures/road_roughness.jpg'])
  const texLoader=new T.TextureLoader()
  const loadRoadMap=(url,apply)=>{
   if(!url){missing.push('road texture');return}
   track(url,texLoader.loadAsync(url),t=>{
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=maxAniso
    apply(t)
    asphalt.needsUpdate=true
   },t=>t.dispose())
  }
  const mask='assets/baked_textures/RoadMask_'+c.id+'.png'
  if(assets.includes(mask))loadRoadMap(mask,t=>{t.wrapS=t.wrapT=T.ClampToEdgeWrapping;asphalt.roadMask=t})
  loadRoadMap(diffUrl,t=>{
   t.colorSpace=T.SRGBColorSpace
   asphalt.map=t
   asphalt.color.setHex(biomeCfg.roadTint)
  })
  loadRoadMap(normUrl,t=>{
   asphalt.normalMap=t
   asphalt.normalScale.setScalar(highway?.52:.62)
  })
  loadRoadMap(roughUrl,t=>{
   asphalt.roughnessMap=t
   asphalt.roughness=rain?.38:highway?.86:.84
  })
 }
 for(const x of [-width+.18,width-.18,...highway?[-1.75,1.75]:[0]])
 {
  const paint=ribbon(i=>pos(i,x-.065,.025),i=>pos(i,x+.065,.025),0xe0dac4,scene,Math.abs(x)<2,shadowsOn)
  if(!low){
   paint.defines={USE_UV:''}
   paint.onBeforeCompile=shader=>shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 patchUV=floor(vUv*vec2(13.,530.));
    float chips=fract(sin(dot(patchUV,vec2(3.13,7.97)))*4567.);
    diffuseColor.rgb*=mix(.32,1.,smoothstep(.02,.24,chips));
   `)
  }
 }
 for(const side of [-1,1]){
  const edge=width*side
  if(opt.mapped){
   ribbon(i=>pos(i,edge,-.04),i=>pos(i,edge+side*.65,-.08),rain?0x2a5439:0xa6b7c4,temp)
   continue
  }
  ribbon(i=>pos(i,edge,-.04),i=>pos(i,edge+side*(highway?60:5),highway?-.2:side===1?6+Math.sin(i/6):-.7),rain?0x2a5439:highway?0x637343:0xdceaf6,temp)
  if(!highway)ribbon(i=>pos(i,edge+5*side,side===1?6+Math.sin(i/6):-.7),i=>pos(i,edge+11*side,side===1?16+Math.sin(i/9)*4:-15),rain?0x163833:0x687585,temp)
 }
 const groups={}
 function block(color,s,x,y,w,h,l,shape=box){
  const n=new T.Object3D();n.position.copy(pos(s,x,y));n.rotation.y=-path[Math.max(0,Math.min(600,Math.round(s)))].heading;n.scale.set(w,h,l);n.updateMatrix()
  const key=color+shape.uuid
  ;(groups[key]??={color,shape,matrices:[]}).matrices.push(n.matrix)
 }
 for(let i=-10;i<600;i+=2){
  if(c.portal&&i<90){
   for(const side of [-1,1]){
    block(0x687886,i,side*4,3,.5,6,2.02)
    if(i%8===0)block(0xffefaa,i,side*3.1,5.5,.38,.3,3)
   }
   block(0x28333c,i,0,6,9,.7,2.02)
  }else{
   if(i%6===0)block(0xe4a344,i,-width-.25,.51,.14,1.1,.14)
   if(highway||i%2===0)block(0x98a6ae,i,highway?width+.2:-width-.25,.62,.15,.28,2.04)
   if(opt.mapped)continue
   if(rain||c.id==='zuluk'){
    const x=width+2.6+rand()*3,h=5+rand()*9
    for(const side of [-1,1])block(rain?0x174e36:0x285149,i,x*side,h*.4,4,h,4,cone)
   }else if(!highway&&i%6===0)block(0x94a9ba,i,-46+rand()*15,-8,42,38+rand()*48,36,cone)
  }
 }
 for(const {color,shape,matrices} of Object.values(groups)){
  const n=new T.InstancedMesh(shape,new T.MeshStandardMaterial({color}),matrices.length)
  matrices.forEach((m,i)=>n.setMatrixAt(i,m));temp.add(n)
 }
 function use(file,fn){
  if(!assets.includes(file)){missing.push(file.split('/').pop());return}
  const job=fetch(file,{signal:controller.signal}).then(r=>{
   if(!r.ok)throw Error(file)
   return r.arrayBuffer()
  }).then(data=>loader.parseAsync(data,''))
  track(file,job,g=>{applyAniso(g.scene,maxAniso);fn(g.scene);loaded.push(file)},g=>dispose(g.scene))
 }
 // Sort static detail into contiguous 24 m bins. Keep one draw per material,
 // even where a hairpin puts separated sections back into view.
 const bins=[],obstacles=[],windTime={value:0}
 function wind(m,o){
  if(!m.name?.startsWith('Leaf_')||o.geometry?.attributes.color?.itemSize!==4)return
  // COLOR_0.a encodes flexibility. Keep opacity exclusively in the diffuse atlas.
  m.customProgramCacheKey=()=>low?'leaf-static':'leaf-wind'
  m.onBeforeCompile=shader=>{
   shader.uniforms.windTime=windTime
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
    #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
     diffuseColor.rgb*=vColor.rgb;
    #endif`)
   if(!low)shader.vertexShader='uniform float windTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    #ifdef USE_COLOR_ALPHA
     float wave=sin(windTime*2.4+position.x*.43+position.z*.31);
     transformed.xz+=vec2(.074,.028)*color.a*color.a*(wave+.31*sin(4.6*windTime+position.y));
    #endif`)
  }
 }
 function partition(o){
  const g=o.geometry,index=g.index,p=g.attributes.position
  if(!index||index.count<6000||g.groups.length||o.isSkinnedMesh||o.isInstancedMesh||
    !/Tree|Ferns|Canopy|Bamboo|Ghat_Forest|Tussock|Rhododendron|Debris|Boulder|Hedges|Leaf|Grass|Shrub|Calathea|Anthurium|Palm|Vines/i.test(o.name))return
  g.computeBoundingBox()
  const extent=g.boundingBox.getSize(new V())
  const axis=extent.x>extent.z?(extent.x>extent.y?'x':'y'):(extent.z>extent.y?'z':'y')
  if(extent[axis]<60)return
  const cells=new Map(),point=new V()
  for(let i=0;i<index.count;i+=3){
   const key=Math.floor(point.fromBufferAttribute(p,index.getX(i))[axis]/24)
   if(!cells.has(key))cells.set(key,{ids:[],bounds:new T.Box3()})
   const cell=cells.get(key)
   for(let j=i;j<i+3;j++){
    const k=index.getX(j)
    cell.ids.push(k);cell.bounds.expandByPoint(point.fromBufferAttribute(p,k))
   }
  }
  let offset=0
  const ranges=[]
  for(const key of [...cells.keys()].sort((a,b)=>a-b)){
   const {ids,bounds}=cells.get(key)
   index.array.set(ids,offset)
   ranges.push({start:offset,end:offset+=ids.length,bounds:bounds.applyMatrix4(o.matrixWorld)})
  }
  index.needsUpdate=true;bins.push({g,ranges})
 }
 let environment
 if(!opt.mapped)use((low?c.lite:high?c.full:null)||c.environment,n=>{
  n.updateMatrixWorld(true)
  n.traverse(o=>{
   const isDistant=/Distant_Himalayas|Kangchenjunga_Ridgelines|PirPanjal_Peaks|Distant_Ghats|Distant_Hills|Distant_Ridge/i.test(o.name)
   for(const m of [o.material].flat()){
    if(!m)continue
    m.side=T.DoubleSide;wind(m,o)
    if(isDistant)applyDistantFogBlend(m)
   }
   if(o.isMesh){
    partition(o)
    if(/Cliff|BreastWall|RetainingWall|RockFace|Vault|Slope|Gantry|Sign|Pole|Pillar|Truss|Arch|Bridge|Board|Lamp/i.test(o.name))obstacles.push(o)
    if(isDistant){
     o.visible=true
     o.castShadow=false
     o.receiveShadow=false
    }else if(shadowsOn){
     o.receiveShadow=true
     o.castShadow=!/Terrain|Slope|Valley|Ground|Cloud|Sky|Water/i.test(o.name)
    }
   }
  })
  temp.visible=false;environment=n;scene.add(n)
 })
 const interior=new T.Scene(),lens=new T.PerspectiveCamera(62,1,.02,6)
 let cockpit,steering,steerAxis
 // Phase 5 exports batch trim by material. Recover complete wheel triangles
 // in the tilted rim plane specified in blender/vehicles/build_cockpits.py.
 function prepareWheel(cab){
  if(!cab.getObjectByName('Eye'))return
  const [x,y,z,r,tilt]={
   hatch:[.36,.99,1.56,.175,-16],suv:[.42,1.22,1.78,.185,-17],
   truck:[.54,2.282,.773,.215,-22],bus:[.68,2.04,.96,.235,-30]
  }[opt.vehicle]
  const center=new V(x,y,z)
  steerAxis=new V(0,0,1).applyAxisAngle(new V(1,0,0),tilt*Math.PI/180)
  steering=new T.Group();steering.position.copy(center)
  for(const part of cab.children){
   if(!/^Cockpit_(Dash_Leather|Cab_Trim|Accent_Paint|Brushed_Alloy)$/.test(part.name))continue
   const geo=part.geometry
   if(!geo?.index)continue
   const p=geo.attributes.position,v=new V(),keep=[],rim=[]
   const onRim=i=>{
    v.fromBufferAttribute(p,i).sub(center)
    return Math.abs(v.dot(steerAxis))<.035&&v.length()<r+.032
   }
   const idx=geo.index.array
   for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],d=idx[i+2]
    const dest=onRim(a)&&onRim(b)&&onRim(d)?rim:keep
    dest.push(a,b,d)
   }
   if(!rim.length)continue
   const g=geo.clone();g.setIndex(rim);geo.setIndex(keep)
   const moving=new T.Mesh(g,part.material)
   moving.position.copy(center).negate();steering.add(moving)
  }
  cab.add(steering)
 }
 let lcd
 const cabFile='assets/glb/cockpit_'+opt.vehicle+'.glb'
 if(assets.includes(cabFile)||opt.vehicle==='truck')use(assets.includes(cabFile)?cabFile:'assets/glb/cockpit.glb',n=>{
  cockpit=n;prepareWheel(n);lcd=instrument(T,n,c,path)
  const key=new T.DirectionalLight(0xffefda,1.35);key.position.set(-2,4,-3)
  interior.add(key,n,new T.HemisphereLight(0xd4e9ff,0x918579,2))
 })
 const drops=[]
 if(!opt.clear&&(rain||c.id==='zojila'||c.portal))for(let i=0;i<(low?300:ultra?2200:high?1450:900);i++){
  const a=rand()*36-18,b=rand()*16-8,d=-rand()*33-1
  drops.push(a,b,d,a+(rain?.041:.035+rand()*.092),b+(rain?.19+rand()*.57:.021+rand()*.053),d)
 }
 const particles=new T.BufferGeometry()
 particles.setAttribute('position',new T.Float32BufferAttribute(drops,3))
 const weather=new T.LineSegments(particles,new T.LineBasicMaterial({color:0xe1f4ff,transparent:true,opacity:rain?.28:.8}))
 cam.add(weather);scene.add(cam)
 const fleet={}
 function vehicle(type,ghost=false){
  const group=new T.Group(),shell=new T.Group(),[l,w,h]=vehicles[type].slice(9)
  scene.add(group);group.add(shell)
  function part(x,y,z,a,b,d,color){
   const m=new T.Mesh(box,new T.MeshStandardMaterial({color:ghost?0xffa421:color,transparent:ghost,opacity:ghost?.55:1}))
   m.position.set(x,y,z);m.scale.set(a,b,d)
   if(shadowsOn&&!ghost){m.castShadow=true;m.receiveShadow=true}
   shell.add(m)
  }
  part(0,h*.39,l/2,w,h*.55,l,type==='tree'?0x583c24:type==='rock'?0x564d42:0x718995)
  if(!['tree','rock'].includes(type)){
   part(0,h*.8,l*.54,w*.9,h*.4,l*.78,0x172b39)
   for(const side of [-1,1]){
    part(side*w*.35,h*.39,l,.34,.18,.06,0xff2914)
    part(side*w*.35,h*.39,0,.34,.18,.06,0xffeeab)
    for(const z of [.19,.8])part(side*w*.44,h*.12,l*z,.25,h*.24,h*.24,0x101419)
   }
   if(!ghost){
    const halo=createBrakeHaloSprite(T,0xff2309,type==='bus'||type==='truck'?3.2:2.3)
    halo.position.set(0,h*.42,l+.18)
    group.add(halo);group.userData.halo=halo
    ;(fleet[type]??=[]).push({group,shell})
   }
  }else if(quality!==2)use('assets/glb/'+type+'.glb',n=>{
   const bounds=new T.Box3().setFromObject(n)
   shell.visible=false
   n.position.z=l-bounds.max.z
   n.position.y=-bounds.min.y
   n.traverse(o=>{if(o.isMesh&&shadowsOn){o.castShadow=true;o.receiveShadow=true}})
   group.add(n)
  })
  if(!ghost&&!low){
   const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 v;void main(){vec2 p=abs(v-.5)*2.;float a=1.-smoothstep(.44,1.,max(p.x,p.y));gl_FragColor=vec4(.008,.013,.018,a*.74);}'})
   const pad=new T.Mesh(new T.PlaneGeometry(w*1.48,l*1.36),mat)
   pad.rotation.x=-Math.PI/2;pad.position.set(0,.013,l*.5);group.add(pad)
   if(rain&&!opt.clear&&group.userData.halo){
    const mist=createBrakeHaloSprite(T,0xb4c9cc,w*2.7)
    mist.position.set(0,.42,l+1.1);mist.material.blending=T.NormalBlending
    group.add(mist);group.userData.spray=mist
   }
  }
  return group
 }
 const finishes=new Map()
 let paintColor
 function repaint(color){
  paintColor=color
  for(const mat of finishes.values())mat.color.set(color)
  return finishes.size>0
 }
 const player=vehicle(opt.vehicle),ghost=vehicle(opt.vehicle,true),others=specs.map(r=>vehicle(r.type))
 for(const [type,instances] of Object.entries(fleet))use('assets/glb/'+(type==='truck'?'truck_player':type)+'.glb',n=>{
  const bounds=new T.Box3().setFromObject(n)
  const {scale,offset}=fitBumpers(type,bounds.min.z,bounds.max.z)
  n.scale.z=scale
  n.position.z=offset
  if(type===opt.vehicle&&!low){
   // Reuse the loaded vehicle buffers. Only the comparison pass uses the gold rim.
   const copy=n.clone()
   const rim=new T.ShaderMaterial({
    transparent:true,depthWrite:true,
    vertexShader:`varying float edge;
     void main(){
      vec4 p=modelViewMatrix*vec4(position,1.);
      edge=pow(1.-clamp(abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz))),0.,1.),2.);
      gl_Position=projectionMatrix*p;
     }`,
    fragmentShader:`varying float edge;
     void main(){
      gl_FragColor=vec4(mix(vec3(1.,.44,.04),vec3(2.,1.45,.57),edge),.50+.48*edge);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
     }`
   })
   ghost.children[0].visible=false
   ghost.userData.wheels=[]
   copy.traverse(o=>{
    if(o.isMesh){o.material=rim;o.castShadow=false;o.receiveShadow=false}
    if(o.name.startsWith('Wheel_'))ghost.userData.wheels.push(o)
   })
   ghost.add(copy)
  }
  // Clone traffic before tuning the player. Shared GLB materials must stay independent.
  const stock=instances.length>1?n.clone():n
  instances.forEach(({group,shell},i)=>{
   shell.visible=false
   const mesh=i?stock.clone():n
   group.userData.wheels=[];group.userData.lamps=[]
   mesh.traverse(o=>{
    if(o.isMesh&&shadowsOn){o.castShadow=true;o.receiveShadow=true}
    if(group===player&&o.isMesh&&/^(Hatch_Paint|SUV_Paint|Bus_Ivory|Cab_Paint|Cargo_Body)$/.test(o.material?.name)){
     const base=o.material
     if(!finishes.has(base)){
      const mat=low?base.clone():new T.MeshPhysicalMaterial()
      if(!low){
       T.MeshStandardMaterial.prototype.copy.call(mat,base)
       mat.defines={STANDARD:'',PHYSICAL:''}
       mat.clearcoat=.82;mat.clearcoatRoughness=.15
      }
      mat.metalness=.32;mat.roughness=.29
      if(paintColor)mat.color.set(paintColor)
      if(base.name==='Hatch_Paint')hatchGlass(mat)
      finishes.set(base,mat)
     }
     o.material=finishes.get(base)
    }
    if(o.name.startsWith('Wheel_'))group.userData.wheels.push(o)
    if(/^Brake_(Lens|Red)/.test(o.material?.name)){
     o.material=o.material.clone();group.userData.lamps.push(o.material)
    }
   })
   group.add(mesh)
  })
 })
 function place(n,s,x,reverse=false){
  n.position.copy(pos(s,x,.03))
  n.lookAt(pos(s+(reverse?1:-1),x,.03))
  for(const wheel of n.userData.wheels||[])wheel.rotation.x=-s/Math.max(.2,wheel.position.y)
 }
 const ray=new T.Raycaster()
 const gl=renderer.getContext(),timerExt=gl.getExtension('EXT_disjoint_timer_query_webgl2')
 let pending=null,gpuMs=0,cpuMs=0,samples=0
 function probe(){
  if(!timerExt)return false
  if(pending&&gl.getQueryParameter(pending,gl.QUERY_RESULT_AVAILABLE)){
   if(!gl.getParameter(timerExt.GPU_DISJOINT_EXT)){
    const ms=gl.getQueryParameter(pending,gl.QUERY_RESULT)/1e6
    gpuMs=gpuMs?gpuMs*.8+ms*.2:ms
   }
   gl.deleteQuery(pending);pending=null
  }
  if(pending||++samples%12)return false
  pending=gl.createQuery()
  if(!pending)return false
  gl.beginQuery(timerExt.TIME_ELAPSED_EXT,pending)
  return true
 }
 let dim='',lastTime=0,average=17,count=0
 const ready=(async()=>{
  let timer
  const deadline=ms=>new Promise(ok=>{timer=setTimeout(()=>ok(false),ms)})
  progress('Loading '+tasks.length+' assets…')
  const all=await Promise.race([Promise.all(tasks),deadline(14500)])
  clearTimeout(timer);sealed=true
  if(dead)return
  if(!all){controller.abort();missing.push('timeout')}
  interior.environmentRotation.copy(scene.environmentRotation)
  interior.environment=scene.environment;interior.environmentIntensity=.55
  progress('Preparing shaders…')
  const t=performance.now()
  const warm=Promise.all([renderer.compileAsync(scene,cam),cockpit&&renderer.compileAsync(interior,lens),post?.compile()])
  const done=await Promise.race([warm,deadline(6500)])
  clearTimeout(timer);compileMs=performance.now()-t
  if(dead)return
  if(!done)throw Error('Shader warmup timeout')
  if(!post&&!low)missing.push('basic fog')
  post?.prepare(scale)
  return missing.length?'Fallback · '+missing.join(', '):''
 })()
 return {
  ready,repaint,glass:!!post,hasCab:()=>!!cockpit,hasWipers:()=>!!cockpit?.getObjectByName('Wiper_L'),
  attach(target){target.replaceChildren(canvas);dim=''},
  dispose(){dead=true;controller.abort();lab3d.dispose();if(pending)gl.deleteQuery(pending);sun.shadow.dispose();post?.dispose();interior.environment=scene.environment=null;dispose(scene);dispose(interior);renderer.renderLists.dispose();canvas.remove()},
  project(s,x=0,y=0){
   const w=canvas.parentNode?.clientWidth||innerWidth,h=canvas.parentNode?.clientHeight||innerHeight
   if(!w||!h)return null
   const v=pos(s,x,y).project(cam)
   return {x:(v.x*.5+.5)*w,y:(-v.y*.5+.5)*h,z:v.z,ok:v.z>=-1&&v.z<=1}
  },
  info(){
   const info=renderer.info,tex=new Set()
   for(const root of [scene,interior])root.traverse(n=>{for(const m of [n.material].flat())if(m)for(const a of Object.values(m))if(a?.isTexture)tex.add(a)})
   const mb=[...tex].reduce((sum,t)=>sum+(t.image?.width||0)*(t.image?.height||0)*4*1.33,0)/1048576
   return renderer.adapter+'\nCPU draw '+cpuMs.toFixed(2)+' ms · GPU '+(gpuMs?gpuMs.toFixed(2)+' ms':'n/a')+'\n'+canvas.width+'×'+canvas.height+' · warmup '+Math.round(compileMs)+' ms · GPU textures '+info.memory.textures+'\n'+info.render.calls+' draws • '+info.render.triangles+' triangles\n'+mb.toFixed(1)+' MiB textures est. • '+failures+' CPU fallbacks\n'+loaded.length+' GLBs • aniso '+maxAniso+'× • proxies '+missing.join(', ')
  },
  draw(f,lift=0,alt,preview=false,view=null){
   const w=canvas.parentNode.clientWidth,h=canvas.parentNode.clientHeight
   if(!w||!h)return
   const clock=performance.now()
   if(!quality&&!preview&&!lift&&lastTime&&clock-lastTime<100){
    average+=.08*(clock-lastTime-average)
    if(++count%90===0){
     const next=T.MathUtils.clamp(scale+(average>22?-.1:average<17.6?.05:0),.65,1)
     if(next!==scale){scale=next;dim=''}
    }
   }
   lastTime=clock
   if(dim!==w+'x'+h){
    dim=w+'x'+h;renderer.setPixelRatio(Math.min(scale,4096/Math.max(w,h)))
    renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix()
   }
   const s=f.s,x=c.lane
   windTime.value=f.t
   if(asphalt.roadClock)asphalt.roadClock.value=f.t
   place(player,s,x);player.visible=lift>.18
   for(const m of player.userData.lamps||[])m.emissive.setHex(f.p>0?0xff1708:preview?0xc90e05:0x220300).multiplyScalar(f.p>0?3:1)
   if(player.userData.spray)player.userData.spray.material.opacity=Math.min(.54,f.v*.035)
   ghost.visible=!!alt&&Math.abs(alt.s-s)>.15
   if(alt)place(ghost,alt.s,x+.24)
   f.cars.forEach((r,i)=>{
    const n=others[i],type=specs[i].type,rev=specs[i].v<0
    place(n,r.s+(rev?0:vehicles[type][9]),r.x,rev)
    for(const m of n.userData.lamps||[])m.emissive.setHex(r.lit?0xff1708:0x220300).multiplyScalar(r.lit?4:1)
    n.visible=preview?false:r.visible||lift>.3
    if(n.userData.spray)n.userData.spray.material.opacity=Math.min(.55,Math.abs(r.v)*.03)
    if(n.userData.halo)n.userData.halo.material.opacity=(n.visible&&r.lit&&!rev)?(highway?.72:rain?.56:.44):0
   })
   if(!low){
    headLight.position.copy(pos(s-.2,x,.88))
    headTarget.position.copy(pos(s+28,x,.05))
    headLight.intensity=(preview?0:1-lift)*(c.portal&&s<90?92:rain?44:highway?37:31)
   }
   pools.forEach((lamp,i)=>{
    const station=Math.floor(s/8)*8+i*8
    lamp.position.copy(pos(station,0,4.75))
    lamp.intensity=station<90?46*(i===0?1-(s%8)/8:i===pools.length-1?(s%8)/8:1):0
   })
   if(c.portal){
    const outside=T.MathUtils.smoothstep(s,73,99)
    sun.intensity=biomeCfg.sunIntensity*(.04+.96*outside)
    scene.environmentIntensity=.19+outside*.71
    hemi.intensity=.52+outside*.73
   }
   updateExposure(renderer,s,c.portal,opt.clear)
   const lateral=T.MathUtils.clamp(f.k*f.v*f.v/9.81,-.7,.7)
   const vibration=Math.min(1,f.v/14)*(.005*Math.sin(s*2.2)+.003*Math.sin(s*4.8))
   const eye=pos(s-1+f.p*.105,x+c.camera[0]-.08*lateral,model[11]*.75+.23-f.p*.065+vibration)
   const target=pos(s+17,x,model[11]*.51)
   target.y-=f.p*.28
   let focusS=s
   if(preview){
    const length=model[9]
    const pan=view?.pan||0
    const distance=3.6+length*.49+(view?.dolly||0)*.55
    eye.copy(pos(s-length-distance,x+2.15+.65*pan,model[11]*.84+.66+.2*pan))
    target.copy(pos(s+3,x+1.05,model[11]*.62+.55))
    cam.setViewOffset(w,h,innerWidth>950?w*.093:-w*.145,innerWidth>950?h*.062:0,w,h)
   }else{
    const diff=alt?T.MathUtils.clamp(alt.s-s,-80,80):0
    let minS=Math.min(s,s+diff)-(alt?model[9]:0),maxS=Math.max(s,s+diff)
    for(const r of f.cars){
     const d=r.s-s
     if(d>=-8&&d<=(alt?15:55)){minS=Math.min(minS,r.s);maxS=Math.max(maxS,r.s)}
    }
    if(alt&&view?.blend<1){
     // Keep the last pose of the existing lift when the report appears.
     let lo=s,hi=s
     for(const r of f.cars)if(r.s-s>=-8&&r.s-s<=55){lo=Math.min(lo,r.s);hi=Math.max(hi,r.s)}
     const t=T.MathUtils.smoothstep(view.blend,0,1)
     minS=T.MathUtils.lerp(lo,minS,t);maxS=T.MathUtils.lerp(hi,maxS,t)
    }
    const span=maxS-minS,mid=(minS+maxS)*.5
    focusS=mid
    const u=T.MathUtils.clamp(mid/600,0,1)
    const fwd=route.getTangent(u).clone().setY(0)
    if(fwd.lengthSq()<1e-6)fwd.set(0,0,-1);else fwd.normalize()
    const rightVec=new V(-fwd.z,0,fwd.x).normalize()
    const upVec=new V(0,1,0)
    // Open valley / outer-shoulder side (-X) avoids uphill cliff occlusion on mountain ghats
    const yaw=-.62+(view?.yaw||0)
    const pitch=T.MathUtils.clamp((rain?.77:.58)+(view?.pitch||0),.18,1.32)
    const zoomMul=T.MathUtils.clamp(view?.zoom||1,.45,2.2)
    const radius=(18+Math.min(105,span*(view?.lab ? 1.16 : alt ? .62+.24*(view?.blend??1) : .62)))*zoomMul
    const focus=pos(mid,x,1.1)
    const top=focus.clone()
     .addScaledVector(fwd,-Math.cos(yaw)*Math.cos(pitch)*radius)
     .addScaledVector(rightVec,Math.sin(yaw)*Math.cos(pitch)*radius)
     .addScaledVector(upVec,Math.sin(pitch)*radius)
    if(lift>.01&&obstacles.length&&(!c.portal||s>108)){
     const delta=top.clone().sub(focus)
     const dist=delta.length()
     if(dist>1e-3){
      const dir=delta.clone().divideScalar(dist)
      ray.far=dist;ray.set(focus,dir)
      const hit=ray.intersectObjects(obstacles,false)[0]
      if(hit){
       if(hit.distance>4.5){
        top.copy(focus).addScaledVector(dir,hit.distance-.7)
       }else{
        // Close roadside pole/gantry: elevate & nudge slightly to keep clear line of sight
        top.y+=Math.max(2.6,6.2-hit.distance)
        top.addScaledVector(rightVec,-1.8)
       }
      }
     }
    }
    eye.lerp(top,lift);eye.y+=Math.sin(Math.PI*lift)*1.8
    target.lerp(focus,lift)
   }
   if(shadowsOn){
    const anchor=pos(focusS,x,0)
    const step=2*sun.shadow.camera.right/sun.shadow.mapSize.x
    const basis=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(sunOffset,new V(),sun.up))
    anchor.applyQuaternion(basis.clone().invert()).divideScalar(step).round().multiplyScalar(step).applyQuaternion(basis)
    sunTarget.position.copy(anchor)
    sun.position.copy(anchor).add(sunOffset)
    sunTarget.updateMatrixWorld()
   }
   const cutaway=c.portal&&s<108&&lift>.22&&!preview
   temp.visible=!environment&&!cutaway
   if(environment)environment.visible=!cutaway
   if(environment&&rain)environment.traverse(n=>{
    if(/Rainforest_Canopy|Ghat_Palms/.test(n.name))n.visible=lift<.64||preview
   })
   if(environment&&highway&&!preview){
    // Hide overhead highway gantries only when the reconstruction camera sits close enough to clip through their trusses
    const gCenter=new V()
    environment.traverse(n=>{
     if(/Gantry_\d+_(Truss|Sign)/.test(n.name)){
      if(!n.geometry?.boundingSphere)n.geometry?.computeBoundingSphere?.()
      if(n.geometry?.boundingSphere){
       gCenter.copy(n.geometry.boundingSphere.center).applyMatrix4(n.matrixWorld)
       n.visible=lift<.5||gCenter.distanceTo(eye)>30
      }
     }
    })
   }
   const reach=lift>.51?320:Math.max(f.sight+16,low?80:ultra?220:high?146:108)
   for(const {g,ranges} of bins){
    let first=-1,last=0
    for(const r of ranges)if(r.bounds.distanceToPoint(eye)<reach){
     if(first<0)first=r.start
     last=r.end
    }
    g.setDrawRange(Math.max(0,first),first<0?0:last-first)
   }
   cam.position.copy(eye);cam.lookAt(target)
   if(!preview)cam.rotateZ(-lateral*.046*(1-lift))
   if(!preview&&alt){
    const blend=view?.blend??1
    const offX=(view?.labPanel&&innerWidth>1020)?w*.145*blend:0
    const offY=h*(view?.labPanel?(innerWidth>1020?.125:.20):view?.lab?.194:.085)*blend
    cam.setViewOffset(w,h,offX,offY,w,h)
   }else if(!preview&&cam.view?.enabled)cam.clearViewOffset()
   if(view?.lab3d)lab3d.update(view.lab3d);else lab3d.update(null)
   cam.fov=preview?46:64-lift*9;cam.updateProjectionMatrix();cam.updateMatrixWorld()
   if(scene.fog)scene.fog.near=lift*95+f.sight*.28
   if(scene.fog)scene.fog.far=lift*420+f.sight*1.35
   weather.visible=drops.length>0&&(!c.portal||s>90)
   weather.position.x=rain?0:Math.sin(f.t*1.8)*2.7
   weather.position.y=3-(f.t*(rain?16:3))%6
   renderer.info.autoReset=false;renderer.info.reset()
   const measuring=!preview&&probe()
   try{
   if(post)post.draw(scene,f,lift,preview,!!cockpit?.getObjectByName('Wiper_L'));else renderer.render(scene,cam)
   if(cockpit&&!preview&&lift<.14){
    lcd?.(f)
    if(steering)steering.setRotationFromAxisAngle(steerAxis,T.MathUtils.clamp(-Math.atan(model[2]*f.k)*13,-1.45,1.45))
    const needle=cockpit.getObjectByName('Needle_Speed')
    if(needle)needle.rotation.z=-4.53786*Math.min(1,f.v*.036)
    const eyeNode=cockpit.getObjectByName('Eye')
    if(eyeNode)eyeNode.getWorldPosition(lens.position);else lens.position.set(.54,2.62,1.23)
    const rpm=cockpit.getObjectByName('Needle_RPM')
    if(rpm)rpm.rotation.z=-.6-2.9*Math.min(1,f.v/30)
    for(const name of ['Wiper_L','Wiper_R']){
     const arm=cockpit.getObjectByName(name)
     if(arm){arm.userData.park??=arm.rotation.z;arm.rotation.z=arm.userData.park-(rain&&!opt.clear?1.45*T.MathUtils.smoothstep(1-Math.abs((f.t*1.55)%2-1),0,1):0)}
    }
    if(eyeNode){lens.position.y+=.03;lens.position.z+=.065}
    lens.fov=eyeNode?61:62
    lens.rotation.x=(eyeNode?(opt.vehicle==='truck'?-.155:-.098):-.115)-f.p*.012
    lens.setViewOffset(w,h,w>720?-w*.115:0,0,w,h)
    renderer.autoClear=false;renderer.clearDepth();renderer.render(interior,lens);renderer.autoClear=true
   }
   }finally{if(measuring)gl.endQuery(timerExt.TIME_ELAPSED_EXT)}
   const cost=performance.now()-clock
   cpuMs=cpuMs?cpuMs*.92+cost*.08:cost
  }
 }
}
