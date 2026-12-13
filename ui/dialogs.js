// Windows 10/11 Modal Dialogs (New Contest Picker, Simulator & Band Conditions, F-Key Macro Editor, Quick Help, Report) + CW Transcript Window

import { CONTEST_LIST, getContestDef } from "../contests.js"
import { lookupCqZone } from "../prefix-geo.js"
import { ReportDialog } from "./report-dialog.js"
import { escapeHtml } from "./html.js"

export class TranscriptWindow {
    constructor() {
        this.root = document.createElement('div')
        this.root.className = 'transcript-root'
        this.root.innerHTML = `
            <div class="tr-toolbar">
                <span>Live CW Transcript (Practice Monitor)</span>
                <button type="button" class="mini-clr" id="tr-clear">Clear</button>
            </div>
            <textarea id="tr-text" readonly></textarea>
        `
        this.textarea = this.root.querySelector('#tr-text')
        this.root.querySelector('#tr-clear').addEventListener('click', () => this.clear())
    }

    append(line) {
        this.textarea.value += (this.textarea.value ? '\n' : '') + line
        this.textarea.scrollTop = this.textarea.scrollHeight
    }

    clear() {
        this.textarea.value = ''
    }
}

export class DialogController {
    constructor(app) {
        this.app = app
        this.overlay = document.createElement('div')
        this.overlay.className = 'modal-backdrop hidden'
        document.body.appendChild(this.overlay)
        this.reportDialog = new ReportDialog(app, this.overlay)

        this.overlay.addEventListener('click', (e) => {
            if (e.target === this.overlay) this.close()
        })
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !this.overlay.classList.contains('hidden')) {
                e.stopPropagation()
                this.close()
            }
        }, true)
    }

    isOpen() {
        return !this.overlay.classList.contains('hidden')
    }

    close() {
        this.overlay.classList.add('hidden')
        this.overlay.innerHTML = ''
    }

    openReport(report) {
        this.reportDialog.open(report)
    }

    openNewContest(cfg) {
        this.overlay.innerHTML = `
            <div class="win-dialog" style="width: 470px">
                <div class="win-titlebar win-dialog-hdr">
                    <span class="win-icon">🏆</span>
                    <span class="win-title">New Contest Log Setup</span>
                    <div class="win-controls">
                        <button type="button" class="win-btn win-btn-close" data-close>&#10005;</button>
                    </div>
                </div>
                <div class="win-dialog-body">
                    <fieldset class="win-group">
                        <legend>Select CW Contest</legend>
                        <div class="dlg-grid">
                            <label for="nc-contest">Contest Type</label>
                            <select id="nc-contest">
                                ${CONTEST_LIST.map((c) => `<option value="${c.id}" ${cfg.contestId === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
                            </select>
                            <label for="nc-mycall">My Callsign</label>
                            <input id="nc-mycall" type="text" value="${escapeHtml(cfg.myCall)}" maxlength="12" style="text-transform:uppercase" />
                            <label for="nc-dur">Duration (min)</label>
                            <input id="nc-dur" type="number" min="1" max="240" value="${Number(cfg.durationMin) || 60}" />
                        </div>
                    </fieldset>

                    <fieldset class="win-group" id="nc-exch-group">
                        <legend>My Sent Exchange</legend>
                        <div class="dlg-grid" id="nc-exch-wpx">
                            <label>Sent Exchange</label>
                            <div class="dlg-note">5NN + Serial Number (001, 002, ...) • Prefix Mults</div>
                        </div>
                        <div class="dlg-grid hidden" id="nc-exch-cqww">
                            <label for="nc-zone">My CQ Zone (1–40)</label>
                            <input id="nc-zone" type="number" min="1" max="40" value="${Number(cfg.myZone) || lookupCqZone(cfg.myCall)}" />
                            <label for="nc-autozn">Auto-fill RX Zone</label>
                            <label class="dlg-chk-inline"><input id="nc-autozn" type="checkbox" ${cfg.autoFillZone ? 'checked' : ''} /> Leave OFF for pure ear-copy practice</label>
                        </div>
                        <div class="dlg-grid hidden" id="nc-exch-cwt">
                            <label for="nc-name">My Name</label>
                            <input id="nc-name" type="text" value="${escapeHtml(cfg.myName || 'TOM')}" maxlength="12" style="text-transform:uppercase" />
                            <label for="nc-cwt-nr">My CWOps Nr / State</label>
                            <input id="nc-cwt-nr" type="text" value="${escapeHtml(cfg.myNr || '1234')}" maxlength="6" style="text-transform:uppercase" />
                        </div>
                    </fieldset>

                    <div class="dlg-warn">Starting a new contest clears the current log and reloads band stations for the selected contest.</div>
                </div>
                <div class="win-dialog-footer">
                    <button type="button" class="win-pushbtn primary" id="nc-start">Start Contest</button>
                    <button type="button" class="win-pushbtn" data-close>Cancel</button>
                </div>
            </div>
        `
        this.overlay.classList.remove('hidden')

        const sel = this.overlay.querySelector('#nc-contest')
        const syncExch = () => {
            const cid = sel.value
            this.overlay.querySelector('#nc-exch-wpx').classList.toggle('hidden', cid !== 'wpx')
            this.overlay.querySelector('#nc-exch-cqww').classList.toggle('hidden', cid !== 'cqww')
            this.overlay.querySelector('#nc-exch-cwt').classList.toggle('hidden', cid !== 'cwt')
        }
        syncExch()
        sel.addEventListener('change', syncExch)

        this.overlay.querySelector('#nc-mycall').addEventListener('change', (e) => {
            const z = lookupCqZone(e.target.value)
            this.overlay.querySelector('#nc-zone').value = String(z)
        })

        this.overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.close()))
        this.overlay.querySelector('#nc-start').addEventListener('click', () => {
            const contestId = sel.value
            const myCall = this.overlay.querySelector('#nc-mycall').value.toUpperCase().trim() || 'T3ST'
            const durationMin = Math.max(1, Math.min(240, Number(this.overlay.querySelector('#nc-dur').value) || 60))
            const myZone = Math.max(1, Math.min(40, Number(this.overlay.querySelector('#nc-zone').value) || lookupCqZone(myCall)))
            const autoFillZone = this.overlay.querySelector('#nc-autozn').checked
            const myName = this.overlay.querySelector('#nc-name').value.toUpperCase().replace(/[^A-Z]/g, '').trim() || 'TOM'
            const myNr = this.overlay.querySelector('#nc-cwt-nr').value.toUpperCase().replace(/[^A-Z0-9]/g, '').trim() || '1234'
            this.close()
            this.app.startNewContest({ contestId, myCall, durationMin, myZone, autoFillZone, myName, myNr })
        })
    }

    openSettings(cfg) {
        this.overlay.innerHTML = `
            <div class="win-dialog" style="width: 490px">
                <div class="win-titlebar win-dialog-hdr">
                    <span class="win-icon">⚙</span>
                    <span class="win-title">Simulator &amp; Band Conditions (Morse Runner Mode)</span>
                    <div class="win-controls">
                        <button type="button" class="win-btn win-btn-close" data-close>&#10005;</button>
                    </div>
                </div>
                <div class="win-dialog-body">
                    <fieldset class="win-group">
                        <legend>Station &amp; Exchange (${escapeHtml(getContestDef(cfg.contestId).name)})</legend>
                        <div class="dlg-grid">
                            <label for="dlg-mycall">My Callsign</label>
                            <input id="dlg-mycall" type="text" value="${escapeHtml(cfg.myCall)}" maxlength="12" style="text-transform:uppercase" />
                            <label for="dlg-duration">Duration (min)</label>
                            <input id="dlg-duration" type="number" min="1" max="240" value="${Number(cfg.durationMin) || 60}" />
                            <label for="dlg-activity">Band Activity (1-9)</label>
                            <input id="dlg-activity" type="number" min="1" max="9" value="${Number(cfg.activity) || 4}" />
                            <label for="dlg-myzone">My CQ Zone (CQ WW)</label>
                            <input id="dlg-myzone" type="number" min="1" max="40" value="${Number(cfg.myZone) || 14}" />
                            <label for="dlg-cwt-ex">My CWT Name / Nr</label>
                            <div class="dlg-inline">
                                <input id="dlg-myname" type="text" value="${escapeHtml(cfg.myName || 'TOM')}" maxlength="12" style="width:90px;text-transform:uppercase" />
                                <input id="dlg-mynr" type="text" value="${escapeHtml(cfg.myNr || '1234')}" maxlength="6" style="width:72px;text-transform:uppercase" />
                            </div>
                            <label for="dlg-cut">Cut Numbers (5NN/TT1)</label>
                            <input id="dlg-cut" type="checkbox" ${cfg.cutNumbers ? 'checked' : ''} />
                            <label for="dlg-autozn">Auto-fill CQ WW Zone</label>
                            <input id="dlg-autozn" type="checkbox" ${cfg.autoFillZone ? 'checked' : ''} />
                        </div>
                    </fieldset>

                    <fieldset class="win-group">
                        <legend>Audio &amp; Receiver</legend>
                        <div class="dlg-grid">
                            <label for="dlg-pitch">CW Pitch (Hz)</label>
                            <select id="dlg-pitch">
                                ${[300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800].map(
                                    (p) => `<option value="${p}" ${cfg.pitch === p ? 'selected' : ''}>${p} Hz</option>`
                                ).join('')}
                            </select>
                            <label for="dlg-qsk">QSK (Full Break-In)</label>
                            <input id="dlg-qsk" type="checkbox" ${cfg.qsk ? 'checked' : ''} />
                            <label for="dlg-dxwpm">DX Speed Mode</label>
                            <select id="dlg-dxwpm">
                                <option value="standard" ${cfg.dxWpmType === 'standard' ? 'selected' : ''}>Relative to My WPM</option>
                                <option value="individual" ${cfg.dxWpmType === 'individual' ? 'selected' : ''}>Custom Min / Max</option>
                            </select>
                            <label for="dlg-dxmin">DX Min / Max WPM</label>
                            <div class="dlg-inline">
                                <input id="dlg-dxmin" type="number" min="10" max="55" value="${cfg.dxMinWpm}" style="width:62px" />
                                <span>to</span>
                                <input id="dlg-dxmax" type="number" min="12" max="60" value="${cfg.dxMaxWpm}" style="width:62px" />
                            </div>
                        </div>
                    </fieldset>

                    <fieldset class="win-group">
                        <legend>Band Conditions (Propagation &amp; Realism)</legend>
                        <div class="dlg-condx">
                            <label><input id="dlg-qrn" type="checkbox" ${cfg.qrn ? 'checked' : ''}> QRN (Static Crashes)</label>
                            <label><input id="dlg-qrm" type="checkbox" ${cfg.qrm ? 'checked' : ''}> QRM (Interferers)</label>
                            <label><input id="dlg-qsb" type="checkbox" ${cfg.qsb ? 'checked' : ''}> QSB (Fading)</label>
                            <label><input id="dlg-flutter" type="checkbox" ${cfg.flutter ? 'checked' : ''}> Polar Flutter</label>
                            <label><input id="dlg-lids" type="checkbox" ${cfg.lids ? 'checked' : ''}> LIDs (Operator Errors)</label>
                        </div>
                    </fieldset>
                </div>
                <div class="win-dialog-footer">
                    <button type="button" class="win-pushbtn primary" id="dlg-save">OK</button>
                    <button type="button" class="win-pushbtn" data-close>Cancel</button>
                </div>
            </div>
        `
        this.overlay.classList.remove('hidden')
        this.overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.close()))
        this.overlay.querySelector('#dlg-save').addEventListener('click', () => {
            const myCall = this.overlay.querySelector('#dlg-mycall').value.toUpperCase().trim() || 'T3ST'
            const next = {
                myCall,
                durationMin: Math.max(1, Math.min(240, Number(this.overlay.querySelector('#dlg-duration').value) || 60)),
                activity: Math.max(1, Math.min(9, Number(this.overlay.querySelector('#dlg-activity').value) || 4)),
                myZone: Math.max(1, Math.min(40, Number(this.overlay.querySelector('#dlg-myzone').value) || lookupCqZone(myCall))),
                myName: this.overlay.querySelector('#dlg-myname').value.toUpperCase().replace(/[^A-Z]/g, '').trim() || 'TOM',
                myNr: this.overlay.querySelector('#dlg-mynr').value.toUpperCase().replace(/[^A-Z0-9]/g, '').trim() || '1234',
                cutNumbers: this.overlay.querySelector('#dlg-cut').checked,
                autoFillZone: this.overlay.querySelector('#dlg-autozn').checked,
                pitch: Number(this.overlay.querySelector('#dlg-pitch').value) || 500,
                qsk: this.overlay.querySelector('#dlg-qsk').checked,
                dxWpmType: this.overlay.querySelector('#dlg-dxwpm').value,
                dxMinWpm: Math.max(10, Math.min(55, Number(this.overlay.querySelector('#dlg-dxmin').value) || 18)),
                dxMaxWpm: Math.max(12, Math.min(60, Number(this.overlay.querySelector('#dlg-dxmax').value) || 34)),
                qrn: this.overlay.querySelector('#dlg-qrn').checked,
                qrm: this.overlay.querySelector('#dlg-qrm').checked,
                qsb: this.overlay.querySelector('#dlg-qsb').checked,
                flutter: this.overlay.querySelector('#dlg-flutter').checked,
                lids: this.overlay.querySelector('#dlg-lids').checked,
            }
            this.close()
            this.app.applySettings(next)
        })
    }

    openMacroEditor(macros, initialBank = 'RUN') {
        let activeBank = initialBank
        const draft = {
            RUN: macros.banks.RUN.map((x) => ({ ...x })),
            SP: macros.banks.SP.map((x) => ({ ...x })),
        }

        const renderRows = () => {
            const rowsEl = this.overlay.querySelector('#macro-rows')
            rowsEl.innerHTML = draft[activeBank].map((item, idx) => `
                <div class="macro-row">
                    <span class="macro-key">${escapeHtml(item.key)}</span>
                    <input type="text" class="macro-lbl" data-idx="${idx}" value="${escapeHtml(item.label)}" placeholder="Button Label" />
                    <input type="text" class="macro-txt" data-idx="${idx}" value="${escapeHtml(item.macro)}" placeholder="CW Message Macro" />
                </div>
            `).join('')

            rowsEl.querySelectorAll('.macro-lbl').forEach((inp) => {
                inp.addEventListener('input', () => {
                    draft[activeBank][Number(inp.dataset.idx)].label = inp.value
                })
            })
            rowsEl.querySelectorAll('.macro-txt').forEach((inp) => {
                inp.addEventListener('input', () => {
                    draft[activeBank][Number(inp.dataset.idx)].macro = inp.value
                })
            })
        }

        this.overlay.innerHTML = `
            <div class="win-dialog" style="width: 580px">
                <div class="win-titlebar win-dialog-hdr">
                    <span class="win-icon">⌨</span>
                    <span class="win-title">CW Function Key Message Editor (${escapeHtml(getContestDef(macros.contestId).name)})</span>
                    <div class="win-controls">
                        <button type="button" class="win-btn win-btn-close" data-close>&#10005;</button>
                    </div>
                </div>
                <div class="win-dialog-body">
                    <div class="win-tabs macro-tabs">
                        <button type="button" class="win-tab ${activeBank === 'RUN' ? 'active' : ''}" data-bank="RUN">Run Messages (F1–F12)</button>
                        <button type="button" class="win-tab ${activeBank === 'SP' ? 'active' : ''}" data-bank="SP">S&amp;P Messages (F1–F12)</button>
                    </div>
                    <div class="macro-hint">Macros: <code>{MYCALL}</code>, <code>!</code>, <code>{SENTRSTCUT}</code>, <code>{EXCH}</code>, <code>{MYZONE}</code>, <code>{MYNAME}</code>, <code>{MYNR}</code>, <code>{WIPE}</code></div>
                    <div class="macro-rows" id="macro-rows"></div>
                </div>
                <div class="win-dialog-footer">
                    <button type="button" class="win-pushbtn" id="macro-reset" style="margin-right:auto">Reset Defaults</button>
                    <button type="button" class="win-pushbtn primary" id="macro-save">Save</button>
                    <button type="button" class="win-pushbtn" data-close>Cancel</button>
                </div>
            </div>
        `
        this.overlay.classList.remove('hidden')
        renderRows()

        this.overlay.querySelectorAll('.macro-tabs .win-tab').forEach((btn) => {
            btn.addEventListener('click', () => {
                activeBank = btn.dataset.bank
                this.overlay.querySelectorAll('.macro-tabs .win-tab').forEach((t) => t.classList.toggle('active', t === btn))
                renderRows()
            })
        })
        this.overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.close()))
        this.overlay.querySelector('#macro-reset').addEventListener('click', () => {
            macros.resetDefaults()
            draft.RUN = macros.banks.RUN.map((x) => ({ ...x }))
            draft.SP = macros.banks.SP.map((x) => ({ ...x }))
            renderRows()
        })
        this.overlay.querySelector('#macro-save').addEventListener('click', () => {
            macros.banks = draft
            macros.save()
            this.close()
            this.app.renderEntry()
        })
    }

    openHelp() {
        this.overlay.innerHTML = `
            <div class="win-dialog" style="width: 540px">
                <div class="win-titlebar win-dialog-hdr">
                    <span class="win-icon">?</span>
                    <span class="win-title">DryRun — Quick Guide &amp; Keys</span>
                    <div class="win-controls">
                        <button type="button" class="win-btn win-btn-close" data-close>&#10005;</button>
                    </div>
                </div>
                <div class="win-dialog-body help-body">
                    <h4>Contests &amp; Practice Features</h4>
                    <ul>
                        <li><b>Contests (File → New Contest):</b> Practice <b>CQ WPX CW</b> (599 + Serial #), <b>CQ WW CW</b> (599 + CQ Zone), or <b>CWOps CWT</b> (Name + Member # using real CWOps roster).</li>
                        <li><b>Check (Super Check Partial):</b> Type 2+ chars (or <code>?</code> wildcards like <code>D?6KVA</code>) to search 32k+ Master calls, your log, and live spots. Toggle <b>Blind Copy</b> to hide hints while training.</li>
                        <li><b>Post-Contest UBN Report (📊 UBN):</b> View copy accuracy %, busted calls/exchanges side-by-side vs. actual sent CW, rate chart, and top mis-copied Morse character pairs!</li>
                    </ul>
                    <h4>N1MM+ Keyboard Shortcuts</h4>
                    <table class="n1mm-table">
                        <tbody>
                            <tr><td><b>F1 – F12</b></td><td>Send CW function key macro (right-click button to edit)</td></tr>
                            <tr><td><b>Enter (ESM)</b></td><td>Smart next step (Run: CQ → Call+Exch → TU+Log; S&amp;P: MyCall → Exch+Log)</td></tr>
                            <tr><td><b>Ctrl+Enter</b></td><td>Log QSO directly (bypass ESM)</td></tr>
                            <tr><td><b>Space / Tab</b></td><td>Advance between Call and Exchange fields (auto-fills 599 in WPX/CQWW)</td></tr>
                            <tr><td><b>Insert / ;</b></td><td>Send His Call + Exchange (F5 + F2)</td></tr>
                            <tr><td><b>+ / '</b></td><td>Send TU (F3) and log QSO</td></tr>
                            <tr><td><b>Esc</b></td><td>Immediately abort CW transmission</td></tr>
                            <tr><td><b>Alt+W / F12</b></td><td>Wipe Entry Window fields</td></tr>
                            <tr><td><b>PgUp / PgDn</b></td><td>Increase / decrease CW speed (±2 WPM)</td></tr>
                            <tr><td><b>Up / Down</b></td><td>Adjust RIT (±50 Hz)</td></tr>
                            <tr><td><b>Ctrl+Up / Down</b></td><td>Jump to previous / next unworked Bandmap spot</td></tr>
                            <tr><td><b>Alt+P</b></td><td>Spot callsign in Entry Window to Cluster / Bandmap</td></tr>
                            <tr><td><b>Ctrl+Shift+F</b></td><td>Fit all open windows to current browser size</td></tr>
                            <tr><td><b>Type kHz + Enter</b></td><td>Type e.g. <code>14032</code> in Call box &amp; press Enter to QSY</td></tr>
                        </tbody>
                    </table>
                    <p class="dlg-note" style="margin-top:8px">DryRun is an independent open-source CW trainer inspired by Morse Runner and modeled after the N1MM+ UI/keystrokes. It contains no N1MM code and is not affiliated with N1MM Logger+.</p>
                </div>
                <div class="win-dialog-footer">
                    <button type="button" class="win-pushbtn primary" data-close>Close</button>
                </div>
            </div>
        `
        this.overlay.classList.remove('hidden')
        this.overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.close()))
    }
}
