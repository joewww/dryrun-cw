// N1MM+ Check Window (Super Check Partial / Master SCP + Log + Telnet/Bandmap Matches)

import { formatFreqKhz } from "../band-manager.js"
import { levenshtein } from "../n1mm-log.js"
import { escapeHtml } from "./html.js"

export class CheckWindow {
    constructor(app) {
        this.app = app
        this.root = document.createElement('div')
        this.root.className = 'check-root'
        this.blindMode = false
        this._lastQuery = ''
        this._build()
        this._bindEvents()
    }

    _build() {
        this.root.innerHTML = `
            <div class="chk-toolbar">
                <span class="chk-db-info" id="chk-db-info">SCP: 0 calls</span>
                <label class="chk-blind-lbl" title="Hide SCP suggestions for pure ear-copy practice">
                    <input type="checkbox" id="chk-blind" /> Blind Copy
                </label>
            </div>
            <div class="chk-panes" id="chk-panes">
                <div class="chk-pane chk-pane-master">
                    <div class="chk-pane-hdr">Master (SCP) <span id="chk-master-cnt"></span></div>
                    <div class="chk-list" id="chk-master-list"></div>
                </div>
                <div class="chk-pane chk-pane-sub">
                    <div class="chk-pane-hdr">Log <span id="chk-log-cnt"></span></div>
                    <div class="chk-list" id="chk-log-list"></div>
                </div>
                <div class="chk-pane chk-pane-sub">
                    <div class="chk-pane-hdr">Telnet / Spots <span id="chk-spot-cnt"></span></div>
                    <div class="chk-list" id="chk-spot-list"></div>
                </div>
            </div>
            <div class="chk-blind-overlay hidden" id="chk-blind-overlay">
                <div><b>Blind Copy Mode Active</b></div>
                <div>SCP hints hidden for ear-copy practice</div>
                <button type="button" class="win-pushbtn" id="chk-peek-btn">Peek / Disable Blind</button>
            </div>
        `
        this.dbInfoEl = this.root.querySelector('#chk-db-info')
        this.blindChk = this.root.querySelector('#chk-blind')
        this.panesEl = this.root.querySelector('#chk-panes')
        this.blindOverlay = this.root.querySelector('#chk-blind-overlay')
        this.masterCnt = this.root.querySelector('#chk-master-cnt')
        this.masterList = this.root.querySelector('#chk-master-list')
        this.logCnt = this.root.querySelector('#chk-log-cnt')
        this.logList = this.root.querySelector('#chk-log-list')
        this.spotCnt = this.root.querySelector('#chk-spot-cnt')
        this.spotList = this.root.querySelector('#chk-spot-list')
    }

    _bindEvents() {
        this.blindChk.addEventListener('change', () => {
            this.setBlindMode(this.blindChk.checked)
        })
        this.root.querySelector('#chk-peek-btn').addEventListener('click', () => {
            this.setBlindMode(false)
        })
    }

    setBlindMode(enabled) {
        this.blindMode = Boolean(enabled)
        this.blindChk.checked = this.blindMode
        this.panesEl.classList.toggle('hidden', this.blindMode)
        this.blindOverlay.classList.toggle('hidden', !this.blindMode)
        if (!this.blindMode) this.app.renderCheck()
    }

    searchMaster(query, callList, maxResults = 48) {
        const q = String(query || '').toUpperCase().trim()
        if (q.length < 2 || !callList || callList.length === 0) {
            return { exact: [], fuzzy: [] }
        }

        const exact = []
        const fuzzy = []
        const hasWild = q.includes('?')
        let wildRe = null
        if (hasWild) {
            const escaped = q.replace(/[.*+^${}()|[\]\\]/g, '\\$&').replace(/\?/g, '.')
            wildRe = new RegExp(escaped)
        }

        // Pass 1: exact substring / wildcard match
        for (let i = 0; i < callList.length; i++) {
            const c = callList[i]
            if (hasWild ? wildRe.test(c) : c.includes(q)) {
                exact.push(c)
                if (exact.length >= maxResults) break
            }
        }

        // Prioritize prefix matches before mid-string matches
        if (!hasWild && exact.length > 1) {
            exact.sort((a, b) => {
                const aStarts = a.startsWith(q) ? 0 : 1
                const bStarts = b.startsWith(q) ? 0 : 1
                if (aStarts !== bStarts) return aStarts - bStarts
                return a.length - b.length || a.localeCompare(b)
            })
        }

        // Pass 2: 1-character edit-distance fuzzy suggestions (only when input >= 3 chars & exact < 14)
        if (!hasWild && q.length >= 3 && exact.length < 14) {
            const exactSet = new Set(exact)
            const qLen = q.length
            for (let i = 0; i < callList.length; i++) {
                const c = callList[i]
                if (exactSet.has(c)) continue
                if (Math.abs(c.length - qLen) > 1) continue
                // Quick prefilter: must share first or last char
                if (c[0] !== q[0] && c[c.length - 1] !== q[qLen - 1]) continue
                if (levenshtein(q, c) === 1) {
                    fuzzy.push(c)
                    if (fuzzy.length >= 16) break
                }
            }
        }

        return { exact, fuzzy }
    }

