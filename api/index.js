const {analyse}=require('./model');
exports.handler=async event=>{
 if(event.requestContext?.http?.method==="GET")return {statusCode:200,headers:{"content-type":"text/html; charset=utf-8"},body:require("fs").readFileSync(__dirname+"/index.html","utf8")};
 try{
 if(typeof event.body!=='string'||event.body.length>5500)throw Error()
 const raw=event.isBase64Encoded?Buffer.from(event.body,'base64').toString():event.body;
 if(Buffer.byteLength(raw)>4096)throw Error()
 const input=JSON.parse(raw)
 if(input.engine==='atlas'||input.engine==='lab'){
  if(typeof input.id!=='string'||!['zojila','agumbe','yamuna','zuluk','atal'].includes(input.id))throw Error()
  const c=require('./scenarios/'+input.id+'.json')
  const p=input.mapped===true?require('./mapped/'+input.id+'.json').route.map(r=>[r.grade,r.k]):require('./profiles/'+input.id+'.json')
  const runtime=process.env.AWS_SAM_LOCAL==='true'?'sam-local':
   process.env.AWS_LAMBDA_FUNCTION_NAME&&event.requestContext?.apiId&&event.requestContext?.requestId?'aws-lambda':
   process.env.AWS_LAMBDA_FUNCTION_NAME?'unknown':'local-node'
  const summaries=input.engine==='lab'?{runtime,points:require('./batch')(c,p,input)}:require('./atlas').compare(c,p,input).map(r=>r.summary)
  const headers={'content-type':'application/json'}
  if(runtime!=='local-node')headers['x-whiteout-runtime']=runtime
  return {statusCode:200,headers,body:JSON.stringify(summaries)}
 }
 const result=input.engine==='step'?require('./dynamics').incident(input):analyse(input)
 return {statusCode:200,headers:{'content-type':'application/json'},body:JSON.stringify(result)}
 }catch{return {statusCode:400,body:'Invalid input'}}
};
