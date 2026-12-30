// Multi-band, Multi-Contest (CQ WPX CW, CQ WW CW, CWOps CWT) Log, Scoring & UBN Engine

import { BANDS } from "./band-manager.js"
import { extractWpxPrefix, lookupCallGeo } from "./prefix-geo.js"
import { getContestDef } from "./contests.js"

const LOW_BANDS = new Set(['160m', '80m', '40m'])

export const CheckStatus = {
    PENDING: '',
    OK: 'OK',
    NIL: 'NIL',
    CALL: 'CALL',
    NR: 'NR',
    ZN: 'ZN',
    NAME: 'NAME',
    RST: 'RST',
    DUP: 'DUP',
}

export function levenshtein(a, b) {
    const s = String(a || '')
    const t = String(b || '')
    const m = s.length
    const n = t.length
    if (m === 0) return n
    if (n === 0) return m
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
    for (let i = 0; i <= m; i++) dp[i][0] = i
    for (let j = 0; j <= n; j++) dp[0][j] = j
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = s[i - 1] === t[j - 1] ? 0 : 1
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
        }
    }
    return dp[m][n]
}

export class N1mmLog {
    constructor(myCall = 'T3ST', contestId = 'wpx') {
        this.myCall = String(myCall || 'T3ST').toUpperCase()
        this.contestId = contestId || 'wpx'
        this.qsos = []
        this.nextId = 1
        this.nextSerial = 1
        this._listeners = new Set()
        this._pendingVerifications = []
        this._rebuildStats()
    }

    onChange(fn) {
        this._listeners.add(fn)
        return () => this._listeners.delete(fn)
    }

    _emit() {
        for (const fn of this._listeners) fn()
    }

    setMyCall(call) {
        this.myCall = String(call || 'T3ST').toUpperCase().trim()
        this._rebuildStats()
        this._emit()
    }

    setContest(contestId) {
        this.contestId = getContestDef(contestId).id
        this.wipe()
    }

    wipe() {
        this.qsos = []
        this.nextId = 1
        this.nextSerial = 1
        this._pendingVerifications = []
        this._rebuildStats()
        this._emit()
    }

    _calcPoints(call, bandId) {
        if (this.contestId === 'cwt') {
            return 1
        }
        const myGeo = lookupCallGeo(this.myCall)
        const hisGeo = lookupCallGeo(call)
        if (this.contestId === 'cqww') {
            if (!myGeo || !hisGeo) return 1
            if (myGeo.dxcc === hisGeo.dxcc) return 0
            if (myGeo.cont === hisGeo.cont) {
                return myGeo.cont === 'NA' ? 2 : 1
            }
            return 3
        }
        // CQ WPX CW
        const lowBand = LOW_BANDS.has(bandId)
        if (!myGeo || !hisGeo) return lowBand ? 2 : 1
        if (myGeo.dxcc === hisGeo.dxcc) return 1
        if (myGeo.cont === hisGeo.cont) return lowBand ? 2 : 1
        return lowBand ? 6 : 3
    }

