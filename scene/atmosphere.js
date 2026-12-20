// The original cropped panorama has its horizon at row 228. Keep that direction
// independent of the full radiance environment used for physically based lighting.
function addAtmosphere(T,scene,textures){
 const pixels=new Uint8Array(1536*256*4)
 for(let i=0;i<1536*256;i++){
  for(let k=0;k<3;k++)pixels[4*i+k]=skyTex[i*3+k]
  pixels[4*i+3]=255
 }
 const map=new T.DataTexture(pixels,1536,256)
 map.magFilter=map.minFilter=T.LinearFilter
 map.wrapS=T.RepeatWrapping;map.needsUpdate=true;textures.add(map)
 const dome=new T.Mesh(new T.SphereGeometry(390,48,24),new T.ShaderMaterial({
  uniforms:{pano:{value:map}},
  side:T.BackSide,depthWrite:false,
  vertexShader:`varying vec3 ray;
  void main(){ray=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}`,
  fragmentShader:`uniform sampler2D pano; varying vec3 ray;
  void main(){
   vec3 v=normalize(ray);
   vec2 uv=vec2(.684+atan(v.x,-v.z)*.159155,.8906-asin(v.y)*.957);
   vec3 mountain=texture2D(pano,uv).rgb;
   float sun=max(0.,dot(v,normalize(vec3(.29,.145,-1.))));
   vec3 mist=mix(vec3(.765,.836,.89),vec3(1.,.865,.72),pow(sun,9.)*.88);
   vec3 col=mix(mist,mountain*.9+.065,smoothstep(.005,.28,v.y)*.88);
   col+=vec3(1.,.69,.37)*(.24*pow(sun,135.)+.55*pow(sun,3000.));
   gl_FragColor=vec4(col,1.);
  }`
 }))
 dome.frustumCulled=false;dome.renderOrder=-100;scene.add(dome)
}

// Project rock faces along their dominant axis instead of flattening steep faces
// onto plan-view UVs. Duplicate the terrain triangles only, preserving scan buffers.
function frostRidge(T,mesh){
 const geo=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry
 mesh.geometry=geo
 const {position:p,uv}=geo.attributes,colors=[]
 const a=new T.Vector3(),b=a.clone(),c=a.clone()
 for(let i=0;i<p.count;i+=3){
  a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2)
  const n=b.sub(a).cross(c.sub(a)).normalize()
  const side=Math.abs(n.x)>Math.abs(n.z)
  for(let j=i;j<i+3;j++){
   const x=p.getX(j),y=p.getY(j),z=p.getZ(j)
   uv.setXY(j,(side?z:x)*.18,(y+(side?x:z)*.17)*.18)
   const frost=Math.max(.1,Math.min(1,n.y+.12*Math.sin(z*.81+x)))
   colors.push(.65+frost,.82+frost,1.03+frost)
  }
 }
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.deleteAttribute('tangent')
 mesh.material=mesh.material.clone()
 mesh.material.vertexColors=true
 mesh.material.flatShading=true
 mesh.material.normalScale?.set(.68,.68)
}
function contactShadows(T,scene){
 const size=64,texels=new Uint8Array(size*size*4)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const q=Math.max(Math.abs(x-31.5),Math.abs(y-31.5))/32
  texels.set([255,255,255,Math.round(155*(1-q**3)**2)],4*(y*size+x))
 }
 const alpha=new T.DataTexture(texels,size,size)
 alpha.magFilter=alpha.minFilter=T.LinearFilter;alpha.needsUpdate=true
 const mat=new T.MeshBasicMaterial({map:alpha,color:0x091122,depthWrite:false,transparent:true,polygonOffset:true,polygonOffsetFactor:-1})
 const patches=new T.InstancedMesh(new T.PlaneGeometry(4.1,11.4).rotateX(-Math.PI/2),mat,2)
 patches.frustumCulled=false
 scene.add(patches)
 const move=new T.Matrix4()
 return (gap,show,exterior)=>{
  patches.count=exterior?2:1;patches.visible=show
  patches.setMatrixAt(0,move.makeTranslation(0,.023,-4.2))
  patches.setMatrixAt(1,move.makeTranslation(0,.023,gap+4.2))
  patches.instanceMatrix.needsUpdate=true
 }
}

function winterRoad(material){
 // A low-frequency second sample breaks the twelve metre texture repetition.
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec3 macro=texture2D(map,vMapUv*vec2(1.6,.23)+.32).rgb;
    diffuseColor.rgb*=mix(vec3(.66),vec3(1.26),smoothstep(.012,.4,macro.r));
    diffuseColor.rgb*=vec3(.79,.9,1.);
  `)
 }
}
