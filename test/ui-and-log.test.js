import { test } from 'node:test'
import assert from 'node:assert/strict'
import { escapeHtml } from '../ui/html.js'
import { buildFitLayout } from '../ui/layout-builder.js'
import { bindGlobalKeys } from '../ui/keyboard.js'
import { N1mmLog, CheckStatus } from '../n1mm-log.js'
import { Tst } from '../contest.js'
import { AudioMessage, StationMessage } from '../defaults.js'
import { Station } from '../station.js'
import { DxStation } from '../dxstation.js'

// ── escapeHtml ────────────────────────────────────────────────────────────────

test('escapeHtml escapes &, <, >, ", and single quotes', () => {
    assert.strictEqual(
        escapeHtml(`<script>alert("x" & 'y')</script>`),
        '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;'
    )
    assert.strictEqual(escapeHtml(null), '')
    assert.strictEqual(escapeHtml(42), '42')
})

// ── buildFitLayout ────────────────────────────────────────────────────────────

test('buildFitLayout packs 3-column desktop layout within bounds without overlaps', () => {
    const visible = ['entry', 'bandmap', 'check', 'spectrum', 'log', 'score', 'grayline', 'cluster']
    const rects = buildFitLayout(1440, 860, visible)

    assert.strictEqual(Object.keys(rects).length, visible.length)
    for (const id of visible) {
        const r = rects[id]
        assert.ok(r.x >= 0 && r.y >= 0)
        assert.ok(r.w > 0 && r.h > 0)
        assert.ok(r.x + r.w <= 1440, `${id} right edge exceeds viewport`)
        assert.ok(r.y + r.h <= 860, `${id} bottom edge exceeds viewport`)
    }
    // Left column < Center column < Right column
    assert.ok(rects.bandmap.x + rects.bandmap.w < rects.entry.x)
    assert.ok(rects.entry.x + rects.entry.w < rects.score.x)
})

test('buildFitLayout switches to 2-column layout below 960px and collapses hidden columns', () => {
    const compact = buildFitLayout(800, 700, ['entry', 'log', 'bandmap', 'score'])
    assert.ok(compact.entry.x < compact.bandmap.x)
    assert.ok(compact.entry.y < compact.log.y)
    assert.ok(compact.bandmap.y < compact.score.y)

    const singleCol = buildFitLayout(1200, 700, ['entry', 'log'])
    assert.strictEqual(singleCol.entry.x, 6)
    assert.strictEqual(singleCol.entry.w, 1200 - 12)
})

// ── bindGlobalKeys ────────────────────────────────────────────────────────────

function makeMockApp() {
    const calls = []
    const lastIn = { focused: false, focus() { this.focused = true } }
    const callInput = {}
    const app = {
        calls,
        opMode: 'RUN',
        prevCallSent: '',
        mustAdvance: false,
        dialogs: { isOpen: () => false },
        entryWin: {
            closeMenus: () => calls.push(['closeMenus']),
            focusNextFieldOnSpace: () => calls.push(['space']),
            getLastVisibleInput: () => lastIn,
            callInput,
            focusCall: () => calls.push(['focusCall']),
            getEntryValues: () => ({ call: 'K1LZ' }),
        },
        triggerFKey: (k) => { calls.push(['fkey', k]); return Promise.resolve() },
        abortTx: () => calls.push(['abortTx']),
        fitWindows: () => calls.push(['fitWindows']),
        wipeEntry: () => calls.push(['wipe']),
        spotCallsign: () => calls.push(['spot']),
        jumpSpot: (d) => calls.push(['jumpSpot', d]),
        adjustWpm: (d) => calls.push(['wpm', d]),
        adjustRit: (d) => calls.push(['rit', d]),
        processEnter: (force) => calls.push(['enter', force]),
        logCurrentQso: () => calls.push(['log']),
    }
    return { app, calls }
}

function makeKeyEvent(key, extra = {}) {
    let prevented = false
    return {
        key,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        metaKey: false,
        target: { tagName: 'INPUT', closest: () => ({}) },
        preventDefault() { prevented = true },
        get prevented() { return prevented },
        ...extra,
    }
}

