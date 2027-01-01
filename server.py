"""TwinLine local phone bridge & hotspot relay, with isolated /sim demo support."""
import argparse, base64, hashlib, ipaddress, json, math, re, secrets, select, socket, struct, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

# Replaced with embedded pages by the packager
PAGE = None
SIM_PAGE = None
DEMO_PAGE = None
if DEMO_PAGE is None:
    _dp=Path(__file__).parent/'TwinLine_Demo.html'
    DEMO_PAGE=_dp.read_bytes() if _dp.exists() else b''
if PAGE is None: PAGE=(Path(__file__).parent/'TwinLine_Live.html').read_bytes()
if SIM_PAGE is None:
    _sp=Path(__file__).parent/'TwinLine_Simulator.html'
    SIM_PAGE=_sp.read_bytes() if _sp.exists() else b''
PORT=8765
lock=threading.Lock()
sharing=False
host_secret=secrets.token_hex(16)
WS_GUID='258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

class Relay:
    def __init__(self):
        self.reset()
    def reset(self):
        self.key=''
        self.client=''
        self.code_at=self.last_client=self.last_host=self.cmd_at=0
        self.packet=None
        self.ack=""
        self.sample=None
        self.command=''
        self.owner=''
    def action(self,path,body,local,now):
        if path in ('/host','/share','/revoke'):
            if not local or body.get('secret')!=host_secret: return 403,{}
            if path=='/revoke':
                self.reset();return 200,{}
            if path=='/share':
                if not sharing:return 409,{'error':'local'}
                self.reset()
                self.owner=body['tab']
                self.key=secrets.token_hex(6)
                self.code_at=now
                return 200,{'code':self.key}
            if not self.key and not self.client:return 200,{'expired':True}
            if body.get('tab')!=self.owner:return 403,{}
            if self.key and now-self.code_at>180:
                self.reset();return 200,{'expired':True}
            if self.client and now-self.last_client>2:
                self.reset();return 200,{'expired':True}
            if self.last_host and now-self.last_host>2:
                self.reset();return 200,{'expired':True}
            self.last_host=now
            self.packet=body.get('frame')
            self.ack=body.get('ack','')
            self.sample=body.get('sample')
            cmd=self.command if now-self.cmd_at<.55 and now-self.last_client<.8 else ''
            self.command=''
            return 200,{'paired':bool(self.client),'active':bool(self.client and now-self.last_client<.8),'cmd':cmd}
        if path=='/pair':
            if not sharing or not self.key or now-self.code_at>180 or not self.packet or now-self.last_host>.8 or not secrets.compare_digest(str(body.get('code','')),self.key):return 403,{}
            self.key='';self.client=secrets.token_hex(20);self.last_client=now
            return 200,{'token':self.client}
        if path=='/peer':
            if not self.client or not secrets.compare_digest(str(body.get('token','')),self.client):return 403,{}
            if now-self.last_host>1.1 or now-self.last_client>2:return 409,{}
            cmd=body.get('cmd','')
            if not re.fullmatch(r'(?:GO [123]|PAUSE|RESUME|STOP|HANDOVER)?',cmd):return 400,{}
            if cmd:
                if cmd=='STOP' or not self.command or (cmd=='PAUSE' and self.command!='STOP'):
                    self.command=cmd;self.cmd_at=now
            self.last_client=now
            return 200,{'frame':self.packet,'sample':self.sample,'ack':self.ack}
        return 404,{}

