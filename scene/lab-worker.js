importScripts('../api/atlas.js','../api/lab.js')
onmessage=({data:{road,path,options,grid}})=>{
 if(!grid){
  const analysis=AtlasLab.analyse(road,path,options)
  let story
  try{
   importScripts('../api/debrief.js')
   story=DriveStory.explain(road,path,options,analysis)
  }catch(e){console.warn(e)}
  postMessage({type:'boundary',analysis,story})
  return
 }
 const {speeds,reactions}=grid
 // Spread the first columns across the display. Leave uncomputed cells empty.
 for(const step of [16,8,4,2,1]){
  for(let index=step===16?0:step;index<speeds.length;index+=step===16?step:step*2){
   const speed=speeds[index],m=AtlasLab.model(road,path,options,speed)
   postMessage({type:'column',index,speed,cells:reactions.map(r=>m.point(r))})
  }
 }
}