    _rebuildStats() {
        this.workedBandCalls = new Set() // `${band}:${call}`
        this.rawPrefixes = new Set()
        this.verifiedPrefixes = new Set()
        this.rawBandZones = new Set()     // `${band}:${zone}`
        this.rawBandCountries = new Set() // `${band}:${dxcc}`
        this.verBandZones = new Set()
        this.verBandCountries = new Set()
        this.rawCwtCalls = new Set()
        this.verCwtCalls = new Set()

        this.rawPoints = 0
        this.verifiedPoints = 0
        this.rawQsoCount = 0
        this.verifiedQsoCount = 0

        const bandMap = new Map()
        for (const b of BANDS) {
            bandMap.set(b.id, {
                band: b.id,
                label: b.label,
                qsos: 0,
                pts: 0,
                mults: 0,
                zones: 0,
                countries: 0,
                verQsos: 0,
                verPts: 0,
            })
        }

        const seenBandCall = new Set()

        for (const q of this.qsos) {
            const key = `${q.band}:${q.call}`
            q.isDupe = seenBandCall.has(key)
            seenBandCall.add(key)
            this.workedBandCalls.add(key)

            const geo = lookupCallGeo(q.call)
            q.prefix = extractWpxPrefix(q.call)
            q.dxcc = geo?.dxcc || 'Unknown'
            q.zoneNum = parseInt(q.rcvEx1, 10) || geo?.zone || 14
            q.isMult = false
            q.multTag = ''

            if (q.isDupe) {
                q.pts = 0
                q.check = CheckStatus.DUP
                q.errorType = 'DUP'
            } else {
                if (q.check === CheckStatus.DUP || q.errorType === 'DUP') {
                    q.check = CheckStatus.NIL
                    q.errorType = 'NIL'
                    if (q._verData) {
                        this._applyVerificationToQso(q, q._verData)
                    }
                }
                q.pts = this._calcPoints(q.call, q.band)
                const bRow = bandMap.get(q.band)

                if (this.contestId === 'wpx') {
                    if (q.prefix && !this.rawPrefixes.has(q.prefix)) {
                        q.isMult = true
                        q.multTag = q.prefix
                        this.rawPrefixes.add(q.prefix)
                        if (bRow) bRow.mults++
                    }
                    if (q.check === CheckStatus.OK && q.prefix) {
                        this.verifiedPrefixes.add(q.prefix)
                    }
                } else if (this.contestId === 'cqww') {
                    const zKey = `${q.band}:${q.zoneNum}`
                    const cKey = `${q.band}:${q.dxcc}`
                    let newZ = false
                    let newC = false
                    if (!this.rawBandZones.has(zKey)) {
                        this.rawBandZones.add(zKey)
                        newZ = true
                        if (bRow) bRow.zones++
                    }
                    if (!this.rawBandCountries.has(cKey)) {
                        this.rawBandCountries.add(cKey)
                        newC = true
                        if (bRow) bRow.countries++
                    }
                    q.isMult = newZ || newC
                    q.multTag = (newZ && newC) ? 'Z+C' : newZ ? `Z${q.zoneNum}` : newC ? 'CTY' : ''
                    if (bRow) bRow.mults = bRow.zones + bRow.countries
                    if (q.check === CheckStatus.OK) {
                        this.verBandZones.add(zKey)
                        this.verBandCountries.add(cKey)
                    }
                } else if (this.contestId === 'cwt') {
                    if (!this.rawCwtCalls.has(q.call)) {
                        this.rawCwtCalls.add(q.call)
                        q.isMult = true
                        q.multTag = 'M'
                        if (bRow) bRow.mults++
                    }
                    if (q.check === CheckStatus.OK) {
                        this.verCwtCalls.add(q.call)
                    }
                }

                if (bRow) {
                    bRow.qsos++
                    bRow.pts += q.pts
                    if (q.check === CheckStatus.OK) {
                        bRow.verQsos++
                        bRow.verPts += q.pts
                    }
                }

                this.rawQsoCount++
                this.rawPoints += q.pts
                if (q.check === CheckStatus.OK) {
                    this.verifiedQsoCount++
                    this.verifiedPoints += q.pts
                }
            }
        }

        this.bandSummary = bandMap
        if (this.contestId === 'cqww') {
            this.rawZones = this.rawBandZones.size
            this.rawCountries = this.rawBandCountries.size
            this.rawMults = this.rawZones + this.rawCountries
            this.verifiedMults = this.verBandZones.size + this.verBandCountries.size
        } else if (this.contestId === 'cwt') {
            this.rawZones = 0
            this.rawCountries = 0
            this.rawMults = this.rawCwtCalls.size
            this.verifiedMults = this.verCwtCalls.size
        } else {
            this.rawZones = 0
            this.rawCountries = 0
            this.rawMults = this.rawPrefixes.size
            this.verifiedMults = this.verifiedPrefixes.size
        }
        this.rawScore = this.rawPoints * this.rawMults
        this.verifiedScore = this.verifiedPoints * this.verifiedMults
    }

    getCallStatus(call, bandId) {
        const clean = String(call || '').toUpperCase().trim()
        if (clean.length < 3) {
            return { status: 'INVALID', prefix: '', entity: '', zone: null, multDetail: '', workedBands: [] }
        }
        const prefix = extractWpxPrefix(clean)
        const geo = lookupCallGeo(clean)
        const workedBands = []
        for (const q of this.qsos) {
            if (q.call === clean && !workedBands.includes(q.band)) {
                workedBands.push(q.band)
            }
        }
        if (this.workedBandCalls.has(`${bandId}:${clean}`)) {
            return { status: 'DUPE', prefix, entity: geo?.entity || '', zone: geo?.zone || null, multDetail: 'DUPE!', workedBands }
        }

        if (this.contestId === 'cqww') {
            const zKey = `${bandId}:${geo?.zone || 14}`
            const cKey = `${bandId}:${geo?.dxcc || 'Unknown'}`
            const newZ = !this.rawBandZones.has(zKey)
            const newC = !this.rawBandCountries.has(cKey)
            if (newZ && newC) {
                return { status: 'MULT', prefix, entity: geo?.entity || '', zone: geo?.zone, multDetail: `DBL MULT (Z${geo?.zone} + ${geo?.dxcc})`, workedBands }
            }
            if (newZ) {
                return { status: 'MULT', prefix, entity: geo?.entity || '', zone: geo?.zone, multDetail: `NEW ZONE (${geo?.zone})`, workedBands }
            }
            if (newC) {
                return { status: 'MULT', prefix, entity: geo?.entity || '', zone: geo?.zone, multDetail: `NEW CTY (${geo?.dxcc})`, workedBands }
            }
            return { status: 'NEW', prefix, entity: geo?.entity || '', zone: geo?.zone, multDetail: `WORKABLE (Z${geo?.zone})`, workedBands }
        }

        if (this.contestId === 'cwt') {
            if (!this.rawCwtCalls.has(clean)) {
                return { status: 'MULT', prefix, entity: geo?.entity || '', zone: geo?.zone, multDetail: 'NEW CALL MULT', workedBands }
            }
            return { status: 'NEW', prefix, entity: geo?.entity || '', zone: geo?.zone, multDetail: 'BAND FILL', workedBands }
        }

        // CQ WPX CW
        if (prefix && !this.rawPrefixes.has(prefix)) {
            return { status: 'MULT', prefix, entity: geo?.entity || '', zone: geo?.zone, multDetail: `NEW MULT (${prefix})`, workedBands }
        }
        return { status: 'NEW', prefix, entity: geo?.entity || '', zone: geo?.zone, multDetail: `WORKABLE (${prefix})`, workedBands }
    }

