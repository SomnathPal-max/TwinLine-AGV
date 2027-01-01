# TwinLine AGV

**Team Apex Warcode** · JIS College of Engineering, Kalyani · JISTech 2K27

A browser-based control dashboard, firmware suite, and isolated simulation environment for a three-station (`Parts store` → `Assembly` → `Inspection`) tape-guided automated guided vehicle (AGV).

> **Safety notice:** The live dashboard starts **Offline** with blank readings and motion controls disabled. Keep motor power disconnected and the `D12` enable interlock open until wiring and bench checks pass. Always keep an independent physical motor cut-off switch on `VM` within reach.

---

## Architecture & Modes

TwinLine separates real hardware control from practice/simulation tools so virtual readings and faults can never mix with physical robot commands:

| Deliverable / Route | Purpose | Hardware Required |
|---|---|---|
| **`TwinLine_Live.py`** / **`TwinLine_Live.html`** (`/` on local server) | Real-hardware controller: Android Chrome USB OTG (`CH340/CH341`, `FT232R`, Web Serial), optional private-hotspot pairing (`--share`), or ESP8266 redirect | Arduino Nano (`ATmega328P`) |
| **`TwinLine_Team.py`** (`127.0.0.1:8765`) | Full local workspace server serving Live Control (`/`), Guided Demo (`/sim`), and Advanced Lab (`/lab`) on isolated local routes | Optional |
| **`TwinLine_Demo.html`** (`/sim`) | Disconnected 6-step guided presentation tour with voice captions (`SIMULATION`) | None |
| **`TwinLine_Simulator.html`** (`/lab`) | Advanced virtual AGV lab, 3-lap PID tuning model, fault injection, and `/sim/ws` JSON bridge (`SIMULATION`) | None |
| **`TwinLineESP8266/`** (`http://192.168.4.1`) | Optional NodeMCU 1.0 (`ESP-12E`) SoftAP web + raw-`TL1` WebSocket (`:81`) UART bridge | NodeMCU + level shifter + Nano |

---

## Quick Start

### 1. Guided Presentation Demo (No Hardware)
Open [TwinLine_Demo.html](TwinLine_Demo.html) directly in Chrome or Edge (or run `python TwinLine_Team.py` and open `http://127.0.0.1:8765/sim`).

### 2. Local Full Server (Live Control + Isolated Simulations)
```sh
python TwinLine_Team.py --share
```
- **Robot Control (Hardware-only):** `http://127.0.0.1:8765/`
- **Guided Demo (`SIMULATION`):** `http://127.0.0.1:8765/sim`
- **Advanced Lab (`SIMULATION`):** `http://127.0.0.1:8765/lab`

