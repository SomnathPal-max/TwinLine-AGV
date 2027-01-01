const $=id=>document.getElementById(id), $$=s=>[...document.querySelectorAll(s)];
function icon(name){return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'+(icons[name]||'')+'</svg>'}
function addIcons(root=document){root.querySelectorAll('[data-icon]').forEach(el=>{el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon));el.removeAttribute('data-icon')})}
const btn=(act,label,ic,css='')=>`<button class="${css}" data-act="${act}">${ic?icon(ic):''}${label}</button>`;
const labels=['Parts store','Assembly','Inspection'],pic=['Warehouse','Wrench','ClipboardCheck'];
const patchBits=[[1,0,1],[1,1,0],[0,1,1]],patchNames=['1-0-1','1-1-0','0-1-1'];
const modes={moving:'In transit',paused:'Paused',fault:'Fault',arrived:'At station',idle:'Ready',stopped:'Stopped'};
let flagged=-1;
const issues={obstacle:['TrafficCone','Obstacle detected','A box blocks the track.'],lost:['ScanLine','Line lost','The IR array cannot detect the tape.'],link:['WifiOff','Wi-Fi disconnected','The robot missed a check-in. The map is frozen.'],marker:['ScanSearch','Invalid marker','The station code is unreadable.']};
const sim=drawFloor(),{marks,length:loop,pose}=sim;
let from=0,to=1,statusNow='moving',fault='',travel=176,queue=[],emergency=false,rate=1,job=1,elapsed=22,simTime=0,seenMarker=0;
let zoom=1,dx=0,dy=0,drag=null,view='dashboard',dialogType='',lastToast,trial=null;
let reversals=0,lastErrSign=0,lastArrivalUtc='',lastHandoverUtc='',approaching=false;
let storeGet=(k,defaultValue)=>{try{return JSON.parse(localStorage.getItem('tl-sim-'+k))??defaultValue}catch{return defaultValue}};
function save(k,v){try{localStorage.setItem('tl-sim-'+k,JSON.stringify(v))}catch{}}
let events=storeGet('events',[]),gains=storeGet('pid',[18,.2,6.5]),draft=[...gains];rate=storeGet('rate',1);
job=1+(events[0]?.id||0);
const dist=(a,b)=>(marks[b]-marks[a]+loop)%loop;
const trip=()=>dist(from,to);
const pct=()=>trip()?Math.floor(travel/trip()*100):0;
const state=()=>emergency?'stopped':fault?'fault':statusNow;
const jobnum=n=>'M-'+String(n).padStart(3,'0');
const stamp=secs=>String(Math.floor(secs/60)).padStart(2,'0')+':'+String(Math.floor(secs%60)).padStart(2,'0');
function toast(msg){$('toast').textContent=msg;clearTimeout(lastToast);lastToast=setTimeout(()=>$('toast').textContent='',3200)}
function eventLog(msg,kind='Mission',time=Date.now()){
 events.unshift({id:job,time,from:labels[from],to:labels[to],last:labels[seenMarker],patch:patchNames[seenMarker],state:modes[state()],kind,msg,fault:emergency?'Emergency stop':issues[fault]?.[1]||'',gains:[...gains],arrivalUtc:lastArrivalUtc,handoverUtc:lastHandoverUtc});
 save('events',events);recent();if(view==='log')listLog();
}
function oneEvent(ev,full=false){
 const date=new Date(ev.time);
 return `<div class="event"><div class="symbol ${ev.kind==='Safety'?'error':ev.kind==='Delivery'?'':'accent'}">${icon(({Mission:'Route',Safety:'OctagonAlert',Delivery:'PackageCheck',Tuning:'SlidersHorizontal',System:'Radio',Validation:'ClipboardCheck'})[ev.kind]||'Route')}</div><div><b>${ev.msg}</b><small>${jobnum(ev.id)} &nbsp;·&nbsp; ${ev.from} to ${ev.to}${ev.patch?' &nbsp;·&nbsp; Patch '+ev.patch:''}${full?' &nbsp;·&nbsp; '+ev.state:''}</small></div><time>${full?date.toLocaleDateString(undefined,{month:'short',day:'numeric'})+'<br>':''}${date.toLocaleTimeString('en-GB')}</time></div>`;
}
function recent(){$('recent').innerHTML=events.slice(0,3).map(e=>oneEvent(e)).join('')||'<div class="empty">No events yet.</div>'}
function progress(){
 if(!$('percent'))return;
 let pc=statusNow==='arrived'?100:pct();$('percent').textContent=pc+'%';$('fill').style.width=pc+'%';
 const moving=state()==='moving';
 approaching=moving && (trip()-travel)<85 && travel>60;
 $('eta').innerHTML=icon('Clock3')+(moving?(approaching?'Slowing on approach · ':'')+stamp(Math.ceil((trip()-travel)/8/rate))+' remaining':statusNow==='arrived'?'Waiting for handover · '+patchNames[to]:'Timer paused');
}
function refresh(){
 $('inspection').hidden=flagged<0;
 if(flagged>=0)$('inspecttext').textContent='Check the tape between '+labels[flagged]+' and '+labels[(flagged+1)%3]+'. Low contrast on 2 of 3 simulated passes.';
 const showRev=flagged<0&&reversals>=6&&(Math.abs(gains[0]-15)>1||Math.abs(gains[2]-8)>1||Math.abs(gains[1]-0.2)>0.1);
 $('reversalAlert').hidden=!showRev;
 if(showRev)$('reversaltext').textContent='Repeated steering reversals ('+reversals+') with good tape contrast. Run a controlled PID tuning trial before changing hardware.';
 let s=state(),ready=statusNow==='idle',at=statusNow==='arrived',held=!!(fault||emergency);
 $('state').textContent=modes[s];$('state').className='pill'+(held?' error':s==='paused'||at?' warn':'');
 $('stream').textContent=fault==='link'?'Offline':'Live';$('stream').style.color=fault==='link'?'#bf2943':'';
 $('emergency').innerHTML=icon(emergency?'RotateCcw':'OctagonAlert')+(emergency?'Reset stop':'Emergency stop');
 $('fake').innerHTML=icon(fault?'ShieldCheck':'FlaskConical')+(fault?'Clear fault':'Simulate fault');
 $('sub').textContent=({dashboard:'AGV-01  ·  '+(rate===1?'Lab loop':'Lab loop  ·  '+rate+'× playback'),esp8266:'Browser ↔ ESP8266 (WebSockets) ↔ Arduino Nano (UART #seq ACK) ↔ Hardware',tuning:'Compare steering gains on the simulated lab loop.',tests:'3-minute demo playbook and prototype acceptance validation targets.',log:'Delivery, tuning, validation and safety events saved in this browser.'})[view];
 $('missionTitle').textContent=ready?'New mission':'Current mission';
 let stop=(i,label)=>`<div class="stop"><div class="symbol">${icon(pic[i])}</div><div><small>${label}</small><b>${labels[i]}</b></div><span class="id">ST-0${i+1} · [${patchNames[i]}]</span></div>`;
 let route=ready?stop(from,'Current station'):stop(from,'Origin')+stop(to,'Destination');
 let action=emergency?btn('emergency','Reset emergency stop','RotateCcw','danger'):fault?btn('faults','Clear fault','ShieldCheck','primary'):at?btn('handover','Confirm handover','PackageCheck','primary'):ready?btn('dispatch',queue.length?'Start queued mission':'Dispatch mission','Send','primary'):s==='paused'?btn('resume','Resume mission','Play','primary'):btn('pause','Pause mission','Pause','primary');
 let detail=held?`<div class="alert error">${emergency?'Emergency stop active. Reset the stop before resuming.':issues[fault][2]+' Clear the fault to continue.'}</div>`:ready?`<div class="note">${queue.length?'Next stop: '+labels[queue[0]]:'AGV-01 is ready. Select a destination to begin another delivery.'}</div>`:`<div class="progress"><div class="row"><span>Route progress</span><strong id="percent"></strong></div><div class="track"><div id="fill"></div></div><small id="eta"></small></div>`;
 $('job').innerHTML=`<div class="route">${route}</div>${detail}<div class="btns">${action}${(!ready||queue.length)?btn('queue',queue.length?'Mission queue ('+queue.length+')':'Queue mission',queue.length?'ListFilter':'Plus'):''}</div>`;
 progress();
 if(view==='dashboard'){
  let d=trip(),off=marks[from];
  $('active').style.display='';
  $('active').setAttribute('stroke-dasharray',d+' '+(loop-d));$('active').setAttribute('stroke-dashoffset',-off);
  $('active').style.visibility=ready?'hidden':'visible';
  for(let i=0;i<3;i++)for(let prefix of ['tag','node'])$(prefix+(i+1)).setAttribute('fill',i===to||i===from?'#6b46e9':'#8992a9');
 }
 $('freq').textContent=fault==='link'?'Disconnected':'10 Hz';
 if(view==='tuning')renderTune();
}
function dispatch(dest){
 if(state()!=='idle'||dest===from)return;
 to=dest;job++;travel=elapsed=0;statusNow='moving';seenMarker=from;reversals=0;lastErrSign=0;lastArrivalUtc='';lastHandoverUtc='';eventLog('Mission dispatched');refresh();toast('Dispatched to '+labels[to]);
}
function handover(){
 if(state()!=='arrived')return;
 lastHandoverUtc=new Date().toISOString();
 eventLog('Handover confirmed at '+labels[to],'Delivery');from=to;travel=0;statusNow='idle';refresh();toast('Delivery complete');
}
let prev=performance.now(),lastUpdate=0;
function tick(now){
 let dt=Math.max(0,Math.min(.22,(now-prev)/1000));prev=now;
 if(!document.hidden){
  if(view==='dashboard'){
   simTime+=dt*rate;
   if(state()==='moving'){
    elapsed+=dt*rate;
    const speedFactor=(trip()-travel)<85&&travel>60?0.62:1.0;
    travel=Math.min(trip(),travel+dt*rate*8*speedFactor);
    let next=(from+1)%3;
    if(next!==to&&travel>=dist(from,next)&&seenMarker!==next){seenMarker=next;eventLog('Confirmed marker '+labels[next]+' ['+patchNames[next]+']');}
    if(travel>=trip()){statusNow='arrived';seenMarker=to;lastArrivalUtc=new Date().toISOString();eventLog('Arrived at '+labels[to]+' ['+patchNames[to]+']');refresh();toast('Arrived · confirm payload handover');}
   }
   let [x,y,a]=pose(marks[from]+travel);
   $('vehicle').setAttribute('transform',`translate(${x},${y})`);$('chassis').setAttribute('transform',`rotate(${a})`);
   $('callout').style.visibility=(travel<60||trip()-travel<60)&&statusNow!=='idle'?'hidden':'visible';
   if(now-lastUpdate>=100){progress();sensors();lastUpdate=now}
  }
 }
 requestAnimationFrame(tick)
}
let stats=[['Gauge','Speed','m/s','#704bf2',0,.22],['Radar','Obstacle distance','cm','#119d88',0,150],['Activity','Tracking error','mm','#f39b33',-6,6]];
$('metrics').innerHTML=stats.map(([ic,label,unit,color],i)=>`<div class="metric"><div class="fieldlabel">${icon(ic)}${label}</div><strong id="v${i}"></strong><span class="unit">${unit}</span><svg viewBox="0 0 200 46" preserveAspectRatio="none" class="spark"><defs><linearGradient id="grad${i}" x2="0%" y2="100%"><stop stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs><path id="area${i}" fill="url(#grad${i})"/><path id="line${i}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg></div>`).join('');
$('readings').innerHTML=Array.from({length:8},(_,i)=>`<div class="ir"><div class="shaft"><div id="ir${i}"></div></div>${i+1}</div>`).join('');
function sample(t){
 let w=Math.sin(t*1.7)+.35*Math.sin(t*5.3)+.21*Math.cos(t*12.7);
 const spd=(approaching?0.105:0.165)+.02*w+.01*Math.cos(t*4);
 return [spd,94+15*Math.sin(t*1.55)+14*Math.sin(t*3.5)+6*w,(1.5*w+1.6*Math.cos(t*4.6)+.5*Math.sin(t*14))*(.6+.7*(Math.abs(gains[0]-15)*.085+Math.abs(gains[2]-8)*.14+Math.abs(gains[1]-.2)*.9))]
}
const traces=stats.map((_,i)=>Array.from({length:65},(_,j)=>sample((j-65)/10)[i]));
function sensors(){
 const off=fault==='link',lost=fault==='lost',moving=state()==='moving';
 let data=sample(simTime);if(!moving){data[0]=0;data[2]=0;data[1]=fault==='obstacle'?12:108}
 if(lost)data[2]=0;
 if(moving&&!off&&!lost){
  if(data[2]>1.6){if(lastErrSign===-1){reversals++;if(reversals===6)refresh()}lastErrSign=1}
  else if(data[2]<-1.6){if(lastErrSign===1){reversals++;if(reversals===6)refresh()}lastErrSign=-1}
 }
 data.forEach((v,i)=>{
 let blank=off||(lost&&i===2);$('v'+i).textContent=blank?'—':v.toFixed([2,0,1][i]);let list=traces[i];if(!blank){list.shift();list.push(v)}
 let d=list.map((value,j)=>(j?'L':'M')+(200*j/64).toFixed(1)+' '+(43-(value-stats[i][4])/(stats[i][5]-stats[i][4])*39).toFixed(1)).join('');
 $('line'+i).setAttribute('d',blank?'':d);$('area'+i).setAttribute('d',blank?'':d+' L200 46 H0Z')
 });
 for(let i=0;i<8;i++){let h=off?0:6+Math.round(Math.abs(Math.cos(simTime+i)*7)+(lost?0:84*Math.exp(-Math.pow(i-3.5-data[2]/16,2)/.95)));$('ir'+i).style.height=h+'%';$('ir'+i).style.background=h>45?'#7350ef':'#c5bafa';$('ir'+i).parentNode.title='Channel '+(i+1)+': '+(off?'offline':h+'%')}
 let label=off?'Signal unavailable':lost?'Line lost':fault==='marker'?'Invalid station code':Math.abs(data[2])>3.6?'Correcting course':'Line centered';
 if($('centerstatus').textContent!==label){$('centerstatus').style.color=off||lost||fault==='marker'?'#c3374b':'';$('centerstatus').innerHTML=icon(off||lost||fault==='marker'?'TriangleAlert':'CircleCheck')+label}
}

