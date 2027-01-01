const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync('TwinLine_Demo.html','utf8');
assert.doesNotMatch(html,/navigator\.(usb|serial)|WebSocket|fetch\(/);
function setup(voice=true,reduced=false){
 let now=0,raf;
 const ids={},words=[],events={};
 function collect(mark){for(const [,name] of mark.matchAll(/\bid="([^"]+)"/g)){
   ids[name]={dataset:{},style:{},setAttribute(k,v){this[k]=String(v)},set innerHTML(s){collect(s)}};
 }}
 collect(html);
 ids.road.getTotalLength=()=>1564;
 ids.road.getPointAtLength=d=>({x:d,y:163});
 const document={body:{dataset:{}},getElementById(k){assert.ok(ids[k],k);return ids[k]},addEventListener(k,f){events[k]=f}};
 const window={addEventListener(){}};
 class SpeechSynthesisUtterance{constructor(text){this.text=text}}
 if(voice)Object.assign(window,{SpeechSynthesisUtterance,speechSynthesis:{
   getVoices:()=>[],cancel(){},speak(line){words.push(line.text);line.onend()}
 }});
 vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],{document,window,SpeechSynthesisUtterance,
   performance:{now:()=>now},matchMedia:()=>({matches:reduced}),requestAnimationFrame:f=>raf=f});
 return {ids,words,document,events,tick(n){while(n-->0)raf(now+=100)}};
}
const {ids:i,words,tick,document:doc,events}=setup();
assert.match(i.play.textContent,/Start demo/);
i.play.onclick();tick(20);i.play.onclick();const saved=i.parcel.transform;tick(50);
assert.equal(i.parcel.transform,saved);
i.play.onclick();tick(800);
assert.equal(new Set(words).size,6);
assert.equal(i.state.textContent,'Delivered');
assert.match(i.play.textContent,/Replay demo/);
i.play.onclick();assert.equal(i.topic.textContent,'Load the parcel');
i.restart.onclick();i.manual.checked=true;i.manual.onchange();i.play.onclick();tick(160);
assert.equal(i.step.textContent,'STEP 01 / 06');assert.match(i.play.textContent,/Next step/);
i.play.onclick();tick(10);assert.equal(i.drive.textContent,'On');
i.s2.onclick();assert.equal(i.range.textContent,'18 cm');assert.equal(i.drive.textContent,'Off');
i.next.onclick();tick(40);assert.equal(i.drive.textContent,'Off');tick(40);assert.equal(i.drive.textContent,'On');
i.palette.value='day';i.palette.onchange();assert.equal(doc.body.dataset.theme,'day');
doc.hidden=true;events.visibilitychange();assert.equal(i.drive.textContent,'Paused');
i.voice.onclick();assert.equal(i.voiceName.textContent,'Voice off');
const fallback=setup(false,true);
assert.ok(fallback.ids.voice.disabled);assert.ok(fallback.ids.caption.textContent);
fallback.ids.play.onclick();fallback.tick(750);assert.equal(fallback.ids.state.textContent,'Delivered');
console.log('Demo logic passed: six speech cues, movement, pause, replay, manual steps, obstacle, theme, hidden tab, captions and reduced motion.');
