'use strict';
/* StretchMap — tap where you're tight, get a timed routine.
   All local. General stretching information, not medical advice. */
const REGIONS = {
 'neck':{label:'Neck',blurb:'Screens, pillows, long drives'},
 'shoulders':{label:'Shoulders',blurb:'Delts and the capsule around them'},
 'chest':{label:'Chest',blurb:'The other half of a slouch'},
 'upper-back':{label:'Upper back',blurb:'Between the shoulder blades'},
 'wrists':{label:'Wrists & forearms',blurb:'Keyboards, phones, gripping'},
 'lower-back':{label:'Lower back',blurb:'Stiff after sitting or sleeping'},
 'hips':{label:'Hips',blurb:'Hip flexors and deep rotators'},
 'glutes':{label:'Glutes',blurb:'Where sitting switches things off'},
 'quads':{label:'Front of thigh',blurb:'Quadriceps, knees permitting'},
 'hamstrings':{label:'Back of thigh',blurb:'Hamstrings, heel to sit bone'},
 'calves':{label:'Calves & ankles',blurb:'Running, standing, heels'}
};
/* [name, target muscles, seconds, per-side?, steps, go-easy note] */
const LIBRARY = {
'neck':[
 ['Upper-trap side bend','Upper trapezius, scalenes',35,1,['Sit tall and let the arm on the stretching side hang heavy.','Tilt your ear toward the opposite shoulder until you feel a gentle pull.','Breathe slowly; let the shoulder sink a little further on each exhale.'],'Guide with the hand if you like — never pull the head down.'],
 ['Chin tucks','Deep neck flexors',40,0,['Sit tall, eyes level.','Glide your chin straight back, making a gentle double chin.','Hold two seconds, release, and repeat for the full time.'],'It should feel like work at the front of the neck, not a stretch at the back.'],
 ['Levator scapulae stretch','Levator scapulae',35,1,['Turn your head about 45° toward the opposite side.','Nod down as if looking into that armpit.','Stop at the first clear stretch behind the shoulder blade.'],'This one gets intense fast. Small range is plenty.'],
 ['Slow neck rotations','Whole neck, gently',40,0,['Turn your head slowly to one side, pausing where it feels stiff.','Come back through centre and turn the other way.','Keep shoulders still and let the movement stay pain-free.'],'No full head circles, no forcing the end range.']],
'shoulders':[
 ['Cross-body stretch','Rear deltoid, rotator cuff',35,1,['Bring one arm across your chest at shoulder height.','Hook it gently with the other forearm.','Keep the shoulder down, away from your ear.'],'A stretch in the back of the shoulder is right; pinching in front is not.'],
 ['Wall slides','Shoulders, serratus, upper back',45,0,['Stand with your back and arms against a wall, elbows bent like a goalpost.','Slide the arms up only as far as they stay on the wall.','Slide back down slowly and repeat.'],'Losing wall contact early is normal. That point is your range today.'],
 ['Sleeper stretch, gentle','Posterior capsule',35,1,['Lie on the stretching side, arm out at shoulder height, elbow bent 90°.','With the free hand, ease the forearm toward the floor.','Stop well before any pinch.'],'Use a fraction of your strength here. Skip it entirely if it pinches.'],
 ['Doorway external rotation','Rotator cuff, front of shoulder',35,1,['Place your forearm on a door frame, elbow at shoulder height.','Step the same-side foot through and turn slightly away.','Breathe into the front of the shoulder.'],'Keep ribs down so the stretch stays in the shoulder, not the lower back.']],
'chest':[
 ['Doorway pec stretch','Pectoralis major',40,1,['Forearm flat on a door frame, elbow just below shoulder height.','Step through until the chest opens.','Hold, breathing into the front ribs.'],'Tingling down the arm means back off — that is nerve, not muscle.'],
 ['Low doorway stretch','Upper chest, front deltoid',35,1,['Set the elbow lower this time, hand at hip height on the frame.','Step through and lift the chest gently.','Keep the neck long and relaxed.'],'Change the angle in small steps to find the tight line.'],
 ['Hands-behind-back opener','Chest, front shoulders',40,0,['Clasp hands or a towel behind your back.','Straighten the elbows as far as comfortable and lift slightly.','Roll the shoulders down and open the collarbones.'],'A towel between the hands is not cheating; it is the sensible version.'],
 ['Floor chest opener','Pecs, thoracic spine',50,0,['Lie on your back over a rolled towel along the spine.','Let the arms fall open like a cactus.','Do nothing. Let gravity and breathing do it.'],'Support the head with a cushion if the neck complains.']],
'upper-back':[
 ['Cat–cow','Thoracic spine, whole back',50,0,['On hands and knees, round the back toward the ceiling on an exhale.','Reverse slowly, lifting chest and tailbone.','Move segment by segment rather than hinging in one spot.'],'The slow version works better than the big version.'],
 ['Open-book rotation','Thoracic rotation, chest',40,1,['Lie on one side, knees stacked and bent, arms straight ahead.','Open the top arm across your body, following it with your eyes.','Return slowly and repeat within the time.'],'Keep the knees together so the twist comes from the upper back.'],
 ['Thread the needle','Rhomboids, rear shoulder',40,1,['From hands and knees, slide one arm under your chest, palm up.','Rest that shoulder and temple toward the floor.','Breathe into the space between the shoulder blades.'],'Put a cushion under the head if the floor feels far away.'],
 ['Seated hug-and-round','Rhomboids, mid-traps',40,0,['Sit and hug your shoulders, hands to opposite shoulder blades.','Round the upper back and tuck the chin.','Breathe into the back ribs, widening them each inhale.'],'This should feel broad and dull, never sharp between the blades.'],
 ['Wall thoracic extension','Thoracic spine, lats',40,0,['Elbows on a wall, hands together, walk the feet back.','Let the chest sink between the arms.','Keep the lower ribs tucked so the bend stays up high.'],'If the lower back arches instead, step closer to the wall.']],
'wrists':[
 ['Prayer stretch','Wrist flexors',35,0,['Palms together at the chest, elbows out.','Lower the hands toward the waist, keeping palms pressed.','Stop where the forearms clearly stretch.'],'Numbness or pins and needles mean ease off right away.'],
 ['Reverse prayer','Wrist extensors',35,0,['Backs of the hands together, fingers pointing down.','Raise the elbows gently until the tops of the forearms stretch.','Keep shoulders relaxed.'],'Most people are tighter here than they expect. Go gently.'],
 ['Fingers-back tabletop','Flexors, fingers',35,1,['Place a palm flat on a table, fingers pointing back at you.','Lean back a little until the forearm stretches.','Keep the elbow straight but not locked hard.'],'Lift the heel of the hand slightly if the wrist joint itself hurts.'],
 ['Tendon glides','Finger flexor tendons',45,0,['Cycle slowly: open hand, hook fist, full fist, flat fist.','Hold each shape for a breath.','Keep the wrist neutral throughout.'],'This is mobility, not stretching — no need to squeeze hard.']],
'lower-back':[
 ['Knees to chest','Lower back, glutes',45,0,['Lie on your back and draw both knees in.','Hold behind the thighs rather than over the shins.','Rock very gently side to side if that feels good.'],'If this makes leg symptoms travel further down, stop and skip it.'],
 ['Supine twist','Lower back, obliques',40,1,['On your back, drop both bent knees to one side.','Keep the opposite shoulder heavy on the floor.','Breathe and let the knees settle rather than pushing them down.'],'A cushion under the knees makes this far more relaxing.'],
 ['Child\u2019s pose','Lats, lower back',50,0,['Kneel, sit back toward the heels, walk the hands forward.','Let the forehead rest down, on a cushion if needed.','Walk the hands slightly side to side to find tight lines.'],'Knees can go wide. Ankles unhappy? Pad them with a towel.'],
 ['Standing forward fold','Whole back line',40,0,['Hinge from the hips with soft knees and hang.','Hold opposite elbows and sway a little.','Roll up slowly, head last.'],'Skip or shorten this first thing in the morning, when discs are fuller.'],
 ['Pelvic tilts','Lower back control',45,0,['Lie with knees bent, feet flat.','Flatten the lower back into the floor, then arch it gently away.','Move slowly between the two, smaller than you think.'],'Movement, not effort. The abs barely need to join in.']],
'hips':[
 ['Half-kneeling hip flexor','Iliopsoas, front of hip',45,1,['Kneel on one knee, other foot forward.','Tuck the tailbone under and squeeze the glute of the kneeling leg.','Shift forward a few centimetres only.'],'The tuck matters more than the shift. No arching the lower back.'],
 ['90/90 switches','Hip internal and external rotation',50,0,['Sit with both knees bent 90°, one leg in front, one to the side.','Rotate both knees to the other side, hands down for help at first.','Pause upright in each position.'],'Cramp in the deep hip is common. Use your hands and keep it slow.'],
 ['Frog stretch','Adductors, inner thigh',45,0,['On forearms and knees, walk the knees apart.','Keep ankles in line with knees, feet flexed.','Rock the hips back a little, then settle.'],'Pad the knees well. Inner-thigh stretches should never feel sharp.'],
 ['Deep squat hold','Hips, ankles, lower back',45,0,['Hold a door frame or counter and sit down between your heels.','Keep heels down if you can; a book under them is fine.','Shift weight side to side gently.'],'Use support the whole time if balance or knees ask for it.']],
'glutes':[
 ['Figure-four on your back','Glute max, deep rotators',45,1,['Ankle over the opposite knee, lying on your back.','Draw the bottom thigh toward you until the glute stretches.','Keep the head and shoulders down.'],'Knee pain on the crossed leg means adjust the ankle lower.'],
 ['Pigeon, supported','Glutes, hip rotators',45,1,['Front shin angled across the mat, back leg long.','Put a cushion under the front hip so you are level.','Fold forward only as far as the stretch stays in the glute.'],'The cushion is the pose, honestly. Without it most hips just tip over.'],
 ['Seated figure-four','Glutes, desk-friendly',40,1,['Sit tall, ankle on the opposite knee.','Hinge from the hips with a flat back.','Stop at a clear glute stretch and breathe.'],'Rounding the back just moves the stretch somewhere less useful.'],
 ['Cross-legged forward fold','Glutes, outer hips',40,1,['Sit cross-legged, one shin in front.','Walk the hands forward over the front shin.','Swap which shin leads for the other side.'],'Sit on a cushion if the hips feel pinched rather than stretched.']],
'quads':[
 ['Standing quad stretch','Quadriceps',35,1,['Hold a wall, catch one foot behind you.','Knees together, tailbone tucked, glute squeezed.','Press the foot gently into the hand.'],'A strap or belt around the ankle beats twisting to reach it.'],
 ['Side-lying quad','Quadriceps, hip flexors',40,1,['Lie on one side, bottom knee bent for balance.','Catch the top foot and draw the heel toward the glute.','Keep hips stacked, no rolling back.'],'Easier on balance than standing, and usually a better stretch.'],
 ['Couch stretch, scaled','Rectus femoris',40,1,['Rear foot up on a sofa, front foot planted, torso tall.','Tuck the pelvis before you sink any lower.','Hold where the front of the thigh clearly stretches.'],'This is the intense one. Pad the knee and keep it well short of pain.'],
 ['Prone quad with strap','Quadriceps',35,1,['Face down, strap around one ankle.','Draw the heel in while pressing the hip into the floor.','Keep the lower back quiet.'],'If the lower back arches to help, you have gone far enough.']],
'hamstrings':[
 ['Supine strap stretch','Hamstrings',45,1,['On your back, strap around one foot, leg toward the ceiling.','Keep a soft knee and the other leg long or bent.','Pull only until the back of the thigh stretches.'],'Tingling in the calf or foot is nerve tension. Bend the knee more.'],
 ['Standing hinge, foot on step','Hamstrings, calf',40,1,['Heel on a low step, leg straight-ish, toes up.','Hinge from the hips with a flat back.','Hands on the thigh; there is no prize for touching toes.'],'Flat back, small hinge beats round back, big reach.'],
 ['Half split','Hamstrings',40,1,['From kneeling, straighten the front leg, hips over the back knee.','Flex the front foot and hinge forward slightly.','Keep the spine long.'],'Pad the back knee. Most of the work happens in the first few degrees.'],
 ['Seated single-leg fold','Hamstrings, adductors',40,1,['One leg long, other foot tucked in.','Turn the chest toward the long leg and hinge.','Rest hands wherever they honestly land.'],'Sit on a cushion if you cannot sit tall to start.']],
'calves':[
 ['Wall calf stretch','Gastrocnemius',40,1,['Hands on a wall, one leg back, heel down.','Back knee straight, hips square to the wall.','Lean in until the upper calf stretches.'],'The heel staying down matters more than how far back the foot goes.'],
 ['Bent-knee wall stretch','Soleus, Achilles area',40,1,['Same wall position, now bend the back knee.','Sink the hips down a little, heel still grounded.','Feel it lower, nearer the ankle.'],'Soleus does most of your standing. This one earns its place.'],
 ['Downward dog pedals','Calves, hamstrings, shoulders',50,0,['Hands and feet on the floor, hips up and back.','Pedal slowly, bending one knee as the other heel reaches down.','Keep the spine long rather than forcing straight legs.'],'Wrists unhappy? Do it on forearms instead.'],
 ['Ankle rocks','Ankle dorsiflexion',40,1,['Foot flat a hand-width from a wall.','Drive the knee toward the wall without the heel lifting.','Move in and out slowly, chasing a little more range.'],'Pinching at the front of the ankle means reduce the range.'],
 ['Toe flexor sit','Feet, toe flexors',35,0,['Kneel with toes tucked under, sit back only as far as comfortable.','Hands stay down to take weight off.','Breathe; this gets easier within a week or two.'],'Intense for most people at first. Thirty seconds is a real dose.']]
};
const TRANSITION=8, READY=5;
function moveSeconds(m){return m[3]?m[2]*2:m[2];}
/* Build a routine that honestly fills the requested minutes:
   round-robin across regions so no area hogs the session, repeat the
   library as a second round for long sessions, then scale holds so the
   total (holds + transitions + get-ready) lands on target. */
