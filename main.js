import { N1mmApp } from "./n1mm-app.js"

window.addEventListener('DOMContentLoaded', () => {
    const app = new N1mmApp()
    window.__n1mm = app
    app.init()
})