class SimVirtualAGV:
    """Isolated virtual AGV engine served exclusively at /sim/ws for SIMULATION mode."""
    LOOP_LEN=1515.1
    MARKS=[0.0,540.0,1070.8]
    PATCHES={1:5,2:6,3:3}
    def __init__(self):
        self.lock=threading.Lock()
        self.reset_hardware()
    def reset_hardware(self):
        now=time.monotonic()
        self.mode=0;self.station=0;self.target=0;self.reason=0;self.prior=0
        self.seen_open=True;self.d12_closed=False;self.calibrated=False;self.bar=False;self.approaching=False
        self.last_beat=0.0;self.cal_start=0.0
        self.drive_ms=0.0;self.travel=0.0
        self.kp=15;self.ki=0;self.kd=8
        self.cm=96;self.pwm_l=0;self.pwm_r=0;self.error10=0;self.prev_err=0;self.integral=0
        self.reversals=0;self.last_patch=0;self.last_ack=0;self.quality=92;self.err_sign=0
        self.ir=[4,5,12,86,88,10,5,4]
        self.obstacle_inject=False;self.no_echo=False;self.line_lost=False
        self.bad_marker=False;self.low_contrast_next=False;self.wifi_drop=False;self.load_100g=False
        self.speed_scale=1.0;self.display_hz=15
        self.contrast_hist={0:[],1:[],2:[]}
        self.flagged_section=-1;self.leg_times={}
        self.arrival_ms=0;self.handover_ms=0;self.last_brake_ms=26;self.last_cmd_delay_ms=18
        self.tick_at=now;self.sim_t=0.0;self.last_ws_ping=now
    def bench_ready(self):
        with self.lock:
            now=time.monotonic()
            self.mode=0;self.station=1;self.target=0;self.reason=0;self.prior=0
            self.seen_open=True;self.d12_closed=True;self.calibrated=True;self.bar=True;self.approaching=False
            self.obstacle_inject=False;self.no_echo=False;self.line_lost=False;self.bad_marker=False
            self.low_contrast_next=False;self.wifi_drop=False
            self.cm=98;self.travel=self.MARKS[0];self.drive_ms=0.0;self.reversals=0;self.last_patch=5
            self.last_beat=now;self.last_ws_ping=now;self.tick_at=now
    def _dist(self,a,b):return (self.MARKS[b]-self.MARKS[a]+self.LOOP_LEN)%self.LOOP_LEN
    def _disable(self):self.pwm_l=self.pwm_r=0;self.integral=self.prev_err=0;self.approaching=False
    def _hold(self,nxt,why):self._disable();self.mode=nxt;self.reason=why
    def _fault(self,why):
        if self.mode==1:self._hold(6,why)
    def _armed(self):return self.seen_open and self.d12_closed
    def _linked(self,now):return self.last_beat>0 and (now-self.last_beat)<0.55
    def apply_sim(self,action,val=None):
        with self.lock:
            now=time.monotonic()
            if action=='d12_toggle':
                self.d12_closed=not self.d12_closed
                if not self.d12_closed:self.seen_open=True
            elif action=='obstacle':self.obstacle_inject=True;self.no_echo=False
            elif action=='clear_obstacle':self.obstacle_inject=False;self.no_echo=False
            elif action=='no_echo':self.no_echo=True;self.obstacle_inject=False
            elif action=='line_lost':self.line_lost=True
            elif action=='restore_line':self.line_lost=False
            elif action=='bad_marker':self.bad_marker=True
            elif action=='low_contrast':self.low_contrast_next=True
            elif action=='clear_inspection':self.flagged_section=-1;self.contrast_hist={0:[],1:[],2:[]}
            elif action=='wifi_drop':self.wifi_drop=True
            elif action=='wifi_restore':self.wifi_drop=False;self.last_ws_ping=now;self.last_beat=now
            elif action=='toggle_load':self.load_100g=not self.load_100g
            elif action=='quick_ready':
                self.lock.release()
                try:self.bench_ready()
                finally:self.lock.acquire()
            elif action=='hz' and val in (10,15,20):self.display_hz=int(val)
    def command(self,raw,seq=0):
        with self.lock:
            now=time.monotonic();s=raw.strip()
            if s.startswith('TL1 #'):
                parts=s[5:].split(' ',1)
                if len(parts)==2 and parts[0].isdigit():seq=int(parts[0]);s='TL1 '+parts[1]
            accepted=False
            if s=='TL1 H':
                if not self.wifi_drop:self.last_beat=now
                accepted=True
            elif s=='TL1 STOP':
                if self.mode==6 and self.reason in (5,6):self.station=self.target=0
                if self.mode!=4:self.prior=self.mode
                self.last_brake_ms=34 if self.load_100g else 24;self._hold(4,8);accepted=True
            elif self.mode==4:
                if s=='TL1 RESET' and not self._armed():
                    self._hold(3 if self.prior==3 else (2 if self.target else 0),0);accepted=True
            elif self._linked(now):
                if s=='TL1 PAUSE' and self.mode==1:self._hold(2,0);accepted=True
                elif s=='TL1 CLEAR' and self.mode==6:
                    if self.reason in (5,6):self.station=self.target=0;self._hold(0,0)
                    else:self._hold(2,0)
                    accepted=True
                elif self.mode not in (5,1,6):
                    if s=='TL1 HANDOVER' and self.mode==3:
                        self.handover_ms=int(time.time()*1000);self.target=0;self._hold(0,0);accepted=True
                    elif not self._armed() and self.mode==0:
                        if s=='TL1 CAL':
                            self.calibrated=False;self.station=0;self.bar=False;self.reversals=0
                            self.cal_start=now;self._hold(5,0);accepted=True
                        elif len(s)==10 and s.startswith('TL1 HOME ') and s[9] in '123':
                            self.station=int(s[9]);self.travel=self.MARKS[self.station-1];self.bar=True;self.drive_ms=0.0;self.reason=0;self.reversals=0;accepted=True
                        elif s.startswith('TL1 PID '):
                            bits=s[8:].split()
                            if len(bits)==3:
                                try:
                                    p,i,d=[int(round(float(x))) for x in bits]
                                    if 5<=p<=25 and 0<=i<=3 and 0<=d<=15:
                                        self.kp,self.ki,self.kd=p,i,d;self.reversals=0;accepted=True
                                except ValueError:pass
                    elif self._armed() and self.calibrated and self.station and self.cm>=25 and self.quality>=42:
                        if len(s)==8 and s.startswith('TL1 GO ') and s[7] in '123' and self.mode==0:
                            dest=int(s[7])
                            if dest!=self.station:
                                self.target=dest;self.drive_ms=0.0;self.reversals=0;self.approaching=False
                                self.arrival_ms=0;self.handover_ms=0;self.reason=0;self.mode=1;self.tick_at=now;accepted=True
                        elif s=='TL1 RESUME' and self.mode==2 and self.target:
                            self.reason=0;self.mode=1;self.tick_at=now;accepted=True
            if seq and accepted:self.last_ack=seq
            return {'type':'ack','seq':seq,'accepted':accepted,'mode':self.mode,'station':self.station,'target':self.target,'reason':self.reason,'delay_ms':self.last_cmd_delay_ms}
    def step(self):
        with self.lock:
            now=time.monotonic();dt=min(0.15,max(0.0,now-self.tick_at));self.tick_at=now;self.sim_t+=dt*self.speed_scale
            if not self.wifi_drop and (now-self.last_ws_ping)<=0.7:self.last_beat=now
            armed=self._armed()
            if not armed:self._fault(9)
            if not self._linked(now):self._fault(1)
            if self.no_echo:self.cm=0;self._fault(4)
            elif self.obstacle_inject:self.cm=14;self._fault(2)
            else:self.cm=max(32,int(round(94+12*math.sin(self.sim_t*1.2)+6*math.cos(self.sim_t*2.7))))
            if self.mode==5:
                for i in range(8):self.ir[i]=int(round((0.5+0.48*math.sin(self.sim_t*5.0+i*0.6))*100))
                self.quality=max(self.ir)
                if (now-self.cal_start)*self.speed_scale>=7.0:self.calibrated=True;self._hold(0,0)
            elif self.mode==1:
                step_dt=dt*self.speed_scale;self.drive_ms+=step_dt*1000.0
                if self.drive_ms>30000:self._fault(6)
                elif self.line_lost:self.quality=18;self.ir=[9,12,14,16,18,12,10,8];self._fault(3)
                else:
                    nxt=self.station%3+1
                    dist_to_next=(self.MARKS[nxt-1]-self.travel+self.LOOP_LEN)%self.LOOP_LEN
                    self.approaching=(nxt==self.target and dist_to_next<68.0 and self.drive_ms>=450)
                    self.travel=(self.travel+(92.0 if self.approaching else 148.0)*step_dt)%self.LOOP_LEN
                    osc=max(0.25,abs(self.kp-15)*0.16+abs(self.kd-8)*0.22+self.ki*0.5+(0.25 if self.load_100g else 0.0))
                    err=max(-32,min(32,int(round((11.0*math.sin(self.sim_t*6.4)+5.0*math.cos(self.sim_t*11.1))*min(2.2,osc*0.7)))))
                    if err>7:
                        if self.err_sign==-1:self.reversals=min(255,self.reversals+1)
                        self.err_sign=1
                    elif err<-7:
                        if self.err_sign==1:self.reversals=min(255,self.reversals+1)
                        self.err_sign=-1
                    cruise=38 if self.approaching else 55
                    chg=int((self.kp*err+self.kd*(err-self.prev_err))/10)
                    self.prev_err=err;self.error10=err
                    self.pwm_l=max(0,min(85,cruise+chg));self.pwm_r=max(0,min(85,cruise-chg))
                    peak=58 if self.low_contrast_next else 94
                    self.ir=[int(max(4,min(100,peak*math.exp(-((i-3.5-err/14.0)**2)/0.95)))) for i in range(8)]
                    self.quality=max(self.ir)
                    dist_after_prev=(self.travel-self.MARKS[self.station-1]+self.LOOP_LEN)%self.LOOP_LEN
                    dist_to_next_after=(self.MARKS[nxt-1]-self.travel+self.LOOP_LEN)%self.LOOP_LEN
                    if self.bar and dist_after_prev>24.0:self.bar=False
                    if not self.bar and (dist_to_next_after<8.0 or self.travel>=self.MARKS[nxt-1] and dist_after_prev>=self._dist(self.station-1,nxt-1)-8.0):
                        if self.bad_marker:self.bad_marker=False;self._fault(5)
                        elif self.drive_ms>=450:
                            seg=self.station-1;hist=self.contrast_hist[seg];hist.append(1 if self.low_contrast_next else 0)
                            if len(hist)>3:hist.pop(0)
                            if sum(hist)>=2:self.flagged_section=seg
                            self.low_contrast_next=False;self.bar=True;self.station=nxt;self.last_patch=self.PATCHES[self.station]
                            self.leg_times[(seg,nxt-1)]=round(self.drive_ms/1000.0,2);self.drive_ms=0.0;self.approaching=False
                            if self.station==self.target:
                                self.travel=self.MARKS[self.station-1];self.arrival_ms=int(time.time()*1000)
                                self.last_brake_ms=34 if self.load_100g else 24;self._hold(3,0)
            else:
                if self.line_lost:self.quality=18;self.ir=[8,10,12,15,14,11,9,8]
                else:
                    self.ir=[int(max(4,min(100,92*math.exp(-((i-3.5)**2)/0.95)))) for i in range(8)]
                    if self.bar and self.station in (1,2,3):
                        for i in range(8):self.ir[i]=max(self.ir[i],82)
                    self.quality=max(self.ir)
                self.error10=0
            return {
                'type':'frame',
                'v':[self.mode,self.station,self.target,self.reason,1 if armed else 0,1 if self.calibrated else 0,self.cm,self.pwm_l,self.pwm_r,self.error10,self.kp,self.ki,self.kd,1 if self._linked(now) else 0,*self.ir],
                'ext':{'seq':self.last_ack,'rev':self.reversals,'app':1 if self.approaching else 0,'q':self.quality,'patch':self.last_patch,'travel':round(self.travel,1),'loop':self.LOOP_LEN,'d12':1 if self.d12_closed else 0,'load':1 if self.load_100g else 0,'flagged':self.flagged_section,'hz':self.display_hz,'rate':self.speed_scale,'delay_ms':self.last_cmd_delay_ms,'brake_ms':self.last_brake_ms,'arrival_ms':self.arrival_ms,'handover_ms':self.handover_ms,'est_leg_s':self.leg_times.get((self.station-1,self.target-1),0) if self.station and self.target else 0,'wifi_drop':self.wifi_drop}
            }