test('bindGlobalKeys dispatches N1MM+ shortcuts and respects modal/non-entry guards', async () => {
    const { app, calls } = makeMockApp()
    let listener = null
    const mockDoc = {
        activeElement: null,
        addEventListener: (ev, fn) => { if (ev === 'keydown') listener = fn },
    }
    bindGlobalKeys(app, mockDoc)

    listener(makeKeyEvent('F4'))
    listener(makeKeyEvent('Escape'))
    listener(makeKeyEvent('w', { altKey: true }))
    listener(makeKeyEvent('p', { altKey: true }))
    listener(makeKeyEvent('F', { ctrlKey: true, shiftKey: true }))
    listener(makeKeyEvent('ArrowUp', { ctrlKey: true }))
    listener(makeKeyEvent('ArrowDown', { ctrlKey: true }))
    listener(makeKeyEvent('PageUp'))
    listener(makeKeyEvent('ArrowDown'))
    listener(makeKeyEvent('Enter', { ctrlKey: true }))
    listener(makeKeyEvent(';'))
    await Promise.resolve()

    assert.deepStrictEqual(calls, [
        ['fkey', 'F4'],
        ['closeMenus'],
        ['abortTx'],
        ['wipe'],
        ['spot'],
        ['fitWindows'],
        ['jumpSpot', -1],
        ['jumpSpot', 1],
        ['wpm', 2],
        ['rit', -50],
        ['enter', true],
        ['fkey', 'F5'],
        ['fkey', 'F2'],
    ])

    // Non-entry input blocks normal shortcuts (e.g. PageUp), but allows F-keys
    calls.length = 0
    listener(makeKeyEvent('PageUp', { target: { tagName: 'INPUT', closest: () => null } }))
    assert.strictEqual(calls.length, 0)
    listener(makeKeyEvent('F1', { target: { tagName: 'INPUT', closest: () => null } }))
    assert.deepStrictEqual(calls, [['fkey', 'F1']])

    // S&P '+' sends F2 (My Exchange) + logs, not F3 (TU)
    calls.length = 0
    app.opMode = 'SP'
    listener(makeKeyEvent('+'))
    await Promise.resolve()
    assert.deepStrictEqual(calls, [['fkey', 'F2'], ['log']])

    // Open dialog blocks all shortcuts
    calls.length = 0
    app.dialogs.isOpen = () => true
    listener(makeKeyEvent('F1'))
    assert.strictEqual(calls.length, 0)
})

// ── N1mmLog CSV quoting & pending verification ────────────────────────────────

test('N1mmLog quotes CSV cells and matches out-of-order checkQso verifications', () => {
    const log = new N1mmLog('DJ1TF', 'cwt')
    // Verification arrives slightly before QSO is logged
    log.checkQso({ call: 'K1LZ', Ex: ['KRASSY', '412'], wpm: 30 })
    const q = log.addQso({
        call: 'K1LZ',
        band: '20m',
        freqHz: 14030000,
        rcvEx1: 'KRASSY',
        rcvEx2: '412',
        sntExch: 'TOM,JR 2104',
    })
    assert.strictEqual(q.check, CheckStatus.OK)

    const csv = log.exportCsv()
    const lines = csv.split('\n')
    assert.strictEqual(lines.length, 2)
    assert.ok(lines[1].includes('"TOM,JR 2104"'))
})

test('N1mmLog checkQso catches busted exchange and skips DUP QSOs', () => {
    const log = new N1mmLog('DJ1TF', 'wpx')
    const q1 = log.addQso({ call: 'K1LZ', band: '20m', freqHz: 14025000, rcvRst: '599', rcvNr: '43' })
    const qDup = log.addQso({ call: 'K1LZ', band: '20m', freqHz: 14025000, rcvRst: '599', rcvNr: '42' })
    assert.strictEqual(qDup.check, CheckStatus.DUP)

    log.checkQso({ call: 'K1LZ', NR: 42, RST: 599 })
    assert.strictEqual(q1.errorType, 'EXCH')
    assert.strictEqual(q1.check, 'NR (042)')
    assert.strictEqual(qDup.check, CheckStatus.DUP)
})

// ── Contest & MyStation integration ──────────────────────────────────────────

