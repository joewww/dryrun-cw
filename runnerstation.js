import { DEFAULT, StationMessage, AudioMessage } from "./defaults.js"
import { Station } from "./station.js"
import { Qsb } from "./qsb.js"
import * as random from "./random.js"
import { Tst } from "./contest.js"

export const RunnerState = {
    Idle: 0,
    CallingCQ: 1,
    SentExchange: 2,
    Completed: 3,
}

export class RunnerStation extends Station {
    constructor(spec) {
        super()
        this.id = spec.id
        this.band = spec.band || null
        this.MyCall = spec.call.toUpperCase()
        this.HisCall = DEFAULT.CALL
        this.Wpm = spec.wpm || 26
        this.NR = spec.nr || 1
        this.RST = spec.rst || 599
        this.contestId = spec.contestId || 'wpx'
        this.exchange1 = (spec.exchange1 || '').toUpperCase()
        this.exchange2 = (spec.exchange2 || '').toUpperCase()
        this.Amplitude = spec.amplitude || 22000
        this.worked = Boolean(spec.worked)
        this.freqOffsetHz = spec.freqOffsetHz || 0
        this.Pitch = this.freqOffsetHz

        this.runnerState = RunnerState.Idle
        this.patience = 4
        this.pendingReplyText = null
        this.pendingDone = false

        if (DEFAULT.QSB || DEFAULT.FLUTTER) {
            this._initQsb()
        }

        // Start calling CQ shortly after tuning onto frequency
        this.State = Station.State.Listening
        this.TimeOut = Math.max(2, Math.round(random.SecondsToBlocks(0.25 + Math.random() * 1.8)))
    }

    _initQsb() {
        this.Qsb = new Qsb()
        if (DEFAULT.QSB) this.Qsb.Bandwidth = 0.1 + Math.random() * 0.45
        if (DEFAULT.FLUTTER && Math.random() < 0.3) {
            this.Qsb.Bandwidth = 3 + Math.random() * 25
        }
    }

    updateSpec(spec) {
        this.freqOffsetHz = spec.freqOffsetHz
        this.Pitch = this.freqOffsetHz
        if (typeof spec.worked === 'boolean') this.worked = spec.worked
        if (typeof spec.amplitude === 'number') this.Amplitude = spec.amplitude
    }

    _isZeroBeat() {
        // User's effective TX/RX offset relative to this station's frequency
        return Math.abs(this.freqOffsetHz - DEFAULT.RIT) <= 280
    }

    _sendDirectText(text) {
        this.MsgText = ''
        super.SendText(text)
    }

    _formatCq() {
        const roll = Math.random()
        if (this.contestId === 'cwt') {
            return roll < 0.7 ? `CQ CWT ${this.MyCall}` : `CWT ${this.MyCall} ${this.MyCall}`
        }
        if (this.contestId === 'cqww') {
            return roll < 0.7 ? `CQ TEST ${this.MyCall} ${this.MyCall}` : `TEST ${this.MyCall}`
        }
        if (roll < 0.45) return `CQ TEST ${this.MyCall} ${this.MyCall}`
        if (roll < 0.8) return `CQ WPX ${this.MyCall} ${this.MyCall}`
        return `TEST ${this.MyCall}`
    }

    _formatExchange() {
        if (this.contestId === 'cwt') {
            return `${this.exchange1 || 'BOB'} ${this.exchange2 || '100'}`.trim()
        }
        if (this.contestId === 'cqww') {
            const rstTxt = Station.RstAsText(this.RST)
            const zn = String(this.exchange1 || '14').padStart(2, '0')
            return `${rstTxt} ${zn}`
        }
        return Station.NrAsText(this.RST, this.NR)
    }

    _buildCheckEx() {
        if (this.contestId === 'cwt') {
            return [this.exchange1 || 'BOB', this.exchange2 || '100']
        }
        if (this.contestId === 'cqww') {
            return [String(this.RST), String(this.exchange1 || '14').padStart(2, '0')]
        }
        const paddedNr = String(this.NR).padStart(this.NR > 999 ? 4 : 3, '0')
        return [String(this.RST), paddedNr]
    }

    completePendingQso() {
        if (!this.pendingDone) return false
        this.pendingDone = false
        this.worked = true
        this.runnerState = RunnerState.Idle
        const checkEx = this._buildCheckEx()
        Tst.post({
            type: AudioMessage.station_worked,
            data: {
                id: this.id,
                band: this.band,
                call: this.MyCall,
                NR: this.NR,
                RST: this.RST,
                Ex: checkEx,
                wpm: this.Wpm,
            },
        })
        Tst.post({
            type: AudioMessage.check_log,
            data: {
                call: this.MyCall,
                NR: this.NR,
                RST: this.RST,
                Ex: checkEx,
                wpm: this.Wpm,
            },
        })
        return true
    }

