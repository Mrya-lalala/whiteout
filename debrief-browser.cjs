const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs')
const server=require('node:child_process').spawn(process.execPath,['atlas.cjs','--quiet'])
const dir='verification/debrief'
fs.mkdirSync(dir,{recursive:true})
server.stdout.once('data',async url=>{
 let b
 try{
  b=await chromium.launch({channel:'chrome'})
  const p=await b.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('net::ERR_FAILED'))errors.push(m.text().slice(0,200))})
  const snap=async name=>{await p.waitForTimeout(550);await p.screenshot({path:dir+'/'+name+'.jpg',quality:88})}
  await p.goto(String(url).trim())
  await p.waitForSelector('#launch:enabled')
  await p.locator('.pin').filter({hasText:'Yamuna'}).click()
  await p.waitForSelector('#launch:enabled')
  await p.evaluate(()=>addEventListener('whiteout:lab',({detail:d})=>{
   if(d.type==='debrief')window.reportStory=d.story
   if(d.type==='selection')window.sel=d
  }))
  await p.click('#launch')
  await p.waitForSelector('#storyPlay',{timeout:45000})
  const story=await p.evaluate(()=>reportStory)
  assert.equal(story.comparison.metrics.end,8.125)
  assert.match(await p.innerText('#storyLesson'),/Takeaway:/)
  // Verify full controls are on by default (single main info toggle: Break it down)
  assert.equal(await p.locator('#storyTools').count(),0)
  await p.waitForSelector('#compare')
  await snap('summary')

  // Expand breakdown & verify proportional stopping strip renders without duplicate text
  await p.click('#storyMore')
  assert.equal(await p.locator('#storyFacts .story-strip').count(),1)
  await snap('facts')
  await p.click('#storyMore')

  // Click a factor chip to inspect on the road
  if(await p.locator('#storyChips button').count()>0){
   await p.locator('#storyChips button').first().click()
  }

  // Enter Show me how guided replay
  await p.click('#storyPlay')
  await p.waitForFunction(()=>document.querySelector('#storyWhy').textContent.includes('Braking'))
  assert(await p.locator('#storyLabGo').isVisible())
  await snap('guide')
  await p.click('#storySteps button:last-child')
  assert.equal(+await p.inputValue('#timeline'),8.125)
  await p.waitForFunction(()=>document.querySelector('#storyWhy').textContent.includes('Stopped'))

  // Hand off from guided replay into Brake Lab and verify live plain-language card
  await p.click('#storyLabGo')
  assert.deepEqual(await p.evaluate(()=>sel.metrics),story.comparison.metrics)
  assert.match(await p.innerText('#p6StoryVerdict'),/12\.3 m/)
  await snap('lab-story')

  // Verify Brake Lab plain-language card stays coherent across speed & weather changes
  await p.evaluate(()=>whiteoutLab.select({speed:105,reaction:1.5}))
  assert.match(await p.innerText('#p6StoryNote'),/warning itself shifts/i)
  await p.evaluate(()=>whiteoutLab.select({speed:96,reaction:0.5,clear:true}))
  assert.match(await p.innerText('#p6StoryKind'),/outside driver control/i)
  await p.evaluate(()=>whiteoutLab.select({reaction:1.5,clear:false}))

  // Close Brake Lab -> original recorded drive debrief stays intact
  await p.click('#labBtn')
  assert.equal(await p.innerText('#storyTitle'),story.headline)

  // Mobile layout & reduced motion
  await p.setViewportSize({width:390,height:844})
  await p.emulateMedia({reducedMotion:'reduce'})
  await snap('mobile')
  await p.click('#storyPlay')
  await snap('mobile-guide')
  assert(Math.abs(+await p.inputValue('#timeline')-story.comparison.start)<1e-9)
  await p.click('#storySteps button:nth-child(2)')
  assert(Math.abs(+await p.inputValue('#timeline')-story.comparison.metrics.brake)<1e-9)
  await p.click('#storyPlay')
  assert(Math.abs(+await p.inputValue('#timeline')-story.recorded.end)<1e-9)

  // Verify a second distinct road (Agumbe Ghat) on desktop for visual variety & reset cleanliness
  await p.setViewportSize({width:1366,height:768})
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.keyboard.press('Escape')
  await p.waitForSelector('#menu')
  await p.locator('.pin').filter({hasText:'Agumbe'}).click()
  await p.waitForSelector('#launch:enabled')
  await p.evaluate(()=>{window.reportStory=null})
  await p.click('#launch')
  await p.waitForFunction(()=>window.reportStory&&document.querySelector('#storyPlay')&&!document.querySelector('#debrief').hidden,{timeout:45000})
  const agStory=await p.evaluate(()=>reportStory)
  assert.equal(agStory.outcomeType,'timing-limited')
  assert.equal(await p.innerText('#storyBadge'),'TIMING ALONE FELL SHORT')
  await snap('agumbe-summary')

  await p.keyboard.press('Escape')
  await p.waitForSelector('#menu')
  await p.locator('.pin').filter({hasText:'Zuluk'}).click()
  await p.waitForSelector('#launch:enabled')
  await p.evaluate(()=>{window.reportStory=null})
  await p.click('#launch')
  await p.waitForFunction(()=>window.reportStory,null,{timeout:90000})
  assert.equal(await p.innerText('#storyBadge'),'TIMING ALONE FELL SHORT')
  assert.match(await p.innerText('#storyChange'),/engine braking.*26 m/i)
  await p.click('#storyMore')
  assert.match(await p.innerText('#storyFacts'),/Braking at that earlier warning avoided contact/)
  await p.locator('#storyFacts .insight').scrollIntoViewIfNeeded()
  assert.match(await p.innerText('#storyFacts .insight'),/no pedal.*29\.6 km\/h/i)
  await snap('zuluk-temperature')

  assert.deepEqual(errors,[])
  console.log('Debrief browser suite passed (Yamuna desktop + Brake Lab + mobile + Agumbe + Zuluk)')
 }catch(e){console.error(e);process.exitCode=1}finally{await b?.close();server.kill()}
})