test('Contest handles sync_band_stations, set_op_mode, send_raw_text, and clear_pileup', () => {
    const posted = []
    Tst.init()
    Tst.processor = { port: { postMessage: (m) => posted.push(m) } }

    Tst.onmessage({ type: AudioMessage.set_op_mode, data: 'SP' })
    assert.strictEqual(Tst.opMode, 'SP')

    Tst.onmessage({
        type: AudioMessage.sync_band_stations,
        data: [{ id: 's1', call: 'K1LZ', freqOffsetHz: 0 }],
    })
    assert.strictEqual(Tst.RunnerStations.length, 1)
    const firstInstance = Tst.RunnerStations[0]

    // Re-syncing same id updates spec in place
    Tst.onmessage({
        type: AudioMessage.sync_band_stations,
        data: [{ id: 's1', call: 'K1LZ', freqOffsetHz: 150, worked: true }],
    })
    assert.strictEqual(Tst.RunnerStations[0], firstInstance)
    assert.strictEqual(firstInstance.freqOffsetHz, 150)
    assert.strictEqual(firstInstance.worked, true)

    // SendRaw queues transmission
    Tst.onmessage({
        type: AudioMessage.send_raw_text,
        data: { text: 'K1LZ', msgTags: [StationMessage.HisCall], hisCall: 'K1LZ' },
    })
    assert.strictEqual(Tst._MyStation.HisCall, 'K1LZ')
    assert.strictEqual(Tst._MyStation.State, Station.State.Sending)

    // clear_pileup removes DxStations and posts update_pileup: 0
    Tst.Stations.push(new DxStation(['W3LPL']))
    assert.strictEqual(Tst.countDXStations(), 1)
    Tst.onmessage({ type: AudioMessage.clear_pileup })
    assert.strictEqual(Tst.countDXStations(), 0)
    assert.ok(posted.some((m) => m.type === AudioMessage.update_pileup && m.data === 0))
})

test('MyStation.AbortSend (Esc) leaves no stale state for an immediate resend', () => {
    const posted = []
    Tst.init()
    Tst.processor = { port: { postMessage: (m) => posted.push(m) } }
    const me = Tst._MyStation

    Tst.onmessage({ type: AudioMessage.send_msg, data: StationMessage.CQ })
    for (let i = 0; i < 5; i++) me.GetBlock() // part-way through the CQ
    assert.ok(me._SendPos > 0)

    Tst.onmessage({ type: AudioMessage.abort_sending, data: '' })
    // callers hear the aborted transmission as garbage
    assert.deepStrictEqual(me._Msg, [StationMessage.Garbage])
    assert.strictEqual(me.State, Station.State.Listening)

    // next message sent before the next audio block (Esc then F-key)
    Tst.onmessage({ type: AudioMessage.send_msg, data: StationMessage.TU })
    assert.deepStrictEqual(me._Msg, [StationMessage.TU])
    assert.strictEqual(me._SendPos, 0)
    const blk = me.GetBlock()
    assert.ok(blk && blk.length > 0, 'new message must start keying from its first sample')
})

test('MyStation._AddToPieces keeps text that precedes <his>', () => {
    Tst.init()
    Tst.processor = { port: { postMessage: () => { } } }
    const me = Tst._MyStation

    me.Pieces = []
    me.PieceMsgs = []
    me._PieceMsg = StationMessage.TU
    me._AddToPieces('TU <his> 5NN')
    assert.deepStrictEqual(me.Pieces, ['TU ', '@', ' 5NN'])
    assert.deepStrictEqual(me.PieceMsgs, [StationMessage.TU, StationMessage.HisCall, StationMessage.TU])

    // the existing leading-<his> template (QSY) is unchanged
    me.Pieces = []
    me.PieceMsgs = []
    me._AddToPieces(Station.Messages.Qsy)
    assert.deepStrictEqual(me.Pieces, ['@', '  QSY QSY'])
})

// ── Station.SendMsg(None), N1mmLog.editQso & serialize/restore ───────────────

test('Station.SendMsg(StationMessage.None) transitions cleanly to Listening', () => {
    const stn = new Station()
    stn.State = Station.State.Sending
    stn.SendMsg(StationMessage.None)
    assert.strictEqual(stn.State, Station.State.Listening)
})