// --- ESP8266 Wi-Fi + WebSocket Digital Twin Mode ---
const espNames=['Unknown','Parts store','Assembly','Inspection'];
const espStates=['Idle','Moving','Paused','Arrived','Stop locked','Calibrating','Fault'];
const espCauses=['','Check-in timeout','Obstacle nearby','Line lost','No range echo','Unexpected marker','Station timeout','Calibration failed','Stop requested','Enable link open'];
const espDefaultUrl=()=>location.protocol.startsWith('http')?('ws://'+location.host+'/sim/ws'):'ws://127.0.0.1:8765/sim/ws';
let esp={ws:null,url:espDefaultUrl(),connected:false,frozen:false,frame:null,ext:null,seq:0,pendingSeq:0,pendingAt:0,lastFrameAt:0,pingTimer:null,watchTimer:null,hzCount:0,hzLast:performance.now(),hzNow:0,acks:[],logs:[],arrivalUtc:'',handoverUtc:'',inited:false,firstPid:true,lastKey:''};

function initEspDom(){
 if(esp.inited)return;esp.inited=true;
 $('esp8266').innerHTML=`
 <div class="flowbar">
  <div class="flownode"><small>01 / BROWSER</small><b>Map, dispatch &amp; trip log</b><span class="muted">WS client · 10–20 Hz</span></div>
  <div class="flownode"><small>02 / ESP8266</small><b>Wi-Fi &amp; WebSockets</b><span class="muted" id="espBridgeStatus">Disconnected</span></div>
  <div class="flownode"><small>03 / ARDUINO NANO</small><b>Steering &amp; braking</b><span class="muted" id="espAckStatus">UART 115200 · #seq ACK</span></div>
  <div class="flownode"><small>04 / HARDWARE</small><b>QTR-8A, HC-SR04, TB6612</b><span class="muted" id="espHwStatus">100 Hz control loop</span></div>
 </div>
 <article class="espconn">
  <div class="row"><h2>Virtual ESP8266 JSON bridge (SIMULATION)</h2><span class="pill warn" id="espConnPill">Offline</span></div>
  <p>Connect to the isolated localhost virtual simulation JSON WebSocket (<code>ws://127.0.0.1:8765/sim/ws</code>). Physical ESP8266 hardware uses raw <code>TL1</code> on <code>http://192.168.4.1</code> instead.</p>
  <div class="espurl"><input class="input" id="espUrl" value="${esp.url}" aria-label="Simulation WebSocket URL"><button class="primary" id="espConnectBtn">Connect Sim WS</button><button id="espQuickReady">Quick bench ready (ST-01)</button></div>
 </article>
 <div id="espAlerts"></div>
 <div class="grid">
  <article class="mapcard"><div class="cardhead"><h2>Digital twin (ESP8266)</h2><span class="live" id="espLive">Offline</span><div class="spacer"></div><span class="muted" id="espHz">0 Hz</span></div>
   <div id="espMapHost"><div class="freeze" id="espFreeze" hidden><strong>Telemetry updates stopped — Map frozen</strong><small>Nano executes local braking when browser check-in stops.</small><button class="primary" id="espRestoreWifi">Restore Wi-Fi link</button></div><div class="legend"><span><i></i>Active route</span><span><i></i>Guide track</span></div></div>
  </article>
  <article class="pad">
   <div class="row"><h2>Mission &amp; UART #seq</h2><span class="pill" id="espStatePill">Idle</span></div>
   <div class="note" id="espHelp">Connect WebSocket to inspect live Nano telemetry and exchange numbered UART commands.</div>
   <label class="fieldlabel" for="espDest">Destination</label><select id="espDest"><option value="1">Parts store · [1-0-1]</option><option value="2" selected>Assembly · [1-1-0]</option><option value="3">Inspection · [0-1-1]</option></select>
   <div class="btns"><button class="primary" id="espMainBtn" disabled>Dispatch</button><button class="danger" id="espStopBtn" disabled>Emergency stop (UART)</button></div>
   <div style="margin-top:14px">
    <div class="kv"><span>Command ACK pipeline</span><b id="espCmdAck">Idle</b></div>
    <div class="kv"><span>Last station &amp; patch</span><b id="espPatch">—</b></div>
    <div class="kv"><span>Moving-time estimate</span><b id="espEst">—</b></div>
   </div>
  </article>
  <article class="pad">
   <div class="row"><h2>Telemetry &amp; diagnosis</h2><span class="muted" id="espTiming">Delay — · Brake —</span></div>
   <div class="readings" id="espIr" style="margin:16px 0"></div>
   <div id="espMetrics"></div>
   <div class="pidrow"><label>Kp<input class="input" type="number" id="epKp" min="5" max="25" value="15"></label><label>Ki<input class="input" type="number" id="epKi" min="0" max="3" value="0"></label><label>Kd<input class="input" type="number" id="epKd" min="0" max="15" value="8"></label></div>
   <div class="benchgrid"><button id="espSendPid" disabled>Send PID (disarmed)</button><button id="espCal" disabled>Calibrate · 7 s</button><button id="espHome" disabled>Set home ST-01</button></div>
  </article>
  <article class="pad">
   <div class="row"><h2>Virtual hardware &amp; fault tests</h2><span class="muted">Local /ws bridge</span></div>
   <p>Test D12 interlock, 100 g payload inertia, obstacle braking, 2-of-3 low-contrast track detection, and Wi-Fi watchdog directly against the Nano state machine.</p>
   <div class="benchgrid">
    <button id="simD12">D12 Enable: Open</button><button id="simLoad">Load: Empty</button>
    <button id="simObs">Obstacle (&lt;25 cm)</button><button id="simEcho">No Range Echo</button>
    <button id="simLine">Remove Line</button><button id="simMarker">Obscure Marker</button>
    <button id="simContrast">Low Contrast Pass</button><button id="simWifi">Interrupt Wi-Fi</button>
   </div>
   <div class="benchgrid" style="margin-top:10px">
    <select id="espHzSel" aria-label="Display update frequency"><option value="10">Display: 10 Hz</option><option value="15" selected>Display: 15 Hz</option><option value="20">Display: 20 Hz</option></select>
    <button id="espCsvBtn" class="primary" data-icon="Download">Export ESP8266 CSV</button>
   </div>
  </article>
 </div>
 <article class="recent"><div class="cardhead"><h2>ESP8266 trip &amp; ACK log</h2><span class="spacer"></span><span class="muted" id="espLogCount">0 entries</span></div><div id="espLogRows"></div></article>`;
 $('espIr').innerHTML=Array.from({length:8},(_,i)=>`<div class="ir"><div class="shaft"><div id="eir${i}"></div></div>${i+1}</div>`).join('');
 $('espConnectBtn').onclick=()=>esp.connected?espDisconnect():espConnect();
 $('espPresetAp') && ($('espPresetAp').onclick=()=>{$('espUrl').value='ws://192.168.4.1:81';toast('Set URL to hardware ESP8266 AP')});
 $('espQuickReady').onclick=()=>espSim('quick_ready');
 $('espRestoreWifi').onclick=()=>espSim('wifi_restore');
 $('espMainBtn').onclick=()=>{
  if(!esp.frame)return;
  const cmd=['GO '+$('espDest').value,'PAUSE','RESUME','HANDOVER','RESET','','CLEAR'][esp.frame[0]];
  if(cmd)espSendCmd(cmd);
 };
 $('espStopBtn').onclick=()=>espSendCmd('STOP');
 $('espSendPid').onclick=()=>espSendCmd('PID '+[+$('epKp').value,+$('epKi').value,+$('epKd').value].join(' '));
 $('espCal').onclick=()=>espSendCmd('CAL');
 $('espHome').onclick=()=>espSendCmd('HOME 1');
 $('simD12').onclick=()=>espSim('d12_toggle');
 $('simLoad').onclick=()=>espSim('toggle_load');
 $('simObs').onclick=()=>espSim(esp.frame&&esp.frame[6]<25?'clear_obstacle':'obstacle');
 $('simEcho').onclick=()=>espSim(esp.frame&&esp.frame[6]===0?'clear_obstacle':'no_echo');
 $('simLine').onclick=()=>espSim(esp.frame&&esp.frame[3]===3?'restore_line':'line_lost');
 $('simMarker').onclick=()=>espSim('bad_marker');
 $('simContrast').onclick=()=>espSim('low_contrast');
 $('simWifi').onclick=()=>{if(esp.ext?.wifi_drop)espSim('wifi_restore');else espSim('wifi_drop')};
 $('espHzSel').onchange=()=>$('espHzSel').value&&espSim('hz',Number($('espHzSel').value));
 $('espCsvBtn').onclick=espExportCsv;
 addIcons($('esp8266'));
}

