# TwinLine | Checks and remaining work

## Using the kit

Extract the ZIP first. For a team presentation open TwinLine_Demo.html in Chrome or Edge. Select Voice on, then press Start demo. Check your device's English speaker output before presenting. The demo uses browser speech synthesis and keeps the spoken text visible. The six steps run locally without a controller. The device may need a voice installed or a network connection for its speech service.

For the full local website, stop the previous server with Ctrl+C. Open a terminal in the extracted folder and run `py TwinLine_Team.py` on Windows or follow page 3 of TwinLine_Setup.pdf for Android. Open [the dashboard](http://127.0.0.1:8765/) on the device running Python and refresh any old tabs. Use Setup guide to see the directions again. A phone cannot access the laptop via its own loopback address.

TwinLine_Live.py and TwinLine_Live.html are the hardware-only build. TwinLine_Simulator.html is the advanced lab. Use the full server's /lab page for the virtual WebSocket. The advanced lab and guided demo cannot send hardware commands. Never leave the live page to present while a robot is moving.

## Software checks passed

- The packaged server returned the controller, guided demo and advanced lab on their three separate routes. The embedded, compressed NodeMCU page matched the live build with the ESP configuration. A simulated remote client was denied access to the local demo.
- Demo logic ran with a mocked DOM, SVG path and speech engine. Tests covered six different spoken lines, pause, replay, step mode, blocked path, clearing the path, switching theme, hiding the page, reduced motion and a device without speech.
- Mock USB and Wi-Fi tests covered CH34x and FT232R, partial data, failed or missing command replies, disconnection and reconnect. Relay tests covered pairing, expiry, stop priority and revocation.
- Desktop C++ tests exercised the actual Nano control logic with simulated pin readings. The trip from Parts store to Inspection stopped for an 18 cm obstacle, waited for Clear and Resume, passed Assembly and stopped at Inspection. Other tests covered the enable switch, line loss, heartbeat loss, no echo, stop lock and handover.
- The bridge tests covered session ownership, filtering commands, stale readings and both accepted and rejected Nano replies.

## Still to verify

- Browser preview timed out here. Check layout and audible speech on the presentation device. If the voice is unavailable, use the captions.
- The local Windows AVR toolchain failed to launch with a DLL relocation error. The ESP8266 platform was missing. The desktop tests do not compile the board-specific drivers. Use Arduino IDE Verify on each sketch before upload. Follow pages 2 and 5 for the relevant board and libraries. Set a private AP password on your own copy before flashing the ESP. Keep credentials out of shared copies.
- Physical USB permissions, serial adapter, hotspot reachability, UART voltage conversion, motor direction, braking distance and sensor calibration remain untested. No phone or robot was connected during testing. Do the checks on page 6 under supervision. Use an independent motor cut-off. Stop if any test fails.
- A position between markers is unknown. The live map identifies the last station and the intended route. Manually confirm the physical starting station after moving or resetting the robot.
- Only use a trusted private hotspot. The relay uses HTTP. Keep the host phone in the foreground. Cut motor power before changing modes or leaving the dashboard.

## Repeat the software checks

Use recent Node.js, Python 3 and a C++17 compiler. Run from the extracted kit folder in PowerShell. Rebuilding with pack.cjs updates both Python files, the HTML outputs and the ESP dashboard header. The optional make_guide.py uses ReportLab and Windows fonts to rebuild the PDF and Markdown from guide.json.

```powershell
node pack.cjs
node test/demo.cjs
node test/dashboard.cjs
node test/wireless.cjs
py test/relay.py
py test/test_sim_isolation.py
g++ -std=c++17 -Itest test/control.cpp -o control.exe
.\control.exe
g++ -std=c++17 -Itest test/bridge.cpp -o bridge.exe
.\bridge.exe
```