    addQso({
        call,
        band,
        freqHz,
        sntRst = '599',
        rcvRst = '599',
        rcvNr = '',
        rcvEx1 = '',
        rcvEx2 = '',
        sntExch = '',
        clockSec = 0,
        utc = null,
        opMode = 'RUN',
    }) {
        const cleanCall = String(call || '').toUpperCase().trim()
        if (!cleanCall) return null

        const formatted = this._formatQsoFields({
            rcvRst,
            rcvEx1: rcvEx1 || rcvNr,
            rcvEx2,
        })

        const formattedSntNr = String(this.nextSerial).padStart(this.nextSerial > 999 ? 4 : 3, '0')
        const cleanSntRst = String(sntRst || '599')
        const sentDisplay = sntExch || (this.contestId === 'wpx' ? `${cleanSntRst} ${formattedSntNr}` : cleanSntRst)

        const now = new Date()
        const utcStr = utc || `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}:${String(now.getUTCSeconds()).padStart(2, '0')}`

        const qso = {
            id: this.nextId++,
            timestamp: now.getTime(),
            clockSec,
            utc: utcStr,
            band,
            freqHz,
            mode: 'CW',
            opMode,
            call: cleanCall,
            sntRst: cleanSntRst,
            sntNr: formattedSntNr,
            sntDisplay: sentDisplay,
            rcvRst: formatted.rcvRst,
            rcvNr: formatted.rcvEx1, // alias for WPX compatibility
            rcvEx1: formatted.rcvEx1,
            rcvEx2: formatted.rcvEx2,
            rcvDisplay: formatted.rcvDisplay,
            prefix: extractWpxPrefix(cleanCall),
            dxcc: '',
            zoneNum: 14,
            isMult: false,
            multTag: '',
            isDupe: false,
            pts: 0,
            check: CheckStatus.NIL,
            errorType: 'NIL', // OK | CALL | EXCH | NIL | DUP
            actualCall: null,
            actualExch: null,
            dxWpm: null,
        }

        this.qsos.push(qso)
        this.nextSerial++

        // Apply any buffered verification from worklet (exact first, then fuzzy call match)
        const nowMs = Date.now()
        this._pendingVerifications = this._pendingVerifications.filter((v) => (nowMs - v.ts) < 30000)
        let pendingIdx = this._pendingVerifications.findIndex((v) => v.call === cleanCall)
        if (pendingIdx < 0) {
            pendingIdx = this._pendingVerifications.findIndex((v) => levenshtein(v.call, cleanCall) <= 2)
        }
        if (pendingIdx >= 0) {
            const ver = this._pendingVerifications.splice(pendingIdx, 1)[0]
            this._applyVerificationToQso(qso, ver.data)
        }

        this._rebuildStats()
        this._emit()
        return qso
    }

    _formatActualExch(data) {
        if (this.contestId === 'cwt') {
            const name = String(data.Ex?.[0] || '').toUpperCase().trim()
            const nr = String(data.Ex?.[1] || '').toUpperCase().trim()
            return `${name} ${nr}`.trim()
        }
        if (this.contestId === 'cqww') {
            const rst = String(data.Ex?.[0] || data.RST || '599').trim()
            const znNum = parseInt(data.Ex?.[1], 10)
            const zn = Number.isFinite(znNum) ? String(znNum).padStart(2, '0') : String(data.Ex?.[1] || '').trim()
            return `${rst} ${zn}`.trim()
        }
        const rst = String(data.RST || data.Ex?.[0] || '599').trim()
        const nrNum = parseInt(data.NR ?? data.Ex?.[1], 10)
        const nr = Number.isFinite(nrNum) ? String(nrNum).padStart(nrNum > 999 ? 4 : 3, '0') : String(data.Ex?.[1] || '').trim()
        return `${rst} ${nr}`.trim()
    }