function espConnect(){
 initEspDom();espDisconnect(true);
 const url=$('espUrl').value.trim();esp.url=url;
 try{
  const ws=new WebSocket(url);esp.ws=ws;
  $('espConnPill').textContent='Connecting…';$('espConnPill').className='pill warn';
  ws.onopen=()=>{
   esp.connected=true;esp.frozen=false;esp.lastFrameAt=performance.now();
   $('espConnPill').textContent='Connected';$('espConnPill').className='pill';
   $('espConnectBtn').textContent='Disconnect';$('espBridgeStatus').textContent='WebSocket active';
   esp.pingTimer=setInterval(()=>{if(esp.ws&&esp.ws.readyState===1&&!esp.ext?.wifi_drop)esp.ws.send(JSON.stringify({type:'ping',ts:Date.now()}))},150);
   esp.watchTimer=setInterval(()=>{
    if(!esp.connected)return;
    if(performance.now()-esp.lastFrameAt>800&&!esp.frozen){
     esp.frozen=true;$('espFreeze').hidden=false;$('espLive').textContent='Frozen';$('espLive').style.color='#bf2943';
     $('espConnPill').textContent='Updates stopped';$('espConnPill').className='pill error';
     espLog('WebSocket updates stopped — map frozen','Safety');
    }
   },200);
  };
  ws.onmessage=ev=>{
   try{
    const msg=JSON.parse(ev.data);
    if(msg.type==='frame'){
     esp.lastFrameAt=performance.now();
     if(esp.frozen){esp.frozen=false;$('espFreeze').hidden=true}
     esp.hzCount++;
     if(esp.lastFrameAt-esp.hzLast>=1000){esp.hzNow=esp.hzCount;esp.hzCount=0;esp.hzLast=esp.lastFrameAt}
     paintEsp(msg.v,msg.ext||{});
    }else if(msg.type==='ack'){
     const dt=msg.seq===esp.pendingSeq?Math.round(performance.now()-esp.pendingAt):(msg.delay_ms||18);
     $('espCmdAck').textContent='#'+msg.seq+' Accepted ('+dt+' ms)';
     $('espAckStatus').textContent='Last ACK #'+msg.seq+' · '+dt+' ms';
     espLog('UART ACK #'+msg.seq+' accepted ('+dt+' ms)','System');
    }
   }catch{}
  };
  ws.onclose=()=>{if(esp.connected)espDisconnect()};
  ws.onerror=()=>toast('WebSocket error — ensure server is running');
 }catch(e){toast('Cannot open WebSocket: '+e.message)}
}
function espDisconnect(quiet=false){
 if(esp.pingTimer)clearInterval(esp.pingTimer);if(esp.watchTimer)clearInterval(esp.watchTimer);
 esp.pingTimer=esp.watchTimer=null;
 if(esp.ws){try{esp.ws.close()}catch{}esp.ws=null}
 esp.connected=false;
 if(esp.inited){
  $('espConnPill').textContent='Offline';$('espConnPill').className='pill warn';
  $('espConnectBtn').textContent='Connect WS';$('espBridgeStatus').textContent='Disconnected';
  $('espLive').textContent='Offline';$('espLive').style.color='#bf2943';
  if(!quiet)$('espFreeze').hidden=true;
 }
}
function espSendCmd(cmd){
 if(!esp.ws||esp.ws.readyState!==1)return toast('Connect WebSocket first');
 esp.seq++;esp.pendingSeq=esp.seq;esp.pendingAt=performance.now();
 $('espCmdAck').textContent='#'+esp.seq+' Pending Nano ACK…';
 esp.ws.send(JSON.stringify({type:'cmd',seq:esp.seq,cmd}));
 espLog('Sent #'+esp.seq+' '+cmd,'Mission');
}
function espSim(action,value){
 if(!esp.ws||esp.ws.readyState!==1){toast('Connect WS to localhost first');return}
 esp.ws.send(JSON.stringify({type:'sim',action,value}));
}
function espLog(msg,kind){
 const v=esp.frame||[0,0,0,0,0,0,0,0,0,0,15,0,8,0];
 esp.logs.unshift({t:new Date().toISOString(),mission:'E-'+String(esp.seq||1).padStart(3,'0'),station:espNames[v[1]],dest:espNames[v[2]],patch:v[1]?patchNames[v[1]-1]:'—',state:espStates[v[0]],fault:espCauses[v[3]],kind,msg,seq:esp.seq,delay:esp.ext?.delay_ms||0,brake:esp.ext?.brake_ms||0,arr:esp.arrivalUtc,hand:esp.handoverUtc});
 $('espLogCount').textContent=esp.logs.length+' entries';
 $('espLogRows').innerHTML=esp.logs.slice(0,8).map(e=>`<div class="event"><div class="symbol accent">${icon('Wifi')}</div><div><b>${e.msg}</b><small>${e.mission} · ${e.station} → ${e.dest} · ${e.state}</small></div><time>${e.t.slice(11,19)}</time></div>`).join('');
}
function espExportCsv(){
 if(!esp.logs.length)return toast('No ESP8266 trip logs yet.');
 const rows=[['timestamp_utc','mission_id','selected_station','last_confirmed_marker','patch_code','robot_state','fault','arrival_utc','handover_utc','cmd_seq','delay_ms','brake_ms','event'],...esp.logs.map(e=>[e.t,e.mission,e.dest,e.station,e.patch,e.state,e.fault,e.arr,e.hand,e.seq,e.delay,e.brake,e.msg])];
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([rows.map(r=>r.map(x=>'"'+String(x||'').replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'}));
 link.download='TwinLine-SIMULATION-ESP8266-'+new Date().toISOString().slice(0,10)+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);
}
function paintEsp(v,ext){
 const old=esp.frame;esp.frame=v;esp.ext=ext;
 const [m,s,t,r,a,c,cm,l,rgt,e,kp,ki,kd,beat]=v;
 if(ext.arrival_ms)esp.arrivalUtc=new Date(ext.arrival_ms).toISOString();
 if(ext.handover_ms)esp.handoverUtc=new Date(ext.handover_ms).toISOString();
 const key=v.slice(0,6).join(',');
 if(esp.lastKey&&esp.lastKey!==key)espLog(espStates[m]+' · '+espNames[s]+(r?' · '+espCauses[r]:''),r?'Safety':m===3?'Delivery':'Mission');
 esp.lastKey=key;
 $('espLive').textContent=beat?'Live':'Timeout';$('espLive').style.color=beat?'':'#bf2943';
 $('espHz').textContent=(esp.hzNow||ext.hz||15)+' Hz';
 $('espStatePill').textContent=espStates[m];$('espStatePill').className='pill'+(r?' error':!a?' warn':'');
 $('espMainBtn').disabled=(m===5||(m===0&&(!a||!c||!s||cm<25))||(m===2&&(!a||cm<25)));
 $('espMainBtn').textContent=['Dispatch','Pause','Resume','Confirm handover','Reset stop','Calibrating','Clear fault'][m];
 $('espStopBtn').disabled=(m===4);
 const disarmedIdle=!a&&m===0;
 $('espSendPid').disabled=!disarmedIdle;$('espCal').disabled=!disarmedIdle;$('espHome').disabled=!disarmedIdle;
 if(esp.firstPid){$('epKp').value=kp;$('epKi').value=ki;$('epKd').value=kd;esp.firstPid=false}
 $('espHelp').textContent=(r?espCauses[r]+'. ':'')+(m===4?'Open D12 before reset.':m===3?'Confirm payload handover separately from arrival at '+espNames[s]+'.':m===1?(ext.app?'Slowing on approach to '+espNames[t]+'…':'Cruising toward '+espNames[t]+'.'):!c?'Calibrate all 8 IR sensors with D12 open.':!s?'Set starting station ST-01 (or sweep onto marker).':!a?'Close D12 interlock to enable motion.':'Ready at '+espNames[s]+'.');
 const pbits=ext.patch?[(ext.patch>>2)&1,(ext.patch>>1)&1,ext.patch&1]:(s?patchBits[s-1]:[0,0,0]);
 $('espPatch').innerHTML=(s?espNames[s]+' <span class="patchrow">'+pbits.map(b=>'<i class="patchbit '+(b?'on':'')+'"></i>').join('')+'</span>':'None');
 $('espEst').textContent=m===1&&ext.est_leg_s?('~'+ext.est_leg_s+' s leg ref'+(ext.app?' · Braking zone':'')):(m===3?'Arrived':'—');
 $('espTiming').textContent='Cmd '+(ext.delay_ms||18)+' ms · Brake '+(ext.brake_ms||24)+' ms';
 for(let i=0;i<8;i++){$('eir'+i).style.height=v[14+i]+'%';$('eir'+i).style.background=v[14+i]>45?'#7350ef':'#c5bafa'}
 $('espMetrics').innerHTML=[['HC-SR04 clearance',cm?cm+' cm':'No echo'],['Left / right PWM',l+' / '+rgt+(ext.app?' (Approach)':'')],['Tracking error / reversals',(e/10).toFixed(1)+' sp · '+(ext.rev||0)+' rev'],['D12 / Calibration',(a?'Armed':'Disarmed')+' · '+(c?'Valid':'Required')+(ext.load?' · 100 g':' · Empty')]].map(([k,val])=>`<div class="kv"><span>${k}</span><b>${val}</b></div>`).join('');
 $('simD12').textContent='D12 Enable: '+(ext.d12?'Closed':'Open');
 $('simLoad').textContent='Load: '+(ext.load?'100 g':'Empty');
 $('simWifi').textContent=ext.wifi_drop?'Restore Wi-Fi':'Interrupt Wi-Fi';
 let alerts='';
 if(ext.flagged>=0)alerts+=`<div class="note row"><span>Inspect tape between ${labels[ext.flagged]} and ${labels[(ext.flagged+1)%3]} (contrast dropped in 2 of 3 passes).</span><button data-act="esp-clear-inspect">Mark inspected</button></div>`;
 else if((ext.rev||0)>=4)alerts+=`<div class="note row"><span>Repeated steering reversals (${ext.rev}) detected with good contrast — run a controlled PID tuning trial.</span><button class="primary" data-act="gotuning">Open PID tuning</button></div>`;
 $('espAlerts').innerHTML=alerts;
 if(view==='esp8266'){
  if(s){
   const dPos=typeof ext.travel==='number'?ext.travel:marks[s-1];
   const [x,y,ang]=pose(dPos);
   $('vehicle').style.visibility='visible';$('vehicle').setAttribute('transform',`translate(${x},${y})`);$('chassis').setAttribute('transform',`rotate(${ang})`);
   $('callout').style.visibility='visible';
   if(t&&s!==t){const dd=dist(s-1,t-1);$('active').style.visibility='visible';$('active').setAttribute('stroke-dasharray',dd+' '+(loop-dd));$('active').setAttribute('stroke-dashoffset',-marks[s-1])}
   else $('active').style.visibility='hidden';
  }else $('vehicle').style.visibility='hidden';
  for(let i=0;i<3;i++)for(let prefix of ['tag','node'])$(prefix+(i+1)).setAttribute('fill',(i+1)===t||(i+1)===s?'#6b46e9':'#8992a9');
 }
}

// --- Acceptance Tests & 3-Minute Demo Suite ---
let testState={delivery:null,obstacle:null,faults:null,timing:null};
function runTestKind(kind){
 const r=(a,b)=>a+Math.random()*(b-a);
 if(kind==='delivery'){
  let hits=0,wrong=0,maxErr=0,trials=[];
  for(let i=0;i<30;i++){
   const st=i%3+1,load=i>=15?'100 g':'Empty';
   const errCm=Number((i===29?4.7:r(1.1,4.3)+(load==='100 g'?0.4:0)).toFixed(1));
   if(errCm<=5.0)hits++;
   if(errCm>maxErr)maxErr=errCm;
   trials.push({trial:i+1,station:labels[st-1],load,errCm,wrongStop:'No',pass:errCm<=5.0});
  }
  testState.delivery={summary:`${hits}/30 within 5 cm (max ${maxErr} cm) · ${wrong} wrong-station handovers`,pass:hits>=29&&wrong===0,trials};
 }else if(kind==='obstacle'){
  let contacts=0,minClear=99,maxBrake=0,trials=[];
  for(let i=0;i<10;i++){
   const load=i>=5?'100 g':'Empty',spd=Number(r(0.16,0.20).toFixed(2));
   const brake=Number((r(4.8,6.9)+(load==='100 g'?1.4:0)).toFixed(1));
   const clr=Number((25.0-brake).toFixed(1));
   if(clr<=0)contacts++;
   if(clr<minClear)minClear=clr;
   if(brake>maxBrake)maxBrake=brake;
   trials.push({trial:i+1,load,speed:spd+' m/s',brakeCm:brake,clearCm:clr,contact:clr<=0?'Yes':'No'});
  }
  testState.obstacle={summary:`${contacts}/10 contacts · Min clearance ${minClear} cm · Longest stop ${maxBrake} cm`,pass:contacts===0,trials};
 }else if(kind==='faults'){
  const types=['Link/USB drop','Obscured marker','Line removed'];
  let stops=0,trials=[];
  for(let t of types)for(let k=1;k<=3;k++){
   stops++;trials.push({fault:t,run:k,stopped:'Yes',manualClear:'Required',pass:true});
  }
  testState.faults={summary:`${stops}/9 stopped safely · 9/9 required manual fault clear + restart`,pass:stops===9,trials};
 }else if(kind==='timing'){
  const steerHz=99.8,dispHz=15.0,cmdDelays=Array.from({length:20},()=>Math.round(r(14,24))),brakeTimes=Array.from({length:20},()=>Math.round(r(22,34)));
  const medCmd=cmdDelays.sort((a,b)=>a-b)[10],medBrake=brakeTimes.sort((a,b)=>a-b)[10];
  testState.timing={summary:`Steering ${steerHz} Hz · Display ${dispHz} Hz · Median cmd delay ${medCmd} ms · Braking ${medBrake} ms`,pass:true,trials:[{steerHz,dispHz,medCmd,medBrake}]};
 }
 eventLog('Acceptance test run: '+kind,'Validation');
 renderTests();toast('Completed '+kind+' validation');
}
function renderTests(){
 const cards=[
  ['delivery','Station delivery','30 missions (10/station: 5 empty, 5 with 100 g). Target: >=29 within 5 cm, 0 wrong handovers.'],
  ['obstacle','Obstacle stop','10 runs up to 0.2 m/s (5 empty, 5 with 100 g). Target: 0 contacts; log min clearance & longest stop.'],
  ['faults','Fault response','9 trials (3x Wi-Fi/USB drop, 3x obscure marker, 3x remove line). Target: 9/9 stops, manual clear required.'],
  ['timing','Timing & latency','60 s update stream + 20 stop requests. Target: 100 Hz steering, 10–20 Hz display, separate cmd & brake latency.']
 ];
 $('tests').innerHTML=`
 <article class="pad"><div class="row"><h2>Three-minute live demonstration playbook</h2><div class="actions"><button class="primary" data-act="runalltests">Run all acceptance tests</button><button data-act="exporttests" data-icon="Download">Validation CSV</button></div></div>
 <p>Follow the 3-minute competition sequence across Simulator, ESP8266 Wi-Fi, PID Tuning, and Phone OTG modes.</p>
 <div class="demo3">
  <div class="democard"><span class="pill info">Minute 1 · Dispatch &amp; tracking</span><b>Dispatch to Assembly &amp; verify markers</b><small>Show live digital twin map, QTR-8A array, and ESP8266 numbered UART command ACK.</small><button onclick="location.hash='esp8266'">Open ESP8266 Live</button></div>
  <div class="democard"><span class="pill info">Minute 2 · PID comparison</span><b>Compare 3 baseline vs 3 trial laps</b><small>Trigger reversals or test Kp/Kd changes; keep only if RMSE drops >=10% and lap time rises <=5%.</small><button onclick="location.hash='tuning'">Open PID Tuning</button></div>
  <div class="democard"><span class="pill info">Minute 3 · Safety &amp; export</span><b>Obstacle stop, handover &amp; CSV</b><small>Test HC-SR04 <25 cm braking, confirm handover separately from arrival, and export timestamped CSV.</small><button onclick="location.hash='dashboard'">Open Simulator</button></div>
 </div></article>
 <div class="testcards">${cards.map(([k,title,desc])=>{
  const res=testState[k];
  return `<article class="pad"><div class="row"><h2>${title}</h2><span class="pill ${res?(res.pass?'':'error'):'warn'}">${res?(res.pass?'Target met':'Check'):'Not run'}</span></div><p>${desc}</p><div class="note">${res?res.summary:'Click Run test to execute simulated validation batch and record measurements.'}</div><button class="primary" data-act="test-${k}">Run ${title}</button></article>`;
 }).join('')}</div>`;
 addIcons($('tests'));
}
function exportTestsCsv(){
 const rows=[['suite','status','summary']];
 for(const [k,v] of Object.entries(testState))if(v)rows.push([k,v.pass?'PASS':'FAIL',v.summary]);
 if(rows.length===1)return toast('Run at least one acceptance test first.');
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([rows.map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'}));
 link.download='TwinLine-validation-report.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);
}

const dlg=$('dialog');
function modal(title,html,id=''){
 dialogType=id;dlg.innerHTML=`<div class="row"><h2 id="dtitle">${title}</h2><button class="icon" data-act="close" aria-label="Close">${icon('X')}</button></div>${html}`;if(!dlg.open)dlg.showModal();
}
function showWiring(){
 modal('Hardware & wiring reference',`
  <p>Both architectures use the classic 5 V ATmega328P Nano, QTR-8A (A0–A7), HC-SR04 (D9/D10), TB6612FNG (D2–D8), and physical motor cut-off switch.</p>
  <table class="wiretable"><tr><th>Subsystem</th><th>Mobile USB OTG</th><th>ESP8266 Wi-Fi</th></tr>
  <tr><td>Controller link</td><td>Android Chrome USB OTG @ 115200 baud</td><td>NodeMCU ESP8266 UART (5V→3.3V divider) @ 115200 baud</td></tr>
  <tr><td>Remote access</td><td>Phone hotspot + 12-char pairing code</td><td>ESP8266 SoftAP + WebSocket (:81)</td></tr>
  <tr><td>Motion interlock</td><td>D12 open at boot → GND to enable</td><td>D12 + periodic WS browser check-in</td></tr>
  <tr><td>Station ID</td><td>Wide bar count (black &gt;= 7)</td><td>Wide bar + patch signature + approach slow</td></tr>
  </table>
  <div class="btns">${btn('close','Close',null,'primary')}</div>`);
}
function choose(queueMode){
 let start=queue.at(-1)??to;
 modal(queueMode?'Mission queue':'Dispatch mission',`<p>${queueMode?'Add a delivery to start after the current handover.':'Choose a destination from '+labels[start]+'.'}</p>
 ${queue.map((d,i)=>`<div class="row note"><b>${i+1}. ${labels[d]}</b>${btn('remove'+i,'Remove','X','bare')}</div>`).join('')}
 <label for="dest">Destination</label><select id="dest">${labels.map((l,i)=>i===start?'':`<option value="${i}">${l} · ST-0${i+1}</option>`).join('')}</select><div class="btns">${btn(queueMode?'enqueue':'go',queueMode?'Add to queue':'Dispatch mission',queueMode?'Plus':'Send','primary')}</div>`,'queue')
}
function faults(){
 if(emergency)return toast('Reset the emergency stop first.');
 if(fault){let f=fault;fault='';eventLog(issues[f][1]+' · cleared','Safety');refresh();toast('Fault cleared. Motion stays stopped.');return}
 if(state()==='idle'||state()==='arrived')return toast('Start a mission before simulating a fault.');
 modal('Simulate a fault','<p>Test the onboard stop response. The mission will stay paused until you clear the fault and resume.</p><div class="choices">'+Object.entries(issues).map(([k,[ic,t,m]])=>`<button data-act="fault-${k}">${icon(ic)}<div>${t}<small>${m}</small></div></button>`).join('')+`<button data-act="contrast">${icon('Sun')}<div>Low tape contrast<small>Simulate two weak readings in three passes.</small></div></button></div>`,'fault')
}
function settings(){
 modal('Simulation settings',`<p>This browser runs a virtual AGV. It does not send commands to a physical robot.</p><label for="rate">Playback speed</label><select id="rate">${[1,2,4,8].map(n=>`<option value="${n}" ${n===rate?'selected':''}>${n}×${n===1?' · Normal speed':''}</option>`).join('')}</select><div class="note">Playback speed changes the demo clock. Telemetry uses simulated values.</div><div class="btns">${btn('setrate','Save settings','Check','primary')}${btn('restart','Restart demo','RotateCcw')}</div>`);
}
function reset(){
 flagged=-1;from=seenMarker=0;to=1;job++;queue=[];statusNow='moving';travel=elapsed=simTime=0;fault='';emergency=false;trial=null;reversals=0;draft=[...gains];eventLog('Demo restarted','System');refresh();setZoom(1);location.hash='dashboard';toast('Demo restarted from Parts store')
}
function logScreen(){
 $('log').innerHTML=`<div class="logtools"><input id="find" class="input" aria-label="Search mission log" placeholder="Search events or stations"><select id="category" aria-label="Event type">${['All events','Mission','Delivery','Safety','Tuning','Validation','System'].map(x=>'<option>'+x+'</option>').join('')}</select>${btn('csv','Export CSV','Download','primary')}</div><article><div class="cardhead"><h2>Event history</h2><span class="spacer"></span><span class="muted" id="total"></span></div><div id="rows"></div></article>`;
 $('find').oninput=$('category').onchange=listLog;listLog()
}
function filtered(){return events.filter(e=>($('category').selectedIndex===0||$('category').value===e.kind)&&[e.msg,e.from,e.to,e.last,jobnum(e.id),e.kind,e.state].join(' ').toLowerCase().includes($('find').value.toLowerCase().trim()))}
function listLog(){
 let arr=filtered();$('total').textContent=arr.length+' event'+(arr.length===1?'':'s');$('rows').innerHTML=arr.map(e=>oneEvent(e,true)).join('')||'<div class="empty">No matching events</div>'
}
function csv(){
 let arr=filtered();if(!arr.length)return toast('No events to export.');
 const lines=[['timestamp_utc','source','mission','origin','destination','last_station','patch_code','state','type','event','fault','arrival_utc','handover_utc','Kp','Ki','Kd'],...arr.map(e=>[new Date(e.time).toISOString(),'simulation',jobnum(e.id),e.from,e.to,e.last,e.patch||'',e.state,e.kind,e.msg,e.fault,e.arrivalUtc||'',e.handoverUtc||'',...e.gains])];
 let link=document.createElement('a');link.href=URL.createObjectURL(new Blob([lines.map(l=>l.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'}));link.download='TwinLine-SIMULATION-'+new Date().toISOString().slice(0,10)+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500)
}
const params=[['Kp','Proportional',6,32,.5],['Ki','Integral',0,1,.05],['Kd','Derivative',1,12,.5]];
function renderTune(){
 $('tuning').innerHTML=`<div class="tunegrid"><article class="pad"><h2>Steering gains</h2><p>Test a setting on three virtual laps before applying it to AGV-01.</p>${params.map(([name,label,min,max,step],i)=>`<div class="gain"><div class="row"><label for="g${i}">${name} · ${label}</label><output id="o${i}">${draft[i]}</output></div><input type="range" id="g${i}" min="${min}" max="${max}" step="${step}" value="${draft[i]}"></div>`).join('')}<div class="btns">${btn('test','Run comparison','Play','primary')}${btn('suggest','Suggest gains','SlidersHorizontal')}${btn('revert','Restore active gains','RotateCcw','bare')}</div></article><article class="pad" id="analysis"></article></div>`;
 params.forEach((_,i)=>$('g'+i).oninput=e=>{draft[i]=Number(e.target.value);$('o'+i).textContent=draft[i];trial=null;results()});results()
}
function run(g){
 let [kp,ki,kd]=g,dev=Math.abs(kp-15)*.085+Math.abs(kd-8)*.14+Math.abs(ki-.2)*.9;
 let laps=[0,1,2].map(j=>{
 let wave=Array.from({length:130},(_,k)=>Math.sin(k*.15+j*.04)*(1.2+dev)+Math.sin(k*.87)*(dev+.17)+Math.cos(k*.41+j*.06)*.44);
 return {wave,rms:Math.sqrt(wave.reduce((a,b)=>a+b*b,0)/wave.length),time:loop/8+dev*4+j*.25,lost:Math.max(...wave.map(Math.abs))>6}
 });
 return {...laps[1],rms:laps.map(l=>l.rms).sort((a,b)=>a-b)[1],lost:laps.some(l=>l.lost)}
}
function results(){
 let a=run(gains),b=trial||a,pass=trial&&b.rms<=a.rms*.9&&b.time<=a.time*1.05&&!b.lost;
 let line=(v,color)=>`<polyline points="${v.wave.map((n,i)=>i*4+','+(80-n*10)).join(' ')}" stroke="${color}" stroke-width="2.2" fill="none"/>`;
 $('analysis').innerHTML=`<h2>Tracking error</h2><p>Simulated steering deviation in millimetres across one reference lap.</p><div class="key"><span><i></i>Active</span>${trial?'<span><i></i>Candidate</span>':''}</div><svg class="trialchart" viewBox="-3 0 522 160" aria-label="Simulated steering error"><path d="M0 40h518M0 80h518M0 120h518" stroke="#dce0ed" stroke-dasharray="4 4"/>${line(a,'#9ca6bd')}${trial?line(b,'#6945ed'):''}</svg>${[['Three-lap summary','Active','Candidate'],['Median RMSE',a.rms.toFixed(2)+' mm',b.rms.toFixed(2)+' mm'],['Median lap time',a.time.toFixed(1)+' s',b.time.toFixed(1)+' s'],['Line lost',a.lost?'Yes':'No',b.lost?'Yes':'No']].map(([l,v,w],i)=>`<div class="compare"><span>${l}</span><span>${v}</span><span>${trial||!i?w:'—'}</span></div>`).join('')}<div class="note">${trial?(pass?'Candidate passed. '+(state()==='moving'?'Pause the mission before applying.':'Apply when safely stopped.'):'Keep the current gains. The candidate missed a test target.'):'Target at least 10% less error, no more than 5% extra lap time and no line loss.'}</div>
 ${pass?btn('apply',state()==='moving'?'Pause to apply':'Apply to simulator','Check','primary'):''}`;
}
function setZoom(v){zoom=Math.min(3,Math.max(1,v));let el=$('floor');if(zoom===1)dx=dy=0;let w=el.clientWidth*(zoom-1)/2,h=el.clientHeight*(zoom-1)/2;dx=Math.min(w,Math.max(-w,dx));dy=Math.min(h,Math.max(-h,dy));el.style.transform='translate('+dx+'px,'+dy+'px) scale('+zoom+')';el.style.cursor=zoom>1?'grab':'default';el.style.touchAction=zoom>1?'none':'auto'}
$('floor').onpointerdown=e=>{if(zoom<=1)return;drag=[e.clientX-dx,e.clientY-dy];$('floor').setPointerCapture(e.pointerId)};
$('floor').onpointermove=e=>{if(!drag)return;dx=e.clientX-drag[0];dy=e.clientY-drag[1];setZoom(zoom)};
$('floor').onlostpointercapture=()=>drag=null;
function expand(){let full=$('mapcard').classList.toggle('full');$('expand').innerHTML=icon(full?'Minimize2':'Maximize2');$('expand').title=full?'Close expanded map':'Expand map';$('expand').setAttribute('aria-label',$('expand').title);setZoom(1)}
function navigate(){
 if($('mapcard').classList.contains('full'))expand();dlg.close();
 const h=location.hash.slice(1);
 view=['dashboard','esp8266','tuning','tests','log'].includes(h)?h:'dashboard';
 for(let v of ['dashboard','esp8266','tuning','tests','log'])$(v).hidden=view!==v;
 $('fake').hidden=view!=='dashboard';$('emergency').hidden=view!=='dashboard';
 $$('nav a').forEach(el=>{let yes=el.hash==='#'+view||(el.hash==='#dashboard'&&view==='dashboard');el.classList.toggle('selected',yes);if(yes)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});
 $('title').textContent=({dashboard:'SIMULATION · Mission control',esp8266:'SIMULATION · Virtual ESP8266 JSON twin',tuning:'SIMULATION · PID tuning',tests:'SIMULATION · Validation & acceptance',log:'SIMULATION · Event log'})[view];
 document.title=$('title').textContent+' · TwinLine AGV';
 if(view==='esp8266'){
  initEspDom();setZoom(1);$('espMapHost').prepend($('floor'));
  if(!esp.connected&&location.protocol.startsWith('http'))espConnect();
 }else{
  $('map').prepend($('floor'));
 }
 if(view==='tests')renderTests();
 if(view==='log')logScreen();
 refresh();window.scrollTo(0,0);
}
function act(a){
 if(a.startsWith('remove')){
 queue.splice(+a.slice(6),1);queue=queue.filter((v,i,l)=>v!==(i?l[i-1]:to));refresh();choose(true);return
 }
 if(a.startsWith('fault-')){
 dlg.close();if(statusNow==='arrived'||statusNow==='idle'||emergency)return;
 fault=a.slice(6);statusNow='paused';eventLog(issues[fault][1]+' · motor stop','Safety');refresh();return
 }
 if(a.startsWith('test-')){runTestKind(a.slice(5));return}
 switch(a){
 case 'close':dlg.close();break;
 case 'wiring':showWiring();break;
 case 'gotuning':location.hash='tuning';break;
 case 'esp-clear-inspect':espSim('clear_inspection');break;
 case 'runalltests':for(const k of ['delivery','obstacle','faults','timing'])runTestKind(k);break;
 case 'exporttests':exportTestsCsv();break;
 case 'about':modal('TwinLine AGV','<p>Apex Warcode · JIS College of Engineering</p><p>Unified digital twin supporting Mobile USB OTG + Hotspot Pairing, ESP8266 Wi-Fi/WebSockets with numbered UART ACKs, Interactive Simulator, PID Tuning, and Acceptance Validation.</p><div class="note">Simulation &amp; virtual bridges run locally. Physical motion requires hardware verification and physical motor cut-off control.</div>'+btn('close','Close',null,'primary'));break;
 case 'settings':settings();break;
 case 'setrate':rate=+$('rate').value;save('rate',rate);dlg.close();refresh();toast('Playback set to '+rate+'×');break;
 case 'restart':modal('Restart demo?',`<p>This ends the current simulated run and clears queued deliveries. Saved events and steering gains will stay.</p><div class="btns">${btn('reset','Restart demo','RotateCcw','primary')}${btn('close','Cancel')}</div>`);break;
 case 'reset':dlg.close();reset();break;
 case 'pause':if(state()==='moving'){statusNow='paused';eventLog('Mission paused');refresh()}break;
 case 'resume':if(state()==='paused'){statusNow='moving';eventLog('Mission resumed');refresh()}break;
 case 'contrast':
 dlg.close();if(state()==='arrived')return toast('Start a new mission to check the track.');
 flagged=seenMarker;eventLog('Low contrast after '+labels[flagged]+' · 2 of 3 simulated passes','Safety');refresh();break;
 case 'inspect':flagged=-1;eventLog('Track inspection confirmed','Safety');refresh();break;
 case 'faults':faults();break;
 case 'emergency':if(!emergency){
 dlg.close();if($('mapcard').classList.contains('full'))expand();emergency=true;if(statusNow==='moving')statusNow='paused';eventLog('Emergency stop activated','Safety');refresh();toast('Emergency stop active · simulated drive disabled');
 }else modal('Reset emergency stop?',`<p>The simulated vehicle will stay stopped. You must resume or dispatch separately.</p><div class="btns">${btn('release','Reset stop','RotateCcw','primary')}${btn('close','Cancel')}</div>`);break;
 case 'release':emergency=false;dlg.close();eventLog('Emergency stop reset','Safety');refresh();break;
 case 'handover':handover();break;
 case 'dispatch':if(queue.length)dispatch(queue.shift());else choose(false);break;
 case 'queue':choose(true);break;
 case 'go':dlg.close();dispatch(+$('dest').value);break;
 case 'enqueue':queue.push(+$('dest').value);dlg.close();eventLog('Queued delivery to '+labels[queue.at(-1)]);refresh();toast('Mission added to queue');break;
 case 'in':setZoom(zoom+.35);break;
 case 'out':setZoom(zoom-.35);break;
 case 'fit':setZoom(1);break;
 case 'expand':expand();break;
 case 'csv':csv();break;
 case 'test':if(flagged>=0)return toast('Inspect the flagged track section on the dashboard first.');trial=run(draft);results();eventLog('Completed steering comparison','Tuning');break;
 case 'suggest':if(flagged>=0)return toast('Inspect the flagged track section on the dashboard first.');draft=[...gains];if(gains[0]!==15)draft[0]=15;else if(gains[2]!==8)draft[2]=8;else draft[1]=.2;trial=null;renderTune();toast(draft.join()===gains.join()?'Current gains match the model optimum':'Suggested setting ready for comparison');break;
 case 'revert':draft=[...gains];trial=null;renderTune();break;
 case 'apply':if(flagged>=0)return toast('Inspect the flagged track section on the dashboard first.');if(fault||emergency)return toast('Clear the stop condition first.');if(state()==='moving'){act('pause');return}
 if(trial){gains=[...draft];save('pid',gains);reversals=0;trial=null;eventLog('Steering gains applied','Tuning');renderTune();toast('Simulator gains updated')}break;
 }
}
document.addEventListener('click',e=>{let t=e.target.closest('[data-act]');if(t)act(t.dataset.act)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dlg.open&&$('mapcard').classList.contains('full'))expand()});
window.addEventListener('hashchange',navigate);
addIcons();eventLog('Simulator connected','System',Date.now()-500);eventLog('Mission dispatched');navigate();sensors();requestAnimationFrame(tick);
