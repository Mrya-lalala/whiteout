// The story belongs to the recorded drive. Brake Lab edits have their own selection.
export function createDebrief($,show,seek,hooks={}){
 const box=document.createElement('section')
 box.id='debrief'
 box.hidden=true
 box.setAttribute('aria-label','Your drive explained')
 box.innerHTML=`
 <div id="storyMain" aria-live="polite">
  <div class="story-head"><span id="storyBadge"></span><strong id="storyTitle"></strong></div>
  <div id="storyWhy"></div>
  <div id="storyLesson"></div>
  <div id="storyChips" role="group" aria-label="Key contributing factors"></div>
 </div>
 <div id="storyAltWrap">
  <div class="story-alt-head"><span id="storyAltTag">What could have changed</span><button id="storyAltNext" type="button" hidden></button></div>
  <div id="storyChange"></div>
 </div>
 <div id="storyActions">
  <button id="storyPlay" type="button">Show me how</button>
  <button id="storyMore" type="button" aria-controls="storyFacts" aria-expanded="false">Break it down</button>
  <button id="storyLabGo" type="button" hidden>Explore in Brake lab →</button>
 </div>
 <div id="storyFacts" hidden tabindex="0"></div>
 <div id="storySteps" hidden></div>`
 document.querySelector('.report-dock').prepend(box)

 const play=$('storyPlay'),more=$('storyMore'),labGo=$('storyLabGo'),steps=$('storySteps'),facts=$('storyFacts')
 const badge=$('storyBadge'),lesson=$('storyLesson'),chips=$('storyChips'),altTag=$('storyAltTag'),altNext=$('storyAltNext')
 let story,altIndex=0

 const BADGES={
  clear:['AVOIDED','clear'],
  'near-miss':['NEAR MISS','warn'],
  'late-contact':['HIT AFTER STOP','hit'],
  'timing-limited':['TIMING ALONE FELL SHORT','hit'],
  'no-brake':['COLLISION','hit'],
  'late-brake':['COLLISION','hit'],
  indeterminate:['UNRESOLVED','neutral']
 }
 const CAT_LABELS={
  driver:'Driver choice',
  environment:'Road / weather · outside control',
  vehicle:'Vehicle setup',
  traffic:'Traffic'
 }

 function activeAlt(){
  if(!story)return null
  return story.alternatives?.[altIndex]||story.comparison||null
 }
 function expand(open){
  facts.hidden=!open
  more.setAttribute('aria-expanded',String(open))
  more.textContent=open?'Less':'Break it down'
  if(open)facts.scrollTop=0
 }
 function renderAlt(){
  const alt=activeAlt()
  play.hidden=!alt
  if(alt){
   const cat=CAT_LABELS[alt.category]||'Tested alternative'
   altTag.textContent='What could have changed · '+cat
   altTag.dataset.cat=alt.category||'driver'
   $('storyChange').textContent=alt.text
  }else{
   altTag.textContent='Key lesson'
   altTag.dataset.cat='neutral'
   $('storyChange').textContent=story.takeaway
  }
  const alts=story.alternatives||[]
  if(alts.length>1){
   const nextIdx=(altIndex+1)%alts.length
   const nextAlt=alts[nextIdx]
   altNext.hidden=false
   altNext.textContent='Try #'+(nextIdx+1)+': '+nextAlt.shortLabel.replace(/^What if · /,'')
  }else{
   altNext.hidden=true
  }
 }
 function renderStrip(s){
  if(!s?.strip?.actual)return null
  const alt=activeAlt()
  const a=s.strip.actual,b=alt?.strip||(alt===s.comparison?s.strip.alt:null)
  const scale=Math.max(a.endS-a.startS,b?b.endS-b.startS:0,a.hazardS-a.startS,10)
  const pct=v=>Math.max(0,Math.min(100,(v/scale)*100)).toFixed(2)+'%'
  function row(label,st,cls){
   const firstS=Math.min(...[st.cueS,st.pedalS,st.pressureS,st.endS].filter(v=>v!=null))
   const app=Math.max(0,firstS-st.startS)
   const react=st.pedalS!=null&&st.cueS!=null&&st.pedalS>st.cueS?st.pedalS-st.cueS:0
   const act=st.pedalS!=null?Math.max(0,(st.pressureS??st.endS)-st.pedalS):0
   const brake=st.pressureS!=null?Math.max(0,st.endS-st.pressureS):0
   const unbraked=st.pedalS==null&&st.cueS!=null?Math.max(0,st.endS-st.cueS):0
   const endTag=st.hit?'Contact · '+Number(st.impact.toFixed(1))+' km/h':st.minimum!=null?Number(st.minimum.toFixed(st.minimum<.1?3:1))+' m gap':'Clear'
   return `<div class="strip-row ${cls}">
    <div class="strip-label"><span>${label}</span><em>${endTag}</em></div>
    <div class="strip-bar" aria-hidden="true">
     <i class="seg-app" style="width:${pct(app)}" title="Approach"></i>
     ${react>0?`<i class="seg-react" style="width:${pct(react)}" title="Reaction travel ${react.toFixed(1)} m"></i>`:''}
     ${act>0?`<i class="seg-act" style="width:${pct(act)}" title="Brake build-up ${act.toFixed(1)} m"></i>`:''}
     ${brake>0?`<i class="seg-brake" style="width:${pct(brake)}" title="Braking ${brake.toFixed(1)} m"></i>`:''}
     ${unbraked>0?`<i class="seg-coast" style="width:${pct(unbraked)}" title="Unbraked travel ${unbraked.toFixed(1)} m"></i>`:''}
    </div>
   </div>`
  }
  const hasCoast=(a.pedalS==null&&a.cueS!=null)||(b&&b.pedalS==null&&b.cueS!=null)
  const wrap=document.createElement('div')
  wrap.className='story-strip'
  wrap.innerHTML=`<div class="strip-legend">
   <span><b class="seg-app"></b>Before warning</span>
   <span><b class="seg-react"></b>Reaction travel</span>
   <span><b class="seg-act"></b>Brake build-up</span>
   <span><b class="seg-brake"></b>Braking</span>
   ${hasCoast?'<span><b class="seg-coast"></b>Unbraked</span>':''}
  </div>`+row('Your drive',a,'orig')+(b?row(alt.shortLabel,b,'alt'):'')
  return wrap
 }
 function renderFacts(){
  facts.replaceChildren()
  if(!story)return
  const strip=renderStrip(story)
  if(strip)facts.append(strip)
  const list=document.createElement('div')
  list.className='story-fact-list'
  const shown=new Set([story.why,story.takeaway])
  for(const text of story.facts){
   if(!text||shown.has(text))continue
   // Also skip exact substring already embedded in story.why
   if(story.why.includes(text))continue
   shown.add(text)
   const line=document.createElement('div')
   line.className='story-fact'
   line.textContent=text
   list.append(line)
  }
  for(const insight of (story.insights||[])){
   if(!insight||shown.has(insight))continue
   shown.add(insight)
   const line=document.createElement('div')
   line.className='story-fact insight'
   line.textContent=insight
   list.append(line)
  }
  const otherAlts=(story.alternatives||[]).map((alt,i)=>({alt,i})).filter(({i})=>i!==altIndex)
  if(otherAlts.length){
   const altBox=document.createElement('div')
   altBox.className='story-alt-list'
   for(const {alt,i} of otherAlts){
    const row=document.createElement('div')
    row.className='story-alt-item'
    const tag=document.createElement('span')
    tag.className='story-cat '+alt.category
    tag.textContent=CAT_LABELS[alt.category]||alt.category
    const txt=document.createElement('span')
    txt.textContent=alt.text
    const btn=document.createElement('button')
    btn.type='button'
    btn.textContent='Show'
    btn.onclick=()=>{altIndex=i;renderAlt();renderFacts();startGuided()}
    row.append(tag,txt,btn)
    altBox.append(row)
   }
   list.append(altBox)
  }
  const lim=document.createElement('div')
  lim.className='story-limit'
  lim.textContent=story.limits
  list.append(lim)
  facts.append(list)
 }
 function renderChips(){
  chips.replaceChildren()
  const cards=story?.factorCards||[]
  chips.hidden=!cards.length
  for(const fc of cards){
   const b=document.createElement('button')
   b.type='button'
   b.className='story-chip cat-'+(fc.category||'environment')
   b.textContent=fc.label
   b.title=fc.detail+' (Click to inspect on road)'
   b.onclick=()=>{
    const wasOn=b.getAttribute('aria-pressed')==='true'
    for(const el of chips.children)el.setAttribute('aria-pressed','false')
    if(wasOn){
     lesson.textContent='Takeaway: '+story.takeaway
     delete lesson.dataset.mode
     return
    }
    b.setAttribute('aria-pressed','true')
    hooks.focus?.(fc.focusT,fc.layer,fc.camera)
    lesson.textContent=fc.detail
    lesson.dataset.mode='focus'
   }
   chips.append(b)
  }
 }
 function leave(){
  const hadGuided=box.hasAttribute('data-guided')
  const alt=activeAlt()
  delete box.dataset.guided
  play.textContent='Show me how'
  more.hidden=false
  labGo.hidden=true
  steps.hidden=true
  if(story){
   $('storyTitle').textContent=story.headline
   $('storyWhy').textContent=story.why
   lesson.textContent='Takeaway: '+story.takeaway
   delete lesson.dataset.mode
   renderChips()
  }
  return hadGuided?alt?.input:null
 }
 function startGuided(){
  const alt=activeAlt()
  if(!alt)return
  expand(false)
  box.dataset.guided=''
  more.hidden=true
  labGo.hidden=false
  chips.hidden=true
  play.textContent='Back to drive'
  steps.replaceChildren()
  steps.hidden=false
  const m=alt.metrics
  for(const [label,t] of [['Warning',m.cue],['Pedal',m.brake],['Brakes respond',m.pressureTime],['Outcome',Math.max(m.end,story.recorded.end)]]){
   if(t==null)continue
   const b=document.createElement('button')
   b.type='button'
   b.textContent=label+' · '+Number(t.toFixed(3))+' s'
   b.onclick=()=>seek(t)
   steps.append(b)
  }
  show(alt)
 }

 window.addEventListener('whiteout:lab',({detail:d})=>{
  if(d.type!=='debrief')return
  story=d.story
  altIndex=0
  const [bLabel,bTone]=BADGES[story.outcomeType]||['DEBRIEF','neutral']
  badge.textContent=bLabel
  badge.dataset.tone=bTone
  leave()
  expand(false)
  box.hidden=false
  renderAlt()
  renderFacts()
 })

 altNext.onclick=()=>{
  if(!story?.alternatives?.length)return
  altIndex=(altIndex+1)%story.alternatives.length
  renderAlt()
  renderFacts()
  if(box.hasAttribute('data-guided'))startGuided()
 }
 more.onclick=()=>expand(facts.hidden)
 labGo.onclick=()=>hooks.openLab?.()
 play.onclick=()=>{
  if(box.hasAttribute('data-guided')){leave();show(null);return}
  startGuided()
 }

 function stage(s,t){
  if(t>=s.end-.000001)return s.hit?'Contact':s.stopped?'Stopped':s.passed?'Passed':'Trace ended'
  if(s.stopTime!=null&&t>=s.stopTime)return 'Stopped'
  if(s.pressureTime!=null&&t>=s.pressureTime)return 'Braking'
  if(s.pedal!=null&&t+1e-9>=s.brake)return 'Pedal pressed'
  if(s.reveal&&t+1e-9>=s.reveal.t)return 'First warning'
  return 'Approaching'
 }
 function captionFor(alt,t){
  const beats=alt?.narration||[]
  let chosen=''
  for(const beat of beats){
   if(t+0.02>=beat.t)chosen=beat.text
  }
  return chosen||'Both drives approach together — watch what changes once the warning appears.'
 }
 function tick(t,a,b){
  const alt=activeAlt()
  if(!alt)return
  for(const [id,title,r,m] of [['storyTitle','Your drive',a,story.recorded],['storyWhy','Amber experiment',b,alt.metrics]]){
   const text=title+' · '+stage({...r.summary,brake:m.brake},t)
   if($(id).textContent!==text)$(id).textContent=text
  }
  const cap=captionFor(alt,t)
  if(cap&&lesson.textContent!==cap){
   lesson.textContent=cap
   lesson.dataset.mode='guide'
  }
 }
 return {reset(){story=null;altIndex=0;box.hidden=true;delete box.dataset.guided},leave,tick}
}