    _evaluateExchange(qso, data) {
        if (this.contestId === 'cwt') {
            const expName = String(data.Ex?.[0] || '').toUpperCase().trim()
            const expNr = String(data.Ex?.[1] || '').toUpperCase().trim()
            const nameOk = qso.rcvEx1.toUpperCase() === expName
            const expNum = parseInt(expNr, 10)
            const logNum = parseInt(qso.rcvEx2, 10)
            const nrOk = (Number.isFinite(expNum) && Number.isFinite(logNum) && String(expNum) === expNr.replace(/^0+/, '') && String(logNum) === qso.rcvEx2.replace(/^0+/, ''))
                ? expNum === logNum
                : qso.rcvEx2.toUpperCase() === expNr

            if (nameOk && nrOk) return { check: CheckStatus.OK, errorType: 'OK' }
            if (!nameOk && !nrOk) return { check: `EXCH (${expName} ${expNr})`, errorType: 'EXCH' }
            if (!nameOk) return { check: `${CheckStatus.NAME} (${expName})`, errorType: 'EXCH' }
            return { check: `${CheckStatus.NR} (${expNr})`, errorType: 'EXCH' }
        }

        if (this.contestId === 'cqww') {
            const expRst = String(data.Ex?.[0] || data.RST || '599').trim()
            const expZnNum = parseInt(data.Ex?.[1], 10)
            const logZnNum = parseInt(qso.rcvEx1, 10)
            const expZn = Number.isFinite(expZnNum) ? String(expZnNum).padStart(2, '0') : String(data.Ex?.[1] || '').trim()
            const znOk = Number.isFinite(expZnNum) && Number.isFinite(logZnNum) ? expZnNum === logZnNum : qso.rcvEx1 === expZn
            const rstOk = String(qso.rcvRst).trim() === expRst

            if (znOk && rstOk) return { check: CheckStatus.OK, errorType: 'OK' }
            if (!znOk) return { check: `${CheckStatus.ZN} (${expZn})`, errorType: 'EXCH' }
            return { check: `${CheckStatus.RST} (${expRst})`, errorType: 'EXCH' }
        }

        // CQ WPX CW
        const expRst = String(data.RST || '599').trim()
        const expNrNum = parseInt(data.NR, 10)
        const expNr = Number.isFinite(expNrNum)
            ? String(expNrNum).padStart(expNrNum > 999 ? 4 : 3, '0')
            : String(data.Ex?.[1] || '').trim()
        const logNrNum = parseInt(qso.rcvEx1, 10)
        const nrOk = (Number.isFinite(expNrNum) && Number.isFinite(logNrNum))
            ? expNrNum === logNrNum
            : qso.rcvEx1.toUpperCase() === expNr.toUpperCase()
        const rstOk = String(qso.rcvRst).trim() === expRst

        if (nrOk && rstOk) return { check: CheckStatus.OK, errorType: 'OK' }
        if (!nrOk) return { check: `${CheckStatus.NR} (${expNr})`, errorType: 'EXCH' }
        return { check: `${CheckStatus.RST} (${expRst})`, errorType: 'EXCH' }
    }

    _formatQsoFields({ rcvRst = '599', rcvEx1 = '', rcvEx2 = '' }) {
        const cleanRst = String(rcvRst || '599').trim().toUpperCase() || '599'
        const ex1Raw = String(rcvEx1 || '').trim().toUpperCase()
        const ex2Raw = String(rcvEx2 || '').trim().toUpperCase()
        let formattedEx1 = ex1Raw
        const formattedEx2 = ex2Raw

        if (this.contestId === 'wpx') {
            const nrNum = parseInt(ex1Raw, 10)
            formattedEx1 = Number.isFinite(nrNum) && nrNum > 0
                ? String(nrNum).padStart(nrNum > 999 ? 4 : 3, '0')
                : ex1Raw
        } else if (this.contestId === 'cqww') {
            const zNum = parseInt(ex1Raw, 10)
            formattedEx1 = Number.isFinite(zNum) && zNum > 0 ? String(zNum).padStart(2, '0') : ex1Raw
        }

        const rcvDisplay = this.contestId === 'cwt'
            ? `${formattedEx1} ${formattedEx2}`.trim()
            : `${cleanRst} ${formattedEx1}`.trim()

        return { rcvRst: cleanRst, rcvEx1: formattedEx1, rcvEx2: formattedEx2, rcvDisplay }
    }

    _applyVerificationToQso(qso, data) {
        if (qso.isDupe) {
            qso.check = CheckStatus.DUP
            qso.errorType = 'DUP'
            return
        }
        const actualCall = String(data?.call || '').toUpperCase().trim()
        qso._verData = data ? {
            call: actualCall,
            NR: data.NR,
            RST: data.RST,
            Ex: Array.isArray(data.Ex) ? [...data.Ex] : undefined,
            wpm: data.wpm,
        } : null
        qso.actualCall = actualCall
        qso.actualExch = this._formatActualExch(data)
        if (typeof data?.wpm === 'number') qso.dxWpm = data.wpm

        // Check Callsign first
        if (actualCall && qso.call !== actualCall) {
            qso.check = `${CheckStatus.CALL} (${actualCall})`
            qso.errorType = 'CALL'
            return
        }

        const res = this._evaluateExchange(qso, data)
        qso.check = res.check
        qso.errorType = res.errorType
    }

