const logFeed = document.getElementById('logFeed')

const toast = document.getElementById('toast')
let toastTimer

function showToast(text = 'Link copied to clipboard') {
    toast.textContent = text
    toast.classList.add('show')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1600)
}

function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text)
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.append(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
    return Promise.resolve()
}

logFeed.addEventListener('click', (e) => {
    const ts = e.target.closest('.timestamp')
    const msg = ts && ts.closest('.message')
    if (!msg) return
    const channel = decodeURIComponent(document.body.dataset.channel)
    const date = document.body.dataset.date
    const chatBase = new URL('../', window.location.href).href
    const params = new URLSearchParams()
    params.set('channel', channel)
    params.set('date', date)
    params.set('line', msg.dataset.line)
    copyToClipboard(`${chatBase}?${params.toString()}`)
        .then(() => {
            ts.classList.add('copied')
            setTimeout(() => ts.classList.remove('copied'), 700)
            showToast()
        })
        .catch(console.error)
})