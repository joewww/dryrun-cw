import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lookupCallGeo, lookupCqZone, extractWpxPrefix, calcGreatCircle, calcSolarPosition, solarElevationDeg } from '../prefix-geo.js'
import { BandManager, BANDS, getBandForFreqHz } from '../band-manager.js'
import { DxCluster } from '../cluster.js'
import { N1mmLog, CheckStatus, levenshtein } from '../n1mm-log.js'
import { N1mmMacros, formatCutSerial, sanitizeForKeyer } from '../n1mm-macros.js'
import { CONTESTS, getContestDef } from '../contests.js'
import { StationMessage } from '../defaults.js'

// ── Prefix & Geo ──────────────────────────────────────────────────────────────

test('extractWpxPrefix extracts standard WPX prefixes', () => {
    assert.strictEqual(extractWpxPrefix('DJ1TF'), 'DJ1')
    assert.strictEqual(extractWpxPrefix('K1LZ'), 'K1')
    assert.strictEqual(extractWpxPrefix('DL6KVA'), 'DL6')
    assert.strictEqual(extractWpxPrefix('JA1YPA/P'), 'JA1')
    assert.strictEqual(extractWpxPrefix('W1AW/6'), 'W6')
})

test('lookupCallGeo resolves major DXCC prefixes', () => {
    assert.strictEqual(lookupCallGeo('K1LZ').cont, 'NA')
    assert.strictEqual(lookupCallGeo('DL6KVA').entity, 'Germany')
    assert.strictEqual(lookupCallGeo('JA1YPA').entity, 'Japan')
    assert.strictEqual(lookupCallGeo('VK2IA').cont, 'OC')
    assert.strictEqual(lookupCallGeo('KH6LC').entity, 'Hawaii')
})

test('calcGreatCircle computes realistic bearing and distance', () => {
    // New York (~40.7, -74.0) to Berlin (~52.5, 13.4) ~ 6385 km, bearing ~45 deg
    const gc = calcGreatCircle(40.7, -74.0, 52.5, 13.4, 24)
    assert.ok(gc.distanceKm > 6000 && gc.distanceKm < 6700, `got ${gc.distanceKm}`)
    assert.ok(gc.bearingDeg > 35 && gc.bearingDeg < 55, `got ${gc.bearingDeg}`)
    assert.strictEqual(gc.pathPoints.length, 25)
})

test('calcSolarPosition & solarElevationDeg compute subsolar zenith near 90 deg', () => {
    const solar = calcSolarPosition(new Date('2026-06-21T12:00:00Z'))
    assert.ok(solar.subsolarLat > 20 && solar.subsolarLat < 25)
    const zenith = solarElevationDeg(solar.subsolarLat, solar.subsolarLon, solar)
    assert.ok(zenith > 88, `expected near 90 deg, got ${zenith}`)
})

// ── BandManager & Cluster ─────────────────────────────────────────────────────

test('BandManager populates all 6 HF CW bands and returns nearby stations', () => {
    let idx = 0
    const calls = ['K1LZ', 'W3LPL', 'DL6KVA', 'JA1YPA', 'OH2BH', 'VE3EJ', 'G3PJT', 'F5IN', 'PA3AAV', 'SM2M', 'OK1RR', 'SP2LNW', 'HA1AG', 'YU1AA', 'LZ9W', 'SV1ENG', 'UA3QPA', 'VK2IA', 'ZL1TM', 'PY2NY']
    const bm = new BandManager(() => calls[idx++ % calls.length])
    bm.resetAll()

    assert.strictEqual(BANDS.length, 6)
    for (const b of BANDS) {
        assert.ok(bm.getStations(b.id).length >= 8, `band ${b.id} populated`)
    }

    const target = bm.getStations('20m')[0]
    bm.setVfo(target.freqHz, '20m')
    const nearby = bm.getNearbyStations(500)
    assert.ok(nearby.some((s) => s.id === target.id && s.freqOffsetHz === 0))
    assert.strictEqual(getBandForFreqHz(7025000).id, '40m')
})

test('DxCluster seeds spots and supports manual spotting', () => {
    let n = 0
    const bm = new BandManager(() => `K${(n % 9) + 1}AB${n++}`)
    bm.resetAll()
    const cl = new DxCluster(bm)
    cl.seedInitialSpots()
    assert.ok(cl.spots.length >= 10)
    cl.addManualSpot('N1MM', 14030000, '20m', 'DJ1TF', 'TEST')
    assert.strictEqual(cl.spots[0].call, 'N1MM')
    assert.strictEqual(cl.spots[0].freqHz, 14030000)
})

// ── N1mmLog (WPX Scoring, Dupes, Verification) ────────────────────────────────