    checkQso(data) {
        const call = String(data?.call || '').toUpperCase().trim()
        if (!call) return
        // 1a. Exact call + exchange match among unverified (NIL) QSOs
        for (let i = this.qsos.length - 1; i >= 0; i--) {
            const q = this.qsos[i]
            if (q.call === call && q.errorType === 'NIL' && this._evaluateExchange(q, data).errorType === 'OK') {
                this._applyVerificationToQso(q, data)
                this._rebuildStats()
                this._emit()
                return
            }
        }
        // 1b. Fall back to most recent unverified (NIL) exact-call QSO (to catch busted exchange)
        for (let i = this.qsos.length - 1; i >= 0; i--) {
            const q = this.qsos[i]
            if (q.call === call && q.errorType === 'NIL') {
                this._applyVerificationToQso(q, data)
                this._rebuildStats()
                this._emit()
                return
            }
        }
        // 2. Fuzzy busted-call match among recent NIL QSOs (within last 30 seconds)
        const nowMs = Date.now()
        let bestQso = null
        let bestDist = 3
        for (let i = this.qsos.length - 1; i >= 0; i--) {
            const q = this.qsos[i]
            if (q.errorType !== 'NIL') continue
            if ((nowMs - q.timestamp) > 30000) break
            const d = levenshtein(q.call, call)
            if (d > 0 && d <= 2 && d < bestDist) {
                bestDist = d
                bestQso = q
            }
        }
        if (bestQso) {
            this._applyVerificationToQso(bestQso, data)
            this._rebuildStats()
            this._emit()
            return
        }

        // 3. Buffer briefly in case user logs right after DX finishes
        this._pendingVerifications.push({ call, data, ts: nowMs })
        if (this._pendingVerifications.length > 25) this._pendingVerifications.shift()
    }

    editQso(id, updates = {}) {
        const qso = this.qsos.find((q) => q.id === id)
        if (!qso) return null

        const cleanCall = updates.call !== undefined
            ? String(updates.call || '').toUpperCase().replace(/[^A-Z0-9/]/g, '').trim()
            : qso.call
        if (!cleanCall || cleanCall.length < 2) return null

        const rawRst = updates.rcvRst !== undefined
            ? String(updates.rcvRst || '').replace(/[^0-9]/g, '').trim()
            : String(qso.rcvRst || '599')
        let rawEx1 = updates.rcvEx1 !== undefined
            ? String(updates.rcvEx1 || '').toUpperCase().trim()
            : String(qso.rcvEx1 || '')
        let rawEx2 = updates.rcvEx2 !== undefined
            ? String(updates.rcvEx2 || '').toUpperCase().trim()
            : String(qso.rcvEx2 || '')

        if (this.contestId === 'wpx') {
            if (!/^\d{3}$/.test(rawRst)) return null
            rawEx1 = rawEx1.replace(/[^0-9]/g, '')
            const nrNum = parseInt(rawEx1, 10)
            if (!Number.isFinite(nrNum) || nrNum < 1) return null
        } else if (this.contestId === 'cqww') {
            if (!/^\d{3}$/.test(rawRst)) return null
            rawEx1 = rawEx1.replace(/[^0-9]/g, '')
            const zNum = parseInt(rawEx1, 10)
            if (!Number.isFinite(zNum) || zNum < 1 || zNum > 40) return null
        } else if (this.contestId === 'cwt') {
            rawEx1 = rawEx1.replace(/[^A-Z0-9]/g, '')
            rawEx2 = rawEx2.replace(/[^A-Z0-9]/g, '')
            if (!rawEx1 || !rawEx2) return null
        }

        const formatted = this._formatQsoFields({
            rcvRst: rawRst,
            rcvEx1: rawEx1,
            rcvEx2: rawEx2,
        })

        qso.call = cleanCall
        qso.rcvRst = formatted.rcvRst
        qso.rcvEx1 = formatted.rcvEx1
        qso.rcvEx2 = formatted.rcvEx2
        qso.rcvNr = formatted.rcvEx1
        qso.rcvDisplay = formatted.rcvDisplay

        // Recompute dupe/un-dupe status across all rows first
        this._rebuildStats()

        if (!qso.isDupe) {
            if (qso._verData) {
                this._applyVerificationToQso(qso, qso._verData)
            } else if (qso.errorType === 'NIL') {
                const nowMs = Date.now()
                this._pendingVerifications = this._pendingVerifications.filter((v) => (nowMs - v.ts) < 30000)
                let pendingIdx = this._pendingVerifications.findIndex((v) => v.call === cleanCall)
                if (pendingIdx < 0) {
                    pendingIdx = this._pendingVerifications.findIndex((v) => levenshtein(v.call, cleanCall) <= 2)
                }
                if (pendingIdx >= 0) {
                    const ver = this._pendingVerifications.splice(pendingIdx, 1)[0]
                    this._applyVerificationToQso(qso, ver.data)
                }
            }
            this._rebuildStats()
        }

        this._emit()
        return qso
    }

    deleteQso(id) {
        const idx = this.qsos.findIndex((q) => q.id === id)
        if (idx < 0) return false
        this.qsos.splice(idx, 1)
        this._rebuildStats()
        this._emit()
        return true
    }

    serialize() {
        return {
            version: 1,
            myCall: this.myCall,
            contestId: this.contestId,
            nextId: this.nextId,
            nextSerial: this.nextSerial,
            qsos: this.qsos.map((q) => ({
                ...q,
                _verData: q._verData
                    ? { ...q._verData, Ex: Array.isArray(q._verData.Ex) ? [...q._verData.Ex] : undefined }
                    : null,
            })),
        }
    }

