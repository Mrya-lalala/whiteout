const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs')
const local=require('child_process').spawn(process.execPath,['atlas.cjs','--quiet'])
local.stdout.once('data',async line=>{
 let b
 try{
 b=await chromium.launch({channel:'chrome',headless:!process.env.HEADED})
 const p=await b.newPage({viewport:{width:2560,height:1440}})
 const errors=[],stats={}
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 p.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,300));errors.push(m.text().slice(0,300))}})
 const snap=name=>p.screenshot({path:'verification/atlas-'+name+'.jpg',quality:84})
 p.setDefaultTimeout(12000)
 const url=String(line).trim()
 await p.goto(url);await p.waitForSelector('#preview canvas');await p.waitForTimeout(700);await snap('menu')
 for(const [i,id] of ['zojila','yamuna','agumbe','atal','zuluk'].entries()){
 const pin=p.locator('.pin').filter({hasText:['Zoji','Yamuna','Agumbe','Atal','Zuluk'][i]})
 await pin.click();await p.waitForSelector('.pin.on:has-text("'+['Zoji','Yamuna','Agumbe','Atal','Zuluk'][i]+'")')
 await p.waitForTimeout(1100)
 await p.click('#launch');await p.waitForTimeout(2200)
 if(id!=='yamuna'&&id!=='atal')await p.keyboard.press('Space')
 if(id==='atal')await p.waitForTimeout(4600)
 await p.click('#diag');await p.waitForTimeout(400);stats[id]=await p.innerText('#perf');console.log(id,stats[id]);await p.click('#diag')
 await snap(id)
 if(i<=1){
 await p.waitForSelector('#report',{timeout:35000})
 await p.waitForFunction(()=>document.querySelector('#server').textContent.includes('verified'))
 await p.selectOption('#compare',{index:2});await snap(id+'-report')
 const down=p.waitForEvent('download');await p.click('#export');assert.match((await down).suggestedFilename(),/csv$/)
 await p.click('#retry')
 }
 await p.keyboard.press('Escape')
 }
 await p.setViewportSize({width:390,height:844});await snap('phone')
 await p.route('**/catalog.json',async r=>{
  const response=await r.fetch()
  await r.fulfill({json:{...await response.json(),assets:[]}})
 })
 await p.reload();await p.waitForSelector('#preview canvas')
 await p.click('#launch');await p.click('#diag');await p.waitForTimeout(500)
 assert.match(await p.innerText('#perf'),/proxies .*hatch/)
 await p.unroute('**/catalog.json')
 await p.goto(url+'#cpu');await p.reload();await p.waitForSelector('#preview canvas')
 await p.click('#launch');await p.click('#diag');await p.waitForTimeout(400);assert.match(await p.innerText('#perf'),/fallback/)
 fs.writeFileSync('verification/atlas-perf.json',JSON.stringify({stats,errors},null,2))
 assert.deepEqual(errors,[])
 }catch(e){console.error(e);process.exitCode=1}finally{await b?.close();local.kill()}
})
