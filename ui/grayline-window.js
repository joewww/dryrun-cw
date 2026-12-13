// N1MM+ Gray Line Window (World Map, Real-Time Solar Terminator, Clickable Spot Pins, Great-Circle Beam Path)

import {
    WORLD_POLYGONS,
    calcSolarPosition,
    solarElevationDeg,
    lookupCallGeo,
    calcGreatCircle,
} from "../prefix-geo.js"
import { formatFreqKhz } from "../band-manager.js"

export class GraylineWindow {
    constructor(app) {
        this.app = app
        this.root = document.createElement('div')
        this.root.className = 'grayline-root'
        this.utcOffsetHours = 0
        this.showSpots = true
        this.showPath = true
        this.showGrid = true
        this._spotHits = []
        this._lastState = null

        // Small offscreen canvas for smooth solar terminator overlay (180x90)
        this._shadeCanvas = document.createElement('canvas')
        this._shadeCanvas.width = 180
        this._shadeCanvas.height = 90
        this._shadeCtx = this._shadeCanvas.getContext('2d')

        this._build()
        this._bindEvents()
    }

    _build() {
        this.root.innerHTML = `
            <div class="gl-toolbar">
                <span class="gl-utc" id="gl-utc">UTC 00:00</span>
                <div class="gl-offset-wrap" title="Shift UTC time to preview Gray Line propagation">
                    <label>Offset:</label>
                    <input type="range" id="gl-offset" min="-12" max="12" step="0.5" value="0" />
                    <span id="gl-offset-val">0h</span>
                    <button type="button" class="mini-clr" id="gl-now">Now</button>
                </div>
                <div class="gl-checks">
                    <label><input type="checkbox" id="gl-chk-spots" checked> Spots</label>
                    <label><input type="checkbox" id="gl-chk-path" checked> Path</label>
                    <label><input type="checkbox" id="gl-chk-grid" checked> Grid</label>
                </div>
            </div>
            <div class="gl-canvas-wrap" id="gl-wrap">
                <canvas id="gl-canvas"></canvas>
                <div class="gl-tooltip hidden" id="gl-tip"></div>
            </div>
            <div class="gl-statusbar">
                <span id="gl-qth-info">QTH: --</span>
                <span id="gl-dx-info">Hover/click spots to QSY</span>
            </div>
        `
        this.utcEl = this.root.querySelector('#gl-utc')
        this.offsetIn = this.root.querySelector('#gl-offset')
        this.offsetValEl = this.root.querySelector('#gl-offset-val')
        this.wrapEl = this.root.querySelector('#gl-wrap')
        this.canvas = this.root.querySelector('#gl-canvas')
        this.ctx = this.canvas.getContext('2d')
        this.tipEl = this.root.querySelector('#gl-tip')
        this.qthInfoEl = this.root.querySelector('#gl-qth-info')
        this.dxInfoEl = this.root.querySelector('#gl-dx-info')
    }

    _bindEvents() {
        this.offsetIn.addEventListener('input', () => {
            this.utcOffsetHours = Number(this.offsetIn.value)
            this.offsetValEl.textContent = `${this.utcOffsetHours > 0 ? '+' : ''}${this.utcOffsetHours}h`
            this.redraw()
        })
        this.root.querySelector('#gl-now').addEventListener('click', () => {
            this.utcOffsetHours = 0
            this.offsetIn.value = '0'
            this.offsetValEl.textContent = '0h'
            this.redraw()
        })
        this.root.querySelector('#gl-chk-spots').addEventListener('change', (e) => {
            this.showSpots = e.target.checked
            this.redraw()
        })
        this.root.querySelector('#gl-chk-path').addEventListener('change', (e) => {
            this.showPath = e.target.checked
            this.redraw()
        })
        this.root.querySelector('#gl-chk-grid').addEventListener('change', (e) => {
            this.showGrid = e.target.checked
            this.redraw()
        })

        this.canvas.addEventListener('mousemove', (e) => {
            const hit = this._hitTestSpot(e)
            if (hit) {
                const rect = this.canvas.getBoundingClientRect()
                const x = e.clientX - rect.left
                const y = e.clientY - rect.top
                this.canvas.style.cursor = 'pointer'
                this.tipEl.textContent = `${hit.spot.call} • ${formatFreqKhz(hit.spot.freqHz, 1)} kHz (${hit.geo.entity})`
                this.tipEl.style.left = `${Math.min(rect.width - 150, Math.max(4, x + 10))}px`
                this.tipEl.style.top = `${Math.max(4, y - 24)}px`
                this.tipEl.classList.remove('hidden')
            } else {
                this.canvas.style.cursor = 'default'
                this.tipEl.classList.add('hidden')
            }
        })

        this.canvas.addEventListener('mouseleave', () => {
            this.tipEl.classList.add('hidden')
            this.canvas.style.cursor = 'default'
        })

        this.canvas.addEventListener('click', (e) => {
            const hit = this._hitTestSpot(e)
            if (hit) {
                this.app.qsyTo(hit.spot.freqHz, hit.spot.band, hit.spot.call, true)
            }
        })
    }