    restore(snapshot) {
        if (!snapshot || !Array.isArray(snapshot.qsos)) return false
        this.contestId = getContestDef(snapshot.contestId || this.contestId).id
        if (snapshot.myCall) {
            this.myCall = String(snapshot.myCall).toUpperCase().trim() || this.myCall
        }
        const bandById = new Map(BANDS.map((b) => [b.id, b]))
        const validErrorTypes = new Set(['OK', 'CALL', 'EXCH', 'NIL', 'DUP'])
        const fallbackNow = Date.now()
        let maxId = 0

        this.qsos = snapshot.qsos
            .filter((q) => q && typeof q.call === 'string' && q.call.trim().length >= 2)
            .map((q, idx) => {
                const id = Number.isFinite(Number(q.id)) && Number(q.id) > 0 ? Math.floor(Number(q.id)) : (idx + 1)
                if (id > maxId) maxId = id

                const call = String(q.call).toUpperCase().replace(/[^A-Z0-9/]/g, '').trim()
                const bandDef = bandById.get(q.band) || bandById.get('20m')
                const band = bandDef.id
                const freqHz = Number.isFinite(Number(q.freqHz)) && Number(q.freqHz) > 0
                    ? Number(q.freqHz)
                    : bandDef.defaultHz
                const tsNum = Number(q.timestamp)
                const timestamp = Number.isFinite(tsNum) && !Number.isNaN(new Date(tsNum).getTime())
                    ? tsNum
                    : fallbackNow
                const clockSec = Number.isFinite(Number(q.clockSec)) && Number(q.clockSec) >= 0
                    ? Number(q.clockSec)
                    : 0
                const d = new Date(timestamp)
                const utc = (typeof q.utc === 'string' && q.utc.trim())
                    ? q.utc.trim()
                    : `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')}`

                const formatted = this._formatQsoFields({
                    rcvRst: q.rcvRst ?? '599',
                    rcvEx1: q.rcvEx1 ?? q.rcvNr ?? '',
                    rcvEx2: q.rcvEx2 ?? '',
                })
                const sntRst = String(q.sntRst || '599')
                const sntNr = String(q.sntNr || String(idx + 1).padStart(3, '0'))
                const sntDisplay = (typeof q.sntDisplay === 'string' && q.sntDisplay.trim())
                    ? q.sntDisplay
                    : (this.contestId === 'wpx' ? `${sntRst} ${sntNr}` : sntRst)

                const errorType = validErrorTypes.has(q.errorType) ? q.errorType : 'NIL'
                const check = typeof q.check === 'string' ? q.check : (errorType === 'OK' ? CheckStatus.OK : CheckStatus.NIL)
                const verData = q._verData && typeof q._verData === 'object'
                    ? {
                        call: String(q._verData.call || '').toUpperCase().trim(),
                        NR: q._verData.NR,
                        RST: q._verData.RST,
                        Ex: Array.isArray(q._verData.Ex) ? [...q._verData.Ex] : undefined,
                        wpm: typeof q._verData.wpm === 'number' ? q._verData.wpm : undefined,
                    }
                    : null

                return {
                    id,
                    timestamp,
                    clockSec,
                    utc,
                    band,
                    freqHz,
                    mode: 'CW',
                    opMode: q.opMode === 'SP' ? 'SP' : 'RUN',
                    call,
                    sntRst,
                    sntNr,
                    sntDisplay,
                    rcvRst: formatted.rcvRst,
                    rcvNr: formatted.rcvEx1,
                    rcvEx1: formatted.rcvEx1,
                    rcvEx2: formatted.rcvEx2,
                    rcvDisplay: formatted.rcvDisplay,
                    prefix: extractWpxPrefix(call),
                    dxcc: typeof q.dxcc === 'string' ? q.dxcc : '',
                    zoneNum: Number.isFinite(Number(q.zoneNum)) ? Number(q.zoneNum) : 14,
                    isMult: Boolean(q.isMult),
                    multTag: typeof q.multTag === 'string' ? q.multTag : '',
                    isDupe: Boolean(q.isDupe),
                    pts: Number.isFinite(Number(q.pts)) ? Number(q.pts) : 0,
                    check,
                    errorType,
                    actualCall: typeof q.actualCall === 'string' ? q.actualCall : null,
                    actualExch: typeof q.actualExch === 'string' ? q.actualExch : null,
                    dxWpm: typeof q.dxWpm === 'number' ? q.dxWpm : null,
                    _verData: verData,
                }
            })
            .filter((q) => q.call.length >= 2)

        this.nextId = Math.max(maxId + 1, Number(snapshot.nextId) || 1)
        this.nextSerial = Math.max(1, Number(snapshot.nextSerial) || (this.qsos.length + 1))
        this._pendingVerifications = []
        this._rebuildStats()
        this._emit()
        return true
    }

    searchWorked(partialCall) {
        const q = String(partialCall || '').toUpperCase().trim()
        if (q.length < 2) return []
        return this.qsos.filter((item) => item.call.includes(q))
    }

    getBandSummaryRows() {
        const rows = []
        for (const b of BANDS) {
            rows.push(this.bandSummary.get(b.id))
        }
        return rows
    }

