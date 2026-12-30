// Top-level N1MM+ CW Contest Simulator Controller (CQ WPX CW, CQ WW CW, CWOps CWT + SCP + UBN Report)

import { AudioMessage, DEFAULT, RunMode, StationMessage } from "./defaults.js"
import { BandManager, getBandForFreqHz, formatFreqKhz } from "./band-manager.js"
import { DxCluster } from "./cluster.js"
import { N1mmLog } from "./n1mm-log.js"
import { N1mmMacros } from "./n1mm-macros.js"
import { getContestDef, FALLBACK_CWT_ROSTER } from "./contests.js"
import { lookupCallGeo, lookupCqZone, calcGreatCircle } from "./prefix-geo.js"
import { WindowManager } from "./ui/window-manager.js"
import { EntryWindow } from "./ui/entry-window.js"
import { LogWindow } from "./ui/log-window.js"
import { ScoreWindow } from "./ui/score-window.js"
import { BandmapWindow } from "./ui/bandmap-window.js"
import { SpectrumWindow } from "./ui/spectrum-window.js"
import { ClusterWindow } from "./ui/cluster-window.js"
import { GraylineWindow } from "./ui/grayline-window.js"
import { CheckWindow } from "./ui/check-window.js"
import { DialogController, TranscriptWindow } from "./ui/dialogs.js"
import { buildFitLayout } from "./ui/layout-builder.js"
import { bindGlobalKeys } from "./ui/keyboard.js"

const SETTINGS_KEY = 'n1mm_web_settings_v2'
const SESSION_KEY = 'dryrun_cw_session_v1'

const FALLBACK_CALLS = [
    'K1LZ', 'W3LPL', 'N1MM', 'K3LR', 'W1AW', 'AA3B', 'N2NT', 'K1TTT', 'W6YX', 'N6TV',
    'VE3EJ', 'VA2WA', 'VE7CC', 'DL6KVA', 'DJ1TF', 'DK3WW', 'DF1LX', 'G3PJT', 'M0DXR',
    'F5IN', 'F6KOP', 'I2WIJ', 'IK2QEI', 'EA5RS', 'OH2BH', 'OH6BG', 'SM2M', 'LA8OM',
    'PA3AAV', 'ON4UN', 'HB9FAP', 'OE3K', 'OK1RR', 'OM2VL', 'SP2LNW', 'HA1AG', 'YU1AA',
    'LZ9W', 'YO3FRI', 'SV1ENG', 'UA3QPA', 'RA3CO', 'RW0A', 'JA1YPA', 'JH4UYB', 'JR1GSE',
    'HL2WA', 'VK2IA', 'ZL1TM', 'PY2NY', 'LU1FM', 'CE3CT', 'ZS1AN', 'KP4AA', 'KH6LC',
]

function asciiClean(str, allowDigits = true) {
    const base = String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
    return allowDigits ? base.replace(/[^A-Z0-9]/g, '') : base.replace(/[^A-Z]/g, '')
}

export class N1mmApp {
    constructor() {
        this.settings = this._loadSettings()
        this.callPool = [...FALLBACK_CALLS]
        this.cwtRoster = FALLBACK_CWT_ROSTER.map((r) => [...r])
        this.cwtCallPool = this.cwtRoster.map((r) => r[0])

        this.running = false
        this.txActive = false
        this.opMode = 'RUN'
        this.esmEnabled = this.settings.esmEnabled !== false
        this.pileupCount = 0
        this.statusMsg = 'Ready — Click ▶ Run Sim or press F1 to begin'

        // QSO Entry state tracking (for ESM & Run/S&P flow)
        this.callSent = false
        this.nrSent = false
        this.myCallSent = false
        this.prevCallSent = ''
        this.mustAdvance = false
        this.spottedCallFrame = null

        // AudioWorklet state
        this.ctx = null
        this.contestNode = null
        this._startSimPromise = null
        this._runAnchorFreqHz = null
        this._runAnchorBandId = null
        this.startTimeSec = 0
        this.elapsedSec = 0
        this.liveActivity = { tx: false, runners: [], pileup: [] }

        // Core engines
        this.bandManager = new BandManager(() => this.getRandomStationData())
        this.bandManager.setConfig({
            contestId: this.settings.contestId,
            activity: this.settings.activity,
            myWpm: this.settings.wpm,
            dxWpmType: this.settings.dxWpmType,
            dxMinWpm: this.settings.dxMinWpm,
            dxMaxWpm: this.settings.dxMaxWpm,
        })
        this.cluster = new DxCluster(this.bandManager)
        this.log = new N1mmLog(this.settings.myCall, this.settings.contestId)
        this.macros = new N1mmMacros(this.settings.contestId)

        // UI components (initialized in init())
        this.windowManager = null
        this.dialogs = null
        this.entryWin = null
        this.logWin = null
        this.scoreWin = null
        this.bandmapWin = null
        this.checkWin = null
        this.spectrumWin = null
        this.clusterWin = null
        this.graylineWin = null
        this.transcriptWin = null

        this._tickTimer = null
        this._rafId = null
        this._lastSpecDrawMs = 0
        this._lastGraylineDrawMs = 0
    }

    _loadSettings() {
        const defaults = {
            contestId: 'wpx',
            myCall: 'T3ST',
            myZone: 14,
            myName: 'TOM',
            myNr: '1234',
            autoFillZone: false,
            wpm: 28,
            pitch: 500,
            bandwidth: 300,
            volume: 0.75,
            rit: 0,
            qsk: false,
            durationMin: 60,
            activity: 4,
            qrn: false,
            qrm: false,
            qsb: true,
            flutter: false,
            lids: false,
            cutNumbers: true,
            dxWpmType: 'standard',
            dxMinWpm: 18,
            dxMaxWpm: 34,
            esmEnabled: true,
        }
        try {
            const raw = localStorage.getItem(SETTINGS_KEY)
            if (!raw) return defaults
            return { ...defaults, ...JSON.parse(raw) }
        } catch {
            return defaults
        }
    }

