// N1MM+ Spectrum Display / Band Scope (Real-Time RF Spectrum + Scrolling Waterfall)

import { formatFreqKhz } from "../band-manager.js"

// Precompute classic N1MM+ SDR waterfall palette (256 RGBA entries)
function buildWaterfallPalette() {
    const pal = new Uint8ClampedArray(256 * 4)
    const stops = [
        [0,   4,   8,   28],
        [45,  8,   28,  92],
        [95,  0,   98,  185],
        [145, 0,   200, 225],
        [190, 245, 235, 40],
        [230, 255, 110, 15],
        [255, 255, 255, 255],
    ]
    for (let i = 0; i < 256; i++) {
        let s0 = stops[0]
        let s1 = stops[stops.length - 1]
        for (let k = 0; k < stops.length - 1; k++) {
            if (i >= stops[k][0] && i <= stops[k + 1][0]) {
                s0 = stops[k]
                s1 = stops[k + 1]
                break
            }
        }
        const t = s1[0] === s0[0] ? 0 : (i - s0[0]) / (s1[0] - s0[0])
        pal[i * 4 + 0] = Math.round(s0[1] + (s1[1] - s0[1]) * t)
        pal[i * 4 + 1] = Math.round(s0[2] + (s1[2] - s0[2]) * t)
        pal[i * 4 + 2] = Math.round(s0[3] + (s1[3] - s0[3]) * t)
        pal[i * 4 + 3] = 255
    }
    return pal
}

const WATERFALL_PAL = buildWaterfallPalette()

export class SpectrumWindow {
    constructor(app) {
        this.app = app
        this.root = document.createElement('div')
        this.root.className = 'spectrum-root'
        this.spanKhz = 24
        this.gain = 1.0
        this.hoverX = null
        this._lastVfoHz = 14025000
        this._wfCanvas = document.createElement('canvas')
        this._wfCtx = this._wfCanvas.getContext('2d')
        this._peakHold = null
        this._build()
        this._bindEvents()
    }

    _build() {
        this.root.innerHTML = `
            <div class="spec-toolbar">
                <span class="spec-title-info" id="spec-info">20m • 14025.00 kHz</span>
                <div class="spec-controls">
                    <label>Span</label>
                    <select id="spec-span">
                        <option value="12">±6 kHz</option>
                        <option value="24" selected>±12 kHz</option>
                        <option value="40">±20 kHz</option>
                    </select>
                    <label>Gain</label>
                    <input type="range" id="spec-gain" min="0.5" max="1.8" step="0.1" value="1.0" />
                </div>
            </div>
            <div class="spec-canvas-wrap" id="spec-wrap">
                <canvas id="spec-canvas"></canvas>
                <div class="spec-hover-tip hidden" id="spec-tip"></div>
            </div>
        `
        this.infoEl = this.root.querySelector('#spec-info')
        this.spanSel = this.root.querySelector('#spec-span')
        this.gainSlider = this.root.querySelector('#spec-gain')
        this.wrapEl = this.root.querySelector('#spec-wrap')
        this.canvas = this.root.querySelector('#spec-canvas')
        this.ctx = this.canvas.getContext('2d')
        this.tipEl = this.root.querySelector('#spec-tip')
    }