    getRates(elapsedSec) {
        const valid = this.qsos.filter((q) => !q.isDupe)
        const total = valid.length
        const overallRate = elapsedSec > 10 ? Math.round((total / elapsedSec) * 3600) : 0

        let last10Rate = 0
        if (valid.length >= 2) {
            const slice = valid.slice(-10)
            const dt = Math.max(5, elapsedSec - slice[0].clockSec)
            last10Rate = Math.round((slice.length / dt) * 3600)
        } else if (valid.length === 1 && elapsedSec > 5) {
            last10Rate = Math.round(3600 / Math.max(15, elapsedSec))
        }

        const windowSec = Math.min(3600, Math.max(1, elapsedSec))
        const cutoff = elapsedSec - windowSec
        let inWindow = 0
        for (const q of valid) {
            if (q.clockSec >= cutoff) inWindow++
        }
        const last60Rate = elapsedSec > 10 ? Math.round((inWindow / windowSec) * 3600) : 0

        // Peak 10-QSO rolling rate
        let peakRate = last10Rate
        if (valid.length >= 10) {
            for (let i = 9; i < valid.length; i++) {
                const dt = Math.max(10, valid[i].clockSec - valid[i - 9].clockSec)
                const r = Math.round((10 / dt) * 3600)
                if (r > peakRate) peakRate = r
            }
        }

        return { last10Rate, last60Rate, overallRate, peakRate }
    }

    // ── Post-Contest UBN & CW Copy Practice Report ──────────────────────────

    buildUbnReport(elapsedSec = 0, userWpm = 28) {
        const def = getContestDef(this.contestId)
        const totalLogged = this.qsos.length
        let okCount = 0
        let bustedCallCount = 0
        let bustedExchCount = 0
        let nilCount = 0
        let dupeCount = 0
        let runCount = 0
        let spCount = 0
        let dxWpmSum = 0
        let dxWpmCount = 0

        const mistakes = []
        const confusionMap = new Map()

        const recordCharDiffs = (logged, actual) => {
            const a = String(logged || '').toUpperCase()
            const b = String(actual || '').toUpperCase()
            if (!a || !b || a === b) return
            if (a.length === b.length) {
                for (let i = 0; i < a.length; i++) {
                    if (a[i] !== b[i]) {
                        const pair = a[i] < b[i] ? `${a[i]} ↔ ${b[i]}` : `${b[i]} ↔ ${a[i]}`
                        confusionMap.set(pair, (confusionMap.get(pair) || 0) + 1)
                    }
                }
            }
        }

        for (const q of this.qsos) {
            if (q.opMode === 'SP') spCount++
            else runCount++
            if (typeof q.dxWpm === 'number') {
                dxWpmSum += q.dxWpm
                dxWpmCount++
            }
            if (q.errorType === 'OK') {
                okCount++
            } else {
                if (q.errorType === 'DUP') dupeCount++
                else if (q.errorType === 'CALL') {
                    bustedCallCount++
                    recordCharDiffs(q.call, q.actualCall)
                } else if (q.errorType === 'EXCH') {
                    bustedExchCount++
                    if (this.contestId === 'cwt' && q.actualExch) {
                        const [actName, actNr] = q.actualExch.split(' ')
                        recordCharDiffs(q.rcvEx1, actName)
                        recordCharDiffs(q.rcvEx2, actNr)
                    } else if (q.actualExch) {
                        const actVal = q.actualExch.split(' ').pop()
                        recordCharDiffs(q.rcvEx1, actVal)
                    }
                } else {
                    nilCount++
                }
                mistakes.push({
                    utc: q.utc,
                    band: q.band,
                    opMode: q.opMode,
                    loggedCall: q.call,
                    loggedExch: q.rcvDisplay,
                    actualCall: q.actualCall || '—',
                    actualExch: q.actualExch || '—',
                    errorType: q.errorType,
                    check: q.check,
                })
            }
        }

        const accuracyPct = totalLogged > 0 ? Math.round((okCount / totalLogged) * 1000) / 10 : 100
        const scorePenaltyPct = this.rawScore > 0
            ? Math.round(((this.rawScore - this.verifiedScore) / this.rawScore) * 1000) / 10
            : 0
        const avgDxWpm = dxWpmCount > 0 ? Math.round(dxWpmSum / dxWpmCount) : userWpm
        const rates = this.getRates(elapsedSec)

        // Build 12 time buckets for stacked OK vs Error chart
        const maxClock = Math.max(elapsedSec, this.qsos.reduce((m, q) => Math.max(m, q.clockSec || 0), 0), 60)
        const numBins = 12
        const binSec = Math.max(30, Math.ceil(maxClock / numBins))
        const timeBins = Array.from({ length: numBins }, (_, i) => ({
            label: `${Math.round(((i + 1) * binSec) / 60)}m`,
            ok: 0,
            err: 0,
        }))
        for (const q of this.qsos) {
            const idx = Math.min(numBins - 1, Math.floor((q.clockSec || 0) / binSec))
            if (q.errorType === 'OK') timeBins[idx].ok++
            else timeBins[idx].err++
        }

        const confusions = Array.from(confusionMap.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([pair, count]) => ({ pair, count }))

        return {
            contestId: this.contestId,
            contestName: def.name,
            myCall: this.myCall,
            elapsedSec,
            userWpm,
            avgDxWpm,
            totalLogged,
            okCount,
            bustedCallCount,
            bustedExchCount,
            nilCount,
            dupeCount,
            runCount,
            spCount,
            accuracyPct,
            rawPoints: this.rawPoints,
            rawMults: this.rawMults,
            rawScore: this.rawScore,
            verifiedPoints: this.verifiedPoints,
            verifiedMults: this.verifiedMults,
            verifiedScore: this.verifiedScore,
            scorePenaltyPct,
            rates,
            mistakes,
            timeBins,
            confusions,
        }
    }

