# DryRun (`dryrun-cw`)

A browser-based CW pileup and contest trainer with N1MM-style keystrokes and UI.

**Live Web App:** https://joewww.github.io/dryrun-cw/

> **Independent Project Notice:** **DryRun** is an independent, unofficial N1MM-style UI and keystroke clone for CW contest practice. Its N1MM-style logger, workspace, bandmap, cluster, spectrum, and UBN report engine are original JavaScript code built on top of the public-domain CW/DSP audio engine from [WebMorseRunner](https://github.com/fritzsche/WebMorseRunner). It contains **no code from N1MM Logger+** and has **no affiliation with, endorsement from, or connection to N1MM Logger+ or the N1MM Development Team**.

## About

DryRun runs completely in your browser using the **Web Audio API (`AudioWorklet`)** with no backend server. It combines a procedural Morse Runner-style RF/pileup audio engine with a multi-window N1MM-style contest logger interface so you can drill CW contest operating, ESM, S&P, and function-key muscle memory offline or in the browser.

DryRun is inspired by [Morse Runner by VE3NEA (Alex Shovkoplyas)](https://github.com/VE3NEA/MorseRunner) and **N1MM Logger+**, and builds upon the JavaScript Web Audio/DSP engine originally created by Thomas Fritzsche (DJ1TF) in [WebMorseRunner](https://github.com/fritzsche/WebMorseRunner) (v0.19.1-beta).

## Privacy & Local Storage

DryRun runs completely client-side in your browser. Static files are loaded from the web server on startup, and **no usage data is collected or sent back to any server**.

Settings, customized F-key macros, and window layouts are stored locally in your browser's `localStorage`.

## Supported Contests

Select or start a contest from **File → New Contest...** or by clicking the contest pill in the Entry Window menu bar:

* **CQ WPX CW** (`wpx`) — Exchange: `RST + Serial Number` (`599 001`). Multipliers: WPX prefixes.
* **CQ WW CW** (`cqww`) — Exchange: `RST + CQ Zone` (`599 14`). Multipliers: CQ Zones + DXCC Countries per band. Includes an optional *Auto-fill RX Zone* setting (off by default for pure ear-copy practice).
* **CWOps CWT** (`cwt`) — Exchange: `Name + Member Nr` (using the CWOps roster in `Example_Calls/CWOps.txt` with a built-in fallback roster). Multipliers: unique callsigns.

## Workspace & Windows

The interface uses a floating desktop window manager with a bottom taskbar (**⊞ Fit Windows**, **Auto-Fit** on browser resize, and a live **UTC clock**). Open or toggle windows from the **Window** menu:

* **Entry Window** — Menu bar (`File`, `Edit`, `View`, `Config`, `Window`, `Help`), band selector (`160m`, `80m`, `40m`, `20m`, `15m`, `10m`), VFO frequency readout, **Run** / **S&P** mode switch, **ESM** toggle, TX/RX indicator, **▶ Run Sim** toggle & contest timer, Call Frame (multiplier/dupe status, DXCC entity, worked bands, great-circle bearing and distance), dynamic Call & Exchange inputs, **F1–F12** macro buttons, **WPM / RIT / BW / AF** controls, and status bar.
* **Bandmap** — Vertical frequency scale for the active band showing VFO, passband, RIT offset, and color-coded clickable spots (red = new mult, blue = new QSO, gray = dupe). Supports mouse-wheel tuning, zoom (`+`/`-`), and jumping between unworked spots.
* **Check (Super Check Partial)** — Real-time partial callsign lookup (2+ characters or `?` wildcards like `D?6KVA`) across Master calls (`calls.txt` or CWOps roster), your Log, and live Telnet/Bandmap spots. Includes a **Blind Copy** toggle to hide hints during ear-copy practice.
* **Spectrum Display (Band Scope)** — Real-time RF spectrum and scrolling waterfall (`±6`, `±12`, `±20` kHz spans) with adjustable Gain, hover frequency tooltip, and click-to-QSY.
* **Log** — Top *Worked Before / Callsign Check* lookup pane plus the main contest log showing QSO #, UTC, Call, Freq, Band, Sent/Received exchanges, Multiplier tag, Points, Verification check (`OK`, `CALL`, `NR`, `ZN`, `NAME`, `RST`, `NIL`, `DUP`), and delete button.
* **Score Summary** — Contest-aware multi-band table (QSOs, Points, Multipliers, Verified QSOs), Raw vs. Verified score, Last-10 and Average QSO/hr rates, and a **📊 Report** button.
* **Gray Line** — World map with real-time solar terminator, UTC offset preview slider (`-12h` to `+12h`), clickable spot pins, and great-circle beam path from your QTH to the active callsign.
* **Telnet / DX Cluster** — Simulated RBN / DX Cluster spot feed with *This Band* and *Hide Dupes* filters, spot rate selector (*Slow*, *Normal*, *Fast*, *Contest Burst*), *Pause Feed*, and manual spotting (`Alt+P`).
* **CW Transcript (Practice Monitor)** — Optional window (hidden by default; enable under **Window → CW Transcript (Monitor)**) displaying a chronological log of CW messages sent and received.

## Operating Modes & Workflow

* **Run Mode** — Call CQ (`F1` or `Enter` with ESM enabled), work stations calling on your frequency, and log QSOs.
* **S&P (Search & Pounce) Mode** — Tune with the Bandmap/Spectrum, type a frequency in kHz (e.g. `14032`) in the Call field and press `Enter`, or click a spot in the Bandmap, Spectrum, Cluster, or Gray Line to QSY. Tuning away or clicking a spot automatically switches to S&P.
* **ESM (Enter Sends Message)** — Context-aware `Enter` workflow:
  * **Run**: Empty call → sends `F1` (CQ); Call entered → sends `F5` + `F2` (His Call + Exchange) and advances to exchange; Exchange entered → sends `F3` (TU) and logs the QSO.
  * **S&P**: Call entered → sends `F4` (My Call); Exchange entered → sends `F2` (My Exchange) and logs the QSO.
* **Partial Matches & Live Call Correction** — Stations respond to `?` partial queries and you can edit a callsign in the Entry Window while it is still being transmitted (when the updated portion has not yet been keyed).

## Settings, Band Conditions & Macros

### Simulator & Band Conditions
Open via **Config → Simulator & Band Conditions...** or **⚙ Condx** in the Entry Window:

* **Station & Exchange**: My Callsign, Duration (1–240 min), Band Activity (1–9), My CQ Zone (CQ WW), My CWT Name / Nr, Cut Numbers (`5NN`/`TT1`), and Auto-fill CQ WW Zone.
* **Audio & Receiver**: CW Pitch (300–800 Hz), QSK (Full Break-In), and DX Speed Mode (*Relative to My WPM* or *Custom Min / Max WPM*).
* **Band Conditions**:
  * **QRN** — Electrostatic noise / static crashes
  * **QRM** — Interfering stations
  * **QSB** — Signal fading
  * **Polar Flutter** — Auroral flutter on signals
  * **LIDs** — Simulated operator errors (calling out of turn, keying mistakes, non-599 RST)

### CW Function Key Message Editor
Open via **Config → Change CW Function Key Messages...** or by **right-clicking** any `F1`–`F12` button. Separate **Run** and **S&P** macro banks are stored per contest.

Supported macro tokens:
`{MYCALL}`, `{CALL}` or `!`, `{SENTRSTCUT}`, `{SENTRST}`, `{EXCH}`, `{NR}`, `{MYZONE}`, `{MYNAME}`, `{MYNR}`, `{WIPE}`

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `F1` – `F12` | Send CW function key macro (right-click button to edit) |
| `Enter` | ESM next step (or log QSO when ESM is off) |
| `Ctrl+Enter` / `Meta+Enter` | Log QSO directly (bypass ESM) |
| `Space` | Advance between Call and Exchange fields (auto-fills `599` when applicable) |
| `Tab` / `Shift+Tab` | Move forward / backward through Entry fields |
| `Insert` / `;` | Send His Call + Exchange (`F5` + `F2`) |
| `+` / `'` | Send TU (`F3`) and log QSO |
| `Esc` | Immediately abort CW transmission (and close open menus) |
| `Alt+W` / `F12` | Wipe Entry Window fields |
| `PageUp` / `PageDown` | Increase / decrease CW speed (`±2 WPM`, range 10–60 WPM) |
| `ArrowUp` / `ArrowDown` | Adjust RIT (`±50 Hz`, range `-500` to `+500 Hz`) |
| `Ctrl+ArrowUp` / `Ctrl+ArrowDown` | Jump to previous / next unworked Bandmap spot |
| `Alt+P` | Spot callsign in Entry Window to Cluster / Bandmap |
| `Ctrl+Shift+F` | Fit all open windows to current browser size |
| Type kHz + `Enter` | Type e.g. `14032` or `7025.5` in Call box and press `Enter` to QSY |

## Post-Contest UBN Report & Exports

Click **📊 UBN** (or **File → Post-Contest UBN & Copy Report...**, or let the contest timer complete) to open the **Post-Contest UBN & CW Copy Practice Report**:

* **Copy Accuracy %**, **Raw vs. Verified Score** (with penalty %), and **QSOs/hr & Peak 10-QSO rate**.
* **UBN Error Breakdown**: Clean Copy (`OK`), Busted Callsign, Busted Exchange, Not-In-Log (`NIL`), and Duplicates (`DUP`).
* **QSO Rate & Accuracy Chart** over time.
* **CW Character Confusion Hints**: Highlights your most frequently mis-copied Morse character pairs.
* **Mistake Review Table**: Side-by-side comparison of Logged vs. Actual Sent callsigns and exchanges.

Logs and reports can be exported from the **File** menu or directly from the UBN Report dialog:
* **UBN Report** (`.txt`)
* **Cabrillo 3.0** (`.log`)
* **CSV** (`.csv`)

## Hosting & Running Locally

DryRun is a static ES-module JavaScript application. Because it uses the Web Audio `AudioWorklet` API, it must be served from a **Secure Context** (`https://` or `http://localhost`).

```sh
# Example: serve locally with any static HTTP server
python3 -m http.server 8080
```

Then open `http://localhost:8080` in a modern browser (Chrome, Edge, Firefox, or Safari).

### Running Unit Tests

```sh
npm test
```

## Architecture Overview

The application runs with zero build step using native ES modules split across two execution contexts:

* **Main Thread (`main.js`, `n1mm-app.js`, `ui/`)**
  * `N1mmApp` (`n1mm-app.js`) coordinates simulation state, settings, QSY/band switching, ESM workflow, and message passing to the audio thread.
  * `BandManager` (`band-manager.js`) & `DxCluster` (`cluster.js`) synthesize multi-band CW activity (`160m`–`10m`), RBN/cluster spots, and spectrum waterfall bins.
  * `N1mmLog` (`n1mm-log.js`) & `N1mmMacros` (`n1mm-macros.js`) handle contest scoring, QSO verification, UBN analysis, Cabrillo/CSV/UBN exports, and `F1`–`F12` macro expansion.
  * `ui/` contains the floating window manager (`ui/window-manager.js`, `ui/layout-builder.js`), global keyboard router (`ui/keyboard.js`), HTML escaping helper (`ui/html.js`), and each window/dialog component.
* **Audio Thread (`contest-processor.js`, `contest.js`, `station.js`, `mystation.js`, `dxstation.js`, `dxoperator.js`, `runnerstation.js`, DSP helpers)**
  * `ContestWorkletProcessor` (`contest-processor.js`) runs inside an `AudioWorkletProcessor` at 11,025 Hz.
  * `Contest` (`contest.js`) mixes complex noise, QRN/QRM, QSB/flutter, Run-mode pileup callers (`DxStation`/`DxOperator`), S&P frequency-tuned callers (`RunnerStation`), and `MyStation`, then filters (`MovAvg`), modulates (`Modulator`), and applies AGC (`Volume`).

## License & Disclaimer

This project's source code is released into the public domain under [The Unlicense](LICENSE).

**Disclaimer:** *N1MM+* and *N1MM Logger+* are trademarks/products of the N1MM Development Team. **DryRun** is an independent, unofficial, open-source CW trainer that mimics the UI and keystroke workflow of N1MM Logger+ for practice purposes. It contains no code from N1MM Logger+ and is not affiliated with, endorsed by, or supported by the N1MM Development Team.

## Version History

* **DryRun (`dryrun-cw`) — Initial Release**
  * Multi-window N1MM-style workspace (`Entry`, `Bandmap`, `Check / SCP` with Blind Copy, `Spectrum / Waterfall`, `Log`, `Score Summary`, `Gray Line`, `Telnet / DX Cluster`, and `CW Transcript`) with window fit/auto-fit layout management.
  * Contest support for **CQ WPX CW**, **CQ WW CW**, and **CWOps CWT** with per-contest **Run** and **S&P** `F1`–`F12` macro banks, ESM, and live macro editor.
  * Multi-band S&P (`RunnerStation`) and Run pileup (`DxStation`) simulation over Web Audio `AudioWorklet`.
  * Post-Contest **UBN & CW Copy Practice Report** with character confusion hints, mistake review, and **UBN (.txt)**, **Cabrillo (.log)**, and **CSV (.csv)** exports.

## References

* [WebMorseRunner](https://github.com/fritzsche/WebMorseRunner) (CW/DSP AudioWorklet engine lineage, through v0.19.1-beta) by DJ1TF - Thomas Fritzsche
* [Morse Runner](https://github.com/VE3NEA/MorseRunner) (Windows/Pascal) by VE3NEA - Alex Shovkoplyas
* [Morse Runner Community Edition](https://groups.io/g/MorseRunnerCE)
* [Morse Runner Port](https://github.com/fritzsche/MorseRunner) (Linux/Mac) adapted by DJ1TF - Thomas Fritzsche

## Thanks

Thanks to VE3NEA (Alex Shovkoplyas) for his inspiring work on Morse Runner, and to Thomas (DJ1TF) and all contributors and beta testers of the original WebMorseRunner engine.
