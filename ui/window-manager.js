// Floating Windows 10/11 MDI/Desktop Window Manager for N1MM+ Web Simulator

import { escapeHtml } from "./html.js"

const LAYOUT_KEY = 'n1mm_web_layout_v3'
const AUTOFIT_KEY = 'n1mm_web_autofit_v1'

export class WindowManager {
    constructor(desktopEl, taskbarEl) {
        this.desktopEl = desktopEl
        this.taskbarEl = taskbarEl
        this.windows = new Map()
        this.zCounter = 10
        this.activeId = null
        this._listeners = new Set()
        this._savedLayout = this._loadLayout()
        this.autoFit = this._loadAutoFit()
        this._layoutBuilder = null
        this._resizeTimer = null
        this._lastDesk = this.getDesktopRect()

        window.addEventListener('resize', () => {
            if (this._resizeTimer) window.clearTimeout(this._resizeTimer)
            this._resizeTimer = window.setTimeout(() => this._onBrowserResize(), 50)
        })
    }

    _loadAutoFit() {
        try {
            const raw = localStorage.getItem(AUTOFIT_KEY)
            return raw === 'true'
        } catch {
            return false
        }
    }

    setAutoFit(enabled) {
        this.autoFit = Boolean(enabled)
        try {
            localStorage.setItem(AUTOFIT_KEY, String(this.autoFit))
        } catch {
            // ignore
        }
        if (this.autoFit) {
            this.fitAllToViewport(false)
        }
        this._emit()
    }

    setLayoutBuilder(fn) {
        this._layoutBuilder = fn
    }

    onChange(fn) {
        this._listeners.add(fn)
        return () => this._listeners.delete(fn)
    }

    _emit() {
        for (const fn of this._listeners) fn()
    }

    _loadLayout() {
        try {
            const raw = localStorage.getItem(LAYOUT_KEY)
            return raw ? JSON.parse(raw) : {}
        } catch {
            return {}
        }
    }

    saveLayout() {
        const data = {}
        for (const [id, win] of this.windows.entries()) {
            data[id] = {
                x: win.x,
                y: win.y,
                w: win.w,
                h: win.h,
                visible: win.visible,
                minimized: win.minimized,
                z: win.z,
            }
        }
        try {
            localStorage.setItem(LAYOUT_KEY, JSON.stringify(data))
        } catch {
            // ignore storage errors
        }
    }

    getDesktopRect() {
        const r = this.desktopEl.getBoundingClientRect()
        return {
            width: Math.max(360, Math.floor(r.width || window.innerWidth || 1024)),
            height: Math.max(260, Math.floor(r.height || (window.innerHeight - 30) || 680)),
        }
    }

    register({
        id,
        title,
        icon = '▪',
        defaultRect,
        minWidth = 220,
        minHeight = 140,
        closable = true,
        visible = true,
        contentEl = null,
        onResize = null,
    }) {
        const el = document.createElement('div')
        el.className = 'win-frame'
        el.dataset.winId = id

        // Title bar
        const titleBar = document.createElement('div')
        titleBar.className = 'win-titlebar'
        titleBar.innerHTML = `
            <span class="win-icon">${escapeHtml(icon)}</span>
            <span class="win-title">${escapeHtml(title)}</span>
            <div class="win-controls">
                <button type="button" class="win-btn win-btn-min" title="Minimize">&#8211;</button>
                ${closable ? '<button type="button" class="win-btn win-btn-close" title="Close">&#10005;</button>' : ''}
            </div>
        `

        const body = document.createElement('div')
        body.className = 'win-body'
        if (contentEl) body.appendChild(contentEl)

        el.appendChild(titleBar)
        el.appendChild(body)

        // 8-way resize handles
        const dirs = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']
        for (const dir of dirs) {
            const h = document.createElement('div')
            h.className = `win-resize win-resize-${dir}`
            h.dataset.dir = dir
            el.appendChild(h)
        }

        const saved = this._savedLayout[id]
        const rect = this._resolveDefaultRect(defaultRect)
        const win = {
            id,
            title,
            icon,
            el,
            titleBar,
            titleTextEl: titleBar.querySelector('.win-title'),
            body,
            defaultRect,
            minWidth,
            minHeight,
            closable,
            onResize,
            x: saved?.x ?? rect.x,
            y: saved?.y ?? rect.y,
            w: Math.max(minWidth, saved?.w ?? rect.w),
            h: Math.max(minHeight, saved?.h ?? rect.h),
            visible: saved?.visible ?? visible,
            minimized: saved?.minimized ?? false,
            z: saved?.z ?? (++this.zCounter),
        }
        if (win.z > this.zCounter) this.zCounter = win.z

        this._clampWin(win)
        this.windows.set(id, win)
        this.desktopEl.appendChild(el)

        this._bindWindowEvents(win)
        this._applyWinStyle(win)
        this._renderTaskbar()
        return win
    }

