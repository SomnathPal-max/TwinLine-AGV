const config=/*SERVER_CONFIG*/null;
function phoneApp(){
const el=id=>document.getElementById(id), txt=(id,v)=>el(id).textContent=v;
const esp=config?.role==='esp';
const remote=config?.role==='remote',canShare=config?.sharing&&!remote;
const names=['Unknown','Parts store','Assembly','Inspection'],states=['Idle','Moving','Paused','Arrived','Stop locked','Calibrating','Fault'];
const causes=['','Controller heartbeat lost','Obstacle nearby','Line lost','No range echo','Unexpected marker','Station timeout','Calibration failed','Stop requested','Enable link open'];
const gate=['maincmd','mstop','calibrate','sethome','sendpid','share'];
const randomTab=Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
let port=null,token='',frame=null,lastAt=0,joined=false,paired=false,remoteDrives=false,streaming=false,writing=false,inflight=false,connection=0,cmd='',events=[],first=true,started=0,timeout=false,waiting=false,requestAt=0,session=0;
let lock=null,lastSample=-1,sample=0;
el('mobile').hidden=false;document.body.classList.add('real');
document.title='TwinLine · '+(remote?'Remote dashboard':'Robot control');
document.querySelector('.brand').href=location.pathname;
document.querySelectorAll('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin','<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'+(icons[b.dataset.icon]||'')+'</svg>'));
el('helpbtn').onclick=()=>{el('helpbox').hidden=!el('helpbox').hidden};
function demoLinks(hide){for(let id of ['simlink','lablink'])el(id).hidden=hide||!config?.hasSim}
demoLinks(false);
const map=drawFloor();
el('vehicle').style.visibility='hidden';el('callout').style.display='none';el('active').style.display='none';
el('mir').innerHTML=Array.from({length:8},(_,i)=>'<div class="ir"><div class="shaft"><div id="ch'+i+'"></div></div><span id="pct'+i+'">—</span><small>A'+i+'</small></div>').join('');
let seq=0,pendingAck=null,ackLabel='';
function ackMessage(label){
 ackLabel=label;txt('ack',label||'No command sent')
}
function confirmAck(n,accepted){
 if(!pendingAck||n!==pendingAck.n)return;
 const ms=Math.round(performance.now()-pendingAck.at);
 const msg='#'+n+' '+pendingAck.action+(accepted?' accepted':' rejected')+' · '+ms+' ms round trip';
 pendingAck=null;ackMessage(msg);event(msg);
}
const usbHint=el('hint').textContent;
let goToESP=false;
function choose(wifi){
 if(port||waiting||remote)return;
 goToESP=wifi&&!esp;
 el('usbtab').setAttribute('aria-pressed',String(!wifi));el('esptab').setAttribute('aria-pressed',String(wifi));
 el('usb').disabled=!wifi&&(!navigator.usb||!window.isSecureContext);
 el('serial').hidden=wifi||!navigator.serial||!window.isSecureContext;
 txt('error','');
 txt('ctitle',wifi?'ESP8266 access point':'Connect the Nano');
 txt('hint',wifi?(esp?'Switch off motor power. Check the Nano serial wiring and connect to read live data.':'After installing the ESP firmware, join TwinLine-AGV-AP in Wi-Fi settings. Open the board at 192.168.4.1. Only use one controller at a time.'):usbHint);
 txt('usb',wifi?(esp?'Connect ESP8266':'Open ESP dashboard ↗'):'Connect USB OTG');
 if(el('usb').disabled&&el('serial').hidden)txt('error','USB access unavailable. Run the local phone server and open http://127.0.0.1:8765 in Chrome.');
}
el('usbtab').onclick=()=>choose(false);el('esptab').onclick=()=>choose(true);
el('chooser').hidden=remote||esp;
el('usbButtons').hidden=remote;el('pairbox').hidden=!remote;
for(let id of ['configure','tunephone'])el(id).hidden=remote;
el('sharing').hidden=remote||esp;
if(remote){
 txt('mtitle','Remote control');txt('ctitle','Pair with the mounted phone');txt('mhelp','Phone hotspot · Arduino Nano');
 txt('hint','Enable pairing on the connected phone. Enter its one-time code here.');
}else{
 choose(esp);
 txt('remotehint',canShare?'Only pair on a private hotspot. The second browser can request motion.':'To pair a second device, run TwinLine_Team.py --share in Termux and open the local address in Chrome.');
 el('share').hidden=!canShare;
}
function idleDisplay(){
 el('mobile').dataset.motion='idle';
 for(const id of ['vehicle','active','flow'])el(id).style.display='none';
 txt('routeInfo','No current station data. Check the robot before dispatch.');
 txt('routeState','No signal');
 for(let i=0;i<8;i++){el('ch'+i).style.height='0%';txt('pct'+i,'—')}
 for(let id of ['lpwm','rpwm','front','arm'])txt(id,'—');
 for(let id of ['lbar','rbar'])el(id).style.width='0%';
 el('nums').innerHTML='';txt('activepid','Waiting for Nano data.');
 for(let id of ['mp','mi','md']){el(id).value='';el(id).disabled=true}
 el('destination').disabled=true;first=true;
}
const safeNow=()=>frame&&performance.now()-lastAt<600&&!document.hidden;
function event(msg){
 if(!frame)return;
 el('download').disabled=false;
 const v=frame;events.unshift([new Date().toISOString(),msg,names[v[1]],names[v[2]],states[v[0]],causes[v[3]],v[6],v[7],v[8],v[9]/10,...v.slice(10,13)]);
 el('mlog').innerHTML=events.slice(0,8).map(e=>'<div class="row"><span>'+e[1]+'</span><small>'+e[0].slice(11,19)+' UTC</small></div>').join('');
}
function noLink(reason){
 idleDisplay();pendingAck=null;ackMessage("No active connection");
 armedRequest='';txt('confirmmsg','');
 txt('mlabel','Offline');el('mlabel').className='pill warn';txt('error',reason);
 for(let i of gate)el(i).disabled=true;
 if(!frame){txt('mstate','Offline');txt('routeState','No signal');txt('mnote','No fresh robot readings. Reconnect with motor power off.')}if(frame){txt('mstate','No signal');txt('mnote','Telemetry is stale. Use the physical cut-off. Reconnect with motor power off.');txt('mclock','No data');el('mstate').className='pill error'}
}
function paint(v){
 if(v.length!==22||!v.every(Number.isInteger))return;
 const old=frame;sample++;frame=v;lastAt=performance.now();timeout=false;
 const [m,s,t,r,a,c,cm,l,rgt,e,kp,ki,kd,heartbeat]=v;
 if(!heartbeat&&old?.[13])armedRequest='';
 if(m!==1&&old?.[0]===1)remoteDrives=false;
 if(!old||old.slice(0,6).join()!=v.slice(0,6).join()||old.slice(10,13).join()!=v.slice(10,13).join()){
  armedRequest='';
  event(states[m]+' · '+names[s]+(r?' · '+causes[r]:'')+(old?.[0]===3&&m===0?' · handover confirmed':''));
  txt('confirmmsg','');
 }
 el('destination').disabled=!heartbeat;el('pairbox').hidden=true;
 txt('mlabel',heartbeat?'Connected':'Waiting');el('mlabel').className=heartbeat?'pill':'pill warn';
 txt('ctitle',remote?'Paired dashboard':(port?.name||'USB')+' · Nano');
 txt('hint',remote?'Keep both pages visible. The mounted phone retains stop control.':'Keep Chrome in the foreground. The Nano stops if the check-in signal expires.');
 txt('mstate',states[m]);el('mstate').className='pill'+(r?' error':!a?' warn':'');
 let ready=a&&s&&c&&heartbeat&&cm>=25&&Math.max(...v.slice(14))>=42;
 if(!ready){armedRequest='';txt('confirmmsg','')}
 let help=r?causes[r]+'. ':'';
 if(m===4)help+='Open D12 before resetting. Motion stays stopped.';
 else if(m===5)help='Sweep each channel across the tape and floor for seven seconds.';
 else if(m===6)help+='Fix the cause before clearing. A separate resume is required.';
 else if(m===3)help='Confirm payload handover at '+names[s]+'.';
 else if(m===1)help='Travelling to '+names[t]+'. The map pins the last confirmed station.';
 else if(!c)help+='With motor power off and D12 open, calibrate all channels.';
 else if(!s)help+='Position on a station bar and set the starting station.';
 else if(!a)help+='Disarmed. Verify the route and close D12 to enable.';
 else if(!ready)help+='Check the line, front clearance, range echo and controller link.';
 else help+='Last station: '+names[s]+(t?'. Destination: '+names[t]:'')+'.';
 txt('mnote',help);
 const action=['Dispatch','Pause','Resume','Confirm handover','Reset stop','Calibrating','Clear fault'][m];
 txt('maincmd',action);
 if(s===Number(el('destination').value)&&m===0)el('destination').value=s%3+1;
 el('destination').hidden=m!==0;el('destination').previousElementSibling.hidden=m!==0;
 el('maincmd').disabled=(!heartbeat||m===5||m===4&&(a||remote)||m===6&&remote||((m===0||m===2)&&!ready));
 el('mstop').disabled=m===4;el('share').disabled=m===1&&!joined;
 for(let id of ['sethome','calibrate','sendpid','mp','mi','md','home'])el(id).disabled=!!a||m!==0||!heartbeat;
 txt('activepid','Nano gains · Kp '+kp+' / Ki '+ki+' / Kd '+kd+'. Edit only while idle with D12 open.');
 if(first){[kp,ki,kd].forEach((n,i)=>el(['mp','mi','md'][i]).value=n);first=false}
 txt('mclock',esp?'ESP8266 · UART':remote?'Phone relay':'USB · 115200 baud');
 for(let i=0;i<8;i++){el('ch'+i).style.height=v[14+i]+'%';el('ch'+i).style.background=v[14+i]>45?'#008372':'#94d5c2';txt('pct'+i,v[14+i]+'%')}
 el('nums').innerHTML=[['Line offset',(e/10).toFixed(1)+' sensor spacings'],['Calibration',c?'Valid':'Required']].map(([k,z])=>'<div class="row"><span>'+k+'</span><b>'+z+'</b></div>').join('');
 txt('lpwm',l);txt('rpwm',rgt);txt('arm',a?'Enabled':'Disarmed');txt('front',cm?cm+' cm':'No echo');
 el('lbar').style.width=l*100/255+'%';el('rbar').style.width=rgt*100/255+'%';
 const moving=!!(m===1&&heartbeat&&a&&s&&t&&(l||rgt));
 el('mobile').dataset.motion=moving?'drive':'idle';
 txt('routeState',s?names[s]+(t&&s!==t?' → '+names[t]:''):'Station unknown');
 txt('routeInfo',s?'Last marker: '+names[s]+(moving?'. Arrows show direction only.':'. Verify the physical position.'):'Set a starting station on the robot.');
 el('vehicle').style.visibility=s?'visible':'hidden';el('vehicle').style.display=s?'':'none';
 el('active').style.display=s&&t&&s!==t?'':'none';el('flow').style.display=moving?'':'none';
 if(s){
  const start=map.marks[s-1], [x,y,angle]=map.pose(start);
  el('vehicle').setAttribute('transform','translate('+x+' '+y+') rotate('+angle+')');
  if(t&&s!==t){
   let d=(map.marks[t-1]-start+map.length)%map.length;
   for(let id of ['active','windowPath']){
    el(id).setAttribute('stroke-dasharray',d+' '+(map.length-d));el(id).setAttribute('stroke-dashoffset',-start)
   }
  }
 }
}
async function api(path,data){
 const res=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(700),cache:'no-store'});
 if(!res.ok)throw Error('Pairing unavailable. Check the code and keep the phone connected.');
 return res.json();
}
async function send(s,origin=false){
 if(remote){if(!safeNow()||!token)return;if(s==='STOP'||(cmd!=='STOP'&&cmd!=='PAUSE'))cmd=s;requestAt=performance.now();return}
 if(port&&['GO 1','GO 2','GO 3','RESUME'].includes(s)&&(pendingAck||performance.now()-lastAt>=310)){txt('confirmmsg','Wait for fresh readings and a Nano reply.');return}
 if(!port||(!safeNow()&&!['STOP','PAUSE'].includes(s)))return;
 if(['RESUME','GO 1','GO 2','GO 3'].includes(s))remoteDrives=origin;
 if(['PAUSE','STOP','HANDOVER'].includes(s))remoteDrives=false;
 if(s==='STOP'||cmd!=='STOP'&&s!=='H'&&cmd!=='PAUSE')cmd=s;
 if(writing)return;
 writing=true;let p=port;
 try{let next=cmd||s;do{
 cmd='';
 if(next==='H')await p.write(enc.encode('TL1 H\n'));
 else{
  seq=seq%65535+1;pendingAck={n:seq,at:performance.now(),action:next};ackMessage('#'+seq+' '+next+' · awaiting Nano');
  await p.write(enc.encode('TL1 #'+seq+' '+next+'\n'));
 }
 next=cmd;
 }while(next&&p===port)}
 catch{if(p===port)disconnect('Command failed. Check the controller link.')}
 finally{writing=false}
}
async function revoke(){
 if(remoteDrives)send('PAUSE');
 remoteDrives=joined=paired=false;session++;txt('code','');txt('share','Enable pairing');
 if(canShare){txt('remotehint','Pairing off. Only enable on a trusted private hotspot.');try{await api('revoke',{secret:config.secret})}catch{}}
}
function disconnect(reason='Controller disconnected.'){
 const prev=port;port=null;connection++;cmd='';if(joined)revoke();
 if(prev)prev.close().catch(()=>{});
 lock?.release().catch(()=>{});lock=null;
 el('usb').hidden=false;el('serial').hidden=!navigator.serial;el('leave').hidden=true;
 demoLinks(false);el('chooser').hidden=esp;choose(esp);noLink(reason);frame=null;
}
async function open(which){
 if(port||waiting)return;waiting=true;txt('error','');
 let id=0;
 try{
 const device=await (esp?espPort():which==='usb'?usbPort():serialPort());
 demoLinks(true);id=++connection;port=device;started=performance.now();lastAt=0;first=true;waiting=false;
 el('leave').hidden=false;el('usb').hidden=el('serial').hidden=el('chooser').hidden=true;
 txt('mlabel','Checking');txt('mstate','Waiting for Nano');el('mstate').className='pill warn';txt('routeState','Waiting for Nano');txt('hint','Waiting for the TwinLineNano sketch to report sensor data…');
 navigator.wakeLock?.request('screen').then(w=>{if(id===connection)lock=w;else w.release()}).catch(()=>{});
 ackMessage('');const feed=parser(v=>{if(id===connection)paint(v)},(n,ok)=>{if(id===connection)confirmAck(n,ok)});
 while(id===connection)feed(await device.read());
 }catch(e){if(!id&&waiting){waiting=false;if(esp)txt('error','ESP connection failed. '+e.message);else txt('error','Cannot open the adapter. '+e.message+' Try Chrome, a data cable and a supported Nano USB chip.')}else if(port&&id===connection)disconnect('Controller disconnected. Use the physical motor cut-off.')}
}
el('usb').onclick=()=>{if(goToESP){location.href='http://192.168.4.1/';return}return open('usb')};el('serial').onclick=()=>open('serial');
el('leave').onclick=()=>{send('STOP');disconnect()};
el('mstop').onclick=()=>send('STOP');
let armedRequest='',armedUntil=0;
el('destination').onchange=()=>{armedRequest='';txt('confirmmsg','')};
el('maincmd').onclick=()=>{
 if(!safeNow())return;
 const s=['GO '+el('destination').value,'PAUSE','RESUME','HANDOVER','RESET','','CLEAR'][frame[0]];
 if(!s)return;
 if(s.startsWith('GO')||s==='RESUME'){
  const target=s==='RESUME'?frame[2]:Number(el('destination').value);
  const request=s+'-'+target+'-'+session+'-'+connection;
  if(armedRequest!==request||performance.now()>armedUntil){
   armedRequest=request;armedUntil=performance.now()+5000;
   txt('confirmmsg','Check the lane and physical cut-off. Tap again within 5 seconds to move toward '+names[target]+'.');
   setTimeout(()=>{if(armedRequest===request&&performance.now()>=armedUntil){armedRequest='';txt('confirmmsg','Confirmation expired. No movement requested.')}},5100);
   return;
  }
  armedRequest='';
 }
 txt('confirmmsg','Request sent. Verify the state reported by the Nano.');send(s)
};
el('calibrate').onclick=()=>send('CAL');el('sethome').onclick=()=>send('HOME '+el('home').value);
el('sendpid').onclick=()=>{let fields=['mp','mi','md'].map(el);if(fields.every(f=>f.value!==''&&f.reportValidity()))send('PID '+fields.map(k=>Number(k.value)).join(' '))};
el('download').onclick=()=>{
 const csv=[['utc','event','last_station','destination','state','reason','range_cm','left_pwm','right_pwm','offset','kp','ki','kd'],...events].map(r=>r.join(',')).join('\r\n');
 let a=document.createElement('a');a.download='TwinLine-events.csv';a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
};
el('share').onclick=async()=>{
 if(joined)return revoke();if(!safeNow())return;
 try{let body=await api('share',{secret:config.secret,tab:randomTab});session++;joined=true;txt('code',body.code);txt('remotehint','Enter this single-use code on the other device within 3 minutes.');txt('share','Revoke access')}catch(e){txt('error',e.message)}
};
el('pair').onclick=async()=>{
 try{let data=await api('pair',{code:el('pin').value.trim().toLowerCase()});token=data.token;lastSample=-1;first=true;txt('error','');el('pin').value='';lastAt=performance.now();session++}
 catch(e){txt('error',e.message)}
};
async function sync(){
 if(inflight||document.hidden)return;
 let sid=session;inflight=true;
 try{
 if(remote&&token){
  let next=performance.now()-requestAt<450?cmd:'';cmd='';
  const b=await api('peer',{token,cmd:next});
  if(b.frame&&sid===session&&b.sample!==lastSample){lastSample=b.sample;paint(b.frame);ackMessage(b.ack);}
 }else if(joined&&safeNow()){
  const sentAt=performance.now();const b=await api('host',{secret:config.secret,tab:randomTab,frame,sample,ack:ackLabel});
  if(sid!==session)return;
  if(b.expired){await revoke();return}
  if(b.paired&&!paired){paired=true;txt('code','');txt('remotehint','Remote paired. Use Revoke access to disconnect it.')}
  if(!b.active&&remoteDrives)send('PAUSE');
  if(b.active&&b.cmd&&safeNow()&&(b.cmd==='STOP'||b.cmd==='PAUSE'||performance.now()-sentAt<300))send(b.cmd,true);
 }
 }catch(e){
 if(sid!==session)return;
 if(remote){token='';cmd='';el('pairbox').hidden=false;noLink('Remote link lost. Revoke access on the phone, then pair again.')}
 else if(joined)await revoke();
 }finally{inflight=false}
}
setInterval(()=>{
 const now=performance.now();
 if(pendingAck&&now-pendingAck.at>900){ackMessage('#'+pendingAck.n+' unconfirmed. Check robot state.');pendingAck=null}
 if(port){
  if(document.hidden||(!frame&&now-started>6500)||(frame&&now-lastAt>600)){
    disconnect('No fresh Nano data. Check the TwinLineNano sketch, cable and foreground tab.');return
  }
  if(frame&&now-lastAt<310&&safeNow())send('H')
 }
 if(remote&&token&&now-lastAt>600){token='';cmd='';session++;el('pairbox').hidden=false;noLink('Remote connection timed out. Pair again.')}
 if(joined||token)sync()
},130);
function halt(){if(port){send('STOP');disconnect('Phone page left the foreground. Reconnect with motor power off.')}if(remote&&token){token='';session++;cmd='';el('pairbox').hidden=false;noLink('Remote paused. Pair again.')}}
document.addEventListener('visibilitychange',()=>{if(document.hidden)halt()});
window.addEventListener('pagehide',halt);
}
