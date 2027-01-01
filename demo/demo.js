'use strict';
const $=id=>document.getElementById(id), text=(id,v)=>$(id).textContent=v;
const steps=[
 ['Load the parcel','At the store','We load a box at the parts store. TwinLine will follow the black tape past Assembly and deliver the box to Inspection.'],
 ['Follow the tape','Following tape','Watch the eight bars. Each one represents a sensor. When the tape moves to one side, the controller adjusts the two motors to steer back.'],
 ['Stop for a box','Path blocked','The front sensor sees a box only eighteen centimetres away. That is below our twenty-five centimetre limit, so the controller switches off the motor drive.'],
 ['Check the lane','Waiting for a check','The operator removes the box and checks the lane. The robot stays still until the operator clears the fault and selects Resume.'],
 ['Count the stripes','Passing Assembly','There is a wide black stripe at Assembly. Several sensors see it together. That is the first station after the store, so we keep going.'],
 ['Deliver the parcel','Approaching Inspection','The second stripe marks Inspection. The robot stops. A team member collects the box and confirms the delivery.']
];
const route=$('road'),len=route.getTotalLength(),assembly=545,inspection=545+Math.PI*63+39+272;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const synth=window.speechSynthesis,available=!!synth&&typeof window.SpeechSynthesisUtterance==='function';
let index=0,p=0,run=false,finished=false,read=available,manual=false,last=0,waiting=0,serial=0,speaking=false,said=null,pausedVoice=false,failed=false,expected=0;
const clamp=v=>Math.max(0,Math.min(1,v)), ease=x=>{let u=clamp(x);return u*u*(3-2*u)};
const svg=(id,k,v)=>$(id).setAttribute(k,v);
function point(d){const a=route.getPointAtLength(d),b=route.getPointAtLength(d+.4);return [a.x,a.y,Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI]}
let arrows='';
for(let d=55;d<len;d+=79){if([0,assembly,inspection,len].some(n=>Math.abs(d-n)<38))continue;
 let [x,y,r]=point(d);arrows+='<use href="#arrow" transform="translate('+x+' '+y+') rotate('+r+') translate(0 16)"/>'}
