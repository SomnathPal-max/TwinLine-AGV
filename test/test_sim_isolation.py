import base64, json, os, socket, struct, sys, threading
from http.server import ThreadingHTTPServer

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import TwinLine_Team as app

# 1. Verify TwinLine_Simulator.html isolation markers
sim_html = open('TwinLine_Simulator.html', encoding='utf-8').read()
assert 'SIMULATION' in sim_html and '/sim/ws' in sim_html and 'tl-sim-' in sim_html

# 2. Verify /sim/ws JSON bridge works for localhost while /ws returns 404
srv = ThreadingHTTPServer(('127.0.0.1', 0), app.Handler)
port = srv.server_address[1]
t = threading.Thread(target=srv.serve_forever, daemon=True)
t.start()

try:
    # /ws must NOT exist
    s404 = socket.create_connection(('127.0.0.1', port), timeout=3.0)
    s404.sendall(b"GET /ws HTTP/1.1\r\nHost: 127.0.0.1:8765\r\n\r\n")
    assert b"404 Not Found" in s404.recv(1024)
    s404.close()

    # /sim/ws JSON simulation bridge works
    app.sim_agv.reset_hardware()
    s = socket.create_connection(('127.0.0.1', port), timeout=3.0)
    key = base64.b64encode(os.urandom(16)).decode('ascii')
    req = (
        f"GET /sim/ws HTTP/1.1\r\n"
        f"Host: 127.0.0.1:8765\r\n"
        f"Origin: http://127.0.0.1:8765\r\n"
        f"Upgrade: websocket\r\n"
        f"Connection: Upgrade\r\n"
        f"Sec-WebSocket-Key: {key}\r\n"
        f"Sec-WebSocket-Version: 13\r\n\r\n"
    ).encode('ascii')
    s.sendall(req)
    resp = b''
    while b'\r\n\r\n' not in resp:
        resp += s.recv(1024)
    assert b'101 Switching Protocols' in resp

    def ws_send(obj):
        payload = json.dumps(obj).encode('utf-8')
        mask = os.urandom(4)
        n = len(payload)
        hdr = bytes([0x81, 0x80 | n]) if n < 126 else struct.pack('!BBH', 0x81, 0x80 | 126, n)
        s.sendall(hdr + mask + bytes(payload[i] ^ mask[i % 4] for i in range(n)))

    def ws_recv():
        hdr = s.recv(2)
        n = hdr[1] & 0x7F
        if n == 126:
            n = struct.unpack('!H', s.recv(2))[0]
        buf = bytearray()
        while len(buf) < n:
            buf.extend(s.recv(n - len(buf)))
        return json.loads(buf.decode('utf-8'))

    first = ws_recv()
    assert first['type'] == 'frame' and len(first['v']) == 22

    # Command rejected before D12 armed & calibrated
    ws_send({'type': 'cmd', 'seq': 5, 'cmd': 'GO 2'})
    saw_rej = False
    for _ in range(10):
        m = ws_recv()
        if m.get('type') == 'ack' and m.get('seq') == 5:
            assert m['accepted'] is False
            saw_rej = True
            break
    assert saw_rej

    # Quick ready then accept
    ws_send({'type': 'sim', 'action': 'quick_ready'})
    ws_send({'type': 'cmd', 'seq': 6, 'cmd': 'GO 2'})
    saw_acc = False
    for _ in range(10):
        m = ws_recv()
        if m.get('type') == 'ack' and m.get('seq') == 6:
            assert m['accepted'] is True and m['mode'] == 1 and m['target'] == 2
            saw_acc = True
            break
    assert saw_acc
    s.close()
finally:
    srv.shutdown()
    srv.server_close()

print('Simulation isolation (/sim/ws JSON vs /ws 404) and SimVirtualAGV accept/reject tests passed.')
