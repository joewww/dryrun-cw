// N1MM+ Telnet / DX Cluster Window (Live Clickable Spot Feed, Band/Dupe Filters, Manual Spotting)

import { formatFreqKhz } from "../band-manager.js"
import { escapeHtml } from "./html.js"

export class ClusterWindow {
    constructor(app) {
        this.app = app
        this.root = document.createElement('div')
        this.root.className = 'cluster-root'
        this.activeTab = 'spots'
        this.currentBandOnly = false
        this.hideDupes = false
        this._build()
        this._bindEvents()
    }

    _build() {
        this.root.innerHTML = `
            <div class="win-tabs">
                <button type="button" class="win-tab active" data-tab="spots">DX Spots</button>
                <button type="button" class="win-tab" data-tab="filters">Filters &amp; Spot</button>
                <div class="tab-spacer"></div>
                <label class="tab-inline-chk"><input type="checkbox" id="cl-band-only"> This Band</label>
                <label class="tab-inline-chk"><input type="checkbox" id="cl-hide-dupes"> Hide Dupes</label>
            </div>

            <div class="cl-pane" id="cl-pane-spots">
                <div class="cl-table-wrap">
                    <table class="n1mm-table cl-table">
                        <thead>
                            <tr>
                                <th>Freq</th>
                                <th>DX Call</th>
                                <th>Band</th>
                                <th>Comment</th>
                                <th>Spotter</th>
                                <th>UTC</th>
                            </tr>
                        </thead>
                        <tbody id="cl-spots-body"></tbody>
                    </table>
                </div>
            </div>

            <div class="cl-pane hidden" id="cl-pane-filters">
                <div class="cl-filters-body">
                    <div class="cl-form-row">
                        <label for="cl-rate">Spot Rate:</label>
                        <select id="cl-rate">
                            <option value="slow">Slow (~7s)</option>
                            <option value="normal" selected>Normal (~4s)</option>
                            <option value="fast">Fast (~2s)</option>
                            <option value="pileup">Contest Burst (~1s)</option>
                        </select>
                        <button type="button" class="win-pushbtn" id="cl-pause">Pause Feed</button>
                    </div>
                    <hr class="win-hr" />
                    <div class="cl-form-title">Send Manual Spot (Alt+P)</div>
                    <div class="cl-form-row">
                        <input type="text" id="cl-spot-call" placeholder="Callsign (e.g. K1LZ)" maxlength="14" />
                        <input type="text" id="cl-spot-cmt" placeholder="Comment" value="CQ WPX" maxlength="24" />
                        <button type="button" class="win-pushbtn" id="cl-spot-send">Spot</button>
                    </div>
                    <div class="cl-legend">
                        <span class="leg-mult">■ Red = New Mult</span>
                        <span class="leg-new">■ Blue = New QSO</span>
                        <span class="leg-dupe">■ Gray = Dupe</span>
                    </div>
                </div>
            </div>

            <div class="cl-footer">
                <span id="cl-status">Connected: RBN-SIM.LOCAL:7300 (CW Skimmer)</span>
                <span id="cl-count">0 spots</span>
            </div>
        `
        this.spotsBody = this.root.querySelector('#cl-spots-body')
        this.paneSpots = this.root.querySelector('#cl-pane-spots')
        this.paneFilters = this.root.querySelector('#cl-pane-filters')
        this.chkBandOnly = this.root.querySelector('#cl-band-only')
        this.chkHideDupes = this.root.querySelector('#cl-hide-dupes')
        this.rateSel = this.root.querySelector('#cl-rate')
        this.pauseBtn = this.root.querySelector('#cl-pause')
        this.spotCallIn = this.root.querySelector('#cl-spot-call')
        this.spotCmtIn = this.root.querySelector('#cl-spot-cmt')
        this.countEl = this.root.querySelector('#cl-count')
        this.statusEl = this.root.querySelector('#cl-status')
    }

    _bindEvents() {
        this.root.querySelectorAll('.win-tab').forEach((tab) => {
            tab.addEventListener('click', () => {
                this.activeTab = tab.dataset.tab
                this.root.querySelectorAll('.win-tab').forEach((t) => t.classList.toggle('active', t === tab))
                this.paneSpots.classList.toggle('hidden', this.activeTab !== 'spots')
                this.paneFilters.classList.toggle('hidden', this.activeTab !== 'filters')
            })
        })

        this.chkBandOnly.addEventListener('change', () => {
            this.currentBandOnly = this.chkBandOnly.checked
            this.app.renderCluster()
        })

        this.chkHideDupes.addEventListener('change', () => {
            this.hideDupes = this.chkHideDupes.checked
            this.app.renderCluster()
        })

        this.rateSel.addEventListener('change', () => {
            this.app.cluster.rateMode = this.rateSel.value
        })

        this.pauseBtn.addEventListener('click', () => {
            this.app.cluster.paused = !this.app.cluster.paused
            this.pauseBtn.textContent = this.app.cluster.paused ? 'Resume Feed' : 'Pause Feed'
            this.statusEl.textContent = this.app.cluster.paused
                ? 'Paused: RBN-SIM.LOCAL:7300'
                : 'Connected: RBN-SIM.LOCAL:7300 (CW Skimmer)'
        })

        this.root.querySelector('#cl-spot-send').addEventListener('click', () => {
            const call = this.spotCallIn.value.trim().toUpperCase()
            const cmt = this.spotCmtIn.value.trim()
            if (call) {
                this.app.spotCallsign(call, cmt)
                this.spotCallIn.value = ''
            }
        })
    }

    render(cluster, log, activeBandId, vfoHz) {
        let spots = cluster.getTelnetSpots({
            currentBandOnly: this.currentBandOnly,
            bandId: activeBandId,
        })

        const decorated = []
        for (const sp of spots) {
            const st = log.getCallStatus(sp.call, sp.band)
            if (this.hideDupes && st.status === 'DUPE') continue
            decorated.push({ sp, status: st.status })
        }

        this.countEl.textContent = `${decorated.length} spots`
        if (decorated.length === 0) {
            this.spotsBody.innerHTML = '<tr class="empty-row"><td colspan="6">Waiting for DX Cluster spots...</td></tr>'
            return
        }

        this.spotsBody.innerHTML = decorated.slice(0, 120).map(({ sp, status }) => {
            const tuned = sp.band === activeBandId && Math.abs(sp.freqHz - vfoHz) <= 180
            return `
                <tr class="cl-row spot-${status.toLowerCase()}${tuned ? ' cl-tuned' : ''}" data-spot-id="${escapeHtml(sp.id)}" data-freq="${sp.freqHz}" data-band="${escapeHtml(sp.band)}" data-call="${escapeHtml(sp.call)}">
                    <td class="num">${formatFreqKhz(sp.freqHz, 1)}</td>
                    <td class="col-call">${escapeHtml(sp.call)}</td>
                    <td>${escapeHtml(sp.band)}</td>
                    <td class="col-cmt">${escapeHtml(sp.comment)}</td>
                    <td>${escapeHtml(sp.spotter)}</td>
                    <td>${escapeHtml(sp.utc)}</td>
                </tr>
            `
        }).join('')

        this.spotsBody.querySelectorAll('tr.cl-row').forEach((row) => {
            row.addEventListener('click', () => {
                const freqHz = Number(row.dataset.freq)
                const band = row.dataset.band
                const call = row.dataset.call
                this.app.qsyTo(freqHz, band, call, true)
            })
        })
    }
}