    exportUbnText(report) {
        const lines = [
            `============================================================`,
            `  DRYRUN — POST-CONTEST UBN & COPY REPORT`,
            `============================================================`,
            `Contest:         ${report.contestName}`,
            `Operator:        ${report.myCall}`,
            `Copy Accuracy:   ${report.accuracyPct}% (${report.okCount} / ${report.totalLogged} clean QSOs)`,
            `Raw Score:       ${report.rawScore.toLocaleString()} (${report.rawPoints} pts x ${report.rawMults} mults)`,
            `Verified Score:  ${report.verifiedScore.toLocaleString()} (${report.verifiedPoints} pts x ${report.verifiedMults} mults)`,
            `Score Penalty:   -${report.scorePenaltyPct}%`,
            `Operating Split: Run ${report.runCount} | S&P ${report.spCount}`,
            `Rates:           Avg ${report.rates.overallRate}/hr | Peak 10-QSO ${report.rates.peakRate}/hr`,
            `Speed:           My WPM ${report.userWpm} | Avg DX WPM ${report.avgDxWpm}`,
            ``,
            `ERROR BREAKDOWN (UBN):`,
            `  Clean OK:        ${report.okCount}`,
            `  Busted Call:     ${report.bustedCallCount}`,
            `  Busted Exchange: ${report.bustedExchCount}`,
            `  Not-In-Log:      ${report.nilCount}`,
            `  Dupes:           ${report.dupeCount}`,
        ]
        if (report.confusions.length > 0) {
            lines.push('', 'TOP MIS-COPIED CW CHARACTER PAIRS:')
            for (const c of report.confusions) {
                lines.push(`  ${c.pair}  (${c.count}x)`)
            }
        }
        if (report.mistakes.length > 0) {
            lines.push('', 'MISTAKE REVIEW (LOGGED vs ACTUAL):')
            lines.push('UTC       Band  Mode  Logged Call   Logged Exch   Actual Call   Actual Exch   Error')
            for (const m of report.mistakes) {
                lines.push(
                    `${m.utc.padEnd(10)}${m.band.padEnd(6)}${m.opMode.padEnd(6)}${m.loggedCall.padEnd(14)}${m.loggedExch.padEnd(14)}${m.actualCall.padEnd(14)}${m.actualExch.padEnd(14)}${m.check}`
                )
            }
        } else {
            lines.push('', 'Golden Log! Zero copy errors recorded.')
        }
        return lines.join('\n')
    }

    exportCabrillo() {
        const def = getContestDef(this.contestId)
        const lines = [
            'START-OF-LOG: 3.0',
            `CONTEST: ${def.cabrilloName}`,
            `CALLSIGN: ${this.myCall}`,
            'CATEGORY-OPERATOR: SINGLE-OP',
            'CATEGORY-BAND: ALL',
            'CATEGORY-MODE: CW',
            'CATEGORY-ASSISTED: ASSISTED',
            `CLAIMED-SCORE: ${this.rawScore}`,
            'CREATED-BY: DryRun CW Simulator',
        ]
        for (const q of this.qsos) {
            const freqKhz = String(Math.round(q.freqHz / 1000)).padStart(5, ' ')
            const d = new Date(q.timestamp)
            const dateStr = d.toISOString().slice(0, 10)
            const timeStr = `${String(d.getUTCHours()).padStart(2, '0')}${String(d.getUTCMinutes()).padStart(2, '0')}`
            const myC = this.myCall.padEnd(13, ' ')
            const hisC = q.call.padEnd(13, ' ')
            const sEx = q.sntDisplay.padEnd(12, ' ')
            const rEx = q.rcvDisplay.padEnd(12, ' ')
            lines.push(`QSO: ${freqKhz} CW ${dateStr} ${timeStr} ${myC} ${sEx} ${hisC} ${rEx}`)
        }
        lines.push('END-OF-LOG:')
        return lines.join('\n')
    }

    exportCsv() {
        const csvCell = (val) => {
            const s = String(val ?? '')
            return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
        }
        const header = 'UTC,Band,Freq_kHz,Mode,OpMode,Call,Sent,Recv,Mult,Dupe,Pts,Check,ActualCall,ActualExch'
        const rows = this.qsos.map((q) => [
            q.utc,
            q.band,
            (q.freqHz / 1000).toFixed(2),
            q.mode,
            q.opMode,
            q.call,
            q.sntDisplay,
            q.rcvDisplay,
            q.multTag,
            q.isDupe ? 'Y' : '',
            q.pts,
            q.check,
            q.actualCall || '',
            q.actualExch || '',
        ].map(csvCell).join(','))
        return [header, ...rows].join('\n')
    }
}
