const menu = document.getElementById('menu'),
    backdrop = document.getElementById('backdrop'),
    openMenuBtn = document.getElementById('openMenu'),
    log = document.getElementById('log'),
    logFeed = document.getElementById('logFeed'),
    channelButton = document.getElementById('channelButton'),
    channelList = document.getElementById('channelList'),
    myInput = document.getElementById('myInput'),
    scrollBottomBtn = document.getElementById('scrollBottom'),
    autoScrollSwitch = document.getElementById('autoScrollSwitch'),
    caseSensitiveCheck = document.getElementById('caseSensitiveCheck')

const errorMessage = '<div class="log-placeholder"><h1 class="error-block">{{statusText}}</h1><br>'
    + '<iframe width="935" height="711" src="https://www.youtube.com/embed/weRHyjj34ZE" title="YouTube video player" '
    + 'frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>'
const loading = '<div class="loading-wrap"><div class="spinner" role="status" aria-label="Loading"></div></div>'

let stringNumber = 0,
    channel = null,
    date = null

function toggleMenu(open) {
    menu.classList.toggle('open', open)
    backdrop.classList.toggle('open', open)
    openMenuBtn.classList.toggle('open', open)
    openMenuBtn.setAttribute('aria-expanded', String(open))
    openMenuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu')
}

openMenuBtn.addEventListener('click', () => toggleMenu(!menu.classList.contains('open')))
backdrop.addEventListener('click', () => toggleMenu(false))
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.classList.contains('open')) toggleMenu(false)
    else if (e.key === 'Escape' && selectedLines.size) clearSelection()
})

/* ---------- Channel picker ---------- */

const channelListItems = () => [...channelList.children]

function showChannelList(open) {
    channelList.classList.toggle('open', open)
    channelButton.setAttribute('aria-expanded', String(open))
    if (open) filterChannels()
}

function filterChannels() {
    const query = channelButton.value.replace(/^#/, '').toLowerCase()
    channelListItems().forEach((item) => {
        item.style.display = item.textContent.trim().replace(/^#/, '').toLowerCase().includes(query) ? '' : 'none'
    })
}

channelButton.addEventListener('input', filterChannels)
channelButton.addEventListener('focus', () => showChannelList(true))
channelButton.addEventListener('blur', () => setTimeout(() => showChannelList(false), 120))
channelButton.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault()
        const firstVisible = channelListItems().find((li) => li.style.display !== 'none')
        if (firstVisible) firstVisible.click()
        showChannelList(false)
    } else if (e.key === 'Escape') {
        showChannelList(false)
    }
})

channelListItems().forEach((item) => {
    item.addEventListener('click', () => {
        setChannel(item.textContent.trim())
        channelButton.value = channel
        showChannelList(false)
    })
})

function updateLogHeader() {
    document.getElementById('ctxChannel').textContent = channel || '—'
    document.getElementById('ctxDate').textContent = date || '—'
}

function setChannel(c, keepTargets) {
    channel = c
    stringNumber = 0
    if (!keepTargets) {
        pendingLines = []
        clearSelection()
    }
    updateLogHeader()
    change()
}

function changeDate(d, keepTargets) {
    date = d
    stringNumber = 0
    if (!keepTargets) {
        pendingLines = []
        clearSelection()
    }
    updateLogHeader()
    change()
}

/* ---------- Copy links & chains (click timestamp = single link, Ctrl+Click = selection) ---------- */

const toast = document.getElementById('toast'),
    chainBar = document.getElementById('chainBar'),
    chainCount = document.getElementById('chainCount'),
    copyChainBtn = document.getElementById('copyChain'),
    createThreadBtn = document.getElementById('createThread'),
    clearChainBtn = document.getElementById('clearChain'),
    chainNaming = document.getElementById('chainNaming'),
    threadNameInput = document.getElementById('threadName'),
    threadNameOk = document.getElementById('threadNameOk'),
    threadNameCancel = document.getElementById('threadNameCancel')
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

let pendingLines = []
{
    const params = new URLSearchParams(window.location.search)
    const multi = params.get('lines')
    const single = params.get('line')
    if (multi) pendingLines = multi.split(',').map(Number)
    else if (single !== null) pendingLines = [Number(single)]
}

let selectedLines = new Set()

function applySelection() {
    logFeed.querySelectorAll('.message').forEach((el) => {
        el.classList.toggle('selected', selectedLines.has(Number(el.dataset.line)))
    })
    const n = selectedLines.size
    chainBar.hidden = n === 0
    chainCount.textContent = n === 1 ? '1 message selected' : `${n} messages selected`
}

