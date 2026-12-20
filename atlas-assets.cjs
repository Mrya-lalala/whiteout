const fs=require('fs')
module.exports=id=>{
 const original='assets/glb/'+id+'.glb',lod='assets/atlas-lod/'+id+'.glb'
 if(fs.existsSync(lod)&&(!fs.existsSync(original)||fs.statSync(original).size>32000000))return lod
 return original
}
