// N1MM+ Bandmap Window (Vertical Frequency Scale, VFO/Passband/RIT, Clickable Color-Coded Spots)

import { formatFreqKhz } from "../band-manager.js"
import { escapeHtml } from "./html.js"

export class BandmapWindow {
    constructor(app) {
        this.app = app
        this.root = document.createElement('div')
        this.root.className = 'bandmap-root'
        this.spanKhz = 25 // total visible span in kHz (±12.5 kHz)
        this._lastState = null
        this._build()
        this._bindEvents()
    }

    _build() {
        this.root.innerHTML = `
            <div class="bm-toolbar">
                <span class="bm-freq" id="bm-freq">14025.00</span>
                <div class="bm-tools-right">
                    <button type="button" class="mini-btn" id="bm-zoom-in" title="Zoom In">+</button>
                    <button type="button" class="mini-btn" id="bm-zoom-out" title="Zoom Out">-</button>
                    <button type="button" class="mini-btn" id="bm-prev" title="Previous Unworked Spot (Ctrl+Up)">▲</button>
                    <button type="button" class="mini-btn" id="bm-next" title="Next Unworked Spot (Ctrl+Down)">▼</button>
                </div>
            </div>
            <div class="bm-canvas-area" id="bm-area">
                <canvas id="bm-canvas"></canvas>
                <div class="bm-spots-layer" id="bm-spots"></div>
            </div>
            <div class="bm-footer">
                <span id="bm-count">0 spots</span>
                <span id="bm-span">±12.5 kHz</span>
            </div>
        `
        this.freqEl = this.root.querySelector('#bm-freq')
        this.areaEl = this.root.querySelector('#bm-area')
        this.canvas = this.root.querySelector('#bm-canvas')
        this.ctx = this.canvas.getContext('2d')
        this.spotsLayer = this.root.querySelector('#bm-spots')
        this.countEl = this.root.querySelector('#bm-count')
        this.spanEl = this.root.querySelector('#bm-span')
    }

    _bindEvents() {
        this.root.querySelector('#bm-zoom-in').addEventListener('click', () => {
            this.spanKhz = Math.max(8, this.spanKhz - 5)
            this.redraw()
        })
        this.root.querySelector('#bm-zoom-out').addEventListener('click', () => {
            this.spanKhz = Math.min(60, this.spanKhz + 10)
            this.redraw()
        })
        this.root.querySelector('#bm-prev').addEventListener('click', () => this.app.jumpSpot(-1))
        this.root.querySelector('#bm-next').addEventListener('click', () => this.app.jumpSpot(1))

        // Scroll wheel tunes VFO
        this.areaEl.addEventListener('wheel', (e) => {
            e.preventDefault()
            const step = e.shiftKey ? 500 : 100
            this.app.tuneBy(e.deltaY > 0 ? step : -step)
        }, { passive: false })

        // Click on frequency ruler to QSY directly
        this.canvas.addEventListener('click', (e) => {
            if (!this._lastState) return
            const rect = this.canvas.getBoundingClientRect()
            const y = e.clientY - rect.top
            const freqHz = this._yToFreqHz(y, rect.height, this._lastState.vfoHz)
            this.app.qsyTo(freqHz, this._lastState.bandId, null, true)
        })
    }

    _freqHzToY(freqHz, height, centerHz) {
        const spanHz = this.spanKhz * 1000
        const topHz = centerHz - spanHz / 2
        return ((freqHz - topHz) / spanHz) * height
    }

    _yToFreqHz(y, height, centerHz) {
        const spanHz = this.spanKhz * 1000
        const topHz = centerHz - spanHz / 2
        return topHz + (y / Math.max(1, height)) * spanHz
    }

    onResize() {
        this.redraw()
    }

    render(state) {
        this._lastState = state
        this.redraw()
    }

    redraw() {
        if (!this._lastState) return
        const { bandId, vfoHz, ritHz, bandwidthHz, spots, log } = this._lastState
        this.freqEl.textContent = `${formatFreqKhz(vfoHz, 2)} kHz`
        this.countEl.textContent = `${spots.length} spots (${bandId})`
        this.spanEl.textContent = `±${(this.spanKhz / 2).toFixed(1)} kHz`

        const rect = this.areaEl.getBoundingClientRect()
        const width = Math.max(120, Math.floor(rect.width))
        const height = Math.max(120, Math.floor(rect.height))
        const dpr = window.devicePixelRatio || 1

        if (this.canvas.width !== Math.floor(width * dpr) || this.canvas.height !== Math.floor(height * dpr)) {
            this.canvas.width = Math.floor(width * dpr)
            this.canvas.height = Math.floor(height * dpr)
            this.canvas.style.width = `${width}px`
            this.canvas.style.height = `${height}px`
        }

        const ctx = this.ctx
        ctx.save()
        ctx.scale(dpr, dpr)

        // Background (classic N1MM white/very light gray bandmap)
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, width, height)

        const rulerX = 64
        ctx.fillStyle = '#F5F6F7'
        ctx.fillRect(0, 0, rulerX, height)
        ctx.strokeStyle = '#C8CCD0'
        ctx.beginPath()
        ctx.moveTo(rulerX, 0)
        ctx.lineTo(rulerX, height)
        ctx.stroke()

        const spanHz = this.spanKhz * 1000
        const startHz = vfoHz - spanHz / 2
        const endHz = vfoHz + spanHz / 2

        // Frequency grid & tick marks
        const majorStepHz = this.spanKhz <= 12 ? 1000 : this.spanKhz <= 30 ? 2000 : 5000
        const minorStepHz = majorStepHz / 2
        const firstTick = Math.ceil(startHz / minorStepHz) * minorStepHz

