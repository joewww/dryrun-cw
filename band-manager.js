// Multi-band HF CW frequency & station population manager + RF spectrum synthesizer

import { lookupCqZone } from "./prefix-geo.js"

export const BANDS = [
    { id: '160m', label: '160', startHz: 1800000,  endHz: 1860000,  defaultHz: 1825000,  weight: 0.6 },
    { id: '80m',  label: '80',  startHz: 3500000,  endHz: 3580000,  defaultHz: 3525000,  weight: 0.9 },
    { id: '40m',  label: '40',  startHz: 7000000,  endHz: 7070000,  defaultHz: 7025000,  weight: 1.1 },
    { id: '20m',  label: '20',  startHz: 14000000, endHz: 14070000, defaultHz: 14025000, weight: 1.3 },
    { id: '15m',  label: '15',  startHz: 21000000, endHz: 21070000, defaultHz: 21025000, weight: 1.0 },
    { id: '10m',  label: '10',  startHz: 28000000, endHz: 28070000, defaultHz: 28025000, weight: 0.8 },
]

export function getBandById(id) {
    return BANDS.find((b) => b.id === id) || BANDS[3]
}

export function getBandForFreqHz(freqHz) {
    for (const b of BANDS) {
        if (freqHz >= b.startHz - 50000 && freqHz <= b.endHz + 150000) return b
    }
    return null
}

export function formatFreqKhz(freqHz, decimals = 2) {
    return (freqHz / 1000).toFixed(decimals)
}

export class BandManager {
    constructor(getRandomCallFn) {
        this._getRandomCall = getRandomCallFn
        this.bandId = '20m'
        this.contestId = 'wpx'
        this.vfoByBand = new Map(BANDS.map((b) => [b.id, b.defaultHz]))
        this.stationsByBand = new Map(BANDS.map((b) => [b.id, []]))
        this.activity = 4
        this.myWpm = 28
        this.dxWpmType = 'standard'
        this.dxMinWpm = 18
        this.dxMaxWpm = 34
        this.nextStationSeq = 1
        this.workedKeys = new Set() // `${bandId}:${call}`
        this.elapsedMinutes = 0
        this._listeners = new Set()
    }

    onChange(fn) {
        this._listeners.add(fn)
        return () => this._listeners.delete(fn)
    }

    _emit(event) {
        for (const fn of this._listeners) fn(event)
    }

    get currentBand() {
        return getBandById(this.bandId)
    }

    get vfoHz() {
        return this.vfoByBand.get(this.bandId) || this.currentBand.defaultHz
    }

    setConfig({ contestId, activity, myWpm, dxWpmType, dxMinWpm, dxMaxWpm }) {
        if (contestId) this.contestId = contestId
        if (typeof activity === 'number') this.activity = activity
        if (typeof myWpm === 'number') this.myWpm = myWpm
        if (dxWpmType) this.dxWpmType = dxWpmType
        if (typeof dxMinWpm === 'number') this.dxMinWpm = dxMinWpm
        if (typeof dxMaxWpm === 'number') this.dxMaxWpm = dxMaxWpm
    }

    resetAll() {
        this.workedKeys.clear()
        this.elapsedMinutes = 0
        for (const b of BANDS) {
            this.stationsByBand.set(b.id, [])
            this.populateBand(b.id)
        }
        this._emit({ type: 'bands_reset' })
    }

    _targetCountForBand(band) {
        const base = 12 + this.activity * 2.4
        return Math.max(8, Math.min(36, Math.round(base * band.weight)))
    }

    _pickWpm() {
        if (this.dxWpmType === 'individual') {
            const lo = Math.min(this.dxMinWpm, this.dxMaxWpm)
            const hi = Math.max(this.dxMinWpm, this.dxMaxWpm)
            return Math.round(lo + Math.random() * (hi - lo))
        }
        return Math.max(15, Math.min(45, Math.round(this.myWpm * (0.72 + Math.random() * 0.42))))
    }