function buildRoutine(selected, minutes){
  const target=minutes*60;
  if(!selected.length) return {moves:[],total:0,target};
  const queues=selected.map(r=>LIBRARY[r].map((m,i)=>({region:r,m,round:1,idx:i})));
  let picked=[], est=READY, round=1, guard=0;
  while(guard++<40){
    let added=false, full=false;
    for(let depth=0; depth<5 && !full; depth++){
      for(const q of queues){
        const item=q[depth]; if(!item) continue;
        const cost=moveSeconds(item.m)+(item.m[3]?TRANSITION:0)+TRANSITION;
        const firstRoundForRegion = depth===0 && round===1;
        if(firstRoundForRegion || est+cost<=target+20){
          picked.push({...item,round}); est+=cost; added=true;
        } else { full=true; break; } /* stop rather than cherry-pick cheap areas */
      }
    }
    if(est>=target-15 || !added) break;
    round++;
    if(round>3) break;
  }
  /* Scale hold times so the session actually lasts what the label says. */
  const fixed=READY + picked.reduce((s,p)=>s+TRANSITION+(p.m[3]?TRANSITION:0),0) - TRANSITION;
  const holds=picked.reduce((s,p)=>s+moveSeconds(p.m),0);
  let scale=(target-fixed)/holds;
  scale=Math.max(0.45, Math.min(1.9, scale));
  const moves=picked.map(p=>{
    const sec=Math.max(15, Math.round(p.m[2]*scale/5)*5);
    return {region:p.region, round:p.round, name:p.m[0], muscles:p.m[1], seconds:sec,
            perSide:!!p.m[3], steps:p.m[4], note:p.m[5]};
  });
  const total=READY + moves.reduce((s,m)=>s+(m.perSide?m.seconds*2+TRANSITION:m.seconds)+TRANSITION,0) - TRANSITION;
  return {moves,total,target};
}
function flatten(routine){
  const segs=[{kind:'ready',seconds:READY,label:'Get ready'}];
  routine.moves.forEach((m,i)=>{
    if(i) segs.push({kind:'transition',seconds:TRANSITION,label:'Switch',move:m});
    if(m.perSide){
      segs.push({kind:'move',seconds:m.seconds,move:m,side:'Left side',index:i});
      segs.push({kind:'transition',seconds:TRANSITION,label:'Other side',move:m});
      segs.push({kind:'move',seconds:m.seconds,move:m,side:'Right side',index:i});
    } else segs.push({kind:'move',seconds:m.seconds,move:m,side:'',index:i});
  });
  return segs;
}
function fmt(s){s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
if(typeof module!=='undefined') module.exports={REGIONS,LIBRARY,buildRoutine,flatten,fmt,TRANSITION,READY};

/* ---------- UI ---------- */
if(typeof document!=='undefined'){
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const selected=new Set(); let minutes=10, routine=null;
function sync(){
  $$('[data-region]').forEach(el=>{
    const on=selected.has(el.dataset.region);
    el.classList.toggle('on',on);
    if(el.tagName==='BUTTON') el.setAttribute('aria-pressed',on);
  });
  const names=[...selected].map(r=>REGIONS[r].label);
  $('#picked').textContent = names.length? names.join(' · ') : 'Nothing picked yet';
  $('#count').textContent = names.length? `${names.length} area${names.length>1?'s':''} · ${minutes} minutes` : 'Tap the figure, or use the list';
  $('#build').disabled=!names.length;
  if(routine) render(); /* keep a built routine honest when choices change */
}
function toggle(r){ selected.has(r)?selected.delete(r):selected.add(r); sync(); }
$$('[data-region]').forEach(el=>{
  el.addEventListener('click',()=>toggle(el.dataset.region));
  el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle(el.dataset.region);}});
  el.addEventListener('mouseenter',()=>{const t=$('#hoverlabel'); if(t) t.textContent=REGIONS[el.dataset.region].label;});
  el.addEventListener('mouseleave',()=>{const t=$('#hoverlabel'); if(t) t.textContent='Tap what\u2019s tight';});
});
$$('[data-min]').forEach(b=>b.addEventListener('click',()=>{
  minutes=+b.dataset.min;
  $$('[data-min]').forEach(x=>x.classList.toggle('on',x===b));
  sync();
}));
$$('[data-view]').forEach(b=>b.addEventListener('click',()=>{
  $$('[data-view]').forEach(x=>x.classList.toggle('on',x===b));
  document.body.dataset.view=b.dataset.view;
}));
$('#clear').addEventListener('click',()=>{selected.clear();routine=null;$('#routine').hidden=true;sync();});
$$('[data-preset]').forEach(b=>b.addEventListener('click',()=>{
  selected.clear(); b.dataset.preset.split(',').forEach(r=>selected.add(r)); sync(); build();
}));
function build(){ if(!selected.size) return; render();
  $('#routine').hidden=false; $('#routine').scrollIntoView({behavior:'smooth',block:'start'}); }
