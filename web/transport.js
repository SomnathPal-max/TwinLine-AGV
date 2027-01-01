'use strict';
// USB serial transport for the TwinLine Nano. One complete short write per message.
const USB_IDS=[{vendorId:0x1a86,productId:0x7523},{vendorId:0x1a86,productId:0x5523},{vendorId:0x0403,productId:0x6001}];
const enc=new TextEncoder();
function parser(receive,ack=()=>{}){
 let pending='',dec=new TextDecoder();
 return bytes=>{
  pending+=dec.decode(bytes,{stream:true});
  let lines=pending.split('\n');pending=lines.pop();
  if(pending.length>180)pending='';
  for(let line of lines){
   const reply=/^TL1,ACK,([1-9]\d{0,4}),([01])$/.exec(line.trim());
   if(reply){ack(+reply[1],reply[2]==='1');continue}
   const parts=line.trim().split(',');
   if(parts.shift()!=='TL1'||parts.length!==22||!parts.every(n=>/^-?\d{1,4}$/.test(n)))continue;
   let v=parts.map(Number);
   if(v.some((n,i)=>n<(i===9?-35:0)||n>([6,3,3,9,1,1,300,85,85,35,25,3,15,1][i]??100)))continue;
   receive(v);
  }
 }
}
async function serialPort(){
 const port=await navigator.serial.requestPort();
 await port.open({baudRate:115200});
 const reader=port.readable.getReader(),writer=port.writable.getWriter();
 return {name:'Web Serial',async read(){let r=await reader.read();if(r.done)throw Error('Cable disconnected');return r.value},
 write:bytes=>writer.write(bytes),async close(){try{await reader.cancel()}catch{}reader.releaseLock();writer.releaseLock();await port.close()}}
}
async function usbPort(){
 const dev=await navigator.usb.requestDevice({filters:USB_IDS});
 const ftdi=dev.vendorId===0x0403;
 await dev.open();
 try{
 if(!dev.configuration)await dev.selectConfiguration(dev.configurations[0].configurationValue);
 const intf=dev.configuration.interfaces.find(i=>['in','out'].every(dir=>i.alternate.endpoints.some(e=>e.direction===dir&&e.type==='bulk')));
 if(!intf)throw Error('No serial interface');
 const ep=dir=>intf.alternate.endpoints.find(e=>e.direction===dir&&e.type==='bulk');
 const input=ep('in'),out=ep('out');
 await dev.claimInterface(intf.interfaceNumber);
 const ctrl=async(request,value,index=0)=>{
  let r=await dev.controlTransferOut({requestType:'vendor',recipient:'device',request,value,index},new Uint8Array());
  if(r.status!=='ok')throw Error('USB configuration failed');
 };
 if(ftdi){
  await ctrl(0,0);await ctrl(3,26);await ctrl(4,8);await ctrl(2,0);await ctrl(1,0x303);
 }else{
  const version=await dev.controlTransferIn({requestType:'vendor',recipient:'device',request:0x5f,value:0,index:0},2);
  if(version.status!=='ok'||!version.data?.byteLength)throw Error('Unknown CH34x version');
  const revision=version.data.getUint8(0);
  await ctrl(0xa1,0);await ctrl(0x9a,0x1312,revision>0x27?0xcc83:0xcc03);
  if(revision>=0x30)await ctrl(0x9a,0x2518,0xc3);
  await ctrl(0xa4,0xff9f);
 }
 return {name:ftdi?'FT232R':'CH34x',
 async read(){const r=await dev.transferIn(input.endpointNumber,input.packetSize);if(r.status!=='ok')throw Error('USB read failed');
 let v=r.data;return new Uint8Array(v.buffer,v.byteOffset,v.byteLength).subarray(ftdi?2:0)},
 async write(bytes){const r=await dev.transferOut(out.endpointNumber,bytes);if(r.status!=='ok'||r.bytesWritten!==bytes.length)throw Error('USB write failed')},
 close:()=>dev.close()};
 }catch(e){await dev.close().catch(()=>{});throw e}
}