test('N1mmLog.editQso updates fields, re-verifies against stored actuals, and recalculates dupes', () => {
    const log = new N1mmLog('DJ1TF', 'wpx')
    const q1 = log.addQso({ call: 'K1LZ', band: '20m', freqHz: 14025000, rcvRst: '599', rcvNr: '43' })
    log.checkQso({ call: 'K1LZ', NR: 42, RST: 599, wpm: 30 })
    assert.strictEqual(q1.errorType, 'EXCH')
    assert.strictEqual(log.verifiedScore, 0)

    // Fix busted serial number -> becomes OK and updates verified score
    const updated = log.editQso(q1.id, { rcvEx1: '42' })
    assert.ok(updated)
    assert.strictEqual(q1.rcvEx1, '042')
    assert.strictEqual(q1.check, CheckStatus.OK)
    assert.strictEqual(log.verifiedScore, 3)

    // Log a dupe, then edit its callsign to a unique station -> no longer dupe
    const q2 = log.addQso({ call: 'K1LZ', band: '20m', freqHz: 14026000, rcvRst: '599', rcvNr: '15' })
    assert.strictEqual(q2.isDupe, true)
    assert.strictEqual(q2.check, CheckStatus.DUP)

    log.editQso(q2.id, { call: 'W3LPL' })
    assert.strictEqual(q2.isDupe, false)
    assert.strictEqual(q2.call, 'W3LPL')
    assert.strictEqual(q2.check, CheckStatus.NIL)
    assert.strictEqual(log.rawQsoCount, 2)

    // Invalid call edit is rejected without modifying existing QSO
    assert.strictEqual(log.editQso(q2.id, { call: 'X' }), null)
    assert.strictEqual(q2.call, 'W3LPL')
})

test('N1mmLog.editQso fixes busted callsign and CWT two-field exchange', () => {
    const log = new N1mmLog('DJ1TF', 'cwt')
    const q = log.addQso({ call: 'DL6KWA', band: '20m', freqHz: 14032000, rcvEx1: 'AXEL', rcvEx2: '618' })
    log.checkQso({ call: 'DL6KVA', Ex: ['AXEL', '619'], wpm: 28 })
    assert.strictEqual(q.errorType, 'CALL')

    log.editQso(q.id, { call: 'DL6KVA', rcvEx1: 'AXEL', rcvEx2: '619' })
    assert.strictEqual(q.errorType, 'OK')
    assert.strictEqual(q.check, CheckStatus.OK)
    assert.strictEqual(q.rcvDisplay, 'AXEL 619')
})

test('N1mmLog.serialize and restore round-trip QSOs, counters, scores, and verification data', () => {
    const log = new N1mmLog('DJ1TF', 'wpx')
    const q1 = log.addQso({ call: 'K1LZ', band: '20m', freqHz: 14025000, rcvRst: '599', rcvNr: '43' })
    log.checkQso({ call: 'K1LZ', NR: 42, RST: 599, wpm: 30 })

    const snapshot = JSON.parse(JSON.stringify(log.serialize()))
    const restored = new N1mmLog('T3ST', 'wpx')
    assert.strictEqual(restored.restore(null), false)
    assert.strictEqual(restored.restore(snapshot), true)

    assert.strictEqual(restored.myCall, 'DJ1TF')
    assert.strictEqual(restored.nextSerial, log.nextSerial)
    assert.strictEqual(restored.qsos.length, 1)
    assert.strictEqual(restored.rawScore, log.rawScore)
    assert.strictEqual(restored.qsos[0].errorType, 'EXCH')

    // Editing a restored QSO still re-verifies against persisted _verData
    restored.editQso(q1.id, { rcvEx1: '42' })
    assert.strictEqual(restored.qsos[0].check, CheckStatus.OK)
    assert.strictEqual(restored.verifiedScore, 3)
})

test('N1mmLog clears stale DUP status on downstream rows after deleteQso or editQso', () => {
    // Case 1: deleteQso removes first QSO -> second QSO must un-dupe completely
    const log1 = new N1mmLog('DJ1TF', 'wpx')
    const a1 = log1.addQso({ call: 'K1LZ', band: '20m', freqHz: 14025000, rcvRst: '599', rcvNr: '10' })
    const a2 = log1.addQso({ call: 'K1LZ', band: '20m', freqHz: 14026000, rcvRst: '599', rcvNr: '11' })
    assert.strictEqual(a2.isDupe, true)
    assert.strictEqual(a2.check, CheckStatus.DUP)

    log1.deleteQso(a1.id)
    assert.strictEqual(a2.isDupe, false)
    assert.strictEqual(a2.check, CheckStatus.NIL)
    assert.strictEqual(a2.errorType, 'NIL')
    assert.strictEqual(log1.buildUbnReport(60, 28).dupeCount, 0)

    // Case 2: editQso changes first QSO callsign -> second QSO must un-dupe completely
    const log2 = new N1mmLog('DJ1TF', 'wpx')
    const b1 = log2.addQso({ call: 'K1LZ', band: '20m', freqHz: 14025000, rcvRst: '599', rcvNr: '10' })
    const b2 = log2.addQso({ call: 'K1LZ', band: '20m', freqHz: 14026000, rcvRst: '599', rcvNr: '11' })
    assert.strictEqual(b2.errorType, 'DUP')

    log2.editQso(b1.id, { call: 'W3LPL' })
    assert.strictEqual(b2.isDupe, false)
    assert.strictEqual(b2.check, CheckStatus.NIL)
    assert.strictEqual(b2.errorType, 'NIL')
    assert.strictEqual(log2.rawQsoCount, 2)
    assert.strictEqual(log2.buildUbnReport(60, 28).dupeCount, 0)
})

