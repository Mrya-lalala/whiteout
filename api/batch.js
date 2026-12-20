const {model,measure}=require('./lab')
function check(valid){if(!valid)throw Error('Invalid experiment')}
function fields(value,keys){
 check(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>keys.includes(k)))
}
module.exports=function batch(c,path,input){
 fields(input,['engine','id','vehicle','mapped','variant','clear','gear','light','points'])
 const {vehicle,variant=0,points}=input
 check(c.vehicles.includes(vehicle)&&[0,1,2].includes(variant))
 for(const k of ['mapped','clear','gear','light'])check(!(k in input)||typeof input[k]==='boolean')
 check(Array.isArray(points)&&points.length>=1&&points.length<=16)
 for(const p of points){
  fields(p,['speed','reaction','brake'])
  check(Number.isFinite(p.speed)&&p.speed>=10&&p.speed<=150)
  check(('reaction' in p)!==('brake' in p))
  const t='reaction' in p?p.reaction:p.brake
  check(p.brake===null||Number.isFinite(t)&&t>=0&&t<=90)
 }
 const models=new Map()
 return points.map(p=>{
  if(!models.has(p.speed))models.set(p.speed,model(c,path,input,p.speed))
  const m=models.get(p.speed)
  return 'reaction' in p?m.point(p.reaction):measure(m.at(p.brake).summary,p.brake,c.start)
 })
}

