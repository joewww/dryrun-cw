// Post-Contest UBN & CW Copy Practice Report Modal

import { escapeHtml } from "./html.js"

export class ReportDialog {
    constructor(app, overlay) {
        this.app = app
        this.overlay = overlay
    }

    open(report) {
        const accColor = report.accuracyPct >= 95 ? '#107C10' : report.accuracyPct >= 85 ? '#CA5010' : '#C42B1C'
        const durMin = Math.floor(report.elapsedSec / 60)
        const durSec = Math.floor(report.elapsedSec % 60)

        this.overlay.innerHTML = `
            <div class="win-dialog report-dialog" style="width: 720px">
                <div class="win-titlebar win-dialog-hdr">
                    <span class="win-icon">📊</span>
                    <span class="win-title">Post-Contest UBN &amp; CW Copy Practice Report — ${escapeHtml(report.contestName)}</span>
                    <div class="win-controls">
                        <button type="button" class="win-btn win-btn-close" data-close>&#10005;</button>
                    </div>
                </div>

                <div class="win-dialog-body report-body">
                    <div class="rep-kpis">
                        <div class="rep-card">
                            <div class="rep-card-lbl">Copy Accuracy</div>
                            <div class="rep-card-val" style="color:${accColor}">${report.accuracyPct}%</div>
                            <div class="rep-card-sub">${report.okCount} / ${report.totalLogged} clean QSOs</div>
                        </div>
                        <div class="rep-card">
                            <div class="rep-card-lbl">Verified Score</div>
                            <div class="rep-card-val" style="color:#107C10">${report.verifiedScore.toLocaleString()}</div>
                            <div class="rep-card-sub">Raw: ${report.rawScore.toLocaleString()} (-${report.scorePenaltyPct}%)</div>
                        </div>
                        <div class="rep-card">
                            <div class="rep-card-lbl">Rate (QSOs/hr)</div>
                            <div class="rep-card-val" style="color:#005A9E">${report.rates.overallRate}</div>
                            <div class="rep-card-sub">Peak 10: ${report.rates.peakRate}/hr • ${durMin}m ${durSec}s</div>
                        </div>
                        <div class="rep-card">
                            <div class="rep-card-lbl">Operating &amp; Speed</div>
                            <div class="rep-card-val">${report.userWpm} WPM</div>
                            <div class="rep-card-sub">Run ${report.runCount} / S&amp;P ${report.spCount} • DX ~${report.avgDxWpm}</div>
                        </div>
                    </div>

                    <div class="rep-mid-grid">
                        <fieldset class="win-group">
                            <legend>UBN Error Breakdown</legend>
                            <div class="rep-ubn-list">
                                <div class="rep-ubn-row"><span>Clean Copy (OK)</span><b class="chk-ok">${report.okCount}</b></div>
                                <div class="rep-ubn-row"><span>Busted Callsign</span><b class="chk-err">${report.bustedCallCount}</b></div>
                                <div class="rep-ubn-row"><span>Busted Exchange</span><b class="chk-err">${report.bustedExchCount}</b></div>
                                <div class="rep-ubn-row"><span>Not-In-Log (NIL)</span><b class="chk-err">${report.nilCount}</b></div>
                                <div class="rep-ubn-row"><span>Duplicates (DUP)</span><b class="chk-dupe">${report.dupeCount}</b></div>
                            </div>
                        </fieldset>

                        <fieldset class="win-group">
                            <legend>QSO Rate &amp; Accuracy Over Time</legend>
                            <canvas id="rep-chart" width="320" height="105"></canvas>
                        </fieldset>
                    </div>

                    ${report.confusions.length > 0 ? `
                    <fieldset class="win-group">
                        <legend>CW Character Confusion Hints (Practice Targets)</legend>
                        <div class="rep-confusions">
                            ${report.confusions.map((c) => `<span class="rep-conf-pill">${escapeHtml(c.pair)} <b>(${c.count}×)</b></span>`).join('')}
                        </div>
                    </fieldset>
                    ` : ''}

                    <fieldset class="win-group rep-mistakes-group">
                        <legend>Mistake Review — Logged vs. Actual Sent (${report.mistakes.length})</legend>
                        <div class="rep-mistakes-wrap">
                            <table class="n1mm-table">
                                <thead>
                                    <tr>
                                        <th>UTC</th>
                                        <th>Band</th>
                                        <th>Mode</th>
                                        <th>Logged Call</th>
                                        <th>Logged Exch</th>
                                        <th>Actual Call</th>
                                        <th>Actual Exch</th>
                                        <th>Check</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${report.mistakes.length === 0
                                        ? '<tr class="empty-row"><td colspan="8">Golden Log! Zero copy errors recorded in this session.</td></tr>'
                                        : report.mistakes.map((m) => `
                                            <tr>
                                                <td>${escapeHtml(m.utc)}</td>
                                                <td>${escapeHtml(m.band)}</td>
                                                <td>${escapeHtml(m.opMode)}</td>
                                                <td class="col-call">${escapeHtml(m.loggedCall)}</td>
                                                <td>${escapeHtml(m.loggedExch)}</td>
                                                <td class="col-call chk-ok">${escapeHtml(m.actualCall)}</td>
                                                <td class="chk-ok">${escapeHtml(m.actualExch)}</td>
                                                <td class="${m.errorType === 'DUP' ? 'chk-dupe' : 'chk-err'}">${escapeHtml(m.check)}</td>
                                            </tr>
                                        `).join('')
                                    }
                                </tbody>
                            </table>
                        </div>
                    </fieldset>
                </div>

                <div class="win-dialog-footer">
                    <button type="button" class="win-pushbtn" id="rep-exp-ubn">Export UBN (.txt)</button>
                    <button type="button" class="win-pushbtn" id="rep-exp-cab">Export Cabrillo (.log)</button>
                    <button type="button" class="win-pushbtn" id="rep-exp-csv" style="margin-right:auto">Export CSV (.csv)</button>
                    <button type="button" class="win-pushbtn primary" data-close>Close</button>
                </div>
            </div>
        `

        this.overlay.classList.remove('hidden')
        this._drawChart(report.timeBins)

        this.overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => {
            this.overlay.classList.add('hidden')
            this.overlay.innerHTML = ''
        }))
        this.overlay.querySelector('#rep-exp-ubn').addEventListener('click', () => {
            this.app.exportUbnReport(report)
        })
        this.overlay.querySelector('#rep-exp-cab').addEventListener('click', () => {
            this.app.handleMenuAction('export-cabrillo')
        })
        this.overlay.querySelector('#rep-exp-csv').addEventListener('click', () => {
            this.app.handleMenuAction('export-csv')
        })
    }

    _drawChart(bins) {
        const canvas = this.overlay.querySelector('#rep-chart')
        if (!canvas || !bins || bins.length === 0) return
        const ctx = canvas.getContext('2d')
        const w = canvas.width
        const h = canvas.height
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, w, h)

        const padL = 24
        const padB = 18
        const padT = 8
        const padR = 8
        const plotW = w - padL - padR
        const plotH = h - padT - padB
        const maxVal = Math.max(4, ...bins.map((b) => b.ok + b.err))

        // Horizontal grid
        ctx.strokeStyle = '#E5E7EB'
        ctx.fillStyle = '#666666'
        ctx.font = '9px "Segoe UI", sans-serif'
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'
        for (let g = 0; g <= 2; g++) {
            const val = Math.round((maxVal * g) / 2)
            const y = padT + plotH - (plotH * g) / 2
            ctx.beginPath()
            ctx.moveTo(padL, y)
            ctx.lineTo(w - padR, y)
            ctx.stroke()
            ctx.fillText(String(val), padL - 4, y)
        }

        const barSlot = plotW / bins.length
        const barW = Math.max(8, barSlot - 6)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'

        bins.forEach((b, i) => {
            const x = padL + i * barSlot + (barSlot - barW) / 2
            const okH = (b.ok / maxVal) * plotH
            const errH = (b.err / maxVal) * plotH

            if (okH > 0) {
                ctx.fillStyle = '#22A048'
                ctx.fillRect(x, padT + plotH - okH, barW, okH)
            }
            if (errH > 0) {
                ctx.fillStyle = '#D13438'
                ctx.fillRect(x, padT + plotH - okH - errH, barW, errH)
            }
            if (i % 2 === 1 || bins.length <= 8) {
                ctx.fillStyle = '#555555'
                ctx.fillText(b.label, x + barW / 2, padT + plotH + 4)
            }
        })
    }
}
