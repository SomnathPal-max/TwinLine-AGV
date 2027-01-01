import os,sys
sys.path.insert(0,os.path.dirname(os.path.dirname(__file__)))
import TwinLine_Live as app
import TwinLine_Team as full_app

app.sharing=True
server=app.Relay()
p={'secret':app.host_secret,'tab':'t','frame':[0]*22}
def call(name,body,local,t):return server.action('/'+name,body,local,10+t)
assert call('share',p,False,0)[0]==403
assert call('host',{},True,0)[0]==403
code=call('share',p,True,0)[1]['code']
call('host',p,True,.1)
assert call('pair',{'code':'xxxx'},False,.2)[0]==403
token=call('pair',{'code':code},False,.3)[1]['token']
assert call('pair',{'code':code},False,.31)[0]==403
peer=lambda c,t:call('peer',{'token':token,'cmd':c},False,t)
assert peer('PID 5 0 5',.32)[0]==400
assert peer('GO 2',.35)[0]==200
assert call('host',p,True,.4)[1]['cmd']=='GO 2'
assert not call('host',p,True,.42)[1]['cmd']
peer('STOP',.45);peer('RESUME',.46)
assert call('host',p,True,.5)[1]['cmd']=='STOP'
peer('RESUME',.52)
assert not call('host',p,True,1.15)[1]['cmd']
assert not call('host',p,True,1.5)[1]['active']
call('revoke',p,True,1.65)
assert peer('GO 1',1.7)[0]==403
assert app.PAGE.count(b'/*SERVER_CONFIG*/null')==1
assert app.PAGE==open('TwinLine_Live.html','rb').read()
assert app.SIM_PAGE==b''
print('Pairing, isolation, expiration, command priority and revocation tests passed.')

from io import BytesIO
class Connection:
    def __init__(self, request):
        self.input=BytesIO(request)
        self.output=BytesIO()
    def makefile(self,*args):return self.input
    def sendall(self,b):self.output.write(b)
def page(mod,ip,host,path='/'):
    c=Connection(f'GET {path} HTTP/1.1\r\nHost: {host}:8765\r\n\r\n'.encode())
    mod.Handler(c,(ip,4567),None)
    return c.output.getvalue()
local=page(app,'127.0.0.1','127.0.0.1')
assert b'200 OK' in local and app.host_secret.encode() in local and b'"role": "phone"' in local
remote=page(app,'192.168.43.5','192.168.43.1')
assert b'200 OK' in remote and app.host_secret.encode() not in remote and b'"role": "remote"' in remote
assert b'404 Not Found' in page(app,'192.168.43.5','127.0.0.1')
assert b'404 Not Found' in page(app,'127.0.0.1','127.0.0.1','/sim')
assert b'404 Not Found' in page(app,'127.0.0.1','127.0.0.1','/lab')
assert b'404 Not Found' in page(app,'127.0.0.1','127.0.0.1','/ws')
app.sharing=False
assert b'404 Not Found' in page(app,'192.168.43.5','192.168.43.1')

# Verify TwinLine_Team.py serves Live at / and isolates Guided Demo (/sim) & Advanced Lab (/lab) locally
full_app.sharing=True
assert b'"hasSim": true' in page(full_app,'127.0.0.1','127.0.0.1','/')
assert b'"hasSim"' not in page(full_app,'192.168.43.5','192.168.43.1','/')
assert b'SIMULATION' in page(full_app,'127.0.0.1','127.0.0.1','/sim')
assert b'SIMULATION' in page(full_app,'127.0.0.1','127.0.0.1','/lab')
assert b'404 Not Found' in page(full_app,'192.168.43.5','192.168.43.1','/sim')
assert b'404 Not Found' in page(full_app,'192.168.43.5','192.168.43.1','/lab')
assert b'404 Not Found' in page(full_app,'127.0.0.1','127.0.0.1','/ws')
print('HTTP handler verified in memory for Live, Remote, and isolated local-only /sim and /lab.')
