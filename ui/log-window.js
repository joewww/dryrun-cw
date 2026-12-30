// N1MM+ Log Window (Top Worked-Before Lookup Pane + Contest-Aware QSO Table)

import { formatFreqKhz } from "../band-manager.js"
import { CheckStatus } from "../n1mm-log.js"
import { escapeHtml } from "./html.js"

export class LogWindow {
    constructor(app) {
        this.app = app
        this.root = document.createElement('div')
        this.root.className = 'log-root'
        this._lastCount = 0
        this._editingId = null
        this._lastQsos = []
        this._lastContestId = 'wpx'
        this._pendingRender = null
        this._build()
        this._bindEvents()
    }

    _build() {
        this.root.innerHTML = `
            <div class="log-search-pane">
                <div class="log-pane-hdr">Worked Before / Callsign Check</div>
                <div class="log-table-wrap log-search-wrap">
                    <table class="n1mm-table">
                        <thead>
                            <tr>
                                <th>UTC</th>
                                <th>Call</th>
                                <th>Freq</th>
                                <th>Band</th>
                                <th>Rcv</th>
                                <th>Snt</th>
                                <th>Chk</th>
                            </tr>
                        </thead>
                        <tbody id="log-search-body"></tbody>
                    </table>
                </div>
            </div>
            <div class="log-main-pane">
                <div class="log-table-wrap log-main-wrap" id="log-scroll-wrap">
                    <table class="n1mm-table">
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>UTC</th>
                                <th>Call</th>
                                <th>Freq</th>
                                <th>Band</th>
                                <th>Snt</th>
                                <th>Rcv</th>
                                <th id="log-mult-hdr">Mult</th>
                                <th>Pts</th>
                                <th>Chk</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody id="log-main-body"></tbody>
                    </table>
                </div>
            </div>
        `
        this.searchBody = this.root.querySelector('#log-search-body')
        this.mainBody = this.root.querySelector('#log-main-body')
        this.scrollWrap = this.root.querySelector('#log-scroll-wrap')
        this.multHdr = this.root.querySelector('#log-mult-hdr')
    }