test('N1mmLog.editQso rejects invalid/empty exchanges and sanitizes callsigns across contests', () => {
    // WPX validation
    const wpx = new N1mmLog('DJ1TF', 'wpx')
    const wq = wpx.addQso({ call: 'K1LZ', band: '20m', freqHz: 14025000, rcvRst: '599', rcvNr: '42' })
    assert.strictEqual(wpx.editQso(wq.id, { rcvEx1: '' }), null)
    assert.strictEqual(wpx.editQso(wq.id, { rcvEx1: '0' }), null)
    assert.strictEqual(wpx.editQso(wq.id, { rcvEx1: 'ABC' }), null)
    assert.strictEqual(wpx.editQso(wq.id, { rcvRst: '59' }), null)
    assert.strictEqual(wpx.editQso(wq.id, { call: '!@#' }), null)
    assert.strictEqual(wq.call, 'K1LZ')
    assert.strictEqual(wq.rcvEx1, '042')

    // Sanitizes spaces/punctuation in valid callsigns
    assert.ok(wpx.editQso(wq.id, { call: 'w1aw/6 ', rcvRst: '579', rcvEx1: '7' }))
    assert.strictEqual(wq.call, 'W1AW/6')
    assert.strictEqual(wq.rcvDisplay, '579 007')

    // CQ WW zone bounds (1..40)
    const cqww = new N1mmLog('DJ1TF', 'cqww')
    const zq = cqww.addQso({ call: 'K1LZ', band: '20m', freqHz: 14025000, rcvRst: '599', rcvEx1: '05' })
    assert.strictEqual(cqww.editQso(zq.id, { rcvEx1: '0' }), null)
    assert.strictEqual(cqww.editQso(zq.id, { rcvEx1: '41' }), null)
    assert.strictEqual(cqww.editQso(zq.id, { rcvEx1: '' }), null)
    assert.ok(cqww.editQso(zq.id, { rcvEx1: '14' }))
    assert.strictEqual(zq.rcvEx1, '14')

    // CWT requires both Name and Nr
    const cwt = new N1mmLog('DJ1TF', 'cwt')
    const cq = cwt.addQso({ call: 'K1LZ', band: '20m', freqHz: 14030000, rcvEx1: 'KRASSY', rcvEx2: '412' })
    assert.strictEqual(cwt.editQso(cq.id, { rcvEx1: '' }), null)
    assert.strictEqual(cwt.editQso(cq.id, { rcvEx2: '' }), null)
    assert.strictEqual(cq.rcvDisplay, 'KRASSY 412')
})

test('N1mmLog.restore safely normalizes partial or corrupted localStorage snapshots', () => {
    const log = new N1mmLog('DJ1TF', 'wpx')
    const ok = log.restore({
        contestId: 'wpx',
        qsos: [
            null,
            { call: 'X' }, // too short -> filtered out
            { call: 'k1lz', band: '99m', freqHz: 'bad', timestamp: 'invalid', rcvEx1: undefined },
        ],
    })
    assert.strictEqual(ok, true)
    assert.strictEqual(log.qsos.length, 1)
    const q = log.qsos[0]
    assert.strictEqual(q.call, 'K1LZ')
    assert.strictEqual(q.band, '20m')
    assert.strictEqual(q.freqHz, 14025000)
    assert.ok(Number.isFinite(q.timestamp))
    assert.strictEqual(typeof q.rcvEx1, 'string')
    // Must not throw on exports, UBN report, or subsequent checkQso
    assert.ok(log.exportCabrillo().includes('K1LZ'))
    assert.ok(!log.exportCsv().includes('NaN'))
    assert.strictEqual(log.buildUbnReport(60, 28).totalLogged, 1)
    log.checkQso({ call: 'K1LZ', NR: 1, RST: 599 })
})