    _resolveDefaultRect(defaultRect) {
        const desk = this.getDesktopRect()
        if (typeof defaultRect === 'function') {
            return defaultRect(desk.width, desk.height)
        }
        return { x: 20, y: 20, w: 400, h: 300, ...defaultRect }
    }

    _clampWin(win) {
        const desk = this.getDesktopRect()
        const effMinW = Math.min(win.minWidth, Math.max(160, desk.width - 8))
        const effMinH = Math.min(win.minHeight, Math.max(110, desk.height - 8))
        win.w = Math.max(effMinW, Math.min(win.w, desk.width))
        win.h = Math.max(effMinH, Math.min(win.h, desk.height))
        win.x = Math.max(0, Math.min(win.x, Math.max(0, desk.width - win.w)))
        win.y = Math.max(0, Math.min(win.y, Math.max(0, desk.height - win.h)))
    }

    _onBrowserResize() {
        const newDesk = this.getDesktopRect()
        const oldDesk = this._lastDesk || newDesk
        this._lastDesk = newDesk

        if (this.autoFit) {
            this.fitAllToViewport(false)
            return
        }

        // Proportionally scale custom window rects so nothing gets cut off when shrinking browser
        const sx = oldDesk.width > 0 ? newDesk.width / oldDesk.width : 1
        const sy = oldDesk.height > 0 ? newDesk.height / oldDesk.height : 1
        const scaleChanged = Math.abs(sx - 1) > 0.01 || Math.abs(sy - 1) > 0.01

        for (const win of this.windows.values()) {
            if (scaleChanged) {
                win.x = Math.round(win.x * sx)
                win.y = Math.round(win.y * sy)
                win.w = Math.round(win.w * sx)
                win.h = Math.round(win.h * sy)
            }
            this._clampWin(win)
            this._applyWinStyle(win)
            if (win.visible && !win.minimized && win.onResize) win.onResize(win)
        }
    }

    fitAllToViewport(persist = true) {
        const desk = this.getDesktopRect()
        this._lastDesk = desk

        if (this._layoutBuilder) {
            const visibleIds = []
            for (const win of this.windows.values()) {
                if (win.visible && !win.minimized) visibleIds.push(win.id)
            }
            const rects = this._layoutBuilder(desk.width, desk.height, visibleIds, this.windows)
            for (const [id, rect] of Object.entries(rects)) {
                const win = this.windows.get(id)
                if (!win || !rect) continue
                win.x = Math.round(rect.x)
                win.y = Math.round(rect.y)
                win.w = Math.max(120, Math.round(rect.w))
                win.h = Math.max(90, Math.round(rect.h))
                // Keep within desktop bounds without enforcing huge minWidth on tiny windows
                win.w = Math.min(win.w, desk.width)
                win.h = Math.min(win.h, desk.height)
                win.x = Math.max(0, Math.min(win.x, desk.width - win.w))
                win.y = Math.max(0, Math.min(win.y, desk.height - win.h))
                this._applyWinStyle(win)
                if (win.onResize) win.onResize(win)
            }
        } else {
            for (const win of this.windows.values()) {
                if (!win.visible || win.minimized) continue
                const rect = this._resolveDefaultRect(win.defaultRect)
                win.x = rect.x
                win.y = rect.y
                win.w = rect.w
                win.h = rect.h
                this._clampWin(win)
                this._applyWinStyle(win)
                if (win.onResize) win.onResize(win)
            }
        }

        if (persist) this.saveLayout()
        this._emit()
    }

