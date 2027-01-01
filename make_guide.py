from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics as fm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import simpleSplit
import json
from pathlib import Path
pages=json.loads(Path('guide.json').read_text(encoding='utf8'))
for n,t in [('R','segoeui'),('B','segoeuib'),('S','seguisb'),('C','consola')]:
 fm.registerFont(TTFont(n,'C:/Windows/Fonts/'+t+'.ttf'))
w,h=A4
pdf=Canvas('TwinLine_Setup.pdf',pagesize=A4)
pdf.setAuthor("Apex Warcode");pdf.setTitle("TwinLine AGV | Presentation and connection guide")
ink='#112e3a';sea='#007562';body='#28434d';cream='#e9f5f1'
def label(x,y,s,font='R',sz=11,fill=ink):
 assert x+fm.stringWidth(s,font,sz)<w-22,(s,x)
 pdf.setFillColor(HexColor(fill));pdf.setFont(font,sz);pdf.drawString(x,h-y,s)
def box(x,y,b,t,c,r=6):
 pdf.setFillColor(HexColor(c));pdf.roundRect(x,h-y-t,b,t,r,stroke=0,fill=1)
links=[('Read-aloud support','https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/speak'),('Arduino Nano','https://docs.arduino.cc/hardware/nano/'),('Termux on F-Droid','https://f-droid.org/packages/com.termux/'),('Android hotspots','https://support.google.com/android/answer/9059108'),('ESP8266 setup','https://arduino-esp8266.readthedocs.io/en/latest/installing.html'),('Motor driver guide','https://learn.sparkfun.com/tutorials/tb6612fng-hookup-guide/all')]
md=['# TwinLine AGV | Team edition','','Open TwinLine_Demo.html for the guided tour. For the full local app, run `python TwinLine_Team.py` from the extracted kit. Stop the previous TwinLine server on the same device first. Open the following pages on that device.','','- [Robot control](http://127.0.0.1:8765/)','- [Guided demo](http://127.0.0.1:8765/sim)','- [Advanced simulation and virtual fault tests](http://127.0.0.1:8765/lab)','','Do not navigate away while connected to a real robot. Use the physical cut-off first. Only the robot dashboard is shared remotely. The ESP serves its own hardware-only page.','','Both board builds and the physical hardware still require verification. Read TESTS.md before connecting motors.']
for no,(tag,title,lead,steps,head,note) in enumerate(pages,1):
 pdf.bookmarkPage('s'+str(no));pdf.addOutlineEntry(title,'s'+str(no))
 box(0,0,w,123,ink,0);box(36,26,6,13,'#48e4ba',1);box(45,26,6,13,'#ffba76',1)
 label(60,37,'TWINLINE   /   APEX WARCODE','B',10,'#ffffff')
 label(426,37,tag,'B',9.5,'#63e6c1')
 label(36,79,title,'B',26,'#ffffff');label(37,104,lead,'R',11,'#d4eee9')
 md+=['','## '+str(no)+'. '+title,'',lead,'']
 for size in (11.2,10.9,10.6,10.3,10.0,9.7):
  rows=[simpleSplit(s[1],'R',size,477) for s in steps]
  heights=[23+len(row)*size*1.31+(len(s[2].splitlines())*13+15 if len(s)>2 else 0) for row,s in zip(rows,steps)]
  gap=(554-sum(heights))/6
  if gap>=8:break
 assert gap>4,(no,gap)
 y=147
 for i,(s,row,rh) in enumerate(zip(steps,rows,heights),1):
  box(36,y-1,27,25,cream);label(42,y+16,f'{i:02}','B',11,sea)
  label(75,y+13,s[0],'B',12.6)
  yy=y+31
  for ln in row:
   label(75,yy,ln,'R',size,body)
   yy+=size*1.31
  md+=[str(i)+'. **'+s[0]+'** '+s[1],'']
  if len(s)>2:
   ls=s[2].splitlines()
   box(75,yy-5,w-112,len(ls)*13+10,'#edf2f6',4)
   for j,ln in enumerate(ls):label(83,yy+9+j*13,ln,'C',10.2,ink)
   md+=['   ```','   '+s[2].replace('\n','\n   '),'   ```','']
  y+=rh+gap
 box(36,711,w-72,79,cream if no==1 else '#fff3dd',9)
 label(49,732,head,'B',11.4,sea if no==1 else '#834100')
 lines=simpleSplit(note,'R',10.5,w-102);assert len(lines)<=3
 for i,v in enumerate(lines):label(49,749+14*i,v,'R',10.5,ink)
 link,url=links[no-1];label(36,815,'Reference   /   '+link,'S',9.3,sea);pdf.linkURL(url,(36,h-821,242,h-800))
 label(472,815,'GUIDE      '+str(no)+'  /  6','B',9.4)
 md+=['**'+head+'** '+note,'','['+link+']('+url+')']
 print(no,size,gap)
 pdf.showPage()
pdf.save()
Path('START_HERE.md').write_text('\n'.join(md)+'\n',encoding='utf8')
