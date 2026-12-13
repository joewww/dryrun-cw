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