function render(){
  routine=buildRoutine([...selected],minutes);
  $('#routine-meta').textContent=(routine.total>routine.target+60?`That's a lot of areas for ${minutes} minutes, so this honestly runs ${fmt(routine.total)} — one stretch per area, no filler. `:'')+`${routine.moves.length} stretches · ${fmt(routine.total)} including switches · ${[...selected].map(r=>REGIONS[r].label).join(', ')}`;
  $('#moves').innerHTML=routine.moves.map((m,i)=>`
   <li class="move"><div class="num">${String(i+1).padStart(2,'0')}</div>
    <div><div class="mhead"><h3>${m.name}${m.round>1?' <span class="round">round '+m.round+'</span>':''}</h3>
    <span class="dose">${m.seconds}s${m.perSide?' / side':''}</span></div>
    <p class="muscles">${REGIONS[m.region].label} — ${m.muscles}</p>
    <ol>${m.steps.map(s=>`<li>${s}</li>`).join('')}</ol>
    <p class="note">${m.note}</p></div></li>`).join('');
}
$('#build').addEventListener('click',build);

/* Timer */
let segs=[], seg=0, left=0, ticking=null, audio=null;
function beep(n=1){ try{ audio=audio||new (window.AudioContext||window.webkitAudioContext)();
  for(let i=0;i<n;i++){const o=audio.createOscillator(),g=audio.createGain();
   o.frequency.value=n>1?880:660; o.type='sine'; g.gain.value=.12;
   o.connect(g).connect(audio.destination);
   const t=audio.currentTime+i*.22; o.start(t); g.gain.exponentialRampToValueAtTime(.001,t+.18); o.stop(t+.2);}
 }catch(e){} }