    _createStation(band, existing) {
        const raw = this._getRandomCall ? this._getRandomCall() : `W${Math.floor(Math.random() * 9) + 1}AW`
        let call = ''
        let ex1 = ''
        let ex2 = ''
        if (Array.isArray(raw)) {
            call = String(raw[0] || 'K1LZ').toUpperCase()
            ex1 = String(raw[1] || '').toUpperCase()
            ex2 = String(raw[2] || '').toUpperCase()
        } else if (raw && typeof raw === 'object') {
            call = String(raw.call || 'K1LZ').toUpperCase()
            ex1 = String(raw.exchange1 || '').toUpperCase()
            ex2 = String(raw.exchange2 || '').toUpperCase()
        } else {
            call = String(raw || 'K1LZ').toUpperCase()
        }
        const cqZone = lookupCqZone(call)
        if (this.contestId === 'cqww') {
            ex1 = String(cqZone).padStart(2, '0')
            ex2 = ''
        } else if (this.contestId === 'cwt') {
            if (!ex1) ex1 = 'BOB'
            if (!ex2) ex2 = String(100 + Math.floor(Math.random() * 3500))
        }
        // Pick a frequency spaced at least 550 Hz from other stations on this band
        let freqHz = band.startHz + 2000 + Math.floor(Math.random() * ((band.endHz - band.startHz - 4000) / 100)) * 100
        for (let tries = 0; tries < 25; tries++) {
            const candidate = band.startHz + 2000 + Math.floor(Math.random() * ((band.endHz - band.startHz - 4000) / 100)) * 100
            const tooClose = existing.some((s) => Math.abs(s.freqHz - candidate) < 550)
            if (!tooClose) {
                freqHz = candidate
                break
            }
        }
        // Avoid spawning directly on top of the current VFO when populating
        if (band.id === this.bandId && Math.abs(freqHz - this.vfoHz) < 700) {
            freqHz = Math.min(band.endHz - 1000, freqHz + 1200)
        }

        const skills = 1 + Math.floor(Math.random() * 3)
        const nr = 1 + Math.floor(Math.random() * Math.max(12, Math.round((this.elapsedMinutes + 8) * skills * 2.5)))
        const strengthRoll = Math.random()
        const amplitude = 8500 + strengthRoll * 24000 // S5 to S9+20
        const snrDb = Math.round(8 + strengthRoll * 28)

        return {
            id: `stn_${this.nextStationSeq++}`,
            band: band.id,
            contestId: this.contestId,
            freqHz,
            call,
            wpm: this._pickWpm(),
            nr,
            rst: 599,
            cqZone,
            exchange1: ex1,
            exchange2: ex2,
            amplitude,
            snrDb,
            worked: this.workedKeys.has(`${band.id}:${call}`),
            createdAt: Date.now(),
            lifetimeMs: (4 + Math.random() * 12) * 60000,
            keySeed: Math.random() * 1000,
            cqPeriodSec: 6.5 + Math.random() * 4.5,
        }
    }

    populateBand(bandId) {
        const band = getBandById(bandId)
        const list = this.stationsByBand.get(band.id) || []
        const target = this._targetCountForBand(band)
        const usedCalls = new Set(list.map((s) => s.call))
        let safety = 0
        while (list.length < target && safety < 200) {
            safety++
            const stn = this._createStation(band, list)
            if (usedCalls.has(stn.call)) continue
            usedCalls.add(stn.call)
            list.push(stn)
        }
        list.sort((a, b) => a.freqHz - b.freqHz)
        this.stationsByBand.set(band.id, list)
        return list
    }

    setBand(bandId) {
        const band = getBandById(bandId)
        if (!band) return
        this.bandId = band.id
        if ((this.stationsByBand.get(band.id) || []).length === 0) {
            this.populateBand(band.id)
        }
        this._emit({ type: 'band_changed', bandId: this.bandId, vfoHz: this.vfoHz })
    }

    setVfo(freqHz, bandId = null) {
        if (bandId && bandId !== this.bandId) {
            this.bandId = getBandById(bandId).id
        } else {
            const inferred = getBandForFreqHz(freqHz)
            if (inferred && inferred.id !== this.bandId) {
                this.bandId = inferred.id
            }
        }
        const band = this.currentBand
        const clamped = Math.max(band.startHz, Math.min(band.endHz, Math.round(freqHz / 10) * 10))
        this.vfoByBand.set(this.bandId, clamped)
        this._emit({ type: 'vfo_changed', bandId: this.bandId, vfoHz: clamped })
        return clamped
    }

    tuneBy(deltaHz) {
        return this.setVfo(this.vfoHz + deltaHz)
    }

    getStations(bandId = this.bandId) {
        return this.stationsByBand.get(bandId) || []
    }

    getAllStations() {
        const out = []
        for (const list of this.stationsByBand.values()) {
            for (const s of list) out.push(s)
        }
        return out
    }

    getNearbyStations(rangeHz = 2500) {
        const vfo = this.vfoHz
        const list = this.getStations(this.bandId)
        const result = []
        for (const s of list) {
            const offset = s.freqHz - vfo
            if (Math.abs(offset) <= rangeHz) {
                result.push({
                    id: s.id,
                    band: s.band,
                    call: s.call,
                    contestId: this.contestId,
                    freqOffsetHz: offset,
                    wpm: s.wpm,
                    nr: s.nr,
                    rst: s.rst,
                    exchange1: s.exchange1,
                    exchange2: s.exchange2,
                    amplitude: s.amplitude,
                    worked: this.workedKeys.has(`${s.band}:${s.call}`),
                })
            }
        }
        return result
    }

    findStationNearVfo(toleranceHz = 280) {
        const vfo = this.vfoHz
        let best = null
        let bestDist = Infinity
        for (const s of this.getStations(this.bandId)) {
            const d = Math.abs(s.freqHz - vfo)
            if (d <= toleranceHz && d < bestDist) {
                best = s
                bestDist = d
            }
        }
        return best
    }

