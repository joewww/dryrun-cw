/**
 * Responsive N1MM+ multi-window layout calculator.
 * Packs visible desktop windows into a 3-column layout (>= 960px) or compact 2-column layout (< 960px).
 *
 * @param {number} W - Available desktop width in px
 * @param {number} H - Available desktop height in px
 * @param {string[]} visibleIds - IDs of currently visible windows
 * @returns {Record<string, { x: number, y: number, w: number, h: number }>}
 */
export function buildFitLayout(W, H, visibleIds) {
    const gap = 6
    const vis = new Set(visibleIds)
    const rects = {}

    // Stack windows vertically inside a column [x, w] over [gap .. H - gap]
    const packColumn = (x, w, items) => {
        const active = items.filter((it) => vis.has(it.id))
        if (active.length === 0) return
        const availH = Math.max(120, H - gap * (active.length + 1))

        // Allocate preferred fixed heights first (if they fit), distribute rest by weight
        const fixedSum = active.reduce((s, it) => s + (it.prefH || 0), 0)
        const flexItems = active.filter((it) => !it.prefH)
        const usePref = fixedSum > 0 && (availH - fixedSum) >= flexItems.length * 100

        const heights = new Map()
        if (usePref && flexItems.length > 0) {
            const remH = availH - fixedSum
            const totalW = flexItems.reduce((s, it) => s + (it.weight || 1), 0)
            let used = 0
            for (const it of active) {
                if (it.prefH) {
                    heights.set(it.id, it.prefH)
                    used += it.prefH
                }
            }
            flexItems.forEach((it, idx) => {
                const h = idx === flexItems.length - 1
                    ? Math.max(90, availH - used)
                    : Math.max(90, Math.floor((remH * (it.weight || 1)) / totalW))
                heights.set(it.id, h)
                used += h
            })
        } else {
            const totalW = active.reduce((s, it) => s + (it.weight || 1), 0)
            let used = 0
            active.forEach((it, idx) => {
                const h = idx === active.length - 1
                    ? Math.max(90, availH - used)
                    : Math.max(90, Math.floor((availH * (it.weight || 1)) / totalW))
                heights.set(it.id, h)
                used += h
            })
        }

        let y = gap
        for (const it of active) {
            const h = heights.get(it.id)
            rects[it.id] = { x, y, w, h }
            y += h + gap
        }
    }

    if (W >= 960) {
        // 3-Column N1MM+ Desktop Layout (collapsing any empty column cleanly)
        const colDefs = [
            {
                key: 'left',
                ratio: 0.19,
                minW: 185,
                maxW: 270,
                items: [
                    { id: 'bandmap', weight: 0.62 },
                    { id: 'check', weight: 0.38 },
                ],
            },
            {
                key: 'center',
                ratio: 0.50,
                minW: 420,
                maxW: 9999,
                items: [
                    { id: 'entry', prefH: Math.min(286, Math.max(255, Math.floor(H * 0.34))), weight: 1.35 },
                    { id: 'spectrum', weight: 0.95 },
                    { id: 'log', weight: 1.05 },
                    { id: 'transcript', weight: 0.75 },
                ],
            },
            {
                key: 'right',
                ratio: 0.31,
                minW: 230,
                maxW: 440,
                items: [
                    { id: 'score', prefH: Math.min(256, Math.max(225, Math.floor(H * 0.30))), weight: 1.1 },
                    { id: 'grayline', weight: 0.95 },
                    { id: 'cluster', weight: 1.0 },
                ],
            },
        ]

        const activeCols = colDefs.filter((c) => c.items.some((it) => vis.has(it.id)))
        if (activeCols.length === 0) return rects

        const availW = Math.max(300, W - gap * (activeCols.length + 1))
        const totalRatio = activeCols.reduce((s, c) => s + c.ratio, 0)

        const widths = activeCols.map((c) => {
            const raw = Math.floor((availW * c.ratio) / totalRatio)
            return Math.max(c.minW, Math.min(c.maxW, raw))
        })
        // Rebalance widths so sum equals availW exactly
        const sumW = widths.reduce((a, b) => a + b, 0)
        const centerIdx = activeCols.findIndex((c) => c.key === 'center')
        const adjustIdx = centerIdx >= 0 ? centerIdx : widths.length - 1
        widths[adjustIdx] = Math.max(200, widths[adjustIdx] + (availW - sumW))
        // Final exact pass if still over availW
        const over = widths.reduce((a, b) => a + b, 0) - availW
        if (over > 0) {
            const scale = availW / (availW + over)
            let used = 0
            for (let i = 0; i < widths.length; i++) {
                widths[i] = i === widths.length - 1 ? availW - used : Math.floor(widths[i] * scale)
                used += widths[i]
            }
        }

        let x = gap
        activeCols.forEach((c, idx) => {
            packColumn(x, widths[idx], c.items)
            x += widths[idx] + gap
        })
    } else {
        // Compact 2-Column Layout for smaller / half-screen browser windows
        const leftItems = [
            { id: 'entry', prefH: Math.min(276, Math.max(240, Math.floor(H * 0.40))), weight: 1.4 },
            { id: 'spectrum', weight: 0.9 },
            { id: 'log', weight: 1.0 },
            { id: 'transcript', weight: 0.7 },
        ]
        const rightItems = [
            { id: 'bandmap', weight: 1.2 },
            { id: 'score', weight: 1.0 },
            { id: 'grayline', weight: 0.9 },
            { id: 'cluster', weight: 0.95 },
            { id: 'check', weight: 0.85 },
        ]
        const hasLeft = leftItems.some((it) => vis.has(it.id))
        const hasRight = rightItems.some((it) => vis.has(it.id))
        if (hasLeft && hasRight) {
            const availW = W - gap * 3
            const leftW = Math.max(Math.min(480, Math.floor(availW * 0.58)), Math.floor(availW * 0.54))
            const rightW = availW - leftW
            packColumn(gap, leftW, leftItems)
            packColumn(gap + leftW + gap, rightW, rightItems)
        } else if (hasLeft) {
            packColumn(gap, W - gap * 2, leftItems)
        } else if (hasRight) {
            packColumn(gap, W - gap * 2, rightItems)
        }
    }

    return rects
}