test('N1mmLog scores CQ WPX points, prefix multipliers, dupes, and verification', () => {
    const log = new N1mmLog('DJ1TF') // EU (Germany)
    assert.strictEqual(log.getCallStatus('K1LZ', '20m').status, 'MULT')

    // DX on 20m = 3 pts, new mult K1
    const q1 = log.addQso({ call: 'K1LZ', band: '20m', freqHz: 14025000, rcvRst: '599', rcvNr: '42' })
    assert.strictEqual(q1.pts, 3)
    assert.strictEqual(q1.isMult, true)
    assert.strictEqual(q1.isDupe, false)
    assert.strictEqual(log.rawScore, 3)

    // Same call same band = DUPE (0 pts)
    assert.strictEqual(log.getCallStatus('K1LZ', '20m').status, 'DUPE')
    const q2 = log.addQso({ call: 'K1LZ', band: '20m', freqHz: 14025000, rcvRst: '599', rcvNr: '42' })
    assert.strictEqual(q2.isDupe, true)
    assert.strictEqual(q2.pts, 0)

    // Same call on 40m = NOT dupe (6 pts DX low band), prefix K1 already worked so not new mult
    assert.strictEqual(log.getCallStatus('K1LZ', '40m').status, 'NEW')
    const q3 = log.addQso({ call: 'K1LZ', band: '40m', freqHz: 7025000, rcvRst: '599', rcvNr: '55' })
    assert.strictEqual(q3.isDupe, false)
    assert.strictEqual(q3.isMult, false)
    assert.strictEqual(q3.pts, 6)
    assert.strictEqual(log.rawPoints, 9)
    assert.strictEqual(log.rawMults, 1)
    assert.strictEqual(log.rawScore, 9)

    // Verify q1
    log.checkQso({ call: 'K1LZ', NR: 42, RST: 599 })
    assert.strictEqual(q1.check, CheckStatus.OK)
    assert.strictEqual(log.verifiedScore, 3)

    // Cabrillo export includes QSO lines
    const cab = log.exportCabrillo()
    assert.ok(cab.includes('CONTEST: CQ-WPX-CW'))
    assert.ok(cab.includes('K1LZ'))
})

// ── N1mmMacros & ESM ──────────────────────────────────────────────────────────

test('N1mmMacros expands macros, sanitizes CW text, and computes ESM steps', () => {
    const m = new N1mmMacros()
    assert.strictEqual(formatCutSerial(1), 'TT1')
    assert.strictEqual(formatCutSerial(90), 'TN0'.replace('0', 'T')) // 090 -> TNT
    assert.strictEqual(sanitizeForKeyer('CQ TEST! K1LZ, 5NN'), 'CQ TEST K1LZ 5NN')

    const exp = m.expandMacro('{SENTRSTCUT} {EXCH}', {
        myCall: 'DJ1TF',
        hisCall: 'K1LZ',
        sntRst: '599',
        serial: 1,
        cutNumbers: true,
    })
    assert.strictEqual(exp.action, 'SEND')
    assert.strictEqual(exp.text, '5NN TT1')
    assert.ok(exp.msgTags.includes(StationMessage.NR))

    // RUN ESM flow
    const s1 = m.getEsmStep({ opMode: 'RUN', call: '', nr: '', callSent: false, nrSent: false, myCallSent: false, isDupe: false })
    assert.deepStrictEqual(s1.keys, ['F1'])

    const s2 = m.getEsmStep({ opMode: 'RUN', call: 'K1LZ', nr: '', callSent: false, nrSent: false, myCallSent: false, isDupe: false })
    assert.deepStrictEqual(s2.keys, ['F5', 'F2'])
    assert.strictEqual(s2.advanceToNr, true)

    const s3 = m.getEsmStep({ opMode: 'RUN', call: 'K1LZ', nr: '42', callSent: true, nrSent: true, myCallSent: false, isDupe: false })
    assert.deepStrictEqual(s3.keys, ['F3'])
    assert.strictEqual(s3.log, true)

    // RUN ESM: editing/replacing callsign after nrSent=true must resend F5+F2 (not deadlock on F8 Agn?)
    const sEdit = m.getEsmStep({ opMode: 'RUN', call: 'LU7YW', exchComplete: false, callSent: false, nrSent: true, myCallSent: false, isDupe: false })
    assert.deepStrictEqual(sEdit.keys, ['F5', 'F2'])
    assert.strictEqual(sEdit.advanceToNr, true)

    // RUN ESM: manual F5 sent without F2 sends F2 next
    const sNoNr = m.getEsmStep({ opMode: 'RUN', call: 'LU7YW', exchComplete: false, callSent: true, nrSent: false, myCallSent: false, isDupe: false })
    assert.deepStrictEqual(sNoNr.keys, ['F2'])
    assert.strictEqual(sNoNr.advanceToNr, true)

    // RUN ESM: both call & nr sent cleanly with no exchange yet highlights F8 Agn?
    const sWait = m.getEsmStep({ opMode: 'RUN', call: 'LU7YW', exchComplete: false, callSent: true, nrSent: true, myCallSent: false, isDupe: false })
    assert.deepStrictEqual(sWait.keys, ['F8'])

    // S&P ESM flow
    const sp1 = m.getEsmStep({ opMode: 'SP', call: 'DL6KVA', nr: '', callSent: false, nrSent: false, myCallSent: false, isDupe: false })
    assert.deepStrictEqual(sp1.keys, ['F4'])

    const sp2 = m.getEsmStep({ opMode: 'SP', call: 'DL6KVA', nr: '19', callSent: false, nrSent: false, myCallSent: true, isDupe: false })
    assert.deepStrictEqual(sp2.keys, ['F2'])
    assert.strictEqual(sp2.log, true)
})

