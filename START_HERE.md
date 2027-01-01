# TwinLine AGV | Team edition

Open TwinLine_Demo.html for the guided tour. For the full local app, run `python TwinLine_Team.py` from the extracted kit. Stop the previous TwinLine server on the same device first. Open the following pages on that device.

- [Robot control](http://127.0.0.1:8765/)
- [Guided demo](http://127.0.0.1:8765/sim)
- [Advanced simulation and virtual fault tests](http://127.0.0.1:8765/lab)

Do not navigate away while connected to a real robot. Use the physical cut-off first. Only the robot dashboard is shared remotely. The ESP serves its own hardware-only page.

Both board builds and the physical hardware still require verification. Read TESTS.md before connecting motors.

## 1. Show one delivery

For your teammates • No hardware or installation required

1. **Open the demo** Unzip the kit. Open TwinLine_Demo.html in Chrome or Edge. Look for SIMULATION in the header. The demo cannot connect to the robot.

2. **Choose your presentation style** Lagoon uses dark blue and mint. Sunset uses plum and peach. Daylight works well on a bright projector. Use the expand button for full screen.

3. **Start the story** Turn Voice on and press Start demo. An English voice on your device reads each caption. If speech is unavailable, check the device’s speech settings or use the captions. Try it before presenting offline.

4. **Show the sensors** The eight bars represent the line sensors. A narrow patch means the robot is following tape. Most bars light up together when the robot crosses a wide station stripe.

5. **Explain the stop** The front reading drops to 18 cm. The controller disables drive below 25 cm. The animation acts out an operator checking the lane, clearing the fault and pressing Resume.

6. **Finish at Inspection** Count the two stripes after Parts store. Assembly is first. Inspection is second. The robot stops and the operator confirms handover. Tick Wait after each step for questions, then press Next.

**Try this question** Why can the live map show the last station but not the robot’s exact location? The tape sensors detect markers. They do not measure distance travelled.

[Read-aloud support](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/speak)

## 2. Prepare the Arduino Nano

Do this before using any real connection • Classic 5 V ATmega328P Nano

1. **Keep drive power disconnected** Open D12 before boot. Disconnect ESP signal wires and leave the motor supply off. Preserve your existing firmware source before uploading. Use a physical motor cut-off independent of software.

2. **Install the sketch** In Arduino IDE install Arduino AVR Boards. Open TwinLineNano/TwinLineNano.ino. Select Arduino Nano, the matching ATmega328P processor or old bootloader, and its USB port. Click Verify. Upload only after verification succeeds.

3. **Check communication** In Serial Monitor select 115200 baud. Expect fresh lines beginning TL1, roughly ten times a second. Close Serial Monitor and disconnect the computer before attaching the phone or ESP.

4. **Connect the sensors with power off** QTR-8A analog outputs go to A0 through A7, from the robot’s left to right. Keep emitters on. HC-SR04 TRIG goes to D9 and ECHO to D10. The firmware requires a valid echo.

5. **Connect the driver and interlock** TB6612FNG left PWMA, AIN1, AIN2 go to D5, D2, D3. Right PWMB, BIN1, BIN2 go to D6, D4, D7. STBY goes to D8 and must default low. Connect D12 to GND through a normally open switch.

6. **Check power with a supervisor** Use rated motor power on VM through a fuse and physical cut-off. Use compatible logic power on VCC and a shared ground. Verify stall current and USB current limits. Prevent backfeeding. Never power motors from USB or a Nano pin.

**Pass condition** With the enable switch open and the controller connected, the page shows Disarmed. Do not proceed if the wheels start on boot or a sensor fails to respond.

[Arduino Nano](https://docs.arduino.cc/hardware/nano/)

## 3. Use the attached phone

No ESP needed • Start with the Nano checks on page 2

1. **What to have ready** Use an Android phone with USB host support, current Chrome, a USB OTG adapter and a data cable matching your Nano. Support depends on the phone and USB chip. Leave D0 and D1 free.

2. **Install once** Install Termux from F-Droid. Save TwinLine_Team.py in the phone’s Download folder. Open Termux and run each command separately. Accept the storage permission request.

   ```
   pkg update
   pkg install python
   termux-setup-storage
   ```

3. **Start the local server** Run the line below in Termux. Keep it running. If port 8765 is occupied, stop your previous TwinLine server with Ctrl+C first.

   ```
   python ~/storage/downloads/TwinLine_Team.py
   ```

4. **Connect by cable** With motor power off and D12 open, connect the Nano through OTG. Enable OTG in Android settings if required. Open this address in Chrome on the same phone.

   ```
   http://127.0.0.1:8765
   ```

5. **Choose the board** Select Phone / USB, then Connect USB OTG. Choose the board and grant access. The adapter targets CH340/CH341 and FT232R. Web Serial is another option if your browser offers it.

6. **Check the readings** Wait for Connected. Move a strip of black tape under the array. The bars should respond. Keep the screen awake and Chrome in front. Continue with the bench checks on page 6.

**If nothing connects** Check for a charging-only cable, a missing OTG setting, a locked serial port or an unsupported chip. If the file is missing, try python /sdcard/Download/TwinLine_Team.py in Termux.

[Termux on F-Droid](https://f-droid.org/packages/com.termux/)

## 4. Control from a second device

Mounted phone stays on USB • A second phone or laptop can pair

1. **Start with a working USB connection** Complete pages 2 and 3. Disable motor power, open D12, disconnect the dashboard and stop its server with Ctrl+C. Keep the Nano attached to the Android phone.

2. **Make a private network** Turn on a password-protected hotspot on the mounted phone. Disconnect from shared networks. Start the server again with sharing enabled.

   ```
   python ~/storage/downloads/TwinLine_Team.py --share
   ```

3. **Reconnect the mounted phone** In Chrome reopen the local address below. Connect USB OTG again. Leave this page visible. This is the only phone with a cable to the robot.

   ```
   http://127.0.0.1:8765
   ```

4. **Find the second device’s address** Join the hotspot from your laptop or another phone. In Wi-Fi details find Gateway, or run ipconfig on Windows and read the Wi-Fi Default Gateway. Replace the example IP below with that gateway.

   ```
   http://192.168.43.1:8765
   ```

5. **Pair while stationary** On the mounted phone select Enable pairing. On the second device enter the 12-character code and press Pair device within three minutes. One remote can pair. Setup and fault clearing stay on the mounted phone.

6. **End the session** Stop the robot and cut motor power. Tap Revoke access on the mounted phone, disconnect and stop the server with Ctrl+C. Turn off the hotspot.

**If the page will not open** 127.0.0.1 on the second device points to itself. Check its gateway. Some phones block local clients. Use USB-only mode if needed. Sharing uses plain HTTP on all IPv4 interfaces. Keep it private.

[Android hotspots](https://support.google.com/android/answer/9059108)

## 5. Connect a real NodeMCU

Optional alternative to USB • NodeMCU 1.0 (ESP-12E) • No Termux needed

1. **Prepare the boards separately** Complete page 2. Remove Nano USB and isolate its serial converter from D0 if it can still drive the pin. Keep motors off. In Arduino IDE Preferences add this Additional Boards Manager URL.

   ```
   https://arduino.esp8266.com/stable/package_esp8266com_index.json
   ```

2. **Install the ESP software** Install esp8266 by ESP8266 Community in Boards Manager and WebSockets by Markus Sattler in Library Manager. Select NodeMCU 1.0 (ESP-12E Module). Connect only the ESP board to the computer for upload.

3. **Set your password** Open TwinLineESP8266/TwinLineESP8266.ino with Bridge.h and Dashboard.h alongside it. Enter a unique 12–63 character password inside AP_PASSWORD quotes. A blank password disables Wi-Fi. Verify, upload and unplug. Keep the edited file private.

4. **Wire the serial link with power off** Use a push-pull UART translator with the correct direction on each channel. The sketch uses Serial.swap() at 115200 baud. Share GND. Keep GPIO15 low at boot. Never feed 5 V into ESP inputs.

   ```
   Nano D1 TX  →  5 V to 3.3 V  →  ESP D7 / GPIO13 RX
   Nano D0 RX  ←  3.3 V to 5 V  ←  ESP D8 / GPIO15 TX
   ```

5. **Power up and join the board** After a wiring review, supply each board with its rated regulated power. Leave D12 open. Join TwinLine-AGV-AP from one phone or laptop using your password. Stay connected even if it says No Internet.

6. **Open the ESP page** Use the address below and tap Connect ESP8266. The page opens its own WebSocket on port 81. Check for changing Nano readings before page 6.

   ```
   http://192.168.4.1/
   ```

**If Wi-Fi connects but data is blank** Check UART direction, common ground, the level translator and the matching sketches. Use one controller at a time. Shut off power and disconnect ESP UART before switching to Nano USB.

[ESP8266 setup](https://arduino-esp8266.readthedocs.io/en/latest/installing.html)

## 6. Check before you drive

For all real modes • Closed test area • Supervisor at the cut-off

1. **Calibrate without motor power** With D12 open, tap Calibrate. Sweep all eight sensors over both light floor and dark tape for seven seconds. Each channel needs at least 120 raw counts of contrast. Verify every channel changes.

2. **Set a known station** Place the array over the Parts store stripe, select Parts store, then Set starting station. The one-way order is Parts store, Assembly, Inspection, then back to Parts store. Use wide stripes with at least seven dark channels.

3. **Check clearance and enable** Secure the chassis with both wheels raised and clear of hands. Provide a valid front echo at least 25 cm away and a visible line. After checking the cut-off, close D12 and apply the reviewed motor supply. D12 must have been open since boot.

4. **Test one motion command** Choose a different station. Tap Dispatch twice within five seconds. Verify wheel direction and the Nano reply. Rejected means a condition failed. Unconfirmed means the result is unknown. Check the robot before any retry.

5. **Test each stop separately** With wheels still raised, test Pause, Stop robot, D12 open, line loss, obstacle, no echo and lost connection. For remote mode start from the remote, then drop its link. If drive continues, use the physical cut-off and stop testing.

6. **Recover under supervision** Cut motor power, open D12 and fix the cause. Use Reset stop or Clear fault on the controller. Recheck the station. A separate Resume or Dispatch is required. Verify all stops before any unloaded test on a closed track.

**What the dashboard can prove** The 25 cm threshold is provisional. The wheels can coast after drive cuts out. Measure stopping distance. PWM is a command, not measured speed. Verify the actual station before confirming handover.

[Motor driver guide](https://learn.sparkfun.com/tutorials/tb6612fng-hookup-guide/all)