    _applyWinStyle(win) {
        win.el.style.left = `${Math.round(win.x)}px`
        win.el.style.top = `${Math.round(win.y)}px`
        win.el.style.width = `${Math.round(win.w)}px`
        win.el.style.height = `${Math.round(win.h)}px`
        win.el.style.zIndex = String(win.z)
        win.el.classList.toggle('win-hidden', !win.visible || win.minimized)
        win.el.classList.toggle('win-active', this.activeId === win.id)
    }

    setTitle(id, title) {
        const win = this.windows.get(id)
        if (!win) return
        win.title = title
        win.titleTextEl.textContent = title
        this._renderTaskbar()
    }

    focus(id, persist = true) {
        const win = this.windows.get(id)
        if (!win) return
        if (!win.visible) win.visible = true
        if (win.minimized) win.minimized = false
        win.z = ++this.zCounter
        this.activeId = id
        for (const w of this.windows.values()) {
            this._applyWinStyle(w)
        }
        this._renderTaskbar()
        if (persist) this.saveLayout()
        this._emit()
        if (win.onResize) win.onResize(win)
    }

    setVisible(id, visible) {
        const win = this.windows.get(id)
        if (!win) return
        if (!win.closable && !visible) return
        win.visible = Boolean(visible)
        if (win.visible) {
            win.minimized = false
            this.focus(id)
        } else {
            this._applyWinStyle(win)
            this._renderTaskbar()
            this.saveLayout()
            this._emit()
        }
    }

    toggleVisible(id) {
        const win = this.windows.get(id)
        if (!win) return
        if (!win.visible || win.minimized) {
            this.setVisible(id, true)
        } else {
            this.setVisible(id, false)
        }
    }

    minimize(id) {
        const win = this.windows.get(id)
        if (!win) return
        win.minimized = true
        if (this.activeId === id) this.activeId = null
        this._applyWinStyle(win)
        this._renderTaskbar()
        this.saveLayout()
        this._emit()
    }

    resetLayout() {
        try {
            localStorage.removeItem(LAYOUT_KEY)
        } catch {
            // ignore
        }
        this._savedLayout = {}
        let z = 10
        for (const win of this.windows.values()) {
            win.minimized = false
            win.visible = win.id !== 'transcript'
            win.z = ++z
        }
        this.zCounter = z
        this.fitAllToViewport(true)
        this.focus('entry', true)
        this._emit()
    }

