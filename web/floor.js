// Schematic of the three-station route. Badges mark the last station only.
function drawFloor(){
const palette={
 steel:['#9daabe','#68768d','#d3dce9'],metal:['#c3cedd','#909eb3','#edf2f8'],dark:['#424e66','#2c384d','#73839e'],purple:['#876afb','#5a3bd3','#b6a6ff'],tan:['#e8b478','#c88e55','#ffe0ae'],gold:['#f6a233','#cc7711','#ffcf63'],white:['#e3e8f3','#b7bfd6','#ffffff'],mint:['#29bc91','#218975','#69e7c7']};
function block(x,y,w,h,d,c){
let [front,side,top]=palette[c];
return `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" fill="${front}"/><path d="M${w} 0l${d} ${-d*.74}v${h}l${-d} ${d*.74}z" fill="${side}"/><path d="M0 0l${d} ${-d*.74}h${w}l${-d} ${d*.74}z" fill="${top}"/></g>`}
function carton(x,y,w,h,d){
return block(x,y,w,h,d,'tan')+`<path d="M${x+w/2} ${y+h*.45}v${-h*.45}l${d} ${-d*.74}" fill="none" stroke="#fff0c7" stroke-width="3"/><rect x="${x+2}" y="${y+h-5}" width="${w*.3}" height="3" fill="#fff3dd"/>`}
function shelves(){
let g=block(-60,-64,110,65,14,'dark');
for(let i=0;i<2;i++){
 let y=-2-31*i;g+=block(-60,y-4,111,5,15,'steel')
 for(let j=0;j<4;j++){let h=[18,16,20,16,17,21,15,19][i*4+j];g+=carton(-54+j*26,y-4-h,21,h,8)}
}
for(let x of [-61,-9,49])g+=block(x,-65,4,68,3,'steel');
return g+block(-62,-67,116,5,15,'metal')+block(-47,-66,25,3,0,'purple')+block(6,-66,25,3,0,'purple')}
function bench(){
let g=block(-55,-28,101,28,19,'steel')+block(-52,-25,33,23,1,'metal')+block(-14,-25,26,23,1,'metal')+block(16,-25,27,23,1,'metal');
for(let x of [-41,-6,24])g+=block(x,-22,10,3,0,'dark');
g+=block(-60,-34,110,6,20,'dark')+block(-43,-44,18,5,8,'steel')+block(-39,-55,6,12,3,'dark')+block(-54,-68,34,20,3,'dark')+block(-51,-66,28,15,0,'purple')+block(-49,-64,11,2,0,'white')+block(-49,-60,18,1,0,'metal')+block(19,-46,25,8,8,'steel')+block(22,-51,19,5,7,'gold')
return g+`<g stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M34-55L47-83 16-92 2-71" stroke="#865127" stroke-width="14"/><path d="M34-57L47-85 16-94 2-73" stroke="#ffb533" stroke-width="11"/><path d="M-4-61v-6h12v6" stroke="#404760" stroke-width="4"/><path d="M47-85h0M16-94h0M34-55h0M2-72h0" stroke="#414963" stroke-width="8"/></g>`}
function inspector(){
return block(-52,-27,92,28,18,'steel')+block(-48,-23,25,21,0,'dark')+block(-19,-23,55,21,0,'metal')+block(-55,-32,100,6,19,'dark')+block(-41,-42,21,6,8,'metal')+block(-36,-58,6,16,3,'steel')+block(-53,-68,38,25,4,'dark')+block(-50,-65,32,19,0,'mint')+`<path d="M-40-56l5 5 8-10" stroke="white" stroke-width="3" fill="none"/>`+block(0,-63,5,25,6,'metal')+carton(8,-54,18,18,9)+block(31,-63,5,28,6,'metal')+block(-1,-68,39,7,9,'purple')+block(40,-72,4,27,3,'dark')+block(38,-77,8,9,3,'mint')}
function station(x,y,art,num,name,w){
return `<g transform="translate(${x} ${y})"><g transform="translate(0 -26)" filter="url(#shadow)">${art}</g><circle r="13" fill="white" stroke="#cbd0de" stroke-width="2"/><circle id="node${num}" r="8" fill="#8c96ac"/><g filter="url(#shadow)" transform="translate(${-w/2} 23)"><rect width="${w}" height="34" rx="9" fill="white" stroke="#e1e3ec"/><rect id="tag${num}" x="6" y="5" width="24" height="24" rx="6" fill="#646c80"/><text x="18" y="22" font-size="14" text-anchor="middle" font-weight="700" fill="white">${num}</text><text x="38" y="22.5" font-size="16" font-weight="650" fill="#272c42">${name}</text></g></g>`}
let track="M150 139H701A62 62 0 0 1 763 201V245A62 62 0 0 1 701 307H139A62 62 0 0 1 77 245V201A62 62 0 0 1 139 139Z";
let rack=(x,y)=>`<g transform="translate(${x} ${y})" opacity=".62">${block(-30,-8,55,8,10,'steel')+block(-29,-25,25,17,9,'metal')+block(0,-25,23,17,9,'metal')+block(-27,-39,22,14,8,'metal')}</g>`;
let hazard='';for(let i=0;i<8;i++)hazard+=`<path d="M${i*12} 0l6-7" stroke="#c0c8d8" stroke-width="5"/>`;
document.getElementById('floor').innerHTML=`<svg id="scene" viewBox="0 0 840 394" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Parts store, Assembly and Inspection on a clockwise guided loop">
<defs><filter id="shadow" x="-35%" y="-50%" width="185%" height="220%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#28365c" flood-opacity=".16"/></filter>
<pattern id="dots" x="0" y="0" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="9" cy="9" r="1" fill="#ccd1e1"/></pattern>
<linearGradient id="shell" x2="0%" y2="100%"><stop stop-color="#2fb99e"/><stop offset="1" stop-color="#006b65"/></linearGradient></defs>
<rect x="-500" y="-400" width="1840" height="1220" fill="url(#dots)"/>
<g fill="#e9ecf5" stroke="#d6dbe8" stroke-width="1" fill-opacity=".72"><rect x="57" y="18" width="185" height="106" rx="12"/><rect x="597" y="18" width="185" height="106" rx="12"/><rect x="325" y="190" width="190" height="100" rx="12"/></g>
<g transform="translate(102 119)">${hazard}</g><g transform="translate(643 119)">${hazard}</g><g transform="translate(373 284)">${hazard}</g>
<path d="${track}" fill="none" stroke="#e3e6f0" stroke-width="20"/><path id="rail" d="${track}" fill="none" stroke="#b3bccf" stroke-width="9"/>
<path id="active" d="${track}" fill="none" stroke="#008672" stroke-width="10" stroke-linecap="round"/><mask id="lane"><path id="windowPath" d="${track}" fill="none" stroke="white" stroke-width="12"/></mask>
<g id="arrows"></g><path id="flow" d="${track}" mask="url(#lane)" fill="none" stroke="#fafbff" stroke-width="4" stroke-linecap="round" stroke-dasharray="12 30" style="display:none"/>
${station(150,139,shelves(),1,'Parts store',138)}${station(690,139,bench(),2,'Assembly',128)}${station(420,307,inspector(),3,'Inspection',134)}
${rack(221,266)}${rack(618,266)}
<g id="vehicle"><circle r="48" fill="#009a81" fill-opacity=".07" stroke="#009980" stroke-opacity=".23"/><circle r="37" fill="#009a81" fill-opacity=".12"/><g id="chassis" filter="url(#shadow)">
<rect x="-25" y="-24" width="48" height="48" rx="9" fill="#30314d"/><rect x="-32" y="-19" width="64" height="38" rx="10" fill="url(#shell)" stroke="#fff" stroke-width="2.5"/>
<rect x="-21" y="-14" width="32" height="28" rx="5" fill="#372680"/><rect x="-18" y="-11" width="26" height="22" rx="4" fill="#fefeff"/><path d="M-12-6h14m-14 6h14m-14 6h14" stroke="#cbd1e4" stroke-width="2"/>
<path d="M18-7l6 7-6 7" fill="none" stroke="white" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><rect x="-29" y="-8" width="3" height="16" rx="1.5" fill="#65f2ca"/></g>
<g id="callout"><path d="M-34-71h68q6 0 6 6v17q0 6-6 6H6L0-36-6-42H-34q-6 0-6-6v-17q0-6 6-6" fill="#302455"/><text fill="white" text-anchor="middle" y="-51.5" font-size="14" font-weight="650">AGV-01</text></g></g>
</svg>`;
const rail=document.getElementById('rail'),length=rail.getTotalLength();
let marks=[0,540,551+62*Math.PI+44+281];
function pose(d){
 d=(d+length)%length;let pt=rail.getPointAtLength(d),next=rail.getPointAtLength((d+0.3)%length);
 return [pt.x,pt.y,Math.atan2(next.y-pt.y,next.x-pt.x)*180/Math.PI]}
let ar='';for(let d=67;d<length;d+=98){let [x,y,a]=pose(d);if(marks.every(v=>Math.abs(d-v)>31))ar+=`<path transform="translate(${x},${y}) rotate(${a})" d="M-2-3l4 3-4 3" stroke="white" opacity=".96" fill="none" stroke-width="2.2" stroke-linecap="round"/>`;}
document.getElementById('arrows').innerHTML=ar;
return {marks,length,pose}
}
