import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT, AudioMessage, StationMessage } from '../defaults.js'
import { Station } from '../station.js'
import { RunnerStation, RunnerState } from '../runnerstation.js'
import { Tst } from '../contest.js'

function withFixedRandom(val, fn) {
    const orig = Math.random
    Math.random = () => val
    try {
        return fn()
    } finally {
        Math.random = orig
    }
}

test('RunnerStation: _isZeroBeat respects ±280 Hz tolerance and RIT', () => {
    const savedRit = DEFAULT.RIT
    try {
        DEFAULT.RIT = 0
        const stn = new RunnerStation({ id: 'r1', call: 'K1LZ', freqOffsetHz: 250 })
        assert.strictEqual(stn._isZeroBeat(), true)

        stn.freqOffsetHz = 350
        assert.strictEqual(stn._isZeroBeat(), false)

        DEFAULT.RIT = 100
        assert.strictEqual(stn._isZeroBeat(), true)
    } finally {
        DEFAULT.RIT = savedRit
    }
})

test('RunnerStation: _formatExchange & _buildCheckEx support WPX, CQ WW, and CWT', () => {
    const wpx = new RunnerStation({ id: 'r1', call: 'K1LZ', contestId: 'wpx', nr: 42, rst: 599 })
    assert.deepStrictEqual(wpx._buildCheckEx(), ['599', '042'])
    assert.strictEqual(wpx._formatExchange().length, 6)

    const cqww = new RunnerStation({ id: 'r2', call: 'DL6KVA', contestId: 'cqww', exchange1: '14', rst: 599 })
    assert.strictEqual(cqww._formatExchange(), '5NN 14')
    assert.deepStrictEqual(cqww._buildCheckEx(), ['599', '14'])

    const cwt = new RunnerStation({ id: 'r3', call: 'AA3B', contestId: 'cwt', exchange1: 'BUD', exchange2: '125' })
    assert.strictEqual(cwt._formatExchange(), 'BUD 125')
    assert.deepStrictEqual(cwt._buildCheckEx(), ['BUD', '125'])
})

test('RunnerStation: full S&P QSO lifecycle (F4 -> exchange -> F2 -> TU + check_log + QSO B4)', () => {
    const savedCall = DEFAULT.CALL
    const savedLids = DEFAULT.LIDS
    const savedRit = DEFAULT.RIT
    const posted = []
    Tst.init()
    Tst.processor = { port: { postMessage: (m) => posted.push(m) } }
    DEFAULT.CALL = 'DJ1TF'
    DEFAULT.LIDS = false
    DEFAULT.RIT = 0

    try {
        const stn = new RunnerStation({
            id: 'r10',
            call: 'W3LPL',
            contestId: 'cqww',
            exchange1: '5',
            rst: 599,
            freqOffsetHz: 0,
        })
        stn.State = Station.State.Listening

        // 1. User sends MyCall (F4) in S&P
        Tst._MyStation._Msg = [StationMessage.MyCall]
        stn.ProcessEvent(Station.Event.MeFinished)
        assert.strictEqual(stn.runnerState, RunnerState.SentExchange)
        assert.strictEqual(stn.pendingReplyText, 'DJ1TF 5NN 05')

        // Runner transmits reply and finishes
        stn.ProcessEvent(Station.Event.Timeout)
        assert.strictEqual(stn.State, Station.State.Sending)
        stn.State = Station.State.Listening
        stn.ProcessEvent(Station.Event.MsgSent)

        // 2. User sends Exchange (F2) — deterministic non-miss with random = 0.99
        Tst._MyStation._Msg = [StationMessage.NR]
        withFixedRandom(0.99, () => stn.ProcessEvent(Station.Event.MeFinished))
        assert.strictEqual(stn.pendingDone, true)
        assert.ok(stn.pendingReplyText.startsWith('TU'))

        // Runner sends TU and logs verification + worked flag
        stn.ProcessEvent(Station.Event.Timeout)
        stn.State = Station.State.Listening
        stn.ProcessEvent(Station.Event.MsgSent)

        assert.strictEqual(stn.worked, true)
        assert.strictEqual(stn.runnerState, RunnerState.Idle)
        assert.ok(posted.some((m) => m.type === AudioMessage.station_worked && m.data.call === 'W3LPL'))
        assert.ok(posted.some((m) => m.type === AudioMessage.check_log && m.data.call === 'W3LPL' && m.data.Ex[1] === '05'))

        // 3. Calling an already-worked station replies QSO B4
        Tst._MyStation._Msg = [StationMessage.MyCall]
        stn.ProcessEvent(Station.Event.MeFinished)
        assert.strictEqual(stn.pendingReplyText, 'DJ1TF QSO B4')
    } finally {
        DEFAULT.CALL = savedCall
        DEFAULT.LIDS = savedLids
        DEFAULT.RIT = savedRit
    }
})

test('RunnerStation: ignores aborted (Garbage) transmissions and answers QRL?', () => {
    const savedRit = DEFAULT.RIT
    Tst.init()
    DEFAULT.RIT = 0
    try {
        const stn = new RunnerStation({ id: 'r11', call: 'N1MM', freqOffsetHz: 0 })
        stn.State = Station.State.Listening

        Tst._MyStation._Msg = [StationMessage.Garbage]
        stn.ProcessEvent(Station.Event.MeFinished)
        assert.strictEqual(stn.runnerState, RunnerState.Idle)
        assert.strictEqual(stn.pendingReplyText, null)

        Tst._MyStation._Msg = [StationMessage.Qrl]
        withFixedRandom(0.1, () => stn.ProcessEvent(Station.Event.MeFinished))
        assert.strictEqual(stn.pendingReplyText, 'C')
    } finally {
        DEFAULT.RIT = savedRit
    }
})