    _hitTestSpot(e) {
        const rect = this.canvas.getBoundingClientRect()
        const mx = e.clientX - rect.left
        const my = e.clientY - rect.top
        let best = null
        let bestD2 = 100 // 10px radius
        for (const h of this._spotHits) {
            const dx = h.x - mx
            const dy = h.y - my
            const d2 = dx * dx + dy * dy
            if (d2 <= bestD2) {
                best = h
                bestD2 = d2
            }
        }
        return best
    }

    _lonLatToXY(lon, lat, w, h) {
        const x = ((lon + 180) / 360) * w
        const y = ((90 - lat) / 180) * h
        return { x, y }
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
        const { myCall, activeCall, bandId, spots, log } = this._lastState

        const rect = this.wrapEl.getBoundingClientRect()
        const w = Math.max(200, Math.floor(rect.width))
        const h = Math.max(100, Math.floor(rect.height))
        const dpr = window.devicePixelRatio || 1

        if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
            this.canvas.width = Math.floor(w * dpr)
            this.canvas.height = Math.floor(h * dpr)
            this.canvas.style.width = `${w}px`
            this.canvas.style.height = `${h}px`
        }

        const simDate = new Date(Date.now() + this.utcOffsetHours * 3600000)
        const solar = calcSolarPosition(simDate)
        this.utcEl.textContent = `UTC ${String(simDate.getUTCHours()).padStart(2, '0')}:${String(simDate.getUTCMinutes()).padStart(2, '0')}`

        const ctx = this.ctx
        ctx.save()
        ctx.scale(dpr, dpr)

        // 1. Daylight ocean background
        ctx.fillStyle = '#7FB6E0'
        ctx.fillRect(0, 0, w, h)

        // 2. Landmass polygons
        ctx.fillStyle = '#B8D4A4'
        ctx.strokeStyle = '#6E8F64'
        ctx.lineWidth = 0.8
        for (const poly of WORLD_POLYGONS) {
            ctx.beginPath()
            for (let i = 0; i < poly.length; i++) {
                const pt = this._lonLatToXY(poly[i][0], poly[i][1], w, h)
                if (i === 0) ctx.moveTo(pt.x, pt.y)
                else ctx.lineTo(pt.x, pt.y)
            }
            ctx.closePath()
            ctx.fill()
            ctx.stroke()
        }