$('direction').innerHTML=arrows;
$('bars').innerHTML=Array.from({length:8},(_,i)=>'<i id="b'+i+'"></i>').join('');
$('lights').innerHTML=Array.from({length:8},(_,i)=>'<circle id="led'+i+'" cx="32" cy="'+(i*4.9-17.15)+'" r="2" fill="#00ffa7"/>').join('');
$('dots').innerHTML=steps.map(([s],i)=>'<button id="s'+i+'" title="'+s+'" aria-label="Go to step '+(i+1)+', '+s+'"><i id="pr'+i+'"></i></button>').join('');
function announce(){
 text('topic',steps[index][0]);text('caption',steps[index][2]);text('step','STEP 0'+(index+1)+' / 06');
 text('mode',manual?'Step by step':'Auto play');
 $('prev').disabled=index===0&&p===0;$('next').disabled=index===5;
 text('play',finished?'↻  Replay demo':run?'Ⅱ  Pause':p===1&&index<5?'▶  Next step':p>0?'▶  Continue':index===0?'▶  Start demo':'▶  Play step');
 text('voiceName',!available?'Captions':read?'Voice on':'Voice off');$('voice').setAttribute('aria-pressed',String(read));$('voice').disabled=!available;
 text('notice',!available||failed?'Voice unavailable. Captions are on.':finished?'Delivery complete · Simulation only':'Practice only · No hardware connection');
 for(let i=0;i<6;i++)$('s'+i).setAttribute('aria-current',String(index===i));
}
function draw(){
 const t=reduced?Math.round(p*4)/4:p;
 const d=[0,225*ease(t),225,225+227*ease((t-.55)/.45),452+425*ease(t),877+(inspection-877)*ease(t/.63)][index];
 const [x,y,r]=point(d),time=(index+t)*9;
 const moving=(index===1&&t>0&&t<1)||(index===3&&t>.55&&t<1)||(index===4&&t<1)||(index===5&&t<.63);
 const block=index===2||index===3&&t<.33;
 const removed=index===3?ease(t/.33):0,loaded=index===0?ease(t/.57):1,unload=index===5?ease((t-.68)/.25):0;
 const marker=[0,assembly,inspection].some(m=>Math.abs(m-d)<20);
 document.body.dataset.stop=String(block);
 svg('vehicle','transform','translate('+x+' '+y+') rotate('+r+')');
 svg('tread','stroke-dashoffset',d*.9);
 svg('trail','stroke-dasharray',d+' '+(len+1));svg('trail','opacity',d?1:0);
 svg('parcel','transform','translate('+(x-4*Math.cos(r*Math.PI/180))+' '+(y-4-67*(1-loaded)-72*unload)+')');
 svg('obstacle','opacity',block?1-removed:0);svg('obstacle','transform','translate(452 '+(162-64*removed)+')');
 svg('sonar','color',block?'var(--alarm)':'var(--mint)');svg('sonar','opacity',moving||block?1:.17);
 svg('waves','opacity',.6+.38*Math.sin(time*4));svg('arm','transform','rotate('+(index===4?Math.sin(t*12)*16:0)+' -29 -7)');
 svg('scan','transform','translate(0 '+(index===5?Math.sin(t*28)*12:0)+')');svg('done','opacity',unload);
 let mid=3.5+(moving?Math.sin(time*2.6)*1.1:0);
 for(let i=0;i<8;i++){let h=marker?92:10+85*Math.exp(-Math.pow(i-mid,2)*.76);
  $('b'+i).style.height=h+'%';$('b'+i).style.opacity=.25+h*.0075;svg('led'+i,'opacity',.15+h*.008)}
 text('drive',moving?(run?'On':'Paused'):'Off');text('range',block?'18 cm':moving?Math.round(85+8*Math.sin(time))+' cm':'85 cm');
 text('state',finished?'Delivered':block?'Path blocked':index===3?(moving?'Resumed':'Operator check'):index===5&&t>=.63?(unload===1?'Delivered':'At Inspection'):steps[index][1]);
 for(let i=0;i<6;i++)$('pr'+i).style.width=(i<index?100:i===index?p*100:0)+'%';
}
function stopVoice(){serial++;speaking=false;pausedVoice=false;said=null;if(available){synth.cancel();if(synth.paused)synth.resume()}}
function speak(){
 stopVoice();if(!read||!available)return;
 const id=serial;
 try{
  const line=new SpeechSynthesisUtterance(steps[index][2]);said=line;
  const voices=synth.getVoices().filter(v=>/^en[-_]/i.test(v.lang));
  let voice=voices.find(v=>v.localService&&v.lang==='en-IN')||voices.find(v=>v.localService)||voices.find(v=>v.lang==='en-IN')||voices[0];
  if(voice)line.voice=voice;line.lang=voice?.lang||'en-IN';line.rate=.98;
  line.onend=()=>{if(id===serial)speaking=false};
  line.onerror=()=>{if(id===serial){speaking=false;failed=true;announce()}};
  speaking=true;failed=false;synth.speak(line);
 }catch{failed=true;speaking=false}
}
function jump(i,play=true){
 stopVoice();index=Math.max(0,Math.min(i,5));p=0;waiting=0;finished=false;run=play;last=performance.now();
 expected=Math.max(8100,steps[index][2].split(' ').length*365);if(play)speak();announce();draw()
}
function pause(){run=false;if(speaking&&synth.speaking){synth.pause();pausedVoice=true}else stopVoice();announce();draw()}
function toggle(){
 if(finished)return jump(0);
 if(run)return pause();
 if(p===1)return jump(index+1);
 if(p===0)return jump(index);
 last=performance.now();run=true;if(pausedVoice){synth.resume();pausedVoice=false}else if(read&&p<.25)speak();announce();draw();
}
function loop(now){
 if(run){
  const dt=Math.min(100,Math.max(0,now-last));last=now;p=clamp(p+dt/expected);
  if(p===1){
   waiting+=dt;
   if(speaking&&waiting>9000){stopVoice();failed=true}
   if(!speaking&&waiting>400){
    if(index===5||manual){run=false;finished=index===5;announce()}
    else jump(index+1)
   }
  }
  draw();
 }
 requestAnimationFrame(loop)
}
$('play').onclick=toggle;$('prev').onclick=()=>jump(index-1);$('next').onclick=()=>jump(index+1);
$('restart').onclick=()=>jump(0,false);
$('voice').onclick=()=>{read=!read;if(!read){stopVoice();failed=false}else if(run)speak();announce()};
$('manual').onchange=()=>{manual=$('manual').checked;announce()};
$('palette').onchange=()=>{document.body.dataset.theme=$('palette').value};
$('full').hidden=!document.fullscreenEnabled;
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{text('notice','Fullscreen unavailable in this browser.')}};
$('guide').onclick=()=>{if(run)pause();$('help').showModal()};
for(let i=0;i<6;i++)$('s'+i).onclick=()=>jump(i);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&run)pause()});
document.addEventListener('keydown',e=>{
 if($('help').open||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
 if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();toggle()}
 if(e.key==='ArrowRight'&&index<5)jump(index+1);
 if(e.key==='ArrowLeft'&&index>0)jump(index-1)
});
window.addEventListener('pagehide',stopVoice);jump(0,false);requestAnimationFrame(loop);