function clearSelection() {
    selectedLines = new Set()
    exitNaming()
    applySelection()
}

function applyPendingLinks() {
    if (!pendingLines.length) return false
    let first = null
    logFeed.querySelectorAll('.message').forEach((el) => {
        const n = Number(el.dataset.line)
        if (!pendingLines.includes(n)) return
        el.classList.add('target')
        if (!first) first = el
        pendingLines = pendingLines.filter((m) => m !== n)
    })
    if (first) first.scrollIntoView({ block: 'center', behavior: 'smooth' })
    return true
}

function permalinkUrl(target) {
    const params = new URLSearchParams(window.location.search)
    params.delete('line')
    params.delete('lines')
    if (channel) params.set('channel', channel)
    if (date) params.set('date', date)
    if (target.line !== undefined) params.set('line', target.line)
    if (target.lines) params.set('lines', target.lines.join(','))
    return `${window.location.origin}${window.location.pathname}?${params.toString()}`
}

function toggleSelectedLine(msg) {
    const line = Number(msg.dataset.line)
    const wasEmpty = !selectedLines.size
    if (selectedLines.has(line)) selectedLines.delete(line)
    else selectedLines.add(line)
    window.getSelection().removeAllRanges()
    applySelection()
    if (wasEmpty && selectedLines.size) showToast('Selecting a chain — click more messages, then copy the link')
}

logFeed.addEventListener('click', (e) => {
    if (suppressNextClick) {
        suppressNextClick = false
        return
    }
    const msg = e.target.closest('.message')
    if (!msg || msg.dataset.line === undefined) return
    const ts = e.target.closest('.timestamp')
    if (selectedLines.size || e.ctrlKey || e.metaKey || e.shiftKey) {
        e.preventDefault()
        toggleSelectedLine(msg)
        return
    }
    if (!ts || !channel || !date) return
    copyToClipboard(permalinkUrl({ line: msg.dataset.line }))
        .then(() => {
            ts.classList.add('copied')
            setTimeout(() => ts.classList.remove('copied'), 700)
            showToast()
        })
        .catch(console.error)
})

/* Long-press (touch) = same as Ctrl+Click, works on mobile */

let pressTimer, pressStart, pressMsg, pressConsumed
let suppressNextClick = false

logFeed.addEventListener('touchstart', (e) => {
    const msg = e.target.closest('.message')
    if (!msg || msg.dataset.line === undefined) return
    pressMsg = msg
    pressConsumed = false
    pressStart = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    clearTimeout(pressTimer)
    pressTimer = setTimeout(() => {
        pressConsumed = true
        suppressNextClick = true
        toggleSelectedLine(pressMsg)
        if (navigator.vibrate) navigator.vibrate(15)
    }, 450)
}, { passive: true })

logFeed.addEventListener('touchmove', (e) => {
    if (!pressMsg || pressConsumed) return
    const dx = e.touches[0].clientX - pressStart.x
    const dy = e.touches[0].clientY - pressStart.y
    if (dx * dx + dy * dy > 64) {
        clearTimeout(pressTimer)
        pressMsg = null
    }
}, { passive: true })

logFeed.addEventListener('touchend', () => {
    clearTimeout(pressTimer)
    pressMsg = null
})

copyChainBtn.addEventListener('click', () => {
    if (!selectedLines.size || !channel || !date) return
    copyToClipboard(permalinkUrl({ lines: [...selectedLines].sort((a, b) => a - b) }))
        .then(() => {
            clearSelection()
            showToast('Chain link copied to clipboard')
        })
        .catch(console.error)
})

/* Saved thread: naming step inside the bar, POST /thread, copy /thread/<name> */

const enterNaming = () => {
    chainBar.classList.add('naming')
    chainNaming.hidden = false
    threadNameInput.value = ''
    threadNameInput.focus()
}

const exitNaming = () => {
    chainBar.classList.remove('naming')
    chainNaming.hidden = true
}

function appBaseUrl() {
    // works for root installs and subpath deployments like /logtest/
    const dir = window.location.pathname.replace(/index\.html?$/, '')
    return `${window.location.origin}${dir.endsWith('/') ? dir : dir + '/'}`
}

