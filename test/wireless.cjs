const vm=require('node:vm'),fs=require('node:fs'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const page=zlib.gunzipSync(Buffer.from(fs.readFileSync('TwinLineESP8266/Dashboard.h','utf8').split('{')[1].split('}')[0].split(',').map(Number))).toString();
assert(page.includes('{"role":"esp"'));assert(!page.includes('virtualPort('));assert(!page.includes('127.0.0.1:8765/ws'));assert(!page.includes('Quick bench ready'));
let socket,wire=[],frames=[],acks=[];
class WS{
 constructor(url){assert.equal(url,'ws://192.168.4.1:81/');socket=this;this.bufferedAmount=0;this.readyState=1;queueMicrotask(()=>this.onopen())}
 send(s){if(s==='a'.repeat(32)){this.onmessage({data:'READY'});return}wire.push(s)}
 close(){this.readyState=3}
}
const context=vm.createContext({WebSocket:WS,location:{hostname:'192.168.4.1'},fetch:async path=>{assert.equal(path,'/session');return {ok:true,text:()=> 'a'.repeat(32)}},TextEncoder,TextDecoder,AbortSignal,setInterval,clearInterval,setTimeout,clearTimeout,frames,acks});
const js=page.match(/<script>([\s\S]*?)<\/script>/)[1].replace(/phoneApp\(\);\s*$/,'');
vm.runInContext(js+';globalThis.openBoard=espPort;globalThis.feed=parser(v=>frames.push(v),(n,ok)=>acks.push({n,ok}))',context);
(async()=>{
 const port=await context.openBoard();
 const input=async data=>{socket.onmessage({data});context.feed(await port.read())};
 await input('TL1,0,1,0,0,0,0,60,0,0,0,15,0,8,1,0,0,0,99,99,0,0,0\n');
 assert.equal(frames.length,1);
 await input('TL1,0,1,0,0,0,0,60,0,0,0,15,0,8,1,0,0,0,199,99,0,0,0\n');
 assert.equal(frames.length,1);
 await port.write(new TextEncoder().encode('TL1 #7 GO 2\n'));assert.equal(wire[0],'TL1 #7 GO 2');
 await input('TL1,ACK,7,0\n');assert.equal(acks[0].ok,false);
 // Dropped Wi-Fi path: socket closes unexpectedly -> read/write reject without auto-reconnecting
 socket.onclose();
 await assert.rejects(port.read());
 await assert.rejects(port.write(new TextEncoder().encode('TL1 H\n')));
 console.log('Embedded ESP page, WebSocket adapter, invalid frame, rejected command, and dropped Wi-Fi passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
