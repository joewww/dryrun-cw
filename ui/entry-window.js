// N1MM+ Entry Window (Menu Bar, Band Selector, Contest-Dynamic Call/Exchange Entry, F1-F12, WPM/RIT/BW)

import { BANDS, formatFreqKhz } from "../band-manager.js"
import { getContestDef } from "../contests.js"

export class EntryWindow {
    constructor(app) {
        this.app = app
        this.root = document.createElement('div')
        this.root.className = 'entry-root'
        this._openMenu = null
        this._activeContestId = null
        this._build()
        this._bindEvents()
    }

    _build() {
        this.root.innerHTML = `
            <div class="menubar" role="menubar">
                <div class="menu-item" data-menu="file">
                    <button type="button" class="menu-trigger">File</button>
                    <div class="menu-dropdown">
                        <button type="button" data-action="new-contest-dlg"><span class="m-lbl">New Contest (WPX / CQ WW / CWT)...</span><span class="m-key"></span></button>
                        <button type="button" data-action="start-stop"><span class="m-lbl">Start / Stop Simulator</span><span class="m-key"></span></button>
                        <button type="button" data-action="open-report"><span class="m-lbl">Post-Contest UBN &amp; Copy Report...</span><span class="m-key"></span></button>
                        <div class="menu-sep"></div>
                        <button type="button" data-action="export-cabrillo"><span class="m-lbl">Export Cabrillo (.log)...</span><span class="m-key"></span></button>
                        <button type="button" data-action="export-csv"><span class="m-lbl">Export CSV (.csv)...</span><span class="m-key"></span></button>
                    </div>
                </div>
                <div class="menu-item" data-menu="edit">
                    <button type="button" class="menu-trigger">Edit</button>
                    <div class="menu-dropdown">
                        <button type="button" data-action="wipe"><span class="m-lbl">Wipe Entry Fields</span><span class="m-key">Alt+W / F12</span></button>
                        <button type="button" data-action="spot-call"><span class="m-lbl">Spot Callsign to Cluster</span><span class="m-key">Alt+P</span></button>
                        <button type="button" data-action="clear-rit"><span class="m-lbl">Clear RIT</span><span class="m-key"></span></button>
                        <div class="menu-sep"></div>
                        <button type="button" data-action="next-spot"><span class="m-lbl">Next Bandmap Spot</span><span class="m-key">Ctrl+Down</span></button>
                        <button type="button" data-action="prev-spot"><span class="m-lbl">Prev Bandmap Spot</span><span class="m-key">Ctrl+Up</span></button>
                    </div>
                </div>
                <div class="menu-item" data-menu="view">
                    <button type="button" class="menu-trigger">View</button>
                    <div class="menu-dropdown">
                        <button type="button" data-action="toggle-esm"><span class="m-check" id="menu-chk-esm">✓</span><span class="m-lbl">Enter Sends Message (ESM)</span><span class="m-key"></span></button>
                        <div class="menu-sep"></div>
                        <button type="button" data-action="reset-layout"><span class="m-lbl">Reset Default Window Layout</span><span class="m-key"></span></button>
                    </div>
                </div>
                <div class="menu-item" data-menu="config">
                    <button type="button" class="menu-trigger">Config</button>
                    <div class="menu-dropdown">
                        <button type="button" data-action="open-settings"><span class="m-lbl">Simulator &amp; Band Conditions...</span><span class="m-key"></span></button>
                        <button type="button" data-action="open-fkeys"><span class="m-lbl">Change CW Function Key Messages...</span><span class="m-key"></span></button>
                        <div class="menu-sep"></div>
                        <button type="button" data-action="toggle-qsk"><span class="m-check" id="menu-chk-qsk"></span><span class="m-lbl">QSK (Full Break-In)</span><span class="m-key"></span></button>
                    </div>
                </div>
                <div class="menu-item" data-menu="window">
                    <button type="button" class="menu-trigger">Window</button>
                    <div class="menu-dropdown" id="window-menu-list">
                        <button type="button" data-win-toggle="log"><span class="m-check">✓</span><span class="m-lbl">Log</span></button>
                        <button type="button" data-win-toggle="score"><span class="m-check">✓</span><span class="m-lbl">Score Summary</span></button>
                        <button type="button" data-win-toggle="bandmap"><span class="m-check">✓</span><span class="m-lbl">Bandmap</span></button>
                        <button type="button" data-win-toggle="check"><span class="m-check">✓</span><span class="m-lbl">Check (Super Check Partial)</span></button>
                        <button type="button" data-win-toggle="spectrum"><span class="m-check">✓</span><span class="m-lbl">Spectrum Display (Band Scope)</span></button>
                        <button type="button" data-win-toggle="cluster"><span class="m-check">✓</span><span class="m-lbl">Telnet / DX Cluster</span></button>
                        <button type="button" data-win-toggle="grayline"><span class="m-check">✓</span><span class="m-lbl">Gray Line</span></button>
                        <div class="menu-sep"></div>
                        <button type="button" data-win-toggle="transcript"><span class="m-check"></span><span class="m-lbl">CW Transcript (Monitor)</span></button>
                        <div class="menu-sep"></div>
                        <button type="button" data-action="fit-windows"><span class="m-lbl">Fit Windows to Screen</span><span class="m-key">Ctrl+Shift+F</span></button>
                        <button type="button" data-action="toggle-autofit"><span class="m-check" id="menu-chk-autofit"></span><span class="m-lbl">Auto-Fit on Browser Resize</span></button>
                        <button type="button" data-action="reset-layout"><span class="m-lbl">Reset Default Window Layout</span></button>
                    </div>
                </div>
                <div class="menu-item" data-menu="help">
                    <button type="button" class="menu-trigger">Help</button>
                    <div class="menu-dropdown">
                        <button type="button" data-action="open-help"><span class="m-lbl">DryRun Quick Guide &amp; Keys</span><span class="m-key"></span></button>
                    </div>
                </div>
                <div class="menubar-right">
                    <button type="button" class="menu-pill" id="btn-contest-pill" title="Switch Contest (WPX / CQ WW / CWT)">CQ WPX</button>
                    <button type="button" class="menu-pill" id="btn-report-pill" title="Post-Contest UBN &amp; CW Copy Report">📊 UBN</button>
                </div>
            </div>

            <div class="entry-main">
                <div class="band-col" id="entry-band-col">
                    <div class="band-col-hdr">CW</div>
                    ${BANDS.map((b) => `<button type="button" class="band-btn" data-band="${b.id}">${b.label}</button>`).join('')}
                </div>

                <div class="entry-center">
                    <div class="entry-top-bar">
                        <div class="vfo-readout" id="entry-vfo" title="Current VFO A frequency (type kHz in Call box + Enter to QSY)">14025.00 CW</div>
                        <div class="mode-radios">
                            <label class="mode-radio"><input type="radio" name="opmode" value="RUN" id="radio-run" checked><span>Run</span></label>
                            <label class="mode-radio"><input type="radio" name="opmode" value="SP" id="radio-sp"><span>S&amp;P</span></label>
                        </div>
                        <label class="esm-toggle" title="Enter Sends Message (N1MM+ workflow)">
                            <input type="checkbox" id="chk-esm" checked><span>ESM</span>
                        </label>
                        <div class="tx-badge" id="entry-tx-badge">RX</div>
                        <div class="sim-controls-inline">
                            <button type="button" class="win-pushbtn sim-run-btn" id="btn-sim-toggle">▶ Run Sim</button>
                            <span class="sim-clock" id="entry-clock">00:00:00</span>
                        </div>
                    </div>

                    <div class="call-frame" id="entry-callframe">
                        <span class="cf-call" id="cf-call">&nbsp;</span>
                        <span class="cf-info" id="cf-info">Press ▶ Run Sim or F1 to begin</span>
                        <span class="cf-badge" id="cf-badge"></span>
                    </div>

                    <div class="entry-inputs-row">
                        <div class="field-group field-call">
                            <label for="in-call">Call</label>
                            <input id="in-call" type="text" autocomplete="off" spellcheck="false" maxlength="14" />
                        </div>
                        <div class="field-group field-rst" id="grp-snt">
                            <label for="in-snt">Snt</label>
                            <input id="in-snt" type="text" autocomplete="off" maxlength="3" value="599" />
                        </div>
                        <div class="field-group field-rst" id="grp-rcv">
                            <label for="in-rcv">Rcv</label>
                            <input id="in-rcv" type="text" autocomplete="off" maxlength="3" value="599" />
                        </div>
                        <div class="field-group field-ex1" id="grp-ex1">
                            <label for="in-ex1" id="lbl-ex1">Nr</label>
                            <input id="in-ex1" type="text" autocomplete="off" spellcheck="false" maxlength="12" />
                        </div>
                        <div class="field-group field-ex2 hidden" id="grp-ex2">
                            <label for="in-ex2" id="lbl-ex2">Nr</label>
                            <input id="in-ex2" type="text" autocomplete="off" spellcheck="false" maxlength="6" />
                        </div>
                        <div class="field-group field-serial" id="grp-next">
                            <label id="lbl-next">Next #</label>
                            <div class="next-serial" id="entry-next-serial">001</div>
                        </div>
                    </div>

                    <div class="fkey-grid" id="entry-fkey-grid">
                        ${Array.from({ length: 12 }, (_, i) => {
                            const key = `F${i + 1}`
                            return `<button type="button" class="fkey-btn" data-fkey="${key}" id="btn-${key}">${key}</button>`
                        }).join('')}
                    </div>

                    <div class="entry-ctrl-bar">
                        <div class="ctrl-item">
                            <label for="in-wpm">WPM</label>
                            <button type="button" class="mini-spin" id="btn-wpm-dn" title="PgDn (-2 WPM)">-</button>
                            <input id="in-wpm" type="number" min="10" max="60" step="1" value="28" />
                            <button type="button" class="mini-spin" id="btn-wpm-up" title="PgUp (+2 WPM)">+</button>
                        </div>
                        <div class="ctrl-item">
                            <label>RIT</label>
                            <button type="button" class="mini-spin" id="btn-rit-dn">-</button>
                            <span class="rit-val" id="entry-rit-val">0</span>
                            <button type="button" class="mini-spin" id="btn-rit-up">+</button>
                            <button type="button" class="mini-clr" id="btn-rit-clr" title="Clear RIT">Clr</button>
                        </div>
                        <div class="ctrl-item">
                            <label for="sel-bw">BW</label>
                            <select id="sel-bw">
                                <option value="100">100</option>
                                <option value="150">150</option>
                                <option value="200">200</option>
                                <option value="250">250</option>
                                <option value="300" selected>300</option>
                                <option value="400">400</option>
                                <option value="500">500</option>
                                <option value="600">600</option>
                            </select>
                        </div>
                        <div class="ctrl-item ctrl-vol">
                            <label for="in-vol">AF</label>
                            <input id="in-vol" type="range" min="0" max="1" step="0.05" value="0.75" />
                        </div>
                        <button type="button" class="win-pushbtn mini-gear" id="btn-open-cfg" title="Simulator &amp; Band Conditions">⚙ Condx</button>
                    </div>
                </div>
            </div>

            <div class="entry-statusbar">
                <span id="entry-status-msg">Ready — Click ▶ Run Sim to start audio</span>
                <span class="sb-right" id="entry-status-right">Pileup: 0 | QSOs: 0 | Score: 0</span>
            </div>
        `

        this.callInput = this.root.querySelector('#in-call')
        this.sntInput = this.root.querySelector('#in-snt')
        this.rcvInput = this.root.querySelector('#in-rcv')
        this.ex1Input = this.root.querySelector('#in-ex1')
        this.ex2Input = this.root.querySelector('#in-ex2')
        this.nrInput = this.ex1Input // alias for primary exchange field
        this.grpSnt = this.root.querySelector('#grp-snt')
        this.grpRcv = this.root.querySelector('#grp-rcv')
        this.grpEx1 = this.root.querySelector('#grp-ex1')
        this.grpEx2 = this.root.querySelector('#grp-ex2')
        this.lblEx1 = this.root.querySelector('#lbl-ex1')
        this.lblEx2 = this.root.querySelector('#lbl-ex2')
        this.lblNext = this.root.querySelector('#lbl-next')
        this.contestPill = this.root.querySelector('#btn-contest-pill')
        this.reportPill = this.root.querySelector('#btn-report-pill')

        this.vfoEl = this.root.querySelector('#entry-vfo')
        this.radioRun = this.root.querySelector('#radio-run')
        this.radioSp = this.root.querySelector('#radio-sp')
        this.chkEsm = this.root.querySelector('#chk-esm')
        this.txBadge = this.root.querySelector('#entry-tx-badge')
        this.simBtn = this.root.querySelector('#btn-sim-toggle')
        this.clockEl = this.root.querySelector('#entry-clock')
        this.cfCallEl = this.root.querySelector('#cf-call')
        this.cfInfoEl = this.root.querySelector('#cf-info')
        this.cfBadgeEl = this.root.querySelector('#cf-badge')
        this.nextSerialEl = this.root.querySelector('#entry-next-serial')
        this.wpmInput = this.root.querySelector('#in-wpm')
        this.ritValEl = this.root.querySelector('#entry-rit-val')
        this.bwSelect = this.root.querySelector('#sel-bw')
        this.volInput = this.root.querySelector('#in-vol')
        this.statusMsgEl = this.root.querySelector('#entry-status-msg')
        this.statusRightEl = this.root.querySelector('#entry-status-right')
    }