        ctx.font = '10px "Segoe UI", Tahoma, sans-serif'
        ctx.textAlign = 'right'
        ctx.textBaseline = 'middle'

        for (let f = firstTick; f <= endHz; f += minorStepHz) {
            const y = Math.round(this._freqHzToY(f, height, vfoHz)) + 0.5
            const isMajor = (f % majorStepHz) === 0
            ctx.strokeStyle = isMajor ? '#DCDFE3' : '#EFEFEF'
            ctx.beginPath()
            ctx.moveTo(rulerX, y)
            ctx.lineTo(width, y)
            ctx.stroke()

            ctx.strokeStyle = isMajor ? '#666666' : '#A0A0A0'
            ctx.beginPath()
            ctx.moveTo(rulerX - (isMajor ? 8 : 4), y)
            ctx.lineTo(rulerX, y)
            ctx.stroke()

            if (isMajor) {
                ctx.fillStyle = '#333333'
                ctx.fillText(formatFreqKhz(f, 1), rulerX - 10, y)
            }
        }

        // RX Passband shaded region around VFO + RIT
        const rxCenterHz = vfoHz + (ritHz || 0)
        const pbTop = this._freqHzToY(rxCenterHz - bandwidthHz / 2, height, vfoHz)
        const pbBot = this._freqHzToY(rxCenterHz + bandwidthHz / 2, height, vfoHz)
        ctx.fillStyle = 'rgba(0, 120, 215, 0.16)'
        ctx.fillRect(rulerX, pbTop, width - rulerX, Math.max(2, pbBot - pbTop))

        // VFO Red Line & Arrow
        const vfoY = Math.round(height / 2) + 0.5
        ctx.strokeStyle = '#D13438'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(rulerX, vfoY)
        ctx.lineTo(width, vfoY)
        ctx.stroke()

        // Red triangle pointer on ruler
        ctx.fillStyle = '#D13438'
        ctx.beginPath()
        ctx.moveTo(rulerX, vfoY)
        ctx.lineTo(rulerX - 8, vfoY - 4.5)
        ctx.lineTo(rulerX - 8, vfoY + 4.5)
        ctx.closePath()
        ctx.fill()

        // RIT line if nonzero
        if (ritHz) {
            const ritY = Math.round(this._freqHzToY(vfoHz + ritHz, height, vfoHz)) + 0.5
            ctx.strokeStyle = '#107C10'
            ctx.setLineDash([3, 2])
            ctx.beginPath()
            ctx.moveTo(rulerX, ritY)
            ctx.lineTo(width, ritY)
            ctx.stroke()
            ctx.setLineDash([])
        }

        // Collect visible spots & perform anti-overlap stacking
        const visible = []
        for (const sp of spots) {
            if (sp.freqHz < startHz - 500 || sp.freqHz > endHz + 500) continue
            const trueY = this._freqHzToY(sp.freqHz, height, vfoHz)
            visible.push({ sp, trueY, labelY: trueY })
        }
        visible.sort((a, b) => a.trueY - b.trueY)

        const minGap = 16
        for (let i = 1; i < visible.length; i++) {
            if (visible[i].labelY - visible[i - 1].labelY < minGap) {
                visible[i].labelY = visible[i - 1].labelY + minGap
            }
        }
        // Clamp bottom & push up slightly if overflow
        for (let i = visible.length - 1; i >= 0; i--) {
            if (visible[i].labelY > height - 10) {
                visible[i].labelY = height - 10
                if (i > 0 && visible[i].labelY - visible[i - 1].labelY < minGap) {
                    visible[i - 1].labelY = visible[i].labelY - minGap
                }
            }
        }

        // Draw leader lines & dots on canvas
        ctx.lineWidth = 1
        for (const item of visible) {
            const st = log.getCallStatus(item.sp.call, bandId)
            const color = st.status === 'DUPE' ? '#888888' : st.status === 'MULT' ? '#C42B1C' : '#005A9E'
            ctx.strokeStyle = color
            ctx.fillStyle = color

            ctx.beginPath()
            ctx.arc(rulerX + 4, item.trueY, 2.5, 0, Math.PI * 2)
            ctx.fill()

            ctx.beginPath()
            ctx.moveTo(rulerX + 6, item.trueY)
            ctx.lineTo(rulerX + 18, item.labelY)
            ctx.stroke()
        }
        ctx.restore()

        // Render clickable spot pills in DOM overlay
        this.spotsLayer.innerHTML = ''
        const now = Date.now()
        for (const item of visible) {
            const { sp, labelY } = item
            if (labelY < -6 || labelY > height + 6) continue
            const st = log.getCallStatus(sp.call, bandId)
            const ageMin = Math.floor((now - sp.timestamp) / 60000)
            const nearVfo = Math.abs(sp.freqHz - vfoHz) <= 180

            const el = document.createElement('button')
            el.type = 'button'
            el.className = `bm-spot-tag spot-${st.status.toLowerCase()}${nearVfo ? ' spot-tuned' : ''}`
            el.style.top = `${Math.round(labelY - 8)}px`
            el.style.left = `${rulerX + 20}px`
            el.title = `${sp.call} • ${formatFreqKhz(sp.freqHz, 1)} kHz • ${sp.comment} (${ageMin}m ago) — Click to QSY`
            el.innerHTML = `<span class="bm-spot-call">${escapeHtml(sp.call)}</span><span class="bm-spot-freq">${formatFreqKhz(sp.freqHz, 1)}</span>`
            el.addEventListener('click', (e) => {
                e.stopPropagation()
                this.app.qsyTo(sp.freqHz, sp.band, sp.call, true)
            })
            this.spotsLayer.appendChild(el)
        }
    }
}