function showSeg(){
  const s=segs[seg];
  if(!s){ stop(); $('#t-phase').textContent='Done'; $('#t-name').textContent='That\u2019s the routine.';
    $('#t-sub').textContent='Notice what feels different before you sit back down.';
    $('#t-steps').innerHTML=''; $('#t-time').textContent='0:00'; $('#t-next').textContent='';
    $('#t-play').textContent='Again'; beep(3); return; }
  left=s.seconds;
  $('#t-phase').textContent = s.kind==='move' ? (s.side||'Hold') : s.label;
  $('#t-name').textContent = s.kind==='ready' ? 'Find some floor' : s.move.name;
  $('#t-sub').textContent = s.kind==='move' ? `${REGIONS[s.move.region].label} — ${s.move.muscles}`
    : s.kind==='transition' ? 'Next up' : 'A mat or carpet is plenty. No equipment beyond a wall and a strap or towel.';
  $('#t-steps').innerHTML = s.move? s.move.steps.map(x=>`<li>${x}</li>`).join('')+(s.kind==='move'?`<li class="note-li">${s.move.note}</li>`:'') : '';
  const later=segs.slice(seg+1).find(x=>x.kind==='move'&&(!s.move||x.move!==s.move||x.side!==s.side));
  $('#t-next').textContent = later? `Then: ${later.move.name}${later.side?' · '+later.side:''}` : 'Last one';
  const done=segs.slice(0,seg).reduce((a,x)=>a+x.seconds,0), all=segs.reduce((a,x)=>a+x.seconds,0);
  $('#t-bar').style.width=(all?done/all*100:0)+'%';
  paint();
}
function paint(){ $('#t-time').textContent=fmt(left);
  const s=segs[seg]; const ring=$('#ring');
  if(ring&&s){const C=2*Math.PI*88; ring.style.strokeDasharray=C;
    ring.style.strokeDashoffset=C*(1-left/s.seconds);} }
function step(){ left-=0.25;
  if(left<=0){ seg++; beep(segs[seg]&&segs[seg].kind==='move'?2:1); showSeg(); if(!segs[seg]) return; }
  paint(); }
function play(){ if(ticking) return;
  if(seg>=segs.length){seg=0;showSeg();}
  ticking=setInterval(step,250); $('#t-play').textContent='Pause'; }
function stop(){ clearInterval(ticking); ticking=null; $('#t-play').textContent='Resume'; }
$('#start').addEventListener('click',()=>{
  if(!routine) render();
  segs=flatten(routine); seg=0;
  $('#timer').hidden=false; document.body.classList.add('timing');
  showSeg(); $('#t-play').textContent='Pause'; play();
  $('#timer').scrollIntoView({behavior:'smooth'});
});
$('#t-play').addEventListener('click',()=>ticking?stop():play());
$('#t-skip').addEventListener('click',()=>{seg=Math.min(segs.length,seg+1);showSeg();});
$('#t-back').addEventListener('click',()=>{seg=Math.max(0,seg-1);showSeg();});
$('#t-close').addEventListener('click',()=>{stop();$('#timer').hidden=true;document.body.classList.remove('timing');});
sync();
}
