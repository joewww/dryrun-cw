// N1MM+ Log Window (Top Worked-Before Lookup Pane + Contest-Aware QSO Table)

import { formatFreqKhz } from "../band-manager.js"
import { CheckStatus } from "../n1mm-log.js"
import { escapeHtml } from "./html.js"

export class LogWindow {
    constructor(app) {
        this.app = app
        this.root = document.createElement('div')
        this.root.className = 'log-root'
        this._lastCount = 0
        this._build()
    }

    _build() {
        this.root.innerHTML = `
            <div class="log-search-pane">
                <div class="log-pane-hdr">Worked Before / Callsign Check</div>
                <div class="log-table-wrap log-search-wrap">
                    <table class="n1mm-table">
                        <thead>
                            <tr>
                                <th>UTC</th>
                                <th>Call</th>
                                <th>Freq</th>
                                <th>Band</th>
                                <th>Rcv</th>
                                <th>Snt</th>
                                <th>Chk</th>
                            </tr>
                        </thead>
                        <tbody id="log-search-body"></tbody>
                    </table>
                </div>
            </div>
            <div class="log-main-pane">
                <div class="log-table-wrap log-main-wrap" id="log-scroll-wrap">
                    <table class="n1mm-table">
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>UTC</th>
                                <th>Call</th>
                                <th>Freq</th>
                                <th>Band</th>
                                <th>Snt</th>
                                <th>Rcv</th>
                                <th id="log-mult-hdr">Mult</th>
                                <th>Pts</th>
                                <th>Chk</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody id="log-main-body"></tbody>
                    </table>
                </div>
            </div>
        `
        this.searchBody = this.root.querySelector('#log-search-body')
        this.mainBody = this.root.querySelector('#log-main-body')
        this.scrollWrap = this.root.querySelector('#log-scroll-wrap')
        this.multHdr = this.root.querySelector('#log-mult-hdr')
    }

    renderSearch(matches) {
        if (!matches || matches.length === 0) {
            this.searchBody.innerHTML = '<tr class="empty-row"><td colspan="7">No matching QSOs in log</td></tr>'
            return
        }
        this.searchBody.innerHTML = matches.map((q) => `
            <tr class="${q.isDupe ? 'row-dupe' : ''}">
                <td>${escapeHtml(q.utc)}</td>
                <td class="col-call">${escapeHtml(q.call)}</td>
                <td>${formatFreqKhz(q.freqHz, 1)}</td>
                <td>${escapeHtml(q.band)}</td>
                <td>${escapeHtml(q.rcvDisplay)}</td>
                <td>${escapeHtml(q.sntDisplay)}</td>
                <td>${escapeHtml(q.check || '')}</td>
            </tr>
        `).join('')
    }

    render(qsos, contestId = 'wpx') {
        if (this.multHdr) {
            this.multHdr.textContent = contestId === 'wpx' ? 'Pref' : contestId === 'cqww' ? 'Mult' : 'M'
        }

        const shouldScroll = qsos.length > this._lastCount
        this._lastCount = qsos.length

        if (qsos.length === 0) {
            this.mainBody.innerHTML = '<tr class="empty-row"><td colspan="11">No QSOs logged yet</td></tr>'
            return
        }

        this.mainBody.innerHTML = qsos.map((q, idx) => {
            let chkCls = 'chk-pending'
            if (q.check === CheckStatus.OK) chkCls = 'chk-ok'
            else if (q.check === CheckStatus.DUP) chkCls = 'chk-dupe'
            else if (q.check) chkCls = 'chk-err'

            return `
                <tr class="${q.isDupe ? 'row-dupe' : ''} ${q.isMult ? 'row-mult' : ''}">
                    <td class="num">${idx + 1}</td>
                    <td>${escapeHtml(q.utc)}</td>
                    <td class="col-call">${escapeHtml(q.call)}</td>
                    <td class="num">${formatFreqKhz(q.freqHz, 1)}</td>
                    <td>${escapeHtml(q.band)}</td>
                    <td>${escapeHtml(q.sntDisplay)}</td>
                    <td>${escapeHtml(q.rcvDisplay)}</td>
                    <td class="${q.isMult ? 'col-mult' : ''}">${escapeHtml(q.multTag || (contestId === 'wpx' ? q.prefix : ''))}${q.isMult ? '*' : ''}</td>
                    <td class="num">${q.pts}</td>
                    <td class="${chkCls}" title="${q.actualCall ? `Actual: ${escapeHtml(q.actualCall)} ${escapeHtml(q.actualExch || '')}` : ''}">${escapeHtml(q.check)}</td>
                    <td><button type="button" class="row-del-btn" data-qso-id="${q.id}" title="Delete QSO">×</button></td>
                </tr>
            `
        }).join('')

        this.mainBody.querySelectorAll('.row-del-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation()
                const id = Number(btn.dataset.qsoId)
                this.app.deleteQso(id)
            })
        })

        if (shouldScroll) {
            this.scrollWrap.scrollTop = this.scrollWrap.scrollHeight
        }
    }
}