relay=Relay()
sim_agv=SimVirtualAGV()

def recv_ws_frame(sock):
    hdr=sock.recv(2)
    if len(hdr)<2:return None,None
    b1,b2=hdr[0],hdr[1];opcode=b1&0x0F;masked=(b2&0x80)!=0;length=b2&0x7F
    if length==126:
        ext=sock.recv(2)
        if len(ext)<2:return None,None
        length=struct.unpack('!H',ext)[0]
    elif length==127:
        ext=sock.recv(8)
        if len(ext)<8:return None,None
        length=struct.unpack('!Q',ext)[0]
    if length>8192:return None,None
    mask=sock.recv(4) if masked else b''
    data=bytearray()
    while len(data)<length:
        chunk=sock.recv(length-len(data))
        if not chunk:return None,None
        data.extend(chunk)
    if masked:
        for i in range(length):data[i]^=mask[i%4]
    return opcode,bytes(data)

def send_ws_frame(sock,payload,opcode=0x1):
    if isinstance(payload,str):payload=payload.encode('utf-8')
    n=len(payload)
    if n<126:header=bytes([0x80|opcode,n])
    elif n<65536:header=struct.pack('!BBH',0x80|opcode,126,n)
    else:header=struct.pack('!BBQ',0x80|opcode,127,n)
    sock.sendall(header+payload)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def local(self):return self.client_address[0]=='127.0.0.1' and self.headers.get('Host') in ('127.0.0.1:8765','localhost:8765')
    def valid(self):
        host=self.headers.get('Host','')
        if self.local():return True
        if not sharing or not host.endswith(':8765'):return False
        try:
            ip=ipaddress.IPv4Address(host[:-5])
            return ip.is_private and not ip.is_loopback
        except ValueError:return False
    def send(self,status,data=b'',typ='application/json'):
        self.send_response(status)
        for key,val in [('Content-Type',typ),('Content-Length',str(len(data))),('Cache-Control','no-store'),('X-Frame-Options','DENY'),('X-Content-Type-Options','nosniff'),('Referrer-Policy','no-referrer'),('Content-Security-Policy',"default-src 'self'; connect-src 'self' ws://127.0.0.1:8765 ws://localhost:8765 ws://192.168.4.1:81; img-src 'self' data:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")]:
            self.send_header(key,val)
        self.end_headers()
        try:self.wfile.write(data)
        except (BrokenPipeError,ConnectionResetError):pass
    def do_GET(self):
        if not self.valid():return self.send(404)
        if self.path=='/sim/ws' and self.local() and SIM_PAGE and self.headers.get('Upgrade','').lower()=='websocket':
            return self._handle_sim_ws()
        if self.path=='/sim' and self.local() and DEMO_PAGE:
            return self.send(200,DEMO_PAGE,'text/html; charset=utf-8')
        if self.path=='/lab' and self.local() and SIM_PAGE:
            return self.send(200,SIM_PAGE,'text/html; charset=utf-8')
        if self.path not in ('/','/index.html'):return self.send(404)
        config={'role':'phone' if self.local() else 'remote','secret':host_secret if self.local() else '','sharing':sharing}
        if DEMO_PAGE and self.local():config['hasSim']=True
        page=PAGE.replace(b'/*SERVER_CONFIG*/null',json.dumps(config).encode())
        self.send(200,page,'text/html; charset=utf-8')
    def _handle_sim_ws(self):
        origin=self.headers.get('Origin','')
        host=self.headers.get('Host','')
        if origin and origin!='http://'+host:return self.send(403)
        key=self.headers.get('Sec-WebSocket-Key','')
        if not key:return self.send(400)
        accept=base64.b64encode(hashlib.sha1((key+WS_GUID).encode('ascii')).digest()).decode('ascii')
        self.send_response(101,'Switching Protocols')
        self.send_header('Upgrade','websocket')
        self.send_header('Connection','Upgrade')
        self.send_header('Sec-WebSocket-Accept',accept)
        self.end_headers()
        sock=self.connection;sock.settimeout(0.05)
        with sim_agv.lock:
            sim_agv.last_ws_ping=time.monotonic()
            if not sim_agv.wifi_drop:sim_agv.last_beat=time.monotonic()
        try:
            send_ws_frame(sock,json.dumps(sim_agv.step()))
            last_push=0.0
            while True:
                r,_,_=select.select([sock],[],[],0.04)
                if r:
                    op,data=recv_ws_frame(sock)
                    if op is None or op==0x8:break
                    if op==0x9:send_ws_frame(sock,data,0xA);continue
                    if op==0x1:
                        try:msg=json.loads(data.decode('utf-8'))
                        except Exception:continue
                        with sim_agv.lock:
                            if not sim_agv.wifi_drop:sim_agv.last_ws_ping=time.monotonic()
                        t=msg.get('type')
                        if t=='cmd':send_ws_frame(sock,json.dumps(sim_agv.command('TL1 '+str(msg.get('cmd','')),int(msg.get('seq') or 0))))
                        elif t=='sim':sim_agv.apply_sim(msg.get('action',''),msg.get('value'))
                now=time.monotonic()
                period=1.0/max(10,min(20,sim_agv.display_hz))
                if now-last_push>=period:
                    last_push=now;pkt=sim_agv.step()
                    if not pkt['ext']['wifi_drop']:send_ws_frame(sock,json.dumps(pkt))
        except (OSError,BrokenPipeError,ConnectionResetError):pass
    def do_POST(self):
        if not self.valid() or self.headers.get('Origin')!='http://'+self.headers['Host'] or self.headers.get('Content-Type')!='application/json':return self.send(403)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 1<=size<=1536:raise ValueError()
            data=json.loads(self.rfile.read(size))
            if not isinstance(data,dict):raise ValueError()
            with lock:status,result=relay.action(self.path,data,self.local(),time.monotonic())
            self.send(status,json.dumps(result).encode())
        except (TypeError,ValueError,KeyError):self.send(400)

