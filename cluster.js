// Simulated DX Cluster / RBN spot feed integrated with BandManager

const SPOTTERS = [
    'W3LPL-#', 'K3LR-#', 'KM3T-#', 'N6TV-#', 'VE7CC-#',
    'DL8LAS-#', 'DK0TE-#', 'SM6FKT-#', 'OH6BG-#', 'G4ZFE-#',
    'LZ7AA-#', 'HA1VHF-#', 'JA4ZRK-#', 'ZL2HAM-#', 'PY1NB-#',
]

export class DxCluster {
    constructor(bandManager) {
        this.bandManager = bandManager
        this.spots = [] // newest first
        this.maxSpots = 200
        this.spotLifetimeMs = 15 * 60 * 1000
        this.rateMode = 'normal' // slow | normal | fast | pileup
        this.paused = false
        this.nextSpotSeq = 1
        this._listeners = new Set()
        this._lastAutoSpotMs = 0
    }

    onChange(fn) {
        this._listeners.add(fn)
        return () => this._listeners.delete(fn)
    }

    _emit() {
        for (const fn of this._listeners) fn()
    }

    clear() {
        this.spots = []
        this._emit()
    }

    _intervalMs() {
        switch (this.rateMode) {
            case 'slow': return 7500
            case 'fast': return 2200
            case 'pileup': return 1100
            default: return 4200
        }
    }

    _formatUtcHHMM(date = new Date()) {
        const hh = String(date.getUTCHours()).padStart(2, '0')
        const mm = String(date.getUTCMinutes()).padStart(2, '0')
        return `${hh}${mm}Z`
    }

    seedInitialSpots() {
        this.spots = []
        const now = Date.now()
        // Populate initial cluster spots from active band stations (weighted to current band)
        const currentStations = this.bandManager.getStations(this.bandManager.bandId)
        const allStations = this.bandManager.getAllStations()

        const picked = new Set()
        // Pick ~10 spots on current band first
        const shuffledCurrent = [...currentStations].sort(() => Math.random() - 0.5)
        for (let i = 0; i < Math.min(11, shuffledCurrent.length); i++) {
            const stn = shuffledCurrent[i]
            picked.add(stn.id)
            this._pushSpotFromStation(stn, now - (11 - i) * 9000)
        }
        // Pick ~12 spots across other bands
        const shuffledAll = [...allStations].sort(() => Math.random() - 0.5)
        let addedOther = 0
        for (const stn of shuffledAll) {
            if (picked.has(stn.id)) continue
            if (stn.band === this.bandManager.bandId) continue
            picked.add(stn.id)
            this._pushSpotFromStation(stn, now - (15 - addedOther) * 11000)
            addedOther++
            if (addedOther >= 14) break
        }
        this.spots.sort((a, b) => b.timestamp - a.timestamp)
        this._emit()
    }

    _pushSpotFromStation(stn, timestamp = Date.now()) {
        const spotter = SPOTTERS[Math.floor(Math.random() * SPOTTERS.length)]
        const snr = Math.max(5, Math.min(45, stn.snrDb + Math.round((Math.random() - 0.5) * 6)))
        const comment = `CW ${String(snr).padStart(2, ' ')} dB ${stn.wpm} WPM CQ`
        // Deduplicate same call+band (update existing spot with fresher time/freq)
        const existingIdx = this.spots.findIndex((sp) => sp.call === stn.call && sp.band === stn.band)
        if (existingIdx >= 0) {
            this.spots.splice(existingIdx, 1)
        }
        const spot = {
            id: `sp_${this.nextSpotSeq++}`,
            stationId: stn.id,
            call: stn.call,
            band: stn.band,
            freqHz: stn.freqHz,
            spotter,
            comment,
            wpm: stn.wpm,
            snr,
            timestamp,
            utc: this._formatUtcHHMM(new Date(timestamp)),
            manual: false,
        }
        this.spots.unshift(spot)
        if (this.spots.length > this.maxSpots) {
            this.spots.length = this.maxSpots
        }
        return spot
    }

    addManualSpot(call, freqHz, band, spotter, comment = 'CQ WPX') {
        const cleanCall = String(call || '').toUpperCase().trim()
        if (!cleanCall) return null
        const now = Date.now()
        const existingIdx = this.spots.findIndex((sp) => sp.call === cleanCall && sp.band === band)
        if (existingIdx >= 0) this.spots.splice(existingIdx, 1)
        const spot = {
            id: `sp_${this.nextSpotSeq++}`,
            stationId: null,
            call: cleanCall,
            band,
            freqHz,
            spotter: (spotter || 'SELF').toUpperCase(),
            comment: comment || 'CQ',
            wpm: 0,
            snr: 20,
            timestamp: now,
            utc: this._formatUtcHHMM(new Date(now)),
            manual: true,
        }
        this.spots.unshift(spot)
        if (this.spots.length > this.maxSpots) this.spots.length = this.maxSpots
        this._emit()
        return spot
    }

    tick(nowMs) {
        // Expire old spots or stations that went QRT
        const activeIds = new Set(this.bandManager.getAllStations().map((s) => s.id))
        const before = this.spots.length
        this.spots = this.spots.filter((sp) => {
            if (nowMs - sp.timestamp > this.spotLifetimeMs) return false
            if (sp.stationId && !activeIds.has(sp.stationId)) return false
            return true
        })
        let changed = this.spots.length !== before

        if (!this.paused && (nowMs - this._lastAutoSpotMs) >= this._intervalMs()) {
            this._lastAutoSpotMs = nowMs
            // 65% chance spot current band, 35% chance any band
            const pool = Math.random() < 0.65
                ? this.bandManager.getStations(this.bandManager.bandId)
                : this.bandManager.getAllStations()
            if (pool.length > 0) {
                const stn = pool[Math.floor(Math.random() * pool.length)]
                this._pushSpotFromStation(stn, nowMs)
                changed = true
            }
        }
        if (changed) this._emit()
    }

    getBandmapSpots(bandId) {
        const list = this.spots.filter((sp) => sp.band === bandId)
        return list.sort((a, b) => a.freqHz - b.freqHz)
    }

    getTelnetSpots({ currentBandOnly = false, bandId = null } = {}) {
        if (currentBandOnly && bandId) {
            return this.spots.filter((sp) => sp.band === bandId)
        }
        return this.spots
    }
}
