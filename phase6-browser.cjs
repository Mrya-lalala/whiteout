const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs')
const server=require('node:child_process').spawn(process.execPath,['atlas.cjs','--quiet'])
const dir='verification/phase6-codex'
fs.mkdirSync(dir,{recursive:true})
server.stdout.once('data',async data=>{
 let browser
 try{
  browser=await chromium.launch({channel:'chrome',args:['--enable-webgl']})
  const p=await browser.newPage({viewport:{width:1440,height:900}})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
  p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::ERR_FAILED'))errors.push(m.text().slice(0,200))})
  const snap=name=>p.screenshot({path:dir+'/'+name+'.jpg',quality:87})
  await p.goto(String(data).trim())
  await p.waitForSelector('#launch:enabled')
  await p.locator('.pin').filter({hasText:'Yamuna'}).click()
  await p.waitForSelector('#launch:enabled')
  await p.evaluate(()=>{
   window.qa={cancelled:0,columns:[],delays:[]}
   const terminate=Worker.prototype.terminate
   Worker.prototype.terminate=function(){qa.cancelled++;return terminate.call(this)}
   addEventListener('whiteout:lab',({detail:d})=>{
    if(d.type==='open'){qa.start=performance.now();qa.trace=d.trace;qa.original=csv(d.trace)}
    if(d.type==='grid'){qa.grid=d;qa.columns=[]}
    if(d.type==='column'){
     qa.columns[d.index]=d.cells
     if(qa.columns.filter(Boolean).length===50)qa.total=performance.now()-qa.start
    }
    if(d.type==='selection')qa.selection=d
    if(d.type==='boundary'){qa.boundary=d.analysis;qa.boundaryMs=qa.start?performance.now()-qa.start:0}
   })
  })
  await p.click('#launch');await p.waitForTimeout(3100);await snap('drive')
  await p.waitForSelector('#report');await p.click('#labBtn')
  await p.waitForFunction(()=>qa.total&&qa.boundary)
  assert.equal(+await p.getAttribute('#timeline','max'),8.125)
  assert.equal(await p.evaluate(()=>qa.boundary.latest),3.675)
  await snap('map')
  {
   await p.locator('#p6Heatmap').scrollIntoViewIfNeeded()
   const box=await p.locator('#p6Heatmap').boundingBox()
   await p.mouse.click(box.x+42+(box.width-54)*40.5/50,box.y+14+(box.height-42)*29.5/50)
   await p.waitForFunction(()=>qa.selection.speed===106)
   assert(await p.evaluate(()=>JSON.stringify(qa.selection.metrics)===JSON.stringify(qa.columns[40][20])))
   await p.click('#p6PnrActions button:first-child')
   assert.equal(await p.evaluate(()=>qa.selection.metrics.state),'clear')
   await p.click('#p6PnrActions button:last-child')
   assert.equal(await p.evaluate(()=>qa.selection.metrics.state),'contact')
   await p.click('#p6PnrJump')
   assert.equal(+await p.inputValue('#timeline'),3.675)
   await p.click('[data-ch="gap"]')
   const plot=await p.locator('#p6TeleCanvas').boundingBox()
   await p.mouse.click(plot.x+38+(plot.width-48)*.4,plot.y+plot.height/2)
   assert(Math.abs(+await p.inputValue('#timeline')/+await p.getAttribute('#timeline','max')-.4)<.005)
   await snap('gap')
   await p.click('[data-ch="thermal"]')
   await p.click('[data-ch="speed"]')
   await p.fill('#p6SpeedNum','104')
   await p.locator('#p6SpeedNum').press('Enter')
   await p.waitForFunction(()=>qa.selection.speed===104)
   await p.fill('#p6ReactNum','1.5')
   await p.locator('#p6ReactNum').press('Enter')
   await p.waitForFunction(()=>qa.selection.reaction===1.5)
   assert.equal(await p.evaluate(()=>qa.selection.metrics.state),'contact')
   await p.fill('#p6SpeedNum','105')
   await p.locator('#p6SpeedNum').press('Enter')
   await p.waitForFunction(()=>qa.selection.speed===105)
   assert.equal(await p.evaluate(()=>qa.selection.metrics.state),'clear')
   assert.equal(await p.evaluate(()=>qa.selection.metrics.cue),0)
   await p.locator('#p6PnrCard').scrollIntoViewIfNeeded()
  }
  const result=await p.evaluate(async()=>{
   const {total,boundaryMs}=qa
   const verified=await whiteoutLab.verify()
   for(let i=0;i<30;i++){
    const t=performance.now()
    whiteoutLab.select({speed:80+i,reaction:1.1})
    qa.delays.push(performance.now()-t)
   }
   whiteoutLab.select({speed:96,reaction:1.5})
   return {total,boundaryMs,verified,impact:qa.selection.metrics.impact,median:qa.delays.sort((a,b)=>a-b)[15],p95:qa.delays[28]}
  })
  console.log(result)
  assert(result.verified.ok&&result.verified.runtime==='local-node')
  assert(Math.abs(result.impact-40.6)<.05)
  await p.evaluate(()=>{whiteoutLab.select({speed:96,reaction:.5});whiteoutLab.seek(8.125)})
  await p.waitForTimeout(300);await snap('stop')
  assert.match(await p.innerText('#alt'),/0.00 km\/h/)
  assert.doesNotMatch(await p.innerText('body'),/NaN|Infinity|undefined/)
  const downloading=p.waitForEvent('download')
  await p.click('#export')
  const download=await downloading
  assert.equal(fs.readFileSync(await download.path(),'utf8'),await p.evaluate(()=>qa.original))
  await p.evaluate(()=>whiteoutLab.seek(3.675))
  await p.waitForTimeout(300);await snap('boundary')
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(350);await snap('mobile')
  await p.route('**/analyse',route=>route.abort())
  await p.waitForTimeout(1550)
  const failed=await p.evaluate(()=>whiteoutLab.verify())
  assert(!failed.ok&&failed.runtime==='browser')
  assert(await p.evaluate(()=>{
   const n=qa.cancelled
   whiteoutLab.select({light:true});whiteoutLab.select({gear:true});whiteoutLab.select({light:false,gear:false})
   return qa.cancelled>=n+2&&qa.original===csv(qa.trace)&&qa.columns.filter(Boolean).length===50
  }))
  await p.unroute('**/analyse')
  await p.waitForTimeout(1550)
  assert((await p.evaluate(()=>whiteoutLab.verify())).ok)
  await p.evaluate(()=>{
   document.getElementById('labBtn').click()
   whiteoutLab.release()
   const OriginalWorker=window.Worker
   window.Worker=class {constructor(){throw Error('unavailable')}}
   document.getElementById('labBtn').click()
   whiteoutLab.select({light:true,reaction:.5})
   window.Worker=OriginalWorker
  })
  assert.equal(await p.evaluate(()=>qa.boundary.status),'unavailable')
  assert.match(await p.innerText('#p6GridStatus'),/unavailable/)
  assert(await p.evaluate(()=>qa.selection.result.frames.length>0))
  await p.keyboard.press('Escape')
  await p.waitForSelector('#menu')
  assert.deepEqual(errors,[])
  fs.writeFileSync(dir+'/browser.json',JSON.stringify({...result,errors},null,2))
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.kill()}
})

