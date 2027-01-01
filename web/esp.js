// Hardware protocol uses newline-delimited TL1 messages on the ESP's own AP.
async function espPort(){
 if(location.hostname!=='192.168.4.1')throw Error('Join the TwinLine-AGV-AP network first.');
 const res=await fetch('/session',{cache:'no-store',signal:AbortSignal.timeout(2500)});
 if(!res.ok)throw Error('Board busy or unavailable.');
 const key=await res.text();
 if(!/^[0-9a-f]{32}$/.test(key))throw Error('Incompatible firmware.');
 const ws=new WebSocket('ws://192.168.4.1:81/');
 let read=null,queue=[],closed=false,ready=false;
 function close(){
  closed=true;queue=[];ws.close();
  if(read){read.reject(Error('ESP disconnected'));read=null}
 }
 await new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{close();reject(Error('Board handshake timed out.'))},3000);
  ws.onopen=()=>ws.send(key);
  ws.onclose=ws.onerror=()=>{clearTimeout(timer);if(!closed)close();reject(Error('ESP link lost.'))};
  ws.onmessage=({data})=>{
   if(closed)return;
   if(!ready){
    if(data==='READY'){ready=true;clearTimeout(timer);resolve()}
    return;
   }
   if(typeof data!=='string'||!data.startsWith('TL1,')||data.length>150||!data.endsWith('\n'))return;
   const v=enc.encode(data);
   if(read){read.resolve(v);read=null}else if(queue.length<4)queue.push(v);else close()
  };
 });
 const timer=setInterval(()=>{if(closed||ws.readyState!==1)clearInterval(timer);else ws.send('WAIT')},180);
 return {name:'ESP8266 Wi-Fi',read(){
  if(closed)return Promise.reject(Error('ESP unavailable'));
  if(queue.length)return Promise.resolve(queue.shift());
  return new Promise((resolve,reject)=>{read={resolve,reject}})
 },async write(bytes){
  if(closed||ws.readyState!==1||ws.bufferedAmount>128)throw Error('ESP link delayed');
  ws.send(new TextDecoder().decode(bytes).trim());
 },async close(){clearInterval(timer);close()}};
}