def local_ips():
    ips=[]
    try:
        for info in socket.getaddrinfo(socket.gethostname(),None,socket.AF_INET):
            ip=info[4][0]
            try:
                addr=ipaddress.IPv4Address(ip)
                if addr.is_private and not addr.is_loopback and ip not in ips:ips.append(ip)
            except ValueError:pass
    except Exception:pass
    try:
        s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM);s.connect(('192.0.2.1',80))
        ip=s.getsockname()[0];s.close();addr=ipaddress.IPv4Address(ip)
        if addr.is_private and not addr.is_loopback and ip not in ips:ips.insert(0,ip)
    except Exception:pass
    return ips

if __name__=='__main__':
    flags=argparse.ArgumentParser()
    flags.add_argument('--share',action='store_true',help='Allow pairing on your own private hotspot')
    sharing=flags.parse_args().share
    addr='0.0.0.0' if sharing else '127.0.0.1'
    srv=ThreadingHTTPServer((addr,PORT),Handler)
    print(f'Live Hardware Dashboard (Phone / USB OTG): http://127.0.0.1:{PORT}',flush=True)
    if DEMO_PAGE:print(f'Guided Demo (SIMULATION):                  http://127.0.0.1:{PORT}/sim',flush=True)
    if SIM_PAGE:print(f'Advanced Lab & Virtual WS (SIMULATION):    http://127.0.0.1:{PORT}/lab',flush=True)
    if sharing:
        found=local_ips()
        if found:
            for ip in found:print(f'Remote Pairing (private LAN/hotspot):      http://{ip}:{PORT}',flush=True)
        else:
            print(f'Remote Pairing (private LAN/hotspot):      http://<hotspot gateway>:{PORT}',flush=True)
    try:srv.serve_forever()
    except KeyboardInterrupt:pass
    finally:srv.server_close()