### 3. Android Phone USB OTG Setup (Primary Hardware Path)
1. Flash [TwinLineNano/TwinLineNano.ino](TwinLineNano/TwinLineNano.ino) to an **Arduino Nano (`ATmega328P`)** via Arduino IDE and confirm `TL1,...` output at `115200` baud.
2. Copy [TwinLine_Live.py](TwinLine_Live.py) to the Android phone's `Download/` folder.
3. In [Termux](https://f-droid.org/packages/com.termux/):
   ```sh
   pkg update
   pkg install python
   termux-setup-storage
   python ~/storage/downloads/TwinLine_Live.py
   ```
   *(Pass `--share` on a private password-protected hotspot to pair a second browser with a one-time 12-character code.)*
4. Connect the Nano via a USB OTG **data** cable (with motor power off and `D12` open), open `http://127.0.0.1:8765` in Android Chrome, and tap **Connect USB OTG**.

### 4. Optional NodeMCU ESP8266 Setup
See Page 5 of [TwinLine_Setup.pdf](TwinLine_Setup.pdf) and [START_HERE.md](START_HERE.md):
1. Install the `esp8266` board core (`NodeMCU 1.0 (ESP-12E Module)`) and `WebSockets` library by Markus Sattler (`Links2004`).
2. Set a unique 12–63 character `AP_PASSWORD` in [TwinLineESP8266/TwinLineESP8266.ino](TwinLineESP8266/TwinLineESP8266.ino) (kept private; blank disables Wi-Fi) and upload with [Bridge.h](TwinLineESP8266/Bridge.h) and [Dashboard.h](TwinLineESP8266/Dashboard.h) disconnected from the Nano.
3. Wire bidirectional 3.3 V / 5 V UART level conversion with shared ground (`Nano D1 TX → 5V→3.3V → ESP D7/GPIO13 RX`, `ESP D8/GPIO15 TX → 3.3V→5V → Nano D0 RX`, keep `GPIO15` low at boot, isolate Nano USB).
4. Join `TwinLine-AGV-AP`, open `http://192.168.4.1/`, and tap **Connect ESP8266**.

---

## Hardware Pinout (`TwinLineNano.ino`)

| Subsystem | Arduino Nano Pins | Notes |
|---|---|---|
| **QTR-8A IR Array** | `A0` – `A7` | Left to right; keep emitters on; dark tape reads higher |
| **TB6612FNG Left Motor** | `D5` (`PWMA`), `D2` (`AIN1`), `D3` (`AIN2`) | Channel A → left N20 geared motor |
| **TB6612FNG Right Motor** | `D6` (`PWMB`), `D4` (`BIN1`), `D7` (`BIN2`) | Channel B → right N20 geared motor |
| **TB6612FNG Standby** | `D8` (`STBY`) | Must default low on reset (remove any fixed high strap) |
| **HC-SR04 Ultrasonic** | `D9` (`TRIG`), `D10` (`ECHO`) | Valid echo ≥ `25 cm` required to run |
| **Motion Interlock** | `D12` → `GND` | Normally open switch; must be observed open after boot before closing |

---

## Repository Contents

- **`TwinLineNano/`** — ATmega328P line-following, marker-counting, obstacle/link-watchdog, and `TL1 #seq` ACK firmware (`TwinLineNano.ino`)
- **`TwinLineESP8266/`** — Optional NodeMCU SoftAP + WebSocket UART bridge (`TwinLineESP8266.ino`, `Bridge.h`, gzipped `Dashboard.h`)
- **`web/`** — Source for the hardware-only live dashboard (`index.html`, `mobile.js`, `transport.js`, `esp.js`, `floor.js`, `live.css`, `mobile.css`, `style.css`, `mark.svg`) and isolated simulator (`web/sim/`)
- **`demo/`** — Source for the disconnected 6-step presentation tour (`index.html`, `demo.js`, `style.css`)
- **`test/`** — C++17 firmware/bridge tests (`control.cpp`, `bridge.cpp`), Node DOM/WebUSB/WebSocket mock tests (`dashboard.cjs`, `wireless.cjs`, `demo.cjs`), and Python relay/isolation tests (`relay.py`, `test_sim_isolation.py`)
- **`server.py` & `pack.cjs`** — Pure-stdlib Python HTTP/relay/sim-WS server and Node packager
- **`guide.json` & `make_guide.py`** — Setup guide source and PDF/Markdown generator ([START_HERE.md](START_HERE.md), [TwinLine_Setup.pdf](TwinLine_Setup.pdf), [TESTS.md](TESTS.md))

---

## Build & Host Verification

Requires **Node.js**, **Python 3**, and a **C++17 compiler** (`g++`).

```powershell
node pack.cjs
node test/demo.cjs
node test/dashboard.cjs
node test/wireless.cjs
python test/relay.py
python test/test_sim_isolation.py
g++ -std=c++17 -Itest test/control.cpp -o control.exe && .\control.exe
g++ -std=c++17 -Itest test/bridge.cpp -o bridge.exe && .\bridge.exe
```

> **Note:** Desktop/host tests use mocked pins, USB transfers, and sockets. Physical USB OTG adapters, QTR-8A calibration, motor direction, braking/coasting distance, and NodeMCU RF links must be verified on real hardware following Page 6 of [TwinLine_Setup.pdf](TwinLine_Setup.pdf) and [TESTS.md](TESTS.md).
