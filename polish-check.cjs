const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs')
const server=require('node:child_process').spawn(process.execPath,['atlas.cjs','--quiet'])
const dir='verification/polish'
fs.mkdirSync(dir,{recursive:true})
server.stdout.once('data',async url=>{
 let browser
 try{
  browser=await chromium.launch({channel:'chrome'})
  const p=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  async function snap(name){
   await p.waitForTimeout(400)
   await p.screenshot({path:dir+'/'+name+'.jpg',quality:90})
  }
  await p.goto(String(url).trim())
  await p.waitForSelector('#launch:enabled');await snap('menu')
  await p.locator('.pin').filter({hasText:'Yamuna'}).click()
  await p.waitForSelector('#launch:enabled');await p.click('#launch')
  await p.waitForSelector('#report');await p.click('#labBtn')
  await p.waitForFunction(()=>document.querySelector('#p6GridStatus').textContent.includes('2,500'))
  await snap('laptop')
  await p.click('#p6PnrActions button:first-child')
  assert.match(await p.innerText('#p6HypOut'),/0.016/)
  await p.click('#p6PnrActions button:last-child')
  assert.match(await p.innerText('#p6HypOut'),/4.9/)
  await snap('later')
  const tab=t=>p.click('.p6-mobile-tabs button[data-tab="'+t+'"]')
  await tab('controls');await snap('controls')
  await tab('findings');await snap('findings')
  await tab('heatmap');await p.waitForTimeout(600)
  await p.setViewportSize({width:390,height:844});await snap('phone')
  await tab('telemetry');await snap('replay')
  await p.click('#playTrace')
  await p.waitForTimeout(250)
  assert.match(await p.innerText('#playTrace'),/Pause/)
  await p.click('#playTrace');await tab('controls');await snap('phone-controls')
  await tab('telemetry');await p.setViewportSize({width:1440,height:900});await snap('desktop')
  assert.equal(await p.locator('#report > .report-dock').count(),1)
  await p.setViewportSize({width:360,height:740});await snap('small')
  await p.click('#p6CloseBtn')
  await p.waitForSelector('#labBtn');await p.click('#labBtn');await snap('small-map')
  await p.keyboard.press('Escape');await p.waitForSelector('#menu')
  assert.deepEqual(errors,[])
  console.log('Passed desktop, phone, resize, playback, close and reopen')
 }catch(e){console.error(e);process.exitCode=1}
 finally{await browser?.close();server.kill()}
})
