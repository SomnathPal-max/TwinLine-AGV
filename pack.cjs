const fs=require('node:fs'),zlib=require('node:zlib');
const read=n=>fs.readFileSync('web/'+n,'utf8');

// 1. Hardware-only Live Dashboard (TwinLine_Live.html, TwinLine_Live.py, ESP8266 Dashboard.h)
const guide=require('./guide.json');
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const help=guide.slice(1).map(([label,title,intro,steps,tip,solution])=>'<details><summary>'+escape(title)+'</summary><p>'+escape(intro)+'</p><ol>'+steps.map(([name,body,code])=>'<li><strong>'+escape(name)+'</strong> '+escape(body)+(code?'<pre>'+escape(code)+'</pre>':'')+'</li>').join('')+'</ol><p><strong>'+escape(tip)+'</strong> '+escape(solution)+'</p></details>').join('');
const page=read('index.html').replace('<!--GUIDES-->',()=>help).replace('/*STYLE*/',()=>['style.css','mobile.css','live.css'].map(read).join('\n'))
 .replaceAll('mark.svg','data:image/svg+xml;base64,'+Buffer.from(read('mark.svg')).toString('base64'))
 .replace('/*APP*/',()=>['icons.js','floor.js','transport.js','esp.js','mobile.js'].map(read).join('\n;\n')+'\nphoneApp();')
 .replace('</body>',()=>'<!--\n'+read('lucide-license.txt').replaceAll('--','-')+'\n--></body>');
if(page.split('/*SERVER_CONFIG*/null').length!==2||page.includes('id="demo"')||page.includes('virtualPort(')||page.includes('Quick bench ready')||page.includes('/sim/ws')||page.includes('mark.svg'))throw Error('Invalid live dashboard');
new Function(page.match(/<script>([\s\S]*?)<\/script>/)[1]);
fs.writeFileSync('TwinLine_Live.html',page);

const srv=fs.readFileSync('server.py','utf8');
const livePy=srv.replace('DEMO_PAGE = None','DEMO_PAGE = b""')
 .replace('PAGE = None','import base64\nPAGE = base64.b64decode("'+Buffer.from(page).toString('base64')+'")')
 .replace('SIM_PAGE = None','SIM_PAGE = b""');
fs.writeFileSync('TwinLine_Live.py',livePy);

const esp=page.replace('/*SERVER_CONFIG*/null','{"role":"esp","sharing":false}');
const bytes=zlib.gzipSync(esp,{level:9});
fs.writeFileSync('TwinLineESP8266/Dashboard.h','#pragma once\nstatic const unsigned char DASHBOARD[] PROGMEM = {\n'+Array.from(bytes,(n,i)=>(i%24?'':'\n')+n).join(',')+'\n};\n');

// 2. Explicitly separate SIMULATION page (TwinLine_Simulator.html) & unified localhost server (TwinLine.py)
const readSim=n=>fs.readFileSync('web/sim/'+n,'utf8');
const simPage=readSim('index.html')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+readSim('style.css')+'</style>')
 .replaceAll('mark.svg','data:image/svg+xml;base64,'+Buffer.from(readSim('mark.svg')).toString('base64'))
 .replace(/<script src="(.*?)"><\/script>/g,(_,file)=>file==='app.js'?'<script>\n(function(){\n'+readSim(file)+'\n})();\n</script>':'<script>\n'+readSim(file)+'\n</script>')
 .replace('</body>',()=>'<!--\n'+readSim('lucide-license.txt').replaceAll('--','-')+'\n-->\n</body>');
if(!simPage.includes('SIMULATION'))throw Error('Missing SIMULATION marker');
for(let m of simPage.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function(m[1]);
fs.writeFileSync('TwinLine_Simulator.html',simPage);

const readDemo=n=>fs.readFileSync('demo/'+n,'utf8');
const demo=readDemo('index.html').replace('/*STYLE*/',()=>readDemo('style.css')).replace('/*APP*/',()=>readDemo('demo.js'));
new Function(readDemo('demo.js'));
if(/navigator\.(usb|serial)|WebSocket|fetch\(/.test(demo))throw Error('Demo must stay disconnected');
fs.writeFileSync('TwinLine_Demo.html',demo);
const fullPy=srv
 .replace('DEMO_PAGE = None','DEMO_PAGE = __import__("base64").b64decode("'+Buffer.from(demo).toString('base64')+'")')
 .replace('PAGE = None','import base64\nPAGE = base64.b64decode("'+Buffer.from(page).toString('base64')+'")')
 .replace('SIM_PAGE = None','SIM_PAGE = base64.b64decode("'+Buffer.from(simPage).toString('base64')+'")');
fs.writeFileSync('TwinLine_Team.py',fullPy);
fs.writeFileSync('TwinLine.py',fullPy);
console.log('Live:',page.length,'chars | ESP gzip:',bytes.length,'bytes | Demo:',demo.length,'chars | Lab:',simPage.length,'chars');