function submitThread(name) {
    if (!selectedLines.size || !channel || !date) return
    threadNameOk.disabled = true
    fetch('thread', {
        method: 'post',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            channel: channel,
            date: date,
            lines: [...selectedLines].sort((a, b) => a - b),
            name: name
        })
    })
        .then((r) => r.ok ? r.json() : Promise.reject(r.status))
        .then((data) => {
            data = JSON.parse(data)
            exitNaming()
            clearSelection()
            copyToClipboard(`${appBaseUrl()}thread/${encodeURIComponent(data.name)}`)
                .then(() => showToast('Thread created — link copied'))
                .catch(console.error)
        })
        .catch((status) => {
            if (status === 409) showToast('That thread name is already taken')
            else if (status === 400) showToast('That thread name is not allowed')
            else showToast('Failed to create thread')
        })
        .finally(() => { threadNameOk.disabled = false })
}

createThreadBtn.addEventListener('click', () => {
    if (!selectedLines.size || !channel || !date) return
    enterNaming()
})

threadNameCancel.addEventListener('click', exitNaming)

threadNameOk.addEventListener('click', () => submitThread(threadNameInput.value))

threadNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitThread(threadNameInput.value)
    else if (e.key === 'Escape') exitNaming()
})

clearChainBtn.addEventListener('click', clearSelection)

/* ---------- Scroll-to-bottom (CSS scroll-state shows/hides; click sends to bottom) ---------- */

scrollBottomBtn.addEventListener('click', () => log.scroll({ top: log.scrollHeight, behavior: 'smooth' }))

/* ---------- Data loading ---------- */

function updateQueryString() {
    const params = new URLSearchParams()
    if (channel) params.set('channel', channel)
    if (date) params.set('date', date)
    const search = myInput.value
    if (search) params.set('search', search)
    if (caseSensitiveCheck.checked) params.set('case_sensitive', 'true')
    params.delete('line')
    history.replaceState(null, '', '?' + params.toString())
}

function changeChannel(c) {
    setChannel(c)
}

function disableOnLoad(bool = true) {
    channelButton.disabled = bool
    myInput.disabled = bool
}

function change() {
    updateQueryString()
    if (!channel || !date) return
    logFeed.innerHTML = loading
    disableOnLoad()
    fetch('getlog', {
        method: 'post',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            channel: channel,
            date: date,
            search: myInput.value,
            case_sensitive: caseSensitiveCheck.checked
        })
    })
        .then((r) => {
            if (r.ok) return r.json()
            throw new Error(r.status + ' ' + r.statusText)
        })
        .then((data) => {
            data = JSON.parse(data)
            logFeed.innerHTML = data.html || notFound
            stringNumber = data.length
            applySelection()
            if (!applyPendingLinks() && autoScrollSwitch.checked) log.scroll({ top: log.scrollHeight })
        })
        .catch((e) => {
            console.error(e)
            logFeed.innerHTML = errorMessage.replace('{{statusText}}', e.message)
        })
        .finally(() => disableOnLoad(false))
}

myInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') change()
})
caseSensitiveCheck.addEventListener('change', () => change())

/* ---------- Live tail ---------- */

setInterval(newLineChecker, 10000)

function newLineChecker() {
    if (!channel || !date) return
    fetch('check', {
        method: 'post',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: channel, date: date })
    })
        .then((r) => r.text())
        .then((data) => {
            if (stringNumber < Number(data)) getChangedData()
        })
        .catch(() => {})
}

function getChangedData() {
    fetch('getlog', {
        method: 'post',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            channel: channel,
            date: date,
            search: myInput.value,
            offset: stringNumber
        })
    })
        .then((r) => r.json())
        .then((data) => {
            data = JSON.parse(data)
            logFeed.insertAdjacentHTML('beforeend', data.html)
            stringNumber = data.length
            applySelection()
            if (!applyPendingLinks() && autoScrollSwitch.checked) log.scroll({ top: log.scrollHeight })
        })
        .catch(console.error)
}

/* ---------- Init from URL ---------- */

const urlParams = new URLSearchParams(window.location.search)
const initChannel = urlParams.get('channel')
const initDate = urlParams.get('date')
const initSearch = urlParams.get('search')

if (initChannel) {
    channel = initChannel
    channelButton.value = initChannel
}

updateLogHeader()

const datepicker = initDatepicker(document.getElementById('datepicker'), changeDate)
if (initDate) {
    datepicker.update(initDate)
    changeDate(initDate, true)
}
if (initSearch) myInput.value = initSearch
if (urlParams.get('case_sensitive') === 'true') caseSensitiveCheck.checked = true