    _bindWindowEvents(win) {
        win.el.addEventListener('pointerdown', () => {
            if (this.activeId !== win.id) this.focus(win.id)
        })

        const minBtn = win.titleBar.querySelector('.win-btn-min')
        minBtn?.addEventListener('click', (e) => {
            e.stopPropagation()
            this.minimize(win.id)
        })

        const closeBtn = win.titleBar.querySelector('.win-btn-close')
        closeBtn?.addEventListener('click', (e) => {
            e.stopPropagation()
            this.setVisible(win.id, false)
        })

        // Dragging by title bar
        win.titleBar.addEventListener('pointerdown', (e) => {
            if (e.target.closest('.win-controls')) return
            if (e.button !== 0) return
            e.preventDefault()
            this.focus(win.id)

            const startX = e.clientX
            const startY = e.clientY
            const origX = win.x
            const origY = win.y
            const desk = this.getDesktopRect()

            win.titleBar.setPointerCapture(e.pointerId)

            const onMove = (ev) => {
                const dx = ev.clientX - startX
                const dy = ev.clientY - startY
                win.x = Math.max(-win.w + 90, Math.min(desk.width - 90, origX + dx))
                win.y = Math.max(0, Math.min(desk.height - 28, origY + dy))
                this._applyWinStyle(win)
            }
            const onUp = (ev) => {
                win.titleBar.releasePointerCapture(ev.pointerId)
                win.titleBar.removeEventListener('pointermove', onMove)
                win.titleBar.removeEventListener('pointerup', onUp)
                win.titleBar.removeEventListener('pointercancel', onUp)
                this.saveLayout()
            }
            win.titleBar.addEventListener('pointermove', onMove)
            win.titleBar.addEventListener('pointerup', onUp)
            win.titleBar.addEventListener('pointercancel', onUp)
        })

        // 8-direction resizing
        win.el.querySelectorAll('.win-resize').forEach((handle) => {
            handle.addEventListener('pointerdown', (e) => {
                if (e.button !== 0) return
                e.preventDefault()
                e.stopPropagation()
                this.focus(win.id)

                const dir = handle.dataset.dir
                const startX = e.clientX
                const startY = e.clientY
                const orig = { x: win.x, y: win.y, w: win.w, h: win.h }
                const desk = this.getDesktopRect()

                handle.setPointerCapture(e.pointerId)

                const onMove = (ev) => {
                    const dx = ev.clientX - startX
                    const dy = ev.clientY - startY
                    let nx = orig.x
                    let ny = orig.y
                    let nw = orig.w
                    let nh = orig.h

                    if (dir.includes('e')) {
                        nw = Math.max(win.minWidth, Math.min(desk.width - orig.x, orig.w + dx))
                    }
                    if (dir.includes('s')) {
                        nh = Math.max(win.minHeight, Math.min(desk.height - orig.y, orig.h + dy))
                    }
                    if (dir.includes('w')) {
                        const maxDelta = orig.w - win.minWidth
                        const clampedDx = Math.max(-orig.x, Math.min(maxDelta, dx))
                        nx = orig.x + clampedDx
                        nw = orig.w - clampedDx
                    }
                    if (dir.includes('n')) {
                        const maxDelta = orig.h - win.minHeight
                        const clampedDy = Math.max(-orig.y, Math.min(maxDelta, dy))
                        ny = orig.y + clampedDy
                        nh = orig.h - clampedDy
                    }

                    win.x = nx
                    win.y = ny
                    win.w = nw
                    win.h = nh
                    this._applyWinStyle(win)
                    if (win.onResize) win.onResize(win)
                }

                const onUp = (ev) => {
                    handle.releasePointerCapture(ev.pointerId)
                    handle.removeEventListener('pointermove', onMove)
                    handle.removeEventListener('pointerup', onUp)
                    handle.removeEventListener('pointercancel', onUp)
                    this.saveLayout()
                }
                handle.addEventListener('pointermove', onMove)
                handle.addEventListener('pointerup', onUp)
                handle.addEventListener('pointercancel', onUp)
            })
        })
    }

    _renderTaskbar() {
        if (!this.taskbarEl) return
        const itemsContainer = this.taskbarEl.querySelector('.taskbar-windows')
        if (!itemsContainer) return
        itemsContainer.innerHTML = ''
        for (const win of this.windows.values()) {
            if (!win.visible) continue
            const btn = document.createElement('button')
            btn.type = 'button'
            btn.className = 'taskbar-item'
            if (this.activeId === win.id && !win.minimized) btn.classList.add('active')
            if (win.minimized) btn.classList.add('minimized')
            btn.innerHTML = `<span class="tb-icon">${escapeHtml(win.icon)}</span><span class="tb-label">${escapeHtml(win.title)}</span>`
            btn.addEventListener('click', () => {
                if (win.minimized || this.activeId !== win.id) {
                    this.focus(win.id)
                } else {
                    this.minimize(win.id)
                }
            })
            itemsContainer.appendChild(btn)
        }
    }
}
