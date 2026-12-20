import * as T from 'three'

// One scene capture serves depth fog, near-field occlusion, glass and grading.
// No history buffer: replay scrubs and visibility discontinuities stay independent.
export function optics(renderer,c,opt,q,sun,cam,film){
 if(q===2||!renderer.extensions.has('EXT_color_buffer_float'))return null
 const samples=[0,2,0,4,4][q]
 const createTarget=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:Math.min(samples,renderer.capabilities.maxSamples),depthTexture:new T.DepthTexture(1,1)})
 const rt=createTarget(),menu=createTarget()
 const size=new T.Vector2()
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,2)
 const u={}
 for(const [k,value] of Object.entries({source:rt.texture,zTex:rt.depthTexture,size,
  inv:cam.projectionMatrixInverse,pose:cam.matrixWorld,sun:sun.clone().normalize(),
  time:0,sight:60,lift:0,inside:0,glass:0,blades:0}))u[k]={value}
 const mat=new T.ShaderMaterial({uniforms:u,depthTest:false,depthWrite:false,
  defines:{FINISH:+film,STEPS:[2,3,0,6,9][q],TAPS:[0,6,0,9,12][q],RAIN:+(c.id==='agumbe'),VALLEY:+(c.id==='zuluk'),FOG:+(c.id==='yamuna'),ICE:+(c.id==='zojila'),CLEAR:+opt.clear},
  vertexShader:`varying vec2 st;
  void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
  fragmentShader:`varying vec2 st;
 uniform sampler2D source,zTex;
 uniform mat4 inv,pose;
 uniform vec2 size;
 uniform vec3 sun;
 uniform float time,sight,lift,inside,glass,blades;
 float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float noise(vec2 p){
  vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
  return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
 }
 vec3 point(vec2 uv){
  vec4 p=inv*vec4(uv*2.-1.,texture2D(zTex,uv).r*2.-1.,1.);
  return p.xyz/p.w;
 }
 vec2 beads(vec2 p,float scale){
  vec2 uv=p*vec2(size.x/size.y,1.)*scale;
  float column=hash(vec2(floor(uv.x),scale));
  uv.y+=time*(.16+column*column*2.)+column*7.;
  float seed=hash(floor(uv));
  vec2 d=fract(uv)-vec2(.24+.52*seed,.5);
  d.y*=.68;
  float radius=.035+.125*seed;
  return d*(1.-smoothstep(radius*.75,radius,length(d)))*step(.36,seed);
 }
 void main(){
  vec2 uv=st;
  float grain=hash(gl_FragCoord.xy);
  #if RAIN == 1 && CLEAR == 0
   float sweep=smoothstep(0.,1.,1.-abs(mod(time*1.55,2.)-1.));
   float angle=mix(-2.70177+sweep*2.13628,-3.14159+1.45*sweep,blades);
   float water=glass;
   for(int i=0;i<2;i++){
    vec2 pivot=mix(vec2(.34+.38*float(i),.96),vec2(.33+.34*float(i),.82),blades);
    vec2 v=(vec2(uv.x,1.-uv.y)-pivot)*size;
    float swept=1.-smoothstep(.03,.96,abs(atan(v.y,v.x)-angle));
    water*=1.-swept*(1.-smoothstep(.96,1.,length(v)/min(size.x*.36,size.y*.62)));
   }
   uv+=water*.053*(beads(uv,26.)+beads(uv,51.)*.46);
  #endif
  vec3 p=point(uv),ray=mat3(pose)*normalize(p);
  float dist=length(p);
  vec3 color=texture2D(source,uv).rgb;
  #if TAPS > 0
   vec3 dx=dFdx(p),dy=dFdy(p);
   vec3 N=normalize(cross(dx,dy)+vec3(0.,0.,.000001));
   float ao=0.;vec3 glow=vec3(0.);
   for(int i=0;i<TAPS;i++){
    float a=float(i)*2.39996+grain*2.;
    vec2 delta=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/float(TAPS));
    vec2 tap=uv+delta*clamp(size.y*.43/max(dist,1.),3.,31.)/size;
    vec3 v=point(tap)-p;
    ao+=max(0.,dot(N,v)/max(.001,length(v))-.11)*(1.-smoothstep(.05,1.15,length(v)));
    vec3 light=texture2D(source,tap).rgb;
    glow+=min(vec3(3.),max(light-1.3,vec3(0.)));
   }
   color=color*(1.-min(.39,ao*1.65/float(TAPS)))+glow*float(FINISH)*.105/float(TAPS);
  #endif
  float mu=dot(ray,sun);
  float phase=.64/pow(max(.16,1.36-1.2*mu),1.5);
  vec3 air=FOG==1?vec3(.54,.59,.61):RAIN==1?vec3(.24,.36,.36):vec3(.52,.67,.83);
  float len=min(dist,sight*3.);
  float rho=0.;
  for(int i=0;i<STEPS;i++){
   float d=len*(float(i)+.5+(grain-.5)*.18)/float(STEPS);
   vec3 w=pose[3].xyz+ray*d;
   float cloud=noise(w.xz*.041+vec2(time*.045,w.y*.067));
   rho+=clamp(exp(-ray.y*d*.047),.18,1.65)*(.62+cloud*.76);
  }
  rho/=float(STEPS);
  float density=FOG==1?1.92:RAIN==1?1.39:VALLEY==1?1.68:1.25;
  float optical=density*pow(max(0.,len/sight-.038),1.48)*rho;
  float trans=exp(-optical);
  air+=vec3(1.,.76,.49)*(.043*phase+.11*max(ray.y,0.));
  air*=1.-inside*.68;
  if(dist>1100.){
   float high=smoothstep(.01,.6,ray.y);
   air=mix(air,air*vec3(.47,.67,.94),high);
   air+=high*.18*noise(ray.xz*6./max(ray.y,.1)+time*.012);
   trans=0.;
  }
  vec3 beam=vec3(1.,.83,.57)*glass*(1.-exp(-min(dist,24.)*.065))
    *exp(-16.*(uv.x-.5)*(uv.x-.5)-85.*(uv.y-.42)*(uv.y-.42))*(FOG==1?.065:.028);
  color=mix(air,color,trans)+beam;
  #if ICE == 1 && CLEAR == 0
   vec3 worldPos=pose[3].xyz+mat3(pose)*p;
   float drift=noise(worldPos.xz*vec2(.13,1.15)+vec2(time*1.9,time*.37));
   float dust=glass*smoothstep(.42,.93,drift)*smoothstep(3.,13.,dist)*(1.-smoothstep(30.,52.,dist));
   color=mix(color,air,dust*.26*(1.-smoothstep(.37,.52,st.y)));
  #endif
  #if ICE == 1 && CLEAR == 0
   float frost=noise(st*36.)*.6+noise(st*175.)*.4;
   color=mix(color,vec3(.8,.94,1.),glass*.38*smoothstep(.50,.72,length(st-.5)+frost*.11));
  #endif
  #if FOG == 1 && CLEAR == 0
   color+=glass*.09*length(beads(st,100.));
  #endif
  #if FINISH == 1
  color*=1.-.46*dot(st-.5,st-.5);
  color=mix(vec3(dot(color,vec3(.2126,.7152,.0722))),color,1.075);
  #endif
  gl_FragColor=vec4(max(color,vec3(0.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(grain-.5)/255.;
 }`})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat)
 scene.add(quad)
 return {
  compile:()=>renderer.compileAsync(scene,camera),
  prepare(scale){
   const ratio=Math.min(scale,4096/Math.max(innerWidth,innerHeight))
   rt.setSize(Math.floor(innerWidth*ratio),Math.floor(innerHeight*ratio))
   renderer.initRenderTarget(rt)
  },
  dispose(){rt.dispose();menu.dispose();mat.dispose();quad.geometry.dispose()},
  draw(world,f,lift,preview,blades){
   u.blades.value=blades?1:0
   const target=preview?menu:rt
   renderer.getDrawingBufferSize(size);target.setSize(size.x,size.y)
   u.source.value=target.texture;u.zTex.value=target.depthTexture
   u.sight.value=f.sight*(1-lift)+lift*315
   u.time.value=f.t;u.lift.value=lift
   u.inside.value=c.portal?(1-T.MathUtils.smoothstep(f.s,65,95))*(1-lift):0
   u.glass.value=preview?0:1-T.MathUtils.smoothstep(lift,0,.18)
   renderer.setRenderTarget(target)
   try{renderer.render(world,cam)}finally{renderer.setRenderTarget(null)}
   renderer.render(scene,camera)
  }
 }
}