    render({ query, masterCalls, log, cluster, bandId, contestName }) {
        this._lastQuery = query || ''
        this.dbInfoEl.textContent = `SCP (${contestName}): ${(masterCalls?.length || 0).toLocaleString()} calls`
        if (this.blindMode) return

        const q = String(query || '').toUpperCase().trim()
        if (q.length < 2) {
            this.masterCnt.textContent = ''
            this.logCnt.textContent = ''
            this.spotCnt.textContent = ''
            this.masterList.innerHTML = '<div class="chk-empty">Type 2+ chars (or ? wildcard) in Call box</div>'
            this.logList.innerHTML = '<div class="chk-empty">—</div>'
            this.spotList.innerHTML = '<div class="chk-empty">—</div>'
            return
        }

        // 1. Master SCP
        const { exact, fuzzy } = this.searchMaster(q, masterCalls)
        this.masterCnt.textContent = `(${exact.length}${fuzzy.length ? `+${fuzzy.length}~` : ''})`
        if (exact.length === 0 && fuzzy.length === 0) {
            this.masterList.innerHTML = '<div class="chk-empty">No master matches</div>'
        } else {
            const makeItem = (call, isFuzzy) => {
                const st = log.getCallStatus(call, bandId)
                const safeCall = escapeHtml(call)
                return `<button type="button" class="chk-call spot-${st.status.toLowerCase()}${isFuzzy ? ' chk-fuzzy' : ''}" data-call="${safeCall}" title="Click to fill Entry Call">${safeCall}</button>`
            }
            let html = exact.map((c) => makeItem(c, false)).join('')
            if (fuzzy.length > 0) {
                html += '<div class="chk-sep">Near (±1 char)</div>'
                html += fuzzy.map((c) => makeItem(c, true)).join('')
            }
            this.masterList.innerHTML = html
            this.masterList.querySelectorAll('.chk-call').forEach((btn) => {
                btn.addEventListener('mousedown', (e) => {
                    e.preventDefault()
                    this.app.fillCallFromScp(btn.dataset.call)
                })
            })
        }

        // 2. Log Matches
        const cleanQ = q.replace(/\?/g, '')
        const logMatches = cleanQ.length >= 2 ? log.searchWorked(cleanQ) : []
        const byCall = new Map()
        for (const item of logMatches) {
            if (!byCall.has(item.call)) byCall.set(item.call, new Set())
            byCall.get(item.call).add(item.band)
        }
        this.logCnt.textContent = `(${byCall.size})`
        if (byCall.size === 0) {
            this.logList.innerHTML = '<div class="chk-empty">Not in log</div>'
        } else {
            this.logList.innerHTML = Array.from(byCall.entries()).slice(0, 20).map(([call, bands]) => {
                const isDupe = bands.has(bandId)
                const safeCall = escapeHtml(call)
                const safeBands = escapeHtml(Array.from(bands).join(','))
                return `<button type="button" class="chk-call ${isDupe ? 'spot-dupe' : 'spot-new'}" data-call="${safeCall}">${safeCall} <span class="chk-meta">${safeBands}</span></button>`
            }).join('')
            this.logList.querySelectorAll('.chk-call').forEach((btn) => {
                btn.addEventListener('mousedown', (e) => {
                    e.preventDefault()
                    this.app.fillCallFromScp(btn.dataset.call)
                })
            })
        }

        // 3. Telnet / Bandmap Spot Matches
        const allSpots = cluster.getTelnetSpots({ currentBandOnly: false })
        const spotMatches = allSpots.filter((sp) => cleanQ.length >= 2 && sp.call.includes(cleanQ)).slice(0, 20)
        this.spotCnt.textContent = `(${spotMatches.length})`
        if (spotMatches.length === 0) {
            this.spotList.innerHTML = '<div class="chk-empty">No matching spots</div>'
        } else {
            this.spotList.innerHTML = spotMatches.map((sp) => {
                const st = log.getCallStatus(sp.call, sp.band)
                const safeCall = escapeHtml(sp.call)
                return `<button type="button" class="chk-call spot-${st.status.toLowerCase()}" data-call="${safeCall}" data-freq="${sp.freqHz}" data-band="${escapeHtml(sp.band)}" title="Click to fill • Double-click to QSY">${safeCall} <span class="chk-meta">${formatFreqKhz(sp.freqHz, 1)}</span></button>`
            }).join('')
            this.spotList.querySelectorAll('.chk-call').forEach((btn) => {
                btn.addEventListener('mousedown', (e) => {
                    e.preventDefault()
                    this.app.fillCallFromScp(btn.dataset.call)
                })
                btn.addEventListener('dblclick', (e) => {
                    e.preventDefault()
                    this.app.qsyTo(Number(btn.dataset.freq), btn.dataset.band, btn.dataset.call, true)
                })
            })
        }
    }
}