    _saveSettings() {
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings))
        } catch {
            // ignore
        }
    }

    _saveSession() {
        try {
            if (this.log.qsos.length === 0 && !(this.elapsedSec > 0)) {
                localStorage.removeItem(SESSION_KEY)
                return
            }
            const payload = {
                version: 1,
                elapsedSec: Math.max(0, Math.floor(this.elapsedSec || 0)),
                bandId: this.bandManager.bandId,
                vfoHz: this.bandManager.vfoHz,
                log: this.log.serialize(),
            }
            localStorage.setItem(SESSION_KEY, JSON.stringify(payload))
            this._lastSessionSaveMs = Date.now()
        } catch {
            // ignore storage errors
        }
    }

    _clearSession() {
        try {
            localStorage.removeItem(SESSION_KEY)
        } catch {
            // ignore
        }
    }

    _restoreSession() {
        try {
            const raw = localStorage.getItem(SESSION_KEY)
            if (!raw) return false
            const saved = JSON.parse(raw)
            if (!saved?.log || saved.log.contestId !== this.settings.contestId) return false
            const hasData = (Array.isArray(saved.log.qsos) && saved.log.qsos.length > 0) || (saved.elapsedSec > 0)
            if (!hasData) return false
            if (!this.log.restore(saved.log)) return false
            if (this.settings.myCall && this.log.myCall !== this.settings.myCall) {
                this.log.setMyCall(this.settings.myCall)
            }
            const maxSec = this.settings.durationMin * 60
            if (Number.isFinite(saved.elapsedSec) && saved.elapsedSec >= 0) {
                this.elapsedSec = Math.min(saved.elapsedSec, maxSec)
            }
            if (saved.bandId && Number.isFinite(saved.vfoHz)) {
                this.bandManager.setVfo(saved.vfoHz, saved.bandId)
            }
            this.bandManager.syncWorkedSet(this.log.workedBandCalls)
            const qsoCount = this.log.qsos.length
            const qsoLabel = `${qsoCount} QSO${qsoCount === 1 ? '' : 's'}`
            if (this.elapsedSec >= maxSec) {
                this.statusMsg = `Restored completed session (${qsoLabel}) — Click 📊 UBN to review or File → New Contest`
            } else {
                this.statusMsg = qsoCount > 0
                    ? `Restored saved session (${qsoLabel}) — Click ▶ Run Sim or press F1 to resume`
                    : 'Restored saved session — Click ▶ Run Sim or press F1 to resume'
            }
            return true
        } catch {
            return false
        }
    }

    async init() {
        await Promise.all([this._loadCallsFile(), this._loadCwtFile()])
        this.bandManager.resetAll()
        this._restoreSession()
        this.cluster.seedInitialSpots()

        const desktopEl = document.getElementById('desktop')
        const taskbarEl = document.getElementById('taskbar')

        this.windowManager = new WindowManager(desktopEl, taskbarEl)
        this.dialogs = new DialogController(this)

        this.entryWin = new EntryWindow(this)
        this.logWin = new LogWindow(this)
        this.scoreWin = new ScoreWindow(this)
        this.bandmapWin = new BandmapWindow(this)
        this.checkWin = new CheckWindow(this)
        this.spectrumWin = new SpectrumWindow(this)
        this.clusterWin = new ClusterWindow(this)
        this.graylineWin = new GraylineWindow(this)
        this.transcriptWin = new TranscriptWindow()

        this._registerWindows()
        this.windowManager.setLayoutBuilder((W, H, visibleIds) => this._buildFitLayout(W, H, visibleIds))
        this._wireEvents()
        this._bindTaskbarControls()
        this._bindGlobalKeys()
        this._renderAll()

        window.addEventListener('beforeunload', () => {
            if (this.log.qsos.length > 0 || this.elapsedSec > 0) {
                this._saveSession()
            }
        })

        // Background tick & spectrum animation loops
        this._tickTimer = window.setInterval(() => this._onTick(), 500)
        const specLoop = (ts) => {
            if (ts - this._lastSpecDrawMs >= 55) {
                this._lastSpecDrawMs = ts
                this._renderSpectrumFrame(ts / 1000)
            }
            this._rafId = window.requestAnimationFrame(specLoop)
        }
        this._rafId = window.requestAnimationFrame(specLoop)

        this.windowManager.focus('entry', false)
        this.entryWin.focusCall()

        window.requestAnimationFrame(() => {
            this.bandmapWin.onResize()
            this.spectrumWin.onResize()
            this.graylineWin.onResize()
            this._renderAll()
        })
    }

    async _loadCallsFile() {
        try {
            const resp = await fetch('calls.txt')
            if (!resp.ok) return
            const txt = await resp.text()
            const parsed = txt
                .split('\n')
                .map((l) => l.trim())
                .filter((l) => l && !l.startsWith('#'))
                .map((l) => l.split(',')[0].trim().toUpperCase())
                .filter((c) => c.length >= 3 && c.length <= 13)
            if (parsed.length > 50) this.callPool = parsed
        } catch {
            // keep FALLBACK_CALLS
        }
    }

    async _loadCwtFile() {
        try {
            const resp = await fetch('Example_Calls/CWOps.txt')
            if (!resp.ok) return
            const txt = await resp.text()
            const roster = []
            for (const rawLine of txt.split('\n')) {
                const line = rawLine.trim()
                if (!line || line.startsWith('#')) continue
                const parts = line.split(',')
                if (parts.length < 3) continue
                const call = parts[0].trim().toUpperCase()
                const name = asciiClean(parts[1], false)
                const nr = asciiClean(parts[2], true)
                if (call.length >= 3 && call.length <= 13 && name.length >= 2 && nr.length >= 1) {
                    roster.push([call, name, nr])
                }
            }
            if (roster.length > 50) {
                this.cwtRoster = roster
                this.cwtCallPool = roster.map((r) => r[0])
            }
        } catch {
            // keep FALLBACK_CWT_ROSTER
        }
    }

    getActiveMasterCalls() {
        return this.settings.contestId === 'cwt' ? this.cwtCallPool : this.callPool
    }

    getRandomStationData() {
        if (this.settings.contestId === 'cwt') {
            const entry = this.cwtRoster[Math.floor(Math.random() * this.cwtRoster.length)]
            return entry ? [entry[0], entry[1], entry[2]] : ['K1LZ', 'KRASSY', '412']
        }
        const call = this.callPool[Math.floor(Math.random() * this.callPool.length)] || 'K1LZ'
        if (this.settings.contestId === 'cqww') {
            const zn = String(lookupCqZone(call)).padStart(2, '0')
            return [call, zn]
        }
        return [call]
    }

    getRandomCall() {
        return this.getRandomStationData()[0]
    }

    _registerWindows() {
        const gap = 6
        const layoutCols = (W, H) => {
            const availW = Math.max(760, W - gap * 4)
            let leftW = Math.max(195, Math.min(265, Math.floor(availW * 0.19)))
            let rightW = Math.max(260, Math.min(430, Math.floor(availW * 0.30)))
            let centerW = availW - leftW - rightW
            if (centerW < 490) {
                const deficit = 490 - centerW
                const takeRight = Math.min(rightW - 230, Math.ceil(deficit * 0.6))
                rightW -= Math.max(0, takeRight)
                const takeLeft = Math.min(leftW - 180, deficit - Math.max(0, takeRight))
                leftW -= Math.max(0, takeLeft)
                centerW = Math.max(380, availW - leftW - rightW)
            }
            const centerX = gap + leftW + gap
            const rightX = centerX + centerW + gap
            return { leftW, centerW, rightW, centerX, rightX, H }
        }

        // 1. Entry Window (Top Center)
        this.windowManager.register({
            id: 'entry',
            title: `DryRun Entry — ${formatFreqKhz(this.bandManager.vfoHz, 2)} CW`,
            icon: '📻',
            closable: false,
            minWidth: 485,
            minHeight: 270,
            contentEl: this.entryWin.root,
            defaultRect: (W, H) => {
                const c = layoutCols(W, H)
                const h = Math.min(290, Math.max(272, Math.floor(H * 0.35)))
                return { x: c.centerX, y: gap, w: c.centerW, h }
            },
        })

        // 2. Bandmap Window (Top Left Column)
        this.windowManager.register({
            id: 'bandmap',
            title: 'Bandmap (20m CW)',
            icon: '📶',
            minWidth: 180,
            minHeight: 220,
            contentEl: this.bandmapWin.root,
            onResize: () => this.bandmapWin.onResize(),
            defaultRect: (W, H) => {
                const c = layoutCols(W, H)
                const h = Math.max(240, Math.floor((H - gap * 3) * 0.62))
                return { x: gap, y: gap, w: c.leftW, h }
            },
        })

        // 3. Check (Super Check Partial / SCP) Window (Bottom Left Column)
        this.windowManager.register({
            id: 'check',
            title: 'Check (Super Check Partial)',
            icon: '🔍',
            minWidth: 180,
            minHeight: 150,
            contentEl: this.checkWin.root,
            defaultRect: (W, H) => {
                const c = layoutCols(W, H)
                const bmH = Math.max(240, Math.floor((H - gap * 3) * 0.62))
                const y = gap + bmH + gap
                return { x: gap, y, w: c.leftW, h: Math.max(150, H - y - gap) }
            },
        })

        // 4. Spectrum Display / Band Scope (Middle Center)
        this.windowManager.register({
            id: 'spectrum',
            title: 'Spectrum Display (Band Scope)',
            icon: '〰',
            minWidth: 320,
            minHeight: 165,
            contentEl: this.spectrumWin.root,
            onResize: () => this.spectrumWin.onResize(),
            defaultRect: (W, H) => {
                const c = layoutCols(W, H)
                const entryH = Math.min(290, Math.max(272, Math.floor(H * 0.35)))
                const h = Math.max(170, Math.floor((H - entryH - gap * 4) * 0.48))
                return { x: c.centerX, y: gap + entryH + gap, w: c.centerW, h }
            },
        })

        // 5. Log Window (Bottom Center)
        this.windowManager.register({
            id: 'log',
            title: 'Log',
            icon: '📋',
            minWidth: 360,
            minHeight: 150,
            contentEl: this.logWin.root,
            defaultRect: (W, H) => {
                const c = layoutCols(W, H)
                const entryH = Math.min(290, Math.max(272, Math.floor(H * 0.35)))
                const specH = Math.max(170, Math.floor((H - entryH - gap * 4) * 0.48))
                const y = gap + entryH + gap + specH + gap
                return { x: c.centerX, y, w: c.centerW, h: Math.max(150, H - y - gap) }
            },
        })

        // 6. Score Summary Window (Top Right)
        this.windowManager.register({
            id: 'score',
            title: 'Score Summary',
            icon: '🏆',
            minWidth: 230,
            minHeight: 235,
            contentEl: this.scoreWin.root,
            defaultRect: (W, H) => {
                const c = layoutCols(W, H)
                const h = Math.min(262, Math.max(238, Math.floor(H * 0.31)))
                return { x: c.rightX, y: gap, w: c.rightW, h }
            },
        })

        // 7. Gray Line Window (Middle Right)
        this.windowManager.register({
            id: 'grayline',
            title: 'Gray Line',
            icon: '🌐',
            minWidth: 230,
            minHeight: 180,
            contentEl: this.graylineWin.root,
            onResize: () => this.graylineWin.onResize(),
            defaultRect: (W, H) => {
                const c = layoutCols(W, H)
                const scH = Math.min(262, Math.max(238, Math.floor(H * 0.31)))
                const h = Math.max(185, Math.floor((H - scH - gap * 4) * 0.48))
                return { x: c.rightX, y: gap + scH + gap, w: c.rightW, h }
            },
        })

        // 8. Telnet / DX Cluster Window (Bottom Right)
        this.windowManager.register({
            id: 'cluster',
            title: 'Telnet / DX Cluster',
            icon: '📡',
            minWidth: 230,
            minHeight: 150,
            contentEl: this.clusterWin.root,
            defaultRect: (W, H) => {
                const c = layoutCols(W, H)
                const scH = Math.min(262, Math.max(238, Math.floor(H * 0.31)))
                const glH = Math.max(185, Math.floor((H - scH - gap * 4) * 0.48))
                const y = gap + scH + gap + glH + gap
                return { x: c.rightX, y, w: c.rightW, h: Math.max(150, H - y - gap) }
            },
        })

        // 9. Optional CW Transcript Window (hidden by default)
        this.windowManager.register({
            id: 'transcript',
            title: 'CW Transcript (Practice Monitor)',
            icon: '📄',
            visible: false,
            minWidth: 300,
            minHeight: 140,
            contentEl: this.transcriptWin.root,
            defaultRect: (W, H) => ({ x: Math.max(20, Math.floor(W * 0.25)), y: Math.max(20, H - 220), w: 420, h: 190 }),
        })
    }

    _wireEvents() {
        this.windowManager.onChange(() => {
            this.entryWin.updateWindowMenuChecks(this.windowManager)
            const afIn = document.getElementById('chk-taskbar-autofit')
            if (afIn) afIn.checked = this.windowManager.autoFit
        })
        this.log.onChange(() => {
            this.bandManager.syncWorkedSet(this.log.workedBandCalls)
            this._syncWorkletBandStations()
            this._saveSession()
            this.renderLog()
            this.renderScore()
            this.renderBandmap()
            this.renderCheck()
            this.renderCluster()
            this.renderGrayline()
            this.renderEntry()
        })
        this.cluster.onChange(() => {
            this.renderBandmap()
            this.renderCheck()
            this.renderCluster()
            this.renderGrayline()
        })
        this.bandManager.onChange(() => {
            this._syncWorkletBandStations()
            this._updateWindowTitles()
            this.renderBandmap()
            this.renderCheck()
            this.renderCluster()
            this.renderScore()
            this.renderGrayline()
            this.renderEntry()
        })
    }

    _bindTaskbarControls() {
        const fitBtn = document.getElementById('btn-taskbar-fit')
        const afChk = document.getElementById('chk-taskbar-autofit')
        if (fitBtn) {
            fitBtn.addEventListener('click', () => this.fitWindows())
        }
        if (afChk) {
            afChk.checked = this.windowManager.autoFit
            afChk.addEventListener('change', () => {
                this.windowManager.setAutoFit(afChk.checked)
            })
        }
    }

    fitWindows() {
        this.windowManager.fitAllToViewport(true)
        this.statusMsg = 'Fitted all open windows to current browser size'
        this.renderEntry()
    }

    _buildFitLayout(W, H, visibleIds) {
        return buildFitLayout(W, H, visibleIds)
    }

    // ── AudioWorklet & Simulator Lifecycle ──────────────────────────────────

    async toggleSim() {
        if (this.running) this.stopSim()
        else await this.startSim()
    }

    async startSim() {
        if (this.running) return
        if (this._startSimPromise) return this._startSimPromise
        this._startSimPromise = this._startSimImpl()
        try {
            await this._startSimPromise
        } finally {
            this._startSimPromise = null
        }
    }

    async _startSimImpl() {
        if (this.running) return
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)({
                sampleRate: DEFAULT.RATE,
            })
            if (this.ctx.state === 'suspended') {
                await this.ctx.resume()
            }
            await this.ctx.audioWorklet.addModule('contest-processor.js')
            this.contestNode = new AudioWorkletNode(this.ctx, 'contest-processor')
            this.contestNode.port.onmessage = (e) => this._onWorkletMessage(e.data)
            this.contestNode.connect(this.ctx.destination)

            this.running = true
            if (this.opMode === 'RUN') {
                this._runAnchorBandId = this.bandManager.bandId
                this._runAnchorFreqHz = this.bandManager.vfoHz
            }
            this.startTimeSec = this.ctx.currentTime - this.elapsedSec
            this.pileupCount = 0

            this._postAudio({
                type: AudioMessage.start_contest,
                data: this._buildWorkletConfig(),
            })
            this._postAudio({
                type: AudioMessage.update_nr,
                data: this.log.nextSerial,
            })
            this._postAudio({
                type: AudioMessage.set_op_mode,
                data: this.opMode,
            })
            this._syncWorkletBandStations()

            const cDef = getContestDef(this.settings.contestId)
            this.statusMsg = `${cDef.name} running (${this.opMode}) — ${this.bandManager.bandId} ${formatFreqKhz(this.bandManager.vfoHz, 2)} kHz`
            this.renderEntry()
        } catch (err) {
            console.error('Failed to start AudioWorklet:', err)
            try {
                this.contestNode?.disconnect()
                this.ctx?.close()
            } catch {
                // ignore cleanup errors
            }
            this.contestNode = null
            this.ctx = null
            this.statusMsg = `Audio error: ${err.message}`
            this.running = false
            this.renderEntry()
        }
    }

    stopSim() {
        if (!this.running) return
        this.running = false
        this.txActive = false
        this.pileupCount = 0
        this.liveActivity = { tx: false, runners: [], pileup: [] }
        try {
            this._postAudio({ type: AudioMessage.stop_contest })
            this.contestNode?.disconnect()
            this.ctx?.close()
        } catch {
            // ignore
        }
        this.contestNode = null
        this.ctx = null
        if (this.log.qsos.length > 0 || this.elapsedSec > 0) {
            this._saveSession()
        }
        this.statusMsg = 'Simulator stopped — click 📊 UBN to review copy accuracy'
        this.renderEntry()
    }

    _buildWorkletConfig() {
        const def = getContestDef(this.settings.contestId)
        const myEx1 = def.id === 'cqww'
            ? String(this.settings.myZone || 14).padStart(2, '0')
            : def.id === 'cwt'
                ? (this.settings.myName || 'TOM')
                : ''
        const myEx2 = def.id === 'cwt' ? (this.settings.myNr || '1234') : ''

        return {
            my_call: this.settings.myCall,
            volume: this.settings.volume,
            wpm: this.settings.wpm,
            pitch: this.settings.pitch,
            rx_bandwidth: this.settings.bandwidth,
            time: this.settings.durationMin,
            qsk: this.settings.qsk,
            rit: this.settings.rit,
            contest_id: def.id,
            runmode: RunMode.Pileup,
            activity: this.settings.activity,
            qrn: this.settings.qrn,
            qrm: this.settings.qrm,
            qsb: this.settings.qsb,
            flutter: this.settings.flutter,
            lids: this.settings.lids,
            max_dx: 0,
            min_dx: 0,
            dx_wpm_type: this.settings.dxWpmType,
            dx_min_wpm: this.settings.dxMinWpm,
            dx_max_wpm: this.settings.dxMaxWpm,
            farnsworth: false,
            farnsworth_eff_wpm: 15,
            contest_start_offset_min: 0,
            contest: {
                [def.id]: { exchange1: myEx1, exchange2: myEx2 },
            },
            active_contest: {
                id: def.id,
                name: def.name,
                runmode: RunMode.Pileup,
                exchange: def.workletExchange,
                exchange_msg: def.exchangeMsg,
                contest_messages: def.contestMessages,
            },
        }
    }

    _postAudio(msg) {
        if (this.contestNode) {
            this.contestNode.port.postMessage(msg)
        }
    }

    _syncWorkletBandStations() {
        if (!this.running) return
        const nearby = this.bandManager.getNearbyStations(2500)
        this._postAudio({
            type: AudioMessage.sync_band_stations,
            data: nearby,
        })
    }

    _onWorkletMessage(msg) {
        const { type, data } = msg
        switch (type) {
            case AudioMessage.request_dx: {
                const calls = []
                for (let i = 0; i < data; i++) {
                    calls.push(this.getRandomStationData())
                }
                this._postAudio({ type: AudioMessage.create_dx, data: calls })
                break
            }
            case AudioMessage.request_qrm:
                this._postAudio({ type: AudioMessage.create_qrm, data: this.getRandomCall() })
                break
            case AudioMessage.abort_sending:
                if (data?.sendHis) this.callSent = false
                if (data?.sendNr) this.nrSent = false
                this.renderEntry()
                break
            case AudioMessage.start_tx:
                this.txActive = true
                this.renderEntry()
                break
            case AudioMessage.stop_tx:
                this.txActive = false
                this.renderEntry()
                break
            case AudioMessage.advance:
                if (this.mustAdvance) {
                    this.mustAdvance = false
                    const vals = this.entryWin.getEntryValues()
                    if (vals.call && !vals.call.includes('?')) {
                        this.entryWin.focusFirstExchange()
                    }
                }
                break
            case AudioMessage.check_log:
                this.log.checkQso(data)
                break
            case AudioMessage.station_worked:
                if (data?.call) {
                    this.bandManager.markWorked(data.call, data.band || this.bandManager.bandId)
                    this._syncWorkletBandStations()
                }
                break
            case AudioMessage.update_pileup:
                this.pileupCount = data || 0
                this.renderEntry()
                break
            case AudioMessage.update_call:
                if (!data) {
                    this.callSent = false
                } else {
                    this.callSent = true
                    this.prevCallSent = this.entryWin.getEntryValues().call
                }
                this.renderEntry()
                break
            case AudioMessage.transcript:
                this.transcriptWin.append(`${this.formatClock(this.elapsedSec)}  ${data}`)
                break
            case AudioMessage.spectrum_activity:
                this.liveActivity = data || { tx: false, runners: [], pileup: [] }
                break
        }
    }

    // ── Radio Tuning, Band Switching, Operating Mode ────────────────────────

    selectBand(bandId) {
        this.bandManager.setBand(bandId)
        if (this.opMode === 'RUN') {
            this._runAnchorBandId = this.bandManager.bandId
            this._runAnchorFreqHz = this.bandManager.vfoHz
        }
        this._onQsyCommon(true)
        this.statusMsg = `Switched to ${bandId} CW (${formatFreqKhz(this.bandManager.vfoHz, 2)} kHz)`
        this.renderEntry()
    }

    qsyTo(freqHz, bandId = null, spottedCall = null, switchToSp = true) {
        const prevFreq = this.bandManager.vfoHz
        const prevBand = this.bandManager.bandId
        const newFreq = this.bandManager.setVfo(freqHz, bandId)
        const movedFar = prevBand !== this.bandManager.bandId || Math.abs(newFreq - prevFreq) > 300

        if (switchToSp && (spottedCall || movedFar)) {
            this.setOpMode('SP', true)
        }
        if (movedFar) {
            this._onQsyCommon(!spottedCall)
        }

        if (spottedCall) {
            const clean = spottedCall.toUpperCase().trim()
            this.spottedCallFrame = clean
            this.entryWin.setCallValue(clean)
            this.entryWin.ex1Input.value = ''
            this.entryWin.ex2Input.value = ''
            this.entryWin.rcvInput.value = '599'
            this.callSent = false
            this.nrSent = false
            this.myCallSent = false
            this.onCallInputChanged(clean)
            this.statusMsg = `QSY to ${clean} on ${formatFreqKhz(newFreq, 2)} kHz (S&P)`
            if (!this.running) this.startSim()
        } else {
            const near = this.bandManager.findStationNearVfo(180)
            this.spottedCallFrame = near ? near.call : null
            this.statusMsg = `Tuned to ${formatFreqKhz(newFreq, 2)} kHz (${this.bandManager.bandId})`
        }

        this.entryWin.focusCall()
        this.renderEntry()
        this.renderGrayline()
    }

    tuneBy(deltaHz) {
        const prev = this.bandManager.vfoHz
        const next = this.bandManager.tuneBy(deltaHz)
        if (next === prev) return

        if (this.opMode === 'RUN') {
            if (this._runAnchorBandId !== this.bandManager.bandId || this._runAnchorFreqHz == null) {
                this._runAnchorBandId = this.bandManager.bandId
                this._runAnchorFreqHz = prev
            }
            if (Math.abs(next - this._runAnchorFreqHz) > 300) {
                this.setOpMode('SP', true)
                this._onQsyCommon(true)
            }
        } else {
            const near = this.bandManager.findStationNearVfo(180)
            const nextFrame = near ? near.call : null
            if (nextFrame !== this.spottedCallFrame) {
                this.spottedCallFrame = nextFrame
                this.myCallSent = false
                this.callSent = false
                this.nrSent = false
            }
        }
        this.statusMsg = `Tuned to ${formatFreqKhz(next, 2)} kHz (${this.bandManager.bandId})`
        this.renderEntry()
    }

    _onQsyCommon(wipe) {
        this.callSent = false
        this.nrSent = false
        this.myCallSent = false
        this.prevCallSent = ''
        if (this.running) {
            this._postAudio({ type: AudioMessage.clear_pileup })
            this._syncWorkletBandStations()
        }
        if (wipe) {
            this.spottedCallFrame = null
            this.entryWin.wipeFields()
            this.logWin.renderSearch([])
            this.renderCheck()
        }
    }

    setOpMode(mode, silent = false) {
        const next = mode === 'SP' ? 'SP' : 'RUN'
        if (this.opMode === next) return
        this.opMode = next
        if (next === 'RUN') {
            this._runAnchorBandId = this.bandManager.bandId
            this._runAnchorFreqHz = this.bandManager.vfoHz
        }
        this.callSent = false
        this.nrSent = false
        this.myCallSent = false
        this._postAudio({ type: AudioMessage.set_op_mode, data: next })
        if (!silent) {
            this.statusMsg = next === 'RUN'
                ? 'Switched to RUN mode — press F1 or Enter to call CQ'
                : 'Switched to S&P mode — tune or click a spot to work stations'
        }
        this.renderEntry()
    }

    jumpSpot(direction) {
        const spots = this.cluster.getBandmapSpots(this.bandManager.bandId)
        const workable = spots.filter((sp) => this.log.getCallStatus(sp.call, sp.band).status !== 'DUPE')
        if (workable.length === 0) {
            this.statusMsg = 'No unworked spots on current band'
            this.renderEntry()
            return
        }
        const vfo = this.bandManager.vfoHz
        let target = null
        if (direction > 0) {
            target = workable.find((sp) => sp.freqHz > vfo + 120) || workable[0]
        } else {
            for (let i = workable.length - 1; i >= 0; i--) {
                if (workable[i].freqHz < vfo - 120) {
                    target = workable[i]
                    break
                }
            }
            if (!target) target = workable[workable.length - 1]
        }
        if (target) {
            this.qsyTo(target.freqHz, target.band, target.call, true)
        }
    }

    spotCallsign(callOverride = null, comment = null) {
        const call = (callOverride || this.entryWin.getEntryValues().call).toUpperCase().trim()
        if (!call || call.length < 3) {
            this.statusMsg = 'Enter a callsign before spotting (Alt+P)'
            this.renderEntry()
            return
        }
        const cmt = comment || getContestDef(this.settings.contestId).shortName
        this.cluster.addManualSpot(call, this.bandManager.vfoHz, this.bandManager.bandId, this.settings.myCall, cmt)
        this.statusMsg = `Spotted ${call} on ${formatFreqKhz(this.bandManager.vfoHz, 1)} kHz`
        this.renderEntry()
    }

    fillCallFromScp(call) {
        const clean = String(call || '').toUpperCase().trim()
        if (!clean) return
        this.entryWin.setCallValue(clean)
        this.onCallInputChanged(clean)
        this.entryWin.focusCall()
    }

    // ── Function Keys, ESM, CW Keying & Logging ─────────────────────────────

    async triggerFKey(keyName) {
        const def = this.macros.getKeyDef(this.opMode, keyName)
        if (!def) return
        const vals = this.entryWin.getEntryValues()

        const expanded = this.macros.expandMacro(def.macro, {
            myCall: this.settings.myCall,
            hisCall: vals.call,
            sntRst: vals.sntRst,
            serial: this.log.nextSerial,
            myZone: this.settings.myZone,
            myName: this.settings.myName,
            myNr: this.settings.myNr,
            cutNumbers: this.settings.cutNumbers,
        })

        if (expanded.action === 'WIPE') {
            this.wipeEntry()
            return
        }
        if (expanded.action !== 'SEND' || !expanded.text) return

        if (keyName === 'F1' && expanded.msgTags.includes(StationMessage.CQ) && this.opMode !== 'RUN') {
            this.setOpMode('RUN', true)
        }

        if (!this.running) {
            await this.startSim()
        }

        if (expanded.msgTags.includes(StationMessage.HisCall)) {
            this.callSent = true
            this.prevCallSent = vals.call
        }
        if (expanded.msgTags.includes(StationMessage.NR)) {
            this.nrSent = true
        }
        if (expanded.msgTags.includes(StationMessage.MyCall) && this.opMode === 'SP') {
            this.myCallSent = true
        }

        this._postAudio({
            type: AudioMessage.send_raw_text,
            data: {
                text: expanded.text,
                msgTags: expanded.msgTags,
                hisCall: expanded.hisCall,
            },
        })
        this.renderEntry()
    }

    async processEnter(forceLogOnly = false) {
        const vals = this.entryWin.getEntryValues()

        // N1MM+ Frequency Entry shortcut: typing e.g. "14032" or "7025.5" in Call box + Enter QSYs
        if (vals.call && /^\d{4,5}(\.\d{1,2})?$/.test(vals.call)) {
            const freqHz = Math.round(parseFloat(vals.call) * 1000)
            const targetBand = getBandForFreqHz(freqHz)
            if (targetBand) {
                this.entryWin.wipeFields()
                this.qsyTo(freqHz, targetBand.id, null, true)
                return
            }
        }

        if (forceLogOnly || !this.esmEnabled) {
            this.logCurrentQso()
            return
        }

        if (!this.running) {
            await this.startSim()
        }

        const st = this.log.getCallStatus(vals.call, this.bandManager.bandId)
        const step = this.macros.getEsmStep({
            opMode: this.opMode,
            call: vals.call,
            exchComplete: vals.exchComplete,
            callSent: this.callSent && vals.call === this.prevCallSent,
            nrSent: this.nrSent,
            myCallSent: this.myCallSent,
            isDupe: st.status === 'DUPE',
        })

        for (const k of step.keys) {
            await this.triggerFKey(k)
        }
        if (step.advanceToNr) {
            this.mustAdvance = true
            this.entryWin.focusFirstExchange()
        }
        if (step.log) {
            this.logCurrentQso()
        }
    }

    _formatMySentExch() {
        if (this.settings.contestId === 'cqww') {
            return `599 ${String(this.settings.myZone || 14).padStart(2, '0')}`
        }
        if (this.settings.contestId === 'cwt') {
            return `${this.settings.myName || 'TOM'} ${this.settings.myNr || '1234'}`
        }
        const s = String(this.log.nextSerial).padStart(this.log.nextSerial > 999 ? 4 : 3, '0')
        return `599 ${s}`
    }

    logCurrentQso() {
        const vals = this.entryWin.getEntryValues()
        if (!vals.call || vals.call.length < 2) return
        if (!vals.exchComplete) {
            const def = getContestDef(this.settings.contestId)
            const missing = def.fields.map((f) => f.label).join(' & ')
            this.statusMsg = `Enter received ${missing} before logging`
            if (!vals.ex1) this.entryWin.focusFirstExchange()
            else this.entryWin.ex2Input.focus()
            this.renderEntry()
            return
        }

        const qso = this.log.addQso({
            call: vals.call,
            band: this.bandManager.bandId,
            freqHz: this.bandManager.vfoHz,
            sntRst: vals.sntRst,
            rcvRst: vals.rcvRst,
            rcvEx1: vals.ex1,
            rcvEx2: vals.ex2,
            sntExch: this._formatMySentExch(),
            clockSec: this.elapsedSec,
            opMode: this.opMode,
        })

        if (qso) {
            this._postAudio({ type: AudioMessage.update_nr, data: this.log.nextSerial })
            this.statusMsg = `Logged ${qso.call} (${qso.rcvDisplay}) — ${qso.isDupe ? 'DUPE' : `${qso.pts} pts${qso.isMult ? ' NEW MULT!' : ''}`}`
            this.wipeEntry(true)
        }
    }

    wipeEntry(keepStatus = false) {
        this.entryWin.wipeFields()
        this.callSent = false
        this.nrSent = false
        this.myCallSent = false
        this.prevCallSent = ''
        this.mustAdvance = false
        this.spottedCallFrame = null
        this.logWin.renderSearch([])
        if (!keepStatus) this.statusMsg = 'Entry fields wiped'
        this.renderEntry()
        this.renderCheck()
        this.renderGrayline()
    }

    abortTx() {
        this._postAudio({ type: AudioMessage.abort_sending, data: '' })
        this.statusMsg = 'TX aborted (Esc)'
        this.renderEntry()
    }

    editQso(id, updates) {
        const qso = this.log.editQso(id, updates)
        if (!qso) return false
        const rowNum = this.log.qsos.indexOf(qso) + 1
        this.statusMsg = `Updated QSO #${rowNum}: ${qso.call} (${qso.rcvDisplay})`
        this.renderEntry()
        return true
    }

    deleteQso(id) {
        this.log.deleteQso(id)
        this._postAudio({ type: AudioMessage.update_nr, data: this.log.nextSerial })
    }

    onCallInputChanged(val) {
        if (!val) {
            this.callSent = false
            this.nrSent = false
            this.prevCallSent = ''
        } else if (val !== this.prevCallSent) {
            this.callSent = false
        }
        this.myCallSent = false
        if (this.txActive && this.running) {
            this._postAudio({ type: AudioMessage.update_call, data: val })
        }
        // Optional CQ WW auto-fill zone (OFF by default for CW ear-copy practice)
        if (this.settings.contestId === 'cqww' && this.settings.autoFillZone && val.length >= 3 && !val.includes('?')) {
            const z = lookupCqZone(val)
            if (z && !this.entryWin.ex1Input.value) {
                this.entryWin.setEx1Value(String(z).padStart(2, '0'))
            }
        }
        const matches = this.log.searchWorked(val)
        this.logWin.renderSearch(matches)
        this.renderCheck()
        this.renderEntry()
        this.renderGrayline()
    }

    onExchangeInputChanged() {
        this.renderEntry()
    }

    // ── Contests, Reports, Settings & Menu Actions ──────────────────────────

    startNewContest({ contestId, myCall, durationMin, myZone, autoFillZone, myName, myNr }) {
        this.stopSim()
        this.elapsedSec = 0
        Object.assign(this.settings, {
            contestId,
            myCall,
            durationMin,
            myZone,
            autoFillZone,
            myName,
            myNr,
        })
        this._saveSettings()

        this.log.setMyCall(myCall)
        this.log.setContest(contestId)
        this._clearSession()
        this.macros.setContest(contestId)
        this.bandManager.setConfig({
            contestId,
            activity: this.settings.activity,
            myWpm: this.settings.wpm,
            dxWpmType: this.settings.dxWpmType,
            dxMinWpm: this.settings.dxMinWpm,
            dxMaxWpm: this.settings.dxMaxWpm,
        })
        this.bandManager.resetAll()
        this.cluster.seedInitialSpots()
        this.transcriptWin.clear()
        this.wipeEntry(true)

        const def = getContestDef(contestId)
        this.statusMsg = `Started ${def.name} (${durationMin} min) — Press ▶ Run Sim or F1 to begin`
        this.renderAll()
    }

    openPostContestReport() {
        const report = this.log.buildUbnReport(this.elapsedSec, this.settings.wpm)
        this.dialogs.openReport(report)
    }

    exportUbnReport(report) {
        const def = getContestDef(this.settings.contestId)
        const text = this.log.exportUbnText(report)
        this._downloadText(`${this.settings.myCall}_${def.cabrilloName}_UBN.txt`, text)
    }

    setWpm(wpm) {
        const clamped = Math.max(10, Math.min(60, Math.round(wpm)))
        this.settings.wpm = clamped
        this._saveSettings()
        this.bandManager.setConfig({ myWpm: clamped })
        this._pushAudioConfig()
        this.renderEntry()
    }

    adjustWpm(delta) {
        this.setWpm(this.settings.wpm + delta)
    }

    setRit(rit) {
        const clamped = Math.max(-500, Math.min(500, Math.round(rit / 10) * 10))
        this.settings.rit = clamped
        this._saveSettings()
        this._pushAudioConfig()
        this.renderEntry()
        this.renderBandmap()
    }

    adjustRit(delta) {
        this.setRit(this.settings.rit + delta)
    }

    setBandwidth(bw) {
        const clamped = Math.max(100, Math.min(600, Number(bw) || 300))
        this.settings.bandwidth = clamped
        this._saveSettings()
        this._pushAudioConfig()
        this.renderEntry()
        this.renderBandmap()
    }

    setVolume(vol) {
        this.settings.volume = Math.max(0, Math.min(1, Number(vol)))
        this._saveSettings()
        this._pushAudioConfig()
    }

    setEsmEnabled(enabled) {
        this.esmEnabled = Boolean(enabled)
        this.settings.esmEnabled = this.esmEnabled
        this._saveSettings()
        this.renderEntry()
    }

    applySettings(next) {
        Object.assign(this.settings, next)
        this._saveSettings()
        this.log.setMyCall(this.settings.myCall)
        this.bandManager.setConfig({
            contestId: this.settings.contestId,
            activity: this.settings.activity,
            myWpm: this.settings.wpm,
            dxWpmType: this.settings.dxWpmType,
            dxMinWpm: this.settings.dxMinWpm,
            dxMaxWpm: this.settings.dxMaxWpm,
        })
        this._pushAudioConfig()
        this.renderAll()
    }

    _pushAudioConfig() {
        if (this.running) {
            this._postAudio({
                type: AudioMessage.config,
                data: this._buildWorkletConfig(),
            })
        }
    }

    openSettingsDialog() {
        this.dialogs.openSettings(this.settings)
    }

    openMacroEditor() {
        this.dialogs.openMacroEditor(this.macros, this.opMode)
    }

    handleMenuAction(action) {
        const def = getContestDef(this.settings.contestId)
        switch (action) {
            case 'new-contest-dlg':
                this.dialogs.openNewContest(this.settings)
                break
            case 'start-stop':
                this.toggleSim()
                break
            case 'open-report':
                this.openPostContestReport()
                break
            case 'export-cabrillo':
                this._downloadText(`${this.settings.myCall}_${def.cabrilloName}.log`, this.log.exportCabrillo())
                break
            case 'export-csv':
                this._downloadText(`${this.settings.myCall}_${def.cabrilloName}.csv`, this.log.exportCsv())
                break
            case 'wipe':
                this.wipeEntry()
                break
            case 'spot-call':
                this.spotCallsign()
                break
            case 'clear-rit':
                this.setRit(0)
                break
            case 'next-spot':
                this.jumpSpot(1)
                break
            case 'prev-spot':
                this.jumpSpot(-1)
                break
            case 'toggle-esm':
                this.setEsmEnabled(!this.esmEnabled)
                break
            case 'toggle-qsk':
                this.settings.qsk = !this.settings.qsk
                this._saveSettings()
                this._pushAudioConfig()
                this.renderEntry()
                break
            case 'open-settings':
                this.openSettingsDialog()
                break
            case 'open-fkeys':
                this.openMacroEditor()
                break
            case 'fit-windows':
                this.fitWindows()
                break
            case 'toggle-autofit':
                this.windowManager.setAutoFit(!this.windowManager.autoFit)
                break
            case 'reset-layout':
                this.windowManager.resetLayout()
                break
            case 'open-help':
                this.dialogs.openHelp()
                break
        }
    }

    _downloadText(filename, content) {
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 5000)
    }

    // ── Keyboard Handling (Authentic N1MM+ Shortcuts) ───────────────────────

    _bindGlobalKeys() {
        bindGlobalKeys(this)
    }

    // ── Periodic Ticks & Renderers ──────────────────────────────────────────

    formatClock(sec) {
        const s = Math.max(0, Math.floor(sec))
        const hh = String(Math.floor(s / 3600)).padStart(2, '0')
        const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
        const ss = String(s % 60).padStart(2, '0')
        return `${hh}:${mm}:${ss}`
    }

    _onTick() {
        const nowMs = Date.now()
        if (this.running && this.ctx) {
            this.elapsedSec = this.ctx.currentTime - this.startTimeSec
            if (this.elapsedSec >= this.settings.durationMin * 60) {
                this.elapsedSec = this.settings.durationMin * 60
                this.stopSim()
                this.statusMsg = `Contest time complete (${this.settings.durationMin} min)!`
                this.openPostContestReport()
            } else if (nowMs - (this._lastSessionSaveMs || 0) >= 5000) {
                this._saveSession()
            }
        }
        this.bandManager.tick(nowMs, this.elapsedSec)
        this.cluster.tick(nowMs)
        this.renderScore()
        this.renderEntry()
        const tbClock = document.getElementById('taskbar-utc')
        if (tbClock) {
            const d = new Date()
            tbClock.textContent = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')} UTC`
        }
        if (nowMs - this._lastGraylineDrawMs > 30000) {
            this._lastGraylineDrawMs = nowMs
            this.renderGrayline()
        }
    }

    _renderSpectrumFrame(nowSec) {
        const win = this.windowManager.windows.get('spectrum')
        if (!win || !win.visible || win.minimized) return
        const spanHz = this.spectrumWin.spanKhz * 1000
        const bins = this.bandManager.getSpectrumBins(
            this.bandManager.vfoHz,
            spanHz,
            320,
            this.running ? this.liveActivity : null,
            this.settings.qrn,
            nowSec
        )
        const spots = this.cluster.getBandmapSpots(this.bandManager.bandId)
        this.spectrumWin.renderFrame({
            bandId: this.bandManager.bandId,
            vfoHz: this.bandManager.vfoHz,
            ritHz: this.settings.rit,
            bandwidthHz: this.settings.bandwidth,
            bins,
            spots,
            log: this.log,
        })
    }

    _updateWindowTitles() {
        const def = getContestDef(this.settings.contestId)
        const freqStr = formatFreqKhz(this.bandManager.vfoHz, 2)
        this.windowManager.setTitle('entry', `DryRun Entry — ${freqStr} CW (${def.shortName})`)
        this.windowManager.setTitle('bandmap', `Bandmap (${this.bandManager.bandId} CW)`)
        this.windowManager.setTitle('log', `Log (${def.name})`)
    }

    _buildCallFrame() {
        const vals = this.entryWin.getEntryValues()
        const displayCall = vals.call || this.spottedCallFrame || ''
        if (!displayCall) return null
        const st = this.log.getCallStatus(displayCall, this.bandManager.bandId)
        const myGeo = lookupCallGeo(this.settings.myCall)
        const dxGeo = lookupCallGeo(displayCall)
        let bearing = null
        let distanceKm = 0
        if (myGeo && dxGeo) {
            const gc = calcGreatCircle(myGeo.lat, myGeo.lon, dxGeo.lat, dxGeo.lon, 4)
            bearing = gc.bearingDeg
            distanceKm = gc.distanceKm
        }
        return {
            call: displayCall,
            status: st.status,
            prefix: st.prefix,
            multDetail: st.multDetail,
            entity: st.entity,
            workedBands: st.workedBands,
            bearing,
            distanceKm,
        }
    }

    renderAll() {
        this._renderAll()
    }

    _renderAll() {
        this._updateWindowTitles()
        this.renderEntry()
        this.renderLog()
        this.renderScore()
        this.renderBandmap()
        this.renderCheck()
        this.renderCluster()
        this.renderGrayline()
        this.entryWin.updateWindowMenuChecks(this.windowManager)
    }

    renderEntry() {
        const vals = this.entryWin.getEntryValues()
        const st = this.log.getCallStatus(vals.call, this.bandManager.bandId)
        const esmStep = this.macros.getEsmStep({
            opMode: this.opMode,
            call: vals.call,
            exchComplete: vals.exchComplete,
            callSent: this.callSent && vals.call === this.prevCallSent,
            nrSent: this.nrSent,
            myCallSent: this.myCallSent,
            isDupe: st.status === 'DUPE',
        })
        this.entryWin.render({
            contestId: this.settings.contestId,
            bandId: this.bandManager.bandId,
            vfoHz: this.bandManager.vfoHz,
            opMode: this.opMode,
            esmEnabled: this.esmEnabled,
            running: this.running,
            txActive: this.txActive,
            clockText: this.formatClock(this.elapsedSec),
            nextSerial: this.log.nextSerial,
            myZone: this.settings.myZone,
            myName: this.settings.myName,
            myNr: this.settings.myNr,
            wpm: this.settings.wpm,
            rit: this.settings.rit,
            bandwidth: this.settings.bandwidth,
            volume: this.settings.volume,
            qsk: this.settings.qsk,
            myCall: this.settings.myCall,
            macros: this.macros,
            esmHighlightKeys: esmStep.highlight,
            callFrame: this._buildCallFrame(),
            statusMsg: this.statusMsg,
            pileupCount: this.pileupCount,
            qsoCount: this.log.rawQsoCount,
            rawScore: this.log.rawScore,
        })
    }

    renderLog() {
        this.logWin.render(this.log.qsos, this.settings.contestId)
        const vals = this.entryWin.getEntryValues()
        this.logWin.renderSearch(this.log.searchWorked(vals.call))
    }

    renderScore() {
        this.scoreWin.render(this.log, this.bandManager.bandId, this.elapsedSec)
    }

    renderBandmap() {
        this.bandmapWin.render({
            bandId: this.bandManager.bandId,
            vfoHz: this.bandManager.vfoHz,
            ritHz: this.settings.rit,
            bandwidthHz: this.settings.bandwidth,
            spots: this.cluster.getBandmapSpots(this.bandManager.bandId),
            log: this.log,
        })
    }

    renderCheck() {
        const vals = this.entryWin.getEntryValues()
        const def = getContestDef(this.settings.contestId)
        this.checkWin.render({
            query: vals.call,
            masterCalls: this.getActiveMasterCalls(),
            log: this.log,
            cluster: this.cluster,
            bandId: this.bandManager.bandId,
            contestName: def.shortName,
        })
    }

    renderCluster() {
        this.clusterWin.render(this.cluster, this.log, this.bandManager.bandId, this.bandManager.vfoHz)
    }

    renderGrayline() {
        const vals = this.entryWin.getEntryValues()
        this.graylineWin.render({
            myCall: this.settings.myCall,
            activeCall: vals.call || this.spottedCallFrame || '',
            bandId: this.bandManager.bandId,
            spots: this.cluster.getTelnetSpots({ currentBandOnly: false }),
            log: this.log,
        })
    }
}
