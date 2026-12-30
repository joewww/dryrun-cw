// N1MM+ Function Key (F1-F12) Macro Engine & ESM (Enter Sends Message) Logic
// Supports per-contest macro sets (CQ WPX CW, CQ WW CW, CWOps CWT)

import { StationMessage } from "./defaults.js"
import { getContestDef } from "./contests.js"

const STORAGE_KEY_PREFIX = 'n1mm_web_fkeys_v2_'

export function formatCutSerial(nr) {
    const num = parseInt(nr, 10) || 1
    const str = String(num).padStart(num > 999 ? 4 : 3, '0')
    return str.replaceAll('0', 'T').replaceAll('9', 'N')
}

export function formatCutZone(zn) {
    const num = parseInt(zn, 10) || 14
    const str = String(num).padStart(2, '0')
    return str.replaceAll('0', 'T').replaceAll('9', 'N')
}

// Sanitize text so Keyer.Encode only receives supported MorseMap characters
export function sanitizeForKeyer(text) {
    return String(text || '')
        .toUpperCase()
        .replace(/[^A-Z0-9?/.= ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

export class N1mmMacros {
    constructor(contestId = 'wpx') {
        this.contestId = getContestDef(contestId).id
        this.banks = this._cloneDefaults(this.contestId)
        this.load()
    }

    setContest(contestId) {
        this.contestId = getContestDef(contestId).id
        this.banks = this._cloneDefaults(this.contestId)
        this.load()
    }

    _cloneDefaults(contestId) {
        const def = getContestDef(contestId)
        return {
            RUN: def.defaultMacros.RUN.map((x) => ({ ...x })),
            SP: def.defaultMacros.SP.map((x) => ({ ...x })),
        }
    }

    load() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_PREFIX + this.contestId)
            if (!raw) return
            const parsed = JSON.parse(raw)
            if (parsed?.RUN?.length === 12 && parsed?.SP?.length === 12) {
                this.banks = parsed
            }
        } catch {
            // ignore corrupt storage
        }
    }

    save() {
        try {
            localStorage.setItem(STORAGE_KEY_PREFIX + this.contestId, JSON.stringify(this.banks))
        } catch {
            // ignore storage errors
        }
    }

    resetDefaults() {
        this.banks = this._cloneDefaults(this.contestId)
        this.save()
    }

    getBank(opMode) {
        return opMode === 'SP' ? this.banks.SP : this.banks.RUN
    }

    getKeyDef(opMode, keyName) {
        const bank = this.getBank(opMode)
        return bank.find((k) => k.key === keyName) || null
    }

    getDisplayLabel(opMode, keyName, myCall) {
        const def = this.getKeyDef(opMode, keyName)
        if (!def) return keyName
        const label = def.label.replaceAll('{MYCALL}', (myCall || 'MYCALL').toUpperCase())
        return `${def.key} ${label}`
    }

    expandMacro(macroStr, ctx) {
        const raw = String(macroStr || '').trim()
        if (!raw) return { action: 'NONE', text: '', msgTags: [] }
        if (raw.toUpperCase() === '{WIPE}') {
            return { action: 'WIPE', text: '', msgTags: [] }
        }

        const myCall = (ctx.myCall || 'T3ST').toUpperCase().trim()
        const hisCall = (ctx.hisCall || '').toUpperCase().trim()
        const sntRst = String(ctx.sntRst || '599').trim()
        const sntRstCut = sntRst === '599' ? '5NN' : sntRst
        const serialNum = parseInt(ctx.serial, 10) || 1
        const exchPlain = String(serialNum).padStart(serialNum > 999 ? 4 : 3, '0')
        const exchCut = ctx.cutNumbers !== false ? formatCutSerial(serialNum) : exchPlain
        const myZonePlain = String(parseInt(ctx.myZone, 10) || 14).padStart(2, '0')
        const myZone = ctx.cutNumbers !== false ? formatCutZone(myZonePlain) : myZonePlain
        const myName = (ctx.myName || 'TOM').toUpperCase().trim()
        const myNr = (ctx.myNr || '1234').toUpperCase().trim()

        const upper = raw.toUpperCase()
        const msgTags = []

        if (upper.includes('CQ')) msgTags.push(StationMessage.CQ)
        if (upper.includes('QRL')) msgTags.push(StationMessage.Qrl)
        if (upper.includes('B4')) msgTags.push(StationMessage.B4)
        if (upper.includes('NIL')) msgTags.push(StationMessage.Nil)
        if (upper.includes('TU') || upper.includes('73')) msgTags.push(StationMessage.TU)
        if (upper.includes('!') || upper.includes('{CALL}')) {
            if (hisCall) msgTags.push(StationMessage.HisCall)
        }
        if (
            upper.includes('{EXCH}') ||
            upper.includes('{NR}') ||
            upper.includes('{SENTRSTCUT}') ||
            upper.includes('{SENTRST}') ||
            upper.includes('{MYZONE}') ||
            upper.includes('{MYNAME}') ||
            upper.includes('{MYNR}')
        ) {
            msgTags.push(StationMessage.NR)
        }
        if (upper.includes('{MYCALL}')) msgTags.push(StationMessage.MyCall)
        if (upper.includes('NR?') || upper.includes('ZN?') || upper.includes('NAME?')) msgTags.push(StationMessage.NrQm)
        else if (upper.includes('AGN')) msgTags.push(StationMessage.Agn)
        else if (upper.includes('?')) msgTags.push(StationMessage.Qm)

        const expanded = raw
            .replace(/\{MYCALL\}/gi, myCall)
            .replace(/\{CALL\}/gi, hisCall)
            .replace(/!/g, hisCall)
            .replace(/\{SENTRSTCUT\}/gi, sntRstCut)
            .replace(/\{SENTRST\}/gi, sntRst)
            .replace(/\{EXCH\}/gi, exchCut)
            .replace(/\{NR\}/gi, exchPlain)
            .replace(/\{MYZONE\}/gi, myZone)
            .replace(/\{MYNAME\}/gi, myName)
            .replace(/\{MYNR\}/gi, myNr)

        const clean = sanitizeForKeyer(expanded)
        return {
            action: 'SEND',
            text: clean,
            msgTags: msgTags.length > 0 ? msgTags : [StationMessage.None],
            hisCall: hisCall || null,
        }
    }

    // Authentic N1MM+ ESM (Enter Sends Message) next-step resolver
    getEsmStep({ opMode, call, exchComplete, nr, callSent, nrSent, myCallSent, isDupe }) {
        const hasCall = Boolean(String(call || '').trim())
        const hasExch = typeof exchComplete === 'boolean' ? exchComplete : Boolean(String(nr || '').trim())

        if (opMode === 'RUN') {
            if (!hasCall) {
                return { keys: ['F1'], highlight: ['F1'], log: false, advanceToNr: false }
            }
            if (isDupe && !callSent) {
                return { keys: ['F5', 'F11'], highlight: ['F11'], log: false, advanceToNr: false }
            }
            if (!callSent && !hasExch) {
                return { keys: ['F5', 'F2'], highlight: ['F5', 'F2'], log: false, advanceToNr: true }
            }
            if (!nrSent && !hasExch) {
                return { keys: ['F2'], highlight: ['F2'], log: false, advanceToNr: true }
            }
            if (hasExch) {
                const keys = !callSent ? ['F5', 'F3'] : ['F3']
                return { keys, highlight: ['F3'], log: true, advanceToNr: false }
            }
            return { keys: ['F8'], highlight: ['F8'], log: false, advanceToNr: false }
        }

        // S&P Mode
        if (!hasCall) {
            return { keys: ['F4'], highlight: ['F4'], log: false, advanceToNr: false }
        }
        if (!myCallSent && !hasExch) {
            return { keys: ['F4'], highlight: ['F4'], log: false, advanceToNr: true }
        }
        if (hasExch) {
            return { keys: ['F2'], highlight: ['F2'], log: true, advanceToNr: false }
        }
        return { keys: ['F4'], highlight: ['F4'], log: false, advanceToNr: false }
    }
}