    _bindEvents() {
        const menuItems = this.root.querySelectorAll('.menu-item')
        menuItems.forEach((item) => {
            const trigger = item.querySelector('.menu-trigger')
            trigger.addEventListener('click', (e) => {
                e.stopPropagation()
                const id = item.dataset.menu
                if (this._openMenu === id) this.closeMenus()
                else this._setOpenMenu(id)
            })
            trigger.addEventListener('mouseenter', () => {
                if (this._openMenu && this._openMenu !== item.dataset.menu) {
                    this._setOpenMenu(item.dataset.menu)
                }
            })
        })

        document.addEventListener('click', (e) => {
            if (this._openMenu && !e.target.closest('.menubar')) {
                this.closeMenus()
            }
        })

        this.root.querySelectorAll('.menu-dropdown button[data-action]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const action = btn.dataset.action
                this.closeMenus()
                this.app.handleMenuAction(action)
            })
        })

        this.root.querySelectorAll('.menu-dropdown button[data-win-toggle]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const winId = btn.dataset.winToggle
                this.closeMenus()
                this.app.windowManager.toggleVisible(winId)
            })
        })

        this.contestPill.addEventListener('click', () => this.app.handleMenuAction('new-contest-dlg'))
        this.reportPill.addEventListener('click', () => this.app.handleMenuAction('open-report'))

        this.root.querySelectorAll('.band-btn').forEach((btn) => {
            btn.addEventListener('click', () => this.app.selectBand(btn.dataset.band))
        })

        this.radioRun.addEventListener('change', () => {
            if (this.radioRun.checked) this.app.setOpMode('RUN')
        })
        this.radioSp.addEventListener('change', () => {
            if (this.radioSp.checked) this.app.setOpMode('SP')
        })

        this.chkEsm.addEventListener('change', () => {
            this.app.setEsmEnabled(this.chkEsm.checked)
        })

        this.simBtn.addEventListener('click', () => this.app.toggleSim())

        this.root.querySelectorAll('.fkey-btn').forEach((btn) => {
            btn.addEventListener('mousedown', (e) => {
                if (e.button === 0) {
                    e.preventDefault()
                    this.app.triggerFKey(btn.dataset.fkey)
                }
            })
            btn.addEventListener('contextmenu', (e) => {
                e.preventDefault()
                this.app.openMacroEditor()
            })
        })

        this.callInput.addEventListener('input', () => {
            const pos = this.callInput.selectionStart
            this.callInput.value = this.callInput.value.toUpperCase().replace(/[^A-Z0-9/?.]/g, '')
            try { this.callInput.setSelectionRange(pos, pos) } catch { /* ignore */ }
            this.app.onCallInputChanged(this.callInput.value)
        })

        this.ex1Input.addEventListener('input', () => {
            const def = getContestDef(this._activeContestId)
            const f1 = def.fields[0]
            if (f1?.numeric) {
                this.ex1Input.value = this.ex1Input.value.replace(/[^0-9]/g, '')
            } else {
                this.ex1Input.value = this.ex1Input.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
            }
            this.app.onExchangeInputChanged()
        })

        this.ex2Input.addEventListener('input', () => {
            this.ex2Input.value = this.ex2Input.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
            this.app.onExchangeInputChanged()
        })

        this.rcvInput.addEventListener('input', () => {
            this.rcvInput.value = this.rcvInput.value.replace(/[^0-9]/g, '')
        })
        this.sntInput.addEventListener('input', () => {
            this.sntInput.value = this.sntInput.value.replace(/[^0-9]/g, '')
        })

        this.wpmInput.addEventListener('change', () => this.app.setWpm(Number(this.wpmInput.value)))
        this.root.querySelector('#btn-wpm-dn').addEventListener('click', () => this.app.adjustWpm(-2))
        this.root.querySelector('#btn-wpm-up').addEventListener('click', () => this.app.adjustWpm(2))
        this.root.querySelector('#btn-rit-dn').addEventListener('click', () => this.app.adjustRit(-50))
        this.root.querySelector('#btn-rit-up').addEventListener('click', () => this.app.adjustRit(50))
        this.root.querySelector('#btn-rit-clr').addEventListener('click', () => this.app.setRit(0))
        this.bwSelect.addEventListener('change', () => this.app.setBandwidth(Number(this.bwSelect.value)))
        this.volInput.addEventListener('input', () => this.app.setVolume(Number(this.volInput.value)))
        this.root.querySelector('#btn-open-cfg').addEventListener('click', () => this.app.openSettingsDialog())
    }

    configureForContest(contestId) {
        if (this._activeContestId === contestId) return
        this._activeContestId = contestId
        const def = getContestDef(contestId)

        this.contestPill.textContent = def.shortName
        this.grpSnt.classList.toggle('hidden', !def.hasRst)
        this.grpRcv.classList.toggle('hidden', !def.hasRst)

        const f1 = def.fields[0]
        this.lblEx1.textContent = f1.label
        this.ex1Input.maxLength = f1.maxLength
        this.ex1Input.placeholder = f1.placeholder || ''
        this.grpEx1.style.flex = `0 0 ${f1.width}px`
        this.grpEx1.style.width = `${f1.width}px`

        if (def.fields.length > 1) {
            const f2 = def.fields[1]
            this.grpEx2.classList.remove('hidden')
            this.lblEx2.textContent = f2.label
            this.ex2Input.maxLength = f2.maxLength
            this.ex2Input.placeholder = f2.placeholder || ''
            this.grpEx2.style.flex = `0 0 ${f2.width}px`
            this.grpEx2.style.width = `${f2.width}px`
        } else {
            this.grpEx2.classList.add('hidden')
            this.ex2Input.value = ''
        }

        if (contestId === 'wpx') {
            this.lblNext.textContent = 'Next #'
        } else if (contestId === 'cqww') {
            this.lblNext.textContent = 'My Zn'
        } else {
            this.lblNext.textContent = 'My CWT'
        }
    }

    _setOpenMenu(id) {
        this._openMenu = id
        this.root.querySelectorAll('.menu-item').forEach((item) => {
            item.classList.toggle('open', item.dataset.menu === id)
        })
    }

    closeMenus() {
        this._openMenu = null
        this.root.querySelectorAll('.menu-item').forEach((item) => item.classList.remove('open'))
    }

    focusCall() {
        this.callInput.focus()
    }

    focusFirstExchange() {
        const def = getContestDef(this._activeContestId)
        if (def.hasRst && !this.rcvInput.value.trim()) this.rcvInput.value = '599'
        this.ex1Input.focus()
        this.ex1Input.select()
    }

    focusNextFieldOnSpace() {
        const def = getContestDef(this._activeContestId)
        const active = document.activeElement
        if (def.fields.length === 2) {
            if (active === this.callInput) {
                this.ex1Input.focus()
                this.ex1Input.select()
            } else if (active === this.ex1Input) {
                this.ex2Input.focus()
                this.ex2Input.select()
            } else {
                this.focusCall()
            }
            return
        }
        if (active === this.ex1Input) {
            this.focusCall()
        } else {
            this.focusFirstExchange()
        }
    }

    getLastVisibleInput() {
        const def = getContestDef(this._activeContestId)
        return def.fields.length > 1 ? this.ex2Input : this.ex1Input
    }

    getEntryValues() {
        const def = getContestDef(this._activeContestId)
        const ex1 = this.ex1Input.value.toUpperCase().trim()
        const ex2 = this.ex2Input.value.toUpperCase().trim()
        const exchComplete = def.fields.length > 1 ? Boolean(ex1 && ex2) : Boolean(ex1)
        return {
            call: this.callInput.value.toUpperCase().trim(),
            sntRst: this.sntInput.value.trim() || '599',
            rcvRst: this.rcvInput.value.trim() || '599',
            ex1,
            ex2,
            nr: ex1,
            exchComplete,
        }
    }

    setCallValue(call) {
        this.callInput.value = String(call || '').toUpperCase().trim()
    }

    setEx1Value(val) {
        this.ex1Input.value = String(val || '').toUpperCase().trim()
    }

    wipeFields() {
        this.callInput.value = ''
        this.sntInput.value = '599'
        this.rcvInput.value = '599'
        this.ex1Input.value = ''
        this.ex2Input.value = ''
        this.focusCall()
    }

    updateWindowMenuChecks(windowManager) {
        this.root.querySelectorAll('#window-menu-list button[data-win-toggle]').forEach((btn) => {
            const win = windowManager.windows.get(btn.dataset.winToggle)
            const chk = btn.querySelector('.m-check')
            if (chk) chk.textContent = (win && win.visible) ? '✓' : ''
        })
        const afChk = this.root.querySelector('#menu-chk-autofit')
        if (afChk) afChk.textContent = windowManager.autoFit ? '✓' : ''
    }

    render({
        contestId,
        bandId,
        vfoHz,
        opMode,
        esmEnabled,
        running,
        txActive,
        clockText,
        nextSerial,
        myZone,
        myName,
        myNr,
        wpm,
        rit,
        bandwidth,
        volume,
        qsk,
        myCall,
        macros,
        esmHighlightKeys,
        callFrame,
        statusMsg,
        pileupCount,
        qsoCount,
        rawScore,
    }) {
        this.configureForContest(contestId)
        const def = getContestDef(contestId)

        this.root.querySelectorAll('.band-btn').forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.band === bandId)
        })

        this.vfoEl.textContent = `${formatFreqKhz(vfoHz, 2)} CW`
        this.radioRun.checked = opMode === 'RUN'
        this.radioSp.checked = opMode === 'SP'
        this.chkEsm.checked = esmEnabled
        const esmMenuChk = this.root.querySelector('#menu-chk-esm')
        if (esmMenuChk) esmMenuChk.textContent = esmEnabled ? '✓' : ''
        const qskMenuChk = this.root.querySelector('#menu-chk-qsk')
        if (qskMenuChk) qskMenuChk.textContent = qsk ? '✓' : ''

        this.txBadge.textContent = txActive ? 'TX' : 'RX'
        this.txBadge.classList.toggle('tx-on', txActive)

        this.simBtn.textContent = running ? '■ Stop Sim' : '▶ Run Sim'
        this.simBtn.classList.toggle('running', running)

        this.clockEl.textContent = clockText
        if (contestId === 'wpx') {
            this.nextSerialEl.textContent = String(nextSerial).padStart(nextSerial > 999 ? 4 : 3, '0')
        } else if (contestId === 'cqww') {
            this.nextSerialEl.textContent = String(myZone || 14).padStart(2, '0')
        } else {
            this.nextSerialEl.textContent = `${(myName || 'TOM').slice(0, 5)} ${myNr || ''}`.trim()
        }

        if (document.activeElement !== this.wpmInput) this.wpmInput.value = String(wpm)
        this.ritValEl.textContent = rit > 0 ? `+${rit}` : String(rit)
        this.ritValEl.classList.toggle('rit-active', rit !== 0)
        this.bwSelect.value = String(bandwidth)
        this.volInput.value = String(volume)

        const hiSet = new Set(esmEnabled ? (esmHighlightKeys || []) : [])
        for (let i = 1; i <= 12; i++) {
            const key = `F${i}`
            const btn = this.root.querySelector(`#btn-${key}`)
            if (!btn) continue
            btn.textContent = macros.getDisplayLabel(opMode, key, myCall)
            btn.classList.toggle('esm-next', hiSet.has(key))
        }

        this.cfCallEl.className = 'cf-call'
        this.cfBadgeEl.className = 'cf-badge'
        if (callFrame && callFrame.call) {
            this.cfCallEl.textContent = callFrame.call
            if (callFrame.status === 'DUPE') {
                this.cfCallEl.classList.add('status-dupe')
                this.cfBadgeEl.textContent = 'DUPE!'
                this.cfBadgeEl.classList.add('badge-dupe')
            } else if (callFrame.status === 'MULT') {
                this.cfCallEl.classList.add('status-mult')
                this.cfBadgeEl.textContent = callFrame.multDetail || `NEW MULT (${callFrame.prefix})`
                this.cfBadgeEl.classList.add('badge-mult')
            } else if (callFrame.status === 'NEW') {
                this.cfCallEl.classList.add('status-new')
                this.cfBadgeEl.textContent = callFrame.multDetail || `WORKABLE (${callFrame.prefix})`
                this.cfBadgeEl.classList.add('badge-new')
            } else {
                this.cfBadgeEl.textContent = ''
            }
            const parts = []
            if (callFrame.entity) parts.push(callFrame.entity)
            if (callFrame.bearing !== null && callFrame.bearing !== undefined) {
                parts.push(`${callFrame.bearing}° / ${callFrame.distanceKm.toLocaleString()} km`)
            }
            if (callFrame.workedBands?.length) {
                parts.push(`Wkd: ${callFrame.workedBands.join(', ')}`)
            }
            this.cfInfoEl.textContent = parts.join(' • ')
        } else {
            this.cfCallEl.innerHTML = '&nbsp;'
            this.cfBadgeEl.textContent = ''
            this.cfInfoEl.textContent = running
                ? (opMode === 'RUN' ? `${def.name} (RUN) — Press Enter or F1 to call CQ` : `${def.name} (S&P) — Click Bandmap/Cluster/Scope or press Enter/F4`)
                : `${def.name} • Press ▶ Run Sim or F1 to start`
        }

        if (statusMsg) this.statusMsgEl.textContent = statusMsg
        this.statusRightEl.textContent = `Pileup: ${pileupCount} | QSOs: ${qsoCount} | Score: ${rawScore.toLocaleString()}`
    }
}
