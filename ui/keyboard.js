/**
 * Binds authentic N1MM+ global keyboard shortcuts to the application controller.
 *
 * @param {object} app - N1mmApp instance
 * @param {Document} [doc=document] - Document or event-target mock
 * @returns {(e: KeyboardEvent) => void} The keydown handler (useful for tests/cleanup)
 */
export function bindGlobalKeys(app, doc = document) {
    const handler = (e) => {
        if (app.dialogs.isOpen()) return

        const target = e.target
        const isNonEntryInput = Boolean(
            target &&
            (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') &&
            !(typeof target.closest === 'function' && target.closest('.entry-inputs-row'))
        )

        if (/^F([1-9]|1[0-2])$/.test(e.key)) {
            e.preventDefault()
            app.triggerFKey(e.key)
            return
        }

        if (e.key === 'Escape') {
            e.preventDefault()
            app.entryWin.closeMenus()
            app.abortTx()
            return
        }

        if (isNonEntryInput) return

        if (e.ctrlKey && e.shiftKey && (e.key === 'F' || e.key === 'f')) {
            e.preventDefault()
            app.fitWindows()
            return
        }
        if (e.altKey && (e.key === 'w' || e.key === 'W')) {
            e.preventDefault()
            app.wipeEntry()
            return
        }
        if (e.altKey && (e.key === 'p' || e.key === 'P')) {
            e.preventDefault()
            app.spotCallsign()
            return
        }
        if (e.ctrlKey && e.key === 'ArrowUp') {
            e.preventDefault()
            app.jumpSpot(-1)
            return
        }
        if (e.ctrlKey && e.key === 'ArrowDown') {
            e.preventDefault()
            app.jumpSpot(1)
            return
        }
        if (e.key === 'PageUp') {
            e.preventDefault()
            app.adjustWpm(2)
            return
        }
        if (e.key === 'PageDown') {
            e.preventDefault()
            app.adjustWpm(-2)
            return
        }
        if (e.key === 'ArrowUp' && !e.ctrlKey && !e.altKey) {
            e.preventDefault()
            app.adjustRit(50)
            return
        }
        if (e.key === 'ArrowDown' && !e.ctrlKey && !e.altKey) {
            e.preventDefault()
            app.adjustRit(-50)
            return
        }
        if (e.key === ' ') {
            e.preventDefault()
            app.entryWin.focusNextFieldOnSpace()
            return
        }
        if (e.key === 'Tab') {
            const lastIn = app.entryWin.getLastVisibleInput()
            const activeEl = doc.activeElement
            if (!e.shiftKey && activeEl === lastIn) {
                e.preventDefault()
                app.entryWin.focusCall()
                return
            }
            if (e.shiftKey && activeEl === app.entryWin.callInput) {
                e.preventDefault()
                lastIn.focus()
                return
            }
        }
        if (e.key === 'Enter') {
            e.preventDefault()
            app.processEnter(e.ctrlKey || e.metaKey)
            return
        }
        if (e.key === 'Insert' || e.key === ';') {
            e.preventDefault()
            app.triggerFKey('F5').then(() => app.triggerFKey('F2'))
            app.mustAdvance = true
            return
        }
        if (e.key === '+' || e.key === "'") {
            e.preventDefault()
            const vals = app.entryWin.getEntryValues()
            let chain
            if (app.opMode === 'SP') {
                chain = app.triggerFKey('F2')
            } else {
                chain = (vals.call && vals.call !== app.prevCallSent)
                    ? app.triggerFKey('F5').then(() => app.triggerFKey('F3'))
                    : app.triggerFKey('F3')
            }
            chain.then(() => app.logCurrentQso())
            return
        }
    }

    doc.addEventListener('keydown', handler)
    return handler
}