    _bindEvents() {
        this.mainBody.addEventListener('click', (e) => {
            const delBtn = e.target.closest('.row-del-btn')
            if (delBtn) {
                e.stopPropagation()
                const id = Number(delBtn.dataset.qsoId)
                // Clear any active edit so deleting another row re-renders immediately
                this._editingId = null
                this._pendingRender = null
                this.app.deleteQso(id)
                return
            }
            const editBtn = e.target.closest('.row-edit-btn')
            if (editBtn) {
                e.stopPropagation()
                this.startEdit(Number(editBtn.dataset.qsoId))
                return
            }
            const saveBtn = e.target.closest('.row-save-btn')
            if (saveBtn) {
                e.stopPropagation()
                this._commitEdit(Number(saveBtn.dataset.qsoId))
                return
            }
            const cancelBtn = e.target.closest('.row-cancel-btn')
            if (cancelBtn) {
                e.stopPropagation()
                this.cancelEdit()
            }
        })

        this.mainBody.addEventListener('dblclick', (e) => {
            if (e.target.closest('button, input')) return
            const row = e.target.closest('tr[data-qso-id]')
            if (!row) return
            this.startEdit(Number(row.dataset.qsoId))
        })

        this.mainBody.addEventListener('input', (e) => {
            const el = e.target
            if (!el.classList?.contains('log-edit-in')) return
            el.classList.remove('log-edit-invalid')
            if (el.classList.contains('log-edit-call')) {
                el.value = el.value.toUpperCase().replace(/[^A-Z0-9/]/g, '')
            } else if (el.classList.contains('log-edit-rst')) {
                el.value = el.value.replace(/[^0-9]/g, '')
            } else if (el.classList.contains('log-edit-ex1')) {
                el.value = this._lastContestId === 'cwt'
                    ? el.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                    : el.value.replace(/[^0-9]/g, '')
            } else if (el.classList.contains('log-edit-ex2')) {
                el.value = el.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
            }
        })

        this.mainBody.addEventListener('keydown', (e) => {
            if (!e.target.closest('.log-edit-in')) return
            if (e.key === 'Enter') {
                e.preventDefault()
                e.stopPropagation()
                if (this._editingId != null) this._commitEdit(this._editingId)
            } else if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                this.cancelEdit()
            }
        })
    }

    startEdit(id) {
        if (!Number.isFinite(id)) return
        this._editingId = id
        this._renderNow(this._lastQsos, this._lastContestId)
        const callIn = this.mainBody.querySelector('.log-edit-call')
        if (callIn) {
            callIn.focus()
            callIn.select()
        }
    }

    cancelEdit() {
        this._editingId = null
        const next = this._pendingRender || { qsos: this._lastQsos, contestId: this._lastContestId }
        this._pendingRender = null
        this._renderNow(next.qsos, next.contestId)
        this.app.entryWin?.focusCall?.()
    }

    _commitEdit(id) {
        const row = this.mainBody.querySelector(`tr[data-qso-id="${id}"]`)
        if (!row) {
            this.cancelEdit()
            return
        }
        const callIn = row.querySelector('.log-edit-call')
        const rstIn = row.querySelector('.log-edit-rst')
        const ex1In = row.querySelector('.log-edit-ex1')
        const ex2In = row.querySelector('.log-edit-ex2')

        const flagInvalid = (inputEl) => {
            if (inputEl) {
                inputEl.classList.add('log-edit-invalid')
                inputEl.focus()
                inputEl.select?.()
            }
        }

        const call = (callIn?.value || '').toUpperCase().replace(/[^A-Z0-9/]/g, '').trim()
        if (call.length < 2) {
            flagInvalid(callIn)
            return
        }
        if (rstIn && !/^\d{3}$/.test(rstIn.value.trim())) {
            flagInvalid(rstIn)
            return
        }
        if (this._lastContestId === 'wpx') {
            const n = parseInt(ex1In?.value || '', 10)
            if (!Number.isFinite(n) || n < 1) {
                flagInvalid(ex1In)
                return
            }
        } else if (this._lastContestId === 'cqww') {
            const z = parseInt(ex1In?.value || '', 10)
            if (!Number.isFinite(z) || z < 1 || z > 40) {
                flagInvalid(ex1In)
                return
            }
        } else if (this._lastContestId === 'cwt') {
            if (!(ex1In?.value || '').trim()) {
                flagInvalid(ex1In)
                return
            }
            if (!(ex2In?.value || '').trim()) {
                flagInvalid(ex2In)
                return
            }
        }

        const updates = { call }
        if (rstIn) updates.rcvRst = rstIn.value.trim()
        if (ex1In) updates.rcvEx1 = ex1In.value.trim()
        if (ex2In) updates.rcvEx2 = ex2In.value.trim()

        this._editingId = null
        this._pendingRender = null
        const ok = this.app.editQso(id, updates)
        if (!ok) {
            this._editingId = id
            flagInvalid(callIn)
            return
        }
        this.app.entryWin?.focusCall?.()
    }

    renderSearch(matches) {
        if (!matches || matches.length === 0) {
            this.searchBody.innerHTML = '<tr class="empty-row"><td colspan="7">No matching QSOs in log</td></tr>'
            return
        }
        this.searchBody.innerHTML = matches.map((q) => `
            <tr class="${q.isDupe ? 'row-dupe' : ''}">
                <td>${escapeHtml(q.utc)}</td>
                <td class="col-call">${escapeHtml(q.call)}</td>
                <td>${formatFreqKhz(q.freqHz, 1)}</td>
                <td>${escapeHtml(q.band)}</td>
                <td>${escapeHtml(q.rcvDisplay)}</td>
                <td>${escapeHtml(q.sntDisplay)}</td>
                <td>${escapeHtml(q.check || '')}</td>
            </tr>
        `).join('')
    }

    render(qsos, contestId = 'wpx') {
        this._lastQsos = qsos
        this._lastContestId = contestId
        if (this._editingId != null && qsos.some((q) => q.id === this._editingId)) {
            this._pendingRender = { qsos, contestId }
            return
        }
        this._editingId = null
        this._pendingRender = null
        this._renderNow(qsos, contestId)
    }

    _renderNow(qsos, contestId = 'wpx') {
        if (this.multHdr) {
            this.multHdr.textContent = contestId === 'wpx' ? 'Pref' : contestId === 'cqww' ? 'Mult' : 'M'
        }

        const shouldScroll = qsos.length > this._lastCount && this._editingId == null
        this._lastCount = qsos.length

        if (qsos.length === 0) {
            this.mainBody.innerHTML = '<tr class="empty-row"><td colspan="11">No QSOs logged yet</td></tr>'
            return
        }

        this.mainBody.innerHTML = qsos.map((q, idx) => {
            let chkCls = 'chk-pending'
            if (q.check === CheckStatus.OK) chkCls = 'chk-ok'
            else if (q.check === CheckStatus.DUP) chkCls = 'chk-dupe'
            else if (q.check) chkCls = 'chk-err'

            const isEditing = this._editingId === q.id
            const callCell = isEditing
                ? `<input type="text" class="log-edit-in log-edit-call" value="${escapeHtml(q.call)}" maxlength="14" aria-label="Edit callsign" />`
                : escapeHtml(q.call)

            let rcvCell = escapeHtml(q.rcvDisplay)
            if (isEditing) {
                if (contestId === 'cwt') {
                    rcvCell = `<span class="log-edit-pair">
                        <input type="text" class="log-edit-in log-edit-ex1" value="${escapeHtml(q.rcvEx1)}" maxlength="12" aria-label="Edit name" />
                        <input type="text" class="log-edit-in log-edit-ex2" value="${escapeHtml(q.rcvEx2)}" maxlength="6" aria-label="Edit number" />
                    </span>`
                } else {
                    rcvCell = `<span class="log-edit-pair">
                        <input type="text" class="log-edit-in log-edit-rst" value="${escapeHtml(q.rcvRst)}" maxlength="3" aria-label="Edit RST" />
                        <input type="text" class="log-edit-in log-edit-ex1" value="${escapeHtml(q.rcvEx1)}" maxlength="5" aria-label="Edit exchange" />
                    </span>`
                }
            }

            const actionsCell = isEditing
                ? `<button type="button" class="row-save-btn" data-qso-id="${q.id}" title="Save edit (Enter)">✓</button><button type="button" class="row-cancel-btn" data-qso-id="${q.id}" title="Cancel edit (Esc)">✕</button>`
                : `<button type="button" class="row-edit-btn" data-qso-id="${q.id}" title="Edit QSO (or double-click row)">✎</button><button type="button" class="row-del-btn" data-qso-id="${q.id}" title="Delete QSO">×</button>`

            return `
                <tr data-qso-id="${q.id}" class="${q.isDupe ? 'row-dupe' : ''} ${q.isMult ? 'row-mult' : ''} ${isEditing ? 'row-editing' : ''}">
                    <td class="num">${idx + 1}</td>
                    <td>${escapeHtml(q.utc)}</td>
                    <td class="col-call">${callCell}</td>
                    <td class="num">${formatFreqKhz(q.freqHz, 1)}</td>
                    <td>${escapeHtml(q.band)}</td>
                    <td>${escapeHtml(q.sntDisplay)}</td>
                    <td>${rcvCell}</td>
                    <td class="${q.isMult ? 'col-mult' : ''}">${escapeHtml(q.multTag || (contestId === 'wpx' ? q.prefix : ''))}${q.isMult ? '*' : ''}</td>
                    <td class="num">${q.pts}</td>
                    <td class="${chkCls}" title="${q.actualCall ? `Actual: ${escapeHtml(q.actualCall)} ${escapeHtml(q.actualExch || '')}` : ''}">${escapeHtml(q.check)}</td>
                    <td class="log-actions-cell">${actionsCell}</td>
                </tr>
            `
        }).join('')

        if (shouldScroll) {
            this.scrollWrap.scrollTop = this.scrollWrap.scrollHeight
        }
    }
}