    ProcessEvent(AEvent) {
        switch (AEvent) {
            case Station.Event.MsgSent:
                if (this.completePendingQso()) {
                    // Pause longer after completing QSO before next CQ
                    this.TimeOut = Math.round(random.SecondsToBlocks(2.5 + Math.random() * 2.5))
                } else if (this._isZeroBeat() && Tst._MyStation?.State === Station.State.Sending) {
                    // Caller is transmitting on our frequency — wait for MeFinished instead of talking over them
                    this.TimeOut = Station.NEVER
                } else if (this.runnerState === RunnerState.SentExchange) {
                    // Wait for S&P caller to send their exchange
                    this.TimeOut = Math.round(random.SecondsToBlocks(4.5 + Math.random() * 2.0))
                } else {
                    // Wait after CQ for someone to call
                    this.TimeOut = Math.round(random.SecondsToBlocks(2.8 + Math.random() * 2.6))
                }
                break

            case Station.Event.Timeout:
                if (this.State === Station.State.Sending) return

                if (this.pendingReplyText) {
                    const txt = this.pendingReplyText
                    this.pendingReplyText = null
                    this._sendDirectText(txt)
                    return
                }

                if (this.runnerState === RunnerState.SentExchange) {
                    this.patience--
                    if (this.patience <= 0) {
                        this.runnerState = RunnerState.Idle
                        this._sendDirectText(this._formatCq())
                    } else {
                        this._sendDirectText(`${DEFAULT.CALL} ${this._formatExchange()}`)
                    }
                    return
                }

                // Normal periodic CQ
                this.runnerState = RunnerState.CallingCQ
                this._sendDirectText(this._formatCq())
                break

            case Station.Event.MeStarted:
                if (this._isZeroBeat() && this.State !== Station.State.Sending) {
                    // Stop waiting to CQ while caller is transmitting on our frequency
                    this.TimeOut = Station.NEVER
                }
                break

            case Station.Event.MeFinished: {
                if (!this._isZeroBeat()) return
                if (this.State === Station.State.Sending) return

                const msgs = Tst._MyStation._Msg || []
                const myCall = (DEFAULT.CALL || 'T3ST').toUpperCase()
                const delay = Math.max(2, Math.round(random.SecondsToBlocks(0.18 + Math.random() * 0.35)))

                if (msgs.includes(StationMessage.Garbage)) {
                    this.TimeOut = Math.round(random.SecondsToBlocks(1.2))
                    return
                }

                if (this.runnerState === RunnerState.SentExchange) {
                    // Caller asked for repeat?
                    if (msgs.includes(StationMessage.Qm) || msgs.includes(StationMessage.Agn) || msgs.includes(StationMessage.NrQm)) {
                        this.pendingReplyText = `${this._formatExchange()} ${this._formatExchange()}`
                        this.TimeOut = delay
                        return
                    }
                    // Caller sent their exchange (NR)
                    if (msgs.includes(StationMessage.NR) || msgs.includes(StationMessage.Exchange1)) {
                        const missChance = DEFAULT.LIDS ? 0.15 : 0.05
                        if (Math.random() < missChance) {
                            this.pendingReplyText = this.contestId === 'cqww' ? 'ZN?' : this.contestId === 'cwt' ? 'AGN?' : 'NR?'
                            this.TimeOut = delay
                        } else {
                            this.pendingReplyText = Math.random() < 0.7 ? `TU ${this.MyCall}` : 'TU'
                            this.pendingDone = true
                            this.TimeOut = delay
                        }
                        return
                    }
                    // Caller sent their call again
                    if (msgs.includes(StationMessage.MyCall)) {
                        this.pendingReplyText = `${myCall} ${this._formatExchange()}`
                        this.TimeOut = delay
                        return
                    }
                    // Anything else: stay waiting
                    this.TimeOut = Math.round(random.SecondsToBlocks(3.5))
                    return
                }

                // Not yet in QSO with us — respond if caller sent their callsign (F4)
                if (msgs.includes(StationMessage.MyCall)) {
                    if (this.worked) {
                        this.pendingReplyText = `${myCall} QSO B4`
                        this.TimeOut = delay
                        return
                    }
                    this.runnerState = RunnerState.SentExchange
                    this.patience = 3
                    this.HisCall = myCall
                    this.pendingReplyText = `${myCall} ${this._formatExchange()}`
                    this.TimeOut = delay
                    return
                }

                // Caller asked QRL?
                if (msgs.includes(StationMessage.Qrl)) {
                    this.pendingReplyText = Math.random() < 0.5 ? 'C' : `QRL ${this.MyCall}`
                    this.TimeOut = delay
                    return
                }

                // Caller asked ?
                if (msgs.includes(StationMessage.Qm) || msgs.includes(StationMessage.Agn)) {
                    this.pendingReplyText = `DE ${this.MyCall} ${this.MyCall}`
                    this.TimeOut = delay
                    return
                }

                // Resume normal CQ schedule if ignored
                this.TimeOut = Math.round(random.SecondsToBlocks(1.5 + Math.random() * 1.5))
                break
            }
        }
    }

    isDone() {
        // Runner stations remain on frequency until band-manager tunes them out of passband
        return this.done
    }

    GetBlock() {
        const result = super.GetBlock()
        if (result && (DEFAULT.QSB || DEFAULT.FLUTTER)) {
            if (!this.Qsb) this._initQsb()
            this.Qsb.ApplyTo(result)
        }
        return result
    }
}