// ── CQ WW CW, CWOps CWT, Fuzzy Busted-Call & UBN Report ───────────────────────

test('lookupCqZone resolves US call areas and DXCC zones', () => {
    assert.strictEqual(lookupCqZone('K1LZ'), 5)
    assert.strictEqual(lookupCqZone('W6YX'), 3)
    assert.strictEqual(lookupCqZone('K9CT'), 4)
    assert.strictEqual(lookupCqZone('DL6KVA'), 14)
    assert.strictEqual(lookupCqZone('JA1YPA'), 25)
    assert.strictEqual(lookupCqZone('VK2IA'), 30)
})

test('N1mmLog scores CQ WW CW (points x band zones + band countries)', () => {
    const log = new N1mmLog('DJ1TF', 'cqww') // EU Germany (Zone 14)
    assert.strictEqual(getContestDef('cqww').cabrilloName, 'CQ-WW-CW')

    // DX (US Zone 5) on 20m = 3 pts, 1 zone + 1 country = 2 mults -> score 6
    const q1 = log.addQso({ call: 'K1LZ', band: '20m', freqHz: 14025000, rcvRst: '599', rcvEx1: '5' })
    assert.strictEqual(q1.pts, 3)
    assert.strictEqual(log.rawZones, 1)
    assert.strictEqual(log.rawCountries, 1)
    assert.strictEqual(log.rawScore, 6)

    // Verify zone
    log.checkQso({ call: 'K1LZ', RST: 599, Ex: ['599', '05'], wpm: 30 })
    assert.strictEqual(q1.check, CheckStatus.OK)
    assert.strictEqual(log.verifiedScore, 6)
})

test('N1mmLog scores CWOps CWT (Name + Nr, unique calls mult) and builds UBN report with busted-call & char confusion', () => {
    const log = new N1mmLog('DJ1TF', 'cwt')
    assert.ok(CONTESTS.cwt)

    // Clean QSO
    const q1 = log.addQso({ call: 'K1LZ', band: '20m', freqHz: 14030000, rcvEx1: 'KRASSY', rcvEx2: '412', clockSec: 30 })
    log.checkQso({ call: 'K1LZ', Ex: ['KRASSY', '412'], wpm: 32 })
    assert.strictEqual(q1.check, CheckStatus.OK)
    assert.strictEqual(q1.pts, 1)

    // Busted call (logged DL6KWA instead of DL6KVA -> V <-> W confusion!)
    const q2 = log.addQso({ call: 'DL6KWA', band: '20m', freqHz: 14032000, rcvEx1: 'AXEL', rcvEx2: '619', clockSec: 70 })
    log.checkQso({ call: 'DL6KVA', Ex: ['AXEL', '619'], wpm: 28 })
    assert.strictEqual(q2.errorType, 'CALL')
    assert.strictEqual(q2.actualCall, 'DL6KVA')
    assert.strictEqual(levenshtein('DL6KWA', 'DL6KVA'), 1)

    // Busted name
    const q3 = log.addQso({ call: 'G3PJT', band: '40m', freqHz: 7030000, rcvEx1: 'ROB', rcvEx2: '88', clockSec: 110 })
    log.checkQso({ call: 'G3PJT', Ex: ['BOB', '88'], wpm: 26 })
    assert.strictEqual(q3.errorType, 'EXCH')

    const rep = log.buildUbnReport(180, 28)
    assert.strictEqual(rep.totalLogged, 3)
    assert.strictEqual(rep.okCount, 1)
    assert.strictEqual(rep.bustedCallCount, 1)
    assert.strictEqual(rep.bustedExchCount, 1)
    assert.strictEqual(rep.mistakes.length, 2)
    assert.ok(rep.confusions.some((c) => c.pair === 'V ↔ W'))
    assert.ok(rep.confusions.some((c) => c.pair === 'B ↔ R'))
    const txt = log.exportUbnText(rep)
    assert.ok(txt.includes('CWOps CWT'))
    assert.ok(txt.includes('DL6KVA'))
})