    _bindEvents() {
        this.spanSel.addEventListener('change', () => {
            this.spanKhz = Number(this.spanSel.value)
            this._clearWaterfall()
        })
        this.gainSlider.addEventListener('input', () => {
            this.gain = Number(this.gainSlider.value)
        })

        this.canvas.addEventListener('mousemove', (e) => {
            const rect = this.canvas.getBoundingClientRect()
            this.hoverX = e.clientX - rect.left
            const freqHz = this._xToFreqHz(this.hoverX, rect.width)
            this.tipEl.textContent = `${formatFreqKhz(freqHz, 2)} kHz`
            this.tipEl.style.left = `${Math.min(rect.width - 78, Math.max(4, this.hoverX + 8))}px`
            this.tipEl.classList.remove('hidden')
        })

        this.canvas.addEventListener('mouseleave', () => {
            this.hoverX = null
            this.tipEl.classList.add('hidden')
        })

        this.canvas.addEventListener('click', (e) => {
            const rect = this.canvas.getBoundingClientRect()
            const x = e.clientX - rect.left
            const freqHz = this._xToFreqHz(x, rect.width)
            // Snap to nearby spot if clicking within 250 Hz of a spotted station
            const spots = this.app.cluster.getBandmapSpots(this.app.bandManager.bandId)
            let snapped = null
            for (const sp of spots) {
                if (Math.abs(sp.freqHz - freqHz) <= 250) {
                    snapped = sp
                    break
                }
            }
            if (snapped) {
                this.app.qsyTo(snapped.freqHz, snapped.band, snapped.call, true)
            } else {
                this.app.qsyTo(freqHz, this.app.bandManager.bandId, null, true)
            }
        })

        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault()
            const step = e.shiftKey ? 250 : 50
            this.app.tuneBy(e.deltaY > 0 ? step : -step)
        }, { passive: false })
    }

    _xToFreqHz(x, width) {
        const spanHz = this.spanKhz * 1000
        const startHz = this._lastVfoHz - spanHz / 2
        return startHz + (x / Math.max(1, width)) * spanHz
    }

    _freqHzToX(freqHz, width) {
        const spanHz = this.spanKhz * 1000
        const startHz = this._lastVfoHz - spanHz / 2
        return ((freqHz - startHz) / spanHz) * width
    }

    _clearWaterfall() {
        if (this._wfCanvas.width > 0 && this._wfCanvas.height > 0) {
            this._wfCtx.fillStyle = '#04081C'
            this._wfCtx.fillRect(0, 0, this._wfCanvas.width, this._wfCanvas.height)
        }
    }

    onResize() {
        this._syncCanvasSize()
    }

    _syncCanvasSize() {
        const rect = this.wrapEl.getBoundingClientRect()
        const w = Math.max(180, Math.floor(rect.width))
        const h = Math.max(110, Math.floor(rect.height))
        if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w
            this.canvas.height = h
            const wfH = Math.max(40, h - Math.floor(h * 0.38) - 18)
            this._wfCanvas.width = w
            this._wfCanvas.height = wfH
            this._clearWaterfall()
            this._peakHold = new Float32Array(w)
        }
        return { w, h }
    }

    renderFrame({ bandId, vfoHz, ritHz, bandwidthHz, bins, spots, log }) {
        const { w, h } = this._syncCanvasSize()
        const deltaVfo = vfoHz - this._lastVfoHz
        this._lastVfoHz = vfoHz

        this.infoEl.textContent = `${bandId} • ${formatFreqKhz(vfoHz, 2)} kHz`

        const specH = Math.floor(h * 0.38)
        const rulerH = 18
        const wfY = specH + rulerH
        const wfH = Math.max(20, h - wfY)

        if (this._wfCanvas.height !== wfH || this._wfCanvas.width !== w) {
            this._wfCanvas.width = w
            this._wfCanvas.height = wfH
            this._clearWaterfall()
        }

        // Shift existing waterfall horizontally if VFO tuned slightly, or clear on large jump
        if (Math.abs(deltaVfo) > 0) {
            const spanHz = this.spanKhz * 1000
            const shiftPx = Math.round(-(deltaVfo / spanHz) * w)
            if (Math.abs(shiftPx) >= w * 0.6) {
                this._clearWaterfall()
            } else if (shiftPx !== 0) {
                this._wfCtx.drawImage(this._wfCanvas, shiftPx, 0)
                this._wfCtx.fillStyle = '#04081C'
                if (shiftPx > 0) this._wfCtx.fillRect(0, 0, shiftPx, wfH)
                else this._wfCtx.fillRect(w + shiftPx, 0, -shiftPx, wfH)
            }
        }

        // Scroll waterfall down 2px and paint new top scanline
        const scrollStep = 2
        this._wfCtx.drawImage(this._wfCanvas, 0, 0, w, wfH - scrollStep, 0, scrollStep, w, wfH - scrollStep)
        const rowImg = this._wfCtx.createImageData(w, scrollStep)
        const data = rowImg.data
        const numBins = bins.length

        if (!this._peakHold || this._peakHold.length !== w) {
            this._peakHold = new Float32Array(w)
        }

        for (let x = 0; x < w; x++) {
            const binIdx = Math.min(numBins - 1, Math.floor((x / w) * numBins))
            const v = Math.max(0, Math.min(1, bins[binIdx] * this.gain))
            this._peakHold[x] = Math.max(v, this._peakHold[x] * 0.86)
            const palIdx = Math.min(255, Math.floor(v * 255)) * 4
            for (let row = 0; row < scrollStep; row++) {
                const off = (row * w + x) * 4
                data[off + 0] = WATERFALL_PAL[palIdx + 0]
                data[off + 1] = WATERFALL_PAL[palIdx + 1]
                data[off + 2] = WATERFALL_PAL[palIdx + 2]
                data[off + 3] = 255
            }
        }
        this._wfCtx.putImageData(rowImg, 0, 0)

        const ctx = this.ctx
        // 1. Spectrum background
        ctx.fillStyle = '#071224'
        ctx.fillRect(0, 0, w, specH)

        // Horizontal dB grid lines
        ctx.strokeStyle = 'rgba(100, 150, 210, 0.18)'
        ctx.lineWidth = 1
        for (let g = 1; g <= 3; g++) {
            const gy = Math.round((specH * g) / 4) + 0.5
            ctx.beginPath()
            ctx.moveTo(0, gy)
            ctx.lineTo(w, gy)
            ctx.stroke()
        }

        // Frequency grid & ruler bar
        ctx.fillStyle = '#101B2D'
        ctx.fillRect(0, specH, w, rulerH)

        const spanHz = this.spanKhz * 1000
        const startHz = vfoHz - spanHz / 2
        const endHz = vfoHz + spanHz / 2
        const tickStepHz = this.spanKhz <= 14 ? 2000 : this.spanKhz <= 28 ? 4000 : 5000
        const firstTick = Math.ceil(startHz / tickStepHz) * tickStepHz

        ctx.font = '10px "Segoe UI", Tahoma, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'

        for (let f = firstTick; f <= endHz; f += tickStepHz) {
            const x = Math.round(this._freqHzToX(f, w)) + 0.5
            ctx.strokeStyle = 'rgba(100, 150, 210, 0.2)'
            ctx.beginPath()
            ctx.moveTo(x, 0)
            ctx.lineTo(x, specH)
            ctx.stroke()

            ctx.fillStyle = '#B8D0EA'
            ctx.fillText(formatFreqKhz(f, 0), x, specH + rulerH / 2)
        }

        // Spectrum filled trace
        ctx.beginPath()
        ctx.moveTo(0, specH)
        for (let x = 0; x < w; x++) {
            const y = specH - 2 - this._peakHold[x] * (specH - 18)
            ctx.lineTo(x, y)
        }
        ctx.lineTo(w, specH)
        ctx.closePath()
        ctx.fillStyle = 'rgba(0, 196, 255, 0.26)'
        ctx.fill()

        ctx.beginPath()
        for (let x = 0; x < w; x++) {
            const y = specH - 2 - this._peakHold[x] * (specH - 18)
            if (x === 0) ctx.moveTo(x, y)
            else ctx.lineTo(x, y)
        }
        ctx.strokeStyle = '#38E8FF'
        ctx.lineWidth = 1.2
        ctx.stroke()

        // Draw spot callsign labels at top of spectrum
        ctx.font = 'bold 10px "Segoe UI", Tahoma, sans-serif'
        ctx.textAlign = 'center'
        let lastLabelX = -100
        for (const sp of spots) {
            if (sp.freqHz < startHz || sp.freqHz > endHz) continue
            const sx = this._freqHzToX(sp.freqHz, w)
            if (sx - lastLabelX < 46) continue
            lastLabelX = sx
            const st = log.getCallStatus(sp.call, bandId)
            ctx.fillStyle = st.status === 'DUPE' ? '#8C97A8' : st.status === 'MULT' ? '#FF6B6B' : '#70C4FF'
            ctx.fillText(sp.call, sx, 10)
            ctx.strokeStyle = ctx.fillStyle
            ctx.globalAlpha = 0.45
            ctx.beginPath()
            ctx.moveTo(sx, 16)
            ctx.lineTo(sx, specH)
            ctx.stroke()
            ctx.globalAlpha = 1
        }

        // 2. Blit waterfall
        ctx.drawImage(this._wfCanvas, 0, wfY)

        // 3. RX Passband highlight & Red VFO center line
        const rxCenterX = this._freqHzToX(vfoHz + (ritHz || 0), w)
        const pbHalfPx = Math.max(2, ((bandwidthHz / 2) / spanHz) * w)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
        ctx.fillRect(rxCenterX - pbHalfPx, 0, pbHalfPx * 2, h)

        const vfoX = Math.round(w / 2) + 0.5
        ctx.strokeStyle = '#FF3B30'
        ctx.lineWidth = 1.4
        ctx.beginPath()
        ctx.moveTo(vfoX, 0)
        ctx.lineTo(vfoX, h)
        ctx.stroke()

        // Hover cursor crosshair
        if (this.hoverX !== null) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)'
            ctx.lineWidth = 1
            ctx.setLineDash([3, 3])
            ctx.beginPath()
            ctx.moveTo(this.hoverX + 0.5, 0)
            ctx.lineTo(this.hoverX + 0.5, h)
            ctx.stroke()
            ctx.setLineDash([])
        }
    }
}