        // 3. Lat/Lon grid
        if (this.showGrid) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)'
            ctx.lineWidth = 0.6
            for (let lon = -150; lon <= 150; lon += 30) {
                const x = ((lon + 180) / 360) * w
                ctx.beginPath()
                ctx.moveTo(x, 0)
                ctx.lineTo(x, h)
                ctx.stroke()
            }
            for (let lat = -60; lat <= 60; lat += 30) {
                const y = ((90 - lat) / 180) * h
                ctx.beginPath()
                ctx.moveTo(0, y)
                ctx.lineTo(w, y)
                ctx.stroke()
            }
        }

        // 4. Solar Terminator & Gray Line overlay (180x90 smooth shading)
        const sw = this._shadeCanvas.width
        const sh = this._shadeCanvas.height
        const img = this._shadeCtx.createImageData(sw, sh)
        const d = img.data
        for (let py = 0; py < sh; py++) {
            const lat = 90 - ((py + 0.5) / sh) * 180
            for (let px = 0; px < sw; px++) {
                const lon = ((px + 0.5) / sw) * 360 - 180
                const elev = solarElevationDeg(lat, lon, solar)
                const idx = (py * sw + px) * 4
                if (elev >= 3) {
                    // Full daylight: transparent
                    d[idx + 3] = 0
                } else if (elev > -10) {
                    // Twilight / Gray Line band: smooth warm-amber to dusk-indigo transition
                    const t = (3 - elev) / 13 // 0 at day edge, 1 at night edge
                    const glow = Math.sin(t * Math.PI) // peaks right on terminator
                    d[idx + 0] = Math.round(140 * glow + 8 * (1 - glow))
                    d[idx + 1] = Math.round(78 * glow + 18 * (1 - glow))
                    d[idx + 2] = Math.round(55 + 45 * t)
                    d[idx + 3] = Math.round(35 + t * 135)
                } else {
                    // Deep night
                    d[idx + 0] = 6
                    d[idx + 1] = 16
                    d[idx + 2] = 44
                    d[idx + 3] = 168
                }
            }
        }
        this._shadeCtx.putImageData(img, 0, 0)
        ctx.imageSmoothingEnabled = true
        ctx.drawImage(this._shadeCanvas, 0, 0, w, h)

        // 5. Subsolar Sun marker
        const sunPt = this._lonLatToXY(solar.subsolarLon, solar.subsolarLat, w, h)
        ctx.fillStyle = '#FFE047'
        ctx.strokeStyle = '#C98A00'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(sunPt.x, sunPt.y, 4.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()

        // 6. Active Spots plotted on map
        this._spotHits = []
        if (this.showSpots && spots) {
            for (const sp of spots) {
                const geo = lookupCallGeo(sp.call)
                if (!geo) continue
                // Slight deterministic jitter by call hash so co-located stations don't stack on 1 pixel
                let hash = 0
                for (let i = 0; i < sp.call.length; i++) hash = (hash * 31 + sp.call.charCodeAt(i)) | 0
                const jLat = ((hash % 11) - 5) * 0.45
                const jLon = (((hash >> 4) % 11) - 5) * 0.55
                const pt = this._lonLatToXY(geo.lon + jLon, geo.lat + jLat, w, h)
                const st = log.getCallStatus(sp.call, sp.band)

                const isCurBand = sp.band === bandId
                const fill = st.status === 'DUPE' ? '#9CA3AF' : st.status === 'MULT' ? '#FF3B30' : '#38BDF8'
                ctx.fillStyle = fill
                ctx.strokeStyle = '#0F172A'
                ctx.lineWidth = isCurBand ? 1.2 : 0.7
                ctx.beginPath()
                ctx.arc(pt.x, pt.y, isCurBand ? 3.8 : 2.6, 0, Math.PI * 2)
                ctx.fill()
                ctx.stroke()

                this._spotHits.push({ x: pt.x, y: pt.y, spot: sp, geo })
            }
        }

        // 7. Home QTH marker & Great-Circle Path to active callsign
        const myGeo = lookupCallGeo(myCall)
        const myPt = myGeo ? this._lonLatToXY(myGeo.lon, myGeo.lat, w, h) : null
        if (myGeo) {
            this.qthInfoEl.textContent = `QTH: ${myCall} (${myGeo.entity})`
        }

        const cleanDx = String(activeCall || '').toUpperCase().trim()
        if (this.showPath && myGeo && cleanDx.length >= 2) {
            const dxGeo = lookupCallGeo(cleanDx)
            if (dxGeo) {
                const gc = calcGreatCircle(myGeo.lat, myGeo.lon, dxGeo.lat, dxGeo.lon, 56)
                ctx.strokeStyle = '#FFD700'
                ctx.lineWidth = 1.6
                ctx.beginPath()
                let prevX = null
                for (let i = 0; i < gc.pathPoints.length; i++) {
                    const p = this._lonLatToXY(gc.pathPoints[i].lon, gc.pathPoints[i].lat, w, h)
                    // Break segment cleanly on antimeridian wrap
                    if (prevX === null || Math.abs(p.x - prevX) > w * 0.45) {
                        ctx.moveTo(p.x, p.y)
                    } else {
                        ctx.lineTo(p.x, p.y)
                    }
                    prevX = p.x
                }
                ctx.stroke()

                // Highlight DX endpoint
                const dxPt = this._lonLatToXY(dxGeo.lon, dxGeo.lat, w, h)
                ctx.fillStyle = '#FFD700'
                ctx.strokeStyle = '#000000'
                ctx.lineWidth = 1.2
                ctx.beginPath()
                ctx.arc(dxPt.x, dxPt.y, 4.5, 0, Math.PI * 2)
                ctx.fill()
                ctx.stroke()

                this.dxInfoEl.textContent = `DX: ${cleanDx} (${dxGeo.entity}) • ${gc.bearingDeg}° • ${gc.distanceKm.toLocaleString()} km`
            }
        } else {
            this.dxInfoEl.textContent = `Click any spot dot to QSY (${spots?.length || 0} plotted)`
        }

        // Draw Home QTH pin on top
        if (myPt) {
            ctx.fillStyle = '#22C55E'
            ctx.strokeStyle = '#FFFFFF'
            ctx.lineWidth = 1.5
            ctx.beginPath()
            ctx.arc(myPt.x, myPt.y, 4.5, 0, Math.PI * 2)
            ctx.fill()
            ctx.stroke()
        }

        ctx.restore()
    }
}
