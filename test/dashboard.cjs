// Run from the kit root with a recent Node.js. Simulates the DOM and USB transfers.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('TwinLine_Live.html','utf8');
assert(!html.includes('virtualPort(')&&!html.includes('Quick bench ready')&&!html.includes('/sim/ws')&&!html.includes('127.0.0.1:8765/ws')&&!html.includes('mark.svg'),'Virtual source or unbundled mark.svg leaked into TwinLine_Live.html');
assert(html.includes('id="mlabel" role="status">Offline<')&&html.includes('id="lpwm">—<')&&html.includes('id="front">—<')&&html.includes('id="helpbox" hidden'));
const packet=[0,1,0,0,1,1,58,0,0,0,15,0,8,1,0,0,0,98,100,0,0,0];
const delay=()=>new Promise(r=>setImmediate(r));
async function ui(role,ftdi=false){
 let seq=0,ids={},handlers={},writes=[],tick,reader,frame=[...packet],pending='',closed=false,nowMs=1000;
 function collect(s){for(const m of s.matchAll(/\bid="([\w-]+)"([^>]*)>/g)){
  const k=m[1],attrs=m[2];ids[k]={hidden:/\bhidden\b/.test(attrs),style:{},dataset:{},classList:{add(){}},append(){},setAttribute(){},previousElementSibling:{},getTotalLength(){return 1515},getPointAtLength(v){return {x:v,y:0}},set innerHTML(v){collect(v)}};
 }}
 collect(html.split('<script>')[0]);ids.destination.value='2';
 const doc={body:ids.mobile,querySelector(){return {}},querySelectorAll(){return []},getElementById(k){assert.ok(ids[k],k);return ids[k]},addEventListener(k,cb){handlers[k]=cb}};
 const usb={async requestDevice(){return {
 vendorId:ftdi?0x0403:0x1a86,configuration:{interfaces:[{interfaceNumber:0,alternate:{endpoints:['in','out'].map((direction,i)=>({direction,type:'bulk',endpointNumber:i+1,packetSize:64}))}}]},
 async open(){},async claimInterface(){},async close(){closed=true},async controlTransferOut(){return {status:'ok'}},async controlTransferIn(){return {status:'ok',data:new DataView(Uint8Array.of(0x30,0).buffer)}},
 transferIn(){return new Promise(res=>{reader=(str)=>{const b=Buffer.from((ftdi?'xx':'')+str);res({status:'ok',data:new DataView(b.buffer,b.byteOffset,b.length)})}})},
 async transferOut(ep,b){writes.push(new TextDecoder().decode(b).trim());return {status:'ok',bytesWritten:b.length}}
 }}};
 const perf={now:()=>nowMs};
 const context=vm.createContext({document:doc,location:{hash:'',pathname:'/'},window:{isSecureContext:role==='phone',addEventListener(){}},navigator:{usb},crypto,TextEncoder,TextDecoder,performance:perf,AbortSignal,setInterval(cb){tick=cb},setTimeout(){},async fetch(path,opts){
 const body=JSON.parse(opts.body);if(path==='/peer')pending=body.cmd;
 return {ok:true,json:async()=>({token:'test',sample:++seq,frame,code:'abc',active:true,paired:true})}
 }});
 for(let m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1].replace('/*SERVER_CONFIG*/null',JSON.stringify({role,secret:'test',sharing:true,hasSim:false})),context);
 const wasHidden=ids.helpbox.hidden;assert.equal(wasHidden,true);ids.helpbtn.onclick();assert.equal(ids.helpbox.hidden,false);
 async function feed(){
 if(role==='remote'){tick();await delay();return}
 reader('bad line\nTL1,0,x\nTL1,'+frame.slice(0,8).join(',')+',');await delay();
 reader(frame.slice(8).join(',')+'\r\n');await delay()
 }
 if(role==='phone'){ids.usb.onclick();await delay();assert.equal(ids.mstate.textContent,'Waiting for Nano')}
 else{assert(ids.configure.hidden);ids.pin.value='abc';await ids.pair.onclick()}
 await feed();assert.equal(ids.mlabel.textContent,'Connected');assert.equal(ids.maincmd.textContent,'Dispatch');
 // D12 open rejection check
 ids.maincmd.onclick();assert(!writes.length);frame[4]=0;await feed();assert(ids.maincmd.disabled);
 // Two-step dispatch + numbered command
 frame[4]=1;await feed();ids.maincmd.onclick();assert(!writes.length);assert.match(ids.confirmmsg.textContent,/Tap again/);
 ids.maincmd.onclick();tick();await delay();
 assert.equal(role==='phone'?writes[0]:pending,role==='phone'?'TL1 #1 GO 2':'GO 2');
 if(role==='phone'){
  // Mismatched ACK must be ignored
  reader('TL1,ACK,99,1\n');await delay();
  assert.match(ids.ack.textContent,/awaiting Nano/);
  // Rejection ACK clears pending with rejected status
  reader('TL1,ACK,1,0\n');await delay();assert.match(ids.ack.textContent,/rejected/);
  // Missing ACK (>900ms) while telemetry stays fresh reports unconfirmed without retrying motion
  ids.maincmd.onclick();ids.maincmd.onclick();await delay();
  for(let k=0;k<3;k++){nowMs+=320;await feed();tick();await delay()}
  assert.match(ids.ack.textContent,/unconfirmed/);
  assert.equal(writes.filter(w=>w.includes('GO 2')).length,2);
  // Stale frames (>600ms) disconnect, clear readings, stop animation
  nowMs+=700;tick();await delay();
  assert.equal(ids.mlabel.textContent,'Offline');
  assert.equal(ids.mstate.textContent,'No signal');
  assert.equal(ids.lpwm.textContent,'—');
  assert.equal(ids.mobile.dataset.motion,'idle');
  // Physical reconnect stays Idle with no automatic movement
  const writesBeforeReconnect=writes.length;
  closed=false;ids.usb.onclick();await delay();await feed();
  assert.equal(ids.mstate.textContent,'Idle');
  assert.equal(writes.slice(writesBeforeReconnect).some(w=>w.includes('GO')||w.includes('RESUME')),false);
 }
 frame[0]=1;frame[2]=2;frame[7]=55;frame[8]=51;await feed();assert.equal(ids.maincmd.textContent,'Pause');assert.equal(ids.mobile.dataset.motion,'drive');
 ids.mstop.onclick();tick();await delay();assert(role==='phone'?writes.includes('TL1 #3 STOP')||writes.some(w=>w.endsWith(' STOP')):pending==='STOP');
 doc.hidden=true;handlers.visibilitychange();await delay();assert(ids.maincmd.disabled);assert.equal(ids.mobile.dataset.motion,'idle');if(role==='phone')assert(closed);
}
(async()=>{await ui('phone');await ui('phone',true);await ui('remote');console.log('Simulated CH34x, FTDI, partial packets, D12 rejection, mismatched/missing ACKs, stale frames, reconnect, remote controls, and tab hiding passed.')})().catch(e=>{console.error(e);process.exitCode=1});