    markWorked(call, bandId = this.bandId) {
        const key = `${bandId}:${call.toUpperCase()}`
        this.workedKeys.add(key)
        const list = this.getStations(bandId)
        for (const s of list) {
            if (s.call === call.toUpperCase()) s.worked = true
        }
    }

    syncWorkedSet(workedKeysSet) {
        this.workedKeys = new Set(workedKeysSet)
        for (const list of this.stationsByBand.values()) {
            for (const s of list) {
                s.worked = this.workedKeys.has(`${s.band}:${s.call}`)
            }
        }
    }

    tick(nowMs, elapsedSec = 0) {
        this.elapsedMinutes = elapsedSec / 60
        let changed = false
        for (const band of BANDS) {
            const list = this.stationsByBand.get(band.id) || []
            const target = this._targetCountForBand(band)
            // Retire expired stations not near current VFO
            for (let i = list.length - 1; i >= 0; i--) {
                const s = list[i]
                const nearVfo = band.id === this.bandId && Math.abs(s.freqHz - this.vfoHz) < 1800
                if (!nearVfo && (nowMs - s.createdAt) > s.lifetimeMs) {
                    list.splice(i, 1)
                    changed = true
                }
            }
            // Refill gently
            if (list.length < target && Math.random() < 0.35) {
                const usedCalls = new Set(list.map((s) => s.call))
                const stn = this._createStation(band, list)
                if (!usedCalls.has(stn.call)) {
                    list.push(stn)
                    list.sort((a, b) => a.freqHz - b.freqHz)
                    changed = true
                }
            }
        }
        if (changed) this._emit({ type: 'stations_updated' })
    }

    // Generate simulated RF spectrum array (dB values in range [0..1]) for Band Scope
    getSpectrumBins(centerHz, spanHz, numBins, liveActivity = null, qrnEnabled = false, nowSec = 0) {
        const bins = new Float32Array(numBins)
        const startHz = centerHz - spanHz / 2
        const hzPerBin = spanHz / numBins

        // 1. Noise floor + subtle QRN impulses
        for (let i = 0; i < numBins; i++) {
            let n = 0.08 + Math.random() * 0.07
            if (qrnEnabled && Math.random() < 0.04) n += Math.random() * 0.25
            bins[i] = n
        }

        // Map live AudioWorklet runner station keying levels by station ID
        const liveRunnerMap = new Map()
        if (liveActivity && Array.isArray(liveActivity.runners)) {
            for (const r of liveActivity.runners) {
                liveRunnerMap.set(r.id, r.level)
            }
        }

        const addCarrier = (freqHz, peakLevel) => {
            if (peakLevel <= 0.02) return
            const binF = (freqHz - startHz) / hzPerBin
            const centerBin = Math.round(binF)
            if (centerBin < -3 || centerBin >= numBins + 3) return
            // Crisp CW carrier shape (~150-250 Hz visual width)
            const sigma = Math.max(0.9, 95 / hzPerBin)
            const radius = Math.ceil(sigma * 3)
            for (let b = centerBin - radius; b <= centerBin + radius; b++) {
                if (b < 0 || b >= numBins) continue
                const d = (b - binF) / sigma
                const energy = peakLevel * Math.exp(-0.5 * d * d)
                if (energy > bins[b]) bins[b] = Math.min(1, bins[b] * 0.35 + energy)
            }
        }

        // 2. Band running stations
        const stations = this.getStations(this.bandId)
        for (const s of stations) {
            if (s.freqHz < startHz - 500 || s.freqHz > startHz + spanHz + 500) continue
            let keyLevel = 0
            if (liveRunnerMap.has(s.id)) {
                keyLevel = liveRunnerMap.get(s.id)
            } else {
                // Realistic Morse-like CQ pulsing for stations outside AudioWorklet passband
                const cycle = (nowSec + s.keySeed) % s.cqPeriodSec
                if (cycle < s.cqPeriodSec * 0.52) {
                    const ditRate = s.wpm * 0.85
                    const p1 = Math.sin(nowSec * ditRate * 2.1 + s.keySeed)
                    const p2 = Math.cos(nowSec * ditRate * 0.77 + s.keySeed * 1.7)
                    keyLevel = (p1 + p2 * 0.5) > -0.1 ? 1 : 0
                }
            }
            if (keyLevel > 0.04) {
                const normAmp = Math.min(0.95, 0.32 + (s.amplitude / 34000) * 0.62)
                addCarrier(s.freqHz, normAmp * keyLevel)
            }
        }

        // 3. Active Run pileup callers around VFO
        if (liveActivity && Array.isArray(liveActivity.pileup)) {
            const vfo = this.vfoHz
            for (const p of liveActivity.pileup) {
                const normAmp = Math.min(0.95, 0.35 + (p.amp / 34000) * 0.58)
                addCarrier(vfo + p.offsetHz, normAmp * p.level)
            }
        }

        // 4. Own TX carrier spike on VFO
        if (liveActivity && liveActivity.tx) {
            addCarrier(this.vfoHz, 1.0)
        }

        return bins
    }
}
