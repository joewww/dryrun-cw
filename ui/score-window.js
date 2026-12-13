// N1MM+ Score Summary Window (Contest-Aware Band Table: WPX / CQ WW Zn+Cty / CWT Calls + Live Rates + Report Button)

export class ScoreWindow {
    constructor(app) {
        this.app = app
        this.root = document.createElement('div')
        this.root.className = 'score-root'
        this._build()
    }

    _build() {
        this.root.innerHTML = `
            <div class="score-table-wrap">
                <table class="n1mm-table score-table">
                    <thead>
                        <tr id="score-hdr-row">
                            <th>Band</th>
                            <th class="num">QSOs</th>
                            <th class="num">Pts</th>
                            <th class="num">WPX</th>
                            <th class="num">Ver</th>
                        </tr>
                    </thead>
                    <tbody id="score-band-body"></tbody>
                    <tfoot>
                        <tr class="score-total-row" id="score-tot-row"></tr>
                    </tfoot>
                </table>
            </div>
            <div class="score-summary-footer">
                <div class="score-big-row">
                    <span>Raw Score:</span>
                    <strong id="sc-raw-score">0</strong>
                </div>
                <div class="score-big-row verified">
                    <span>Verified Score:</span>
                    <strong id="sc-ver-score">0</strong>
                </div>
                <div class="score-rates">
                    <div><span>Last 10:</span> <b id="sc-rate-10">0</b>/hr</div>
                    <div><span>Avg:</span> <b id="sc-rate-avg">0</b>/hr</div>
                    <button type="button" class="mini-clr sc-rep-btn" id="sc-open-report" title="Open Post-Contest UBN &amp; CW Copy Report">📊 Report</button>
                </div>
            </div>
        `
        this.hdrRow = this.root.querySelector('#score-hdr-row')
        this.bandBody = this.root.querySelector('#score-band-body')
        this.totRow = this.root.querySelector('#score-tot-row')
        this.rawScoreEl = this.root.querySelector('#sc-raw-score')
        this.verScoreEl = this.root.querySelector('#sc-ver-score')
        this.rate10El = this.root.querySelector('#sc-rate-10')
        this.rateAvgEl = this.root.querySelector('#sc-rate-avg')
        this.root.querySelector('#sc-open-report').addEventListener('click', () => {
            if (this.app) this.app.openPostContestReport()
        })
    }

    render(log, activeBandId, elapsedSec) {
        const rows = log.getBandSummaryRows()
        const isCqww = log.contestId === 'cqww'
        const multLabel = log.contestId === 'cwt' ? 'Calls' : 'WPX'

        if (isCqww) {
            this.hdrRow.innerHTML = `
                <th>Band</th>
                <th class="num">QSOs</th>
                <th class="num">Pts</th>
                <th class="num">Zn</th>
                <th class="num">Cty</th>
                <th class="num">Ver</th>
            `
            this.bandBody.innerHTML = rows.map((r) => `
                <tr class="${r.band === activeBandId ? 'score-active-band' : ''}">
                    <td>${r.label}m CW</td>
                    <td class="num">${r.qsos}</td>
                    <td class="num">${r.pts}</td>
                    <td class="num">${r.zones}</td>
                    <td class="num">${r.countries}</td>
                    <td class="num">${r.verQsos}</td>
                </tr>
            `).join('')
            this.totRow.innerHTML = `
                <td>Total</td>
                <td class="num">${log.rawQsoCount}</td>
                <td class="num">${log.rawPoints}</td>
                <td class="num">${log.rawZones}</td>
                <td class="num">${log.rawCountries}</td>
                <td class="num">${log.verifiedQsoCount}</td>
            `
        } else {
            this.hdrRow.innerHTML = `
                <th>Band</th>
                <th class="num">QSOs</th>
                <th class="num">Pts</th>
                <th class="num">${multLabel}</th>
                <th class="num">Ver</th>
            `
            this.bandBody.innerHTML = rows.map((r) => `
                <tr class="${r.band === activeBandId ? 'score-active-band' : ''}">
                    <td>${r.label}m CW</td>
                    <td class="num">${r.qsos}</td>
                    <td class="num">${r.pts}</td>
                    <td class="num">${r.mults}</td>
                    <td class="num">${r.verQsos}</td>
                </tr>
            `).join('')
            this.totRow.innerHTML = `
                <td>Total</td>
                <td class="num">${log.rawQsoCount}</td>
                <td class="num">${log.rawPoints}</td>
                <td class="num">${log.rawMults}</td>
                <td class="num">${log.verifiedQsoCount}</td>
            `
        }

        this.rawScoreEl.textContent = log.rawScore.toLocaleString()
        this.verScoreEl.textContent = log.verifiedScore.toLocaleString()

        const rates = log.getRates(elapsedSec)
        this.rate10El.textContent = String(rates.last10Rate)
        this.rateAvgEl.textContent = String(rates.overallRate)
    }
}
