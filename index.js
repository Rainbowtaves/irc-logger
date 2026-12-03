require('dotenv').config()

const express = require('express')
const path = require("path");
const { Eta } = require("eta");
const crypto = require('crypto')
const app = express()
const checkDiskSpace = require('check-disk-space').default
const logger = require('./logger')
const { realpath, readdir, readFile, writeFile, mkdir, stat, unlink } = require('fs/promises')
const fetch = require('node-fetch')
const {parseLinks, parseNick, htmlspecialchars, regex} = require("./functions");

const eta = new Eta({ views: path.join(__dirname, "public", "views") })

app.engine('html', (file, options, callback) => {
    const name = path.relative(eta.config.views, file)
    Promise.resolve(eta.render(name, options)).then((html) => callback(null, html), callback)
})
app.set("view engine", "html")
app.set("views", "./public/views")

app.use(express.json())
app.disable('x-powered-by')
app.use('/css', express.static(path.join(__dirname, '/public/css')))
app.use('/js', express.static(path.join(__dirname, '/public/js')))
app.use('/icons', express.static(path.join(__dirname, '/public/icons')))
app.use('/favicon.png', express.static(path.join(__dirname, '/public/favicon.png')))

const getLogsPath = () => realpath(process.env.LOGSPATH || 'logs')

/* Input whitelists: no slashes/dots-chains → no path traversal */
const CHANNEL_RE = /^[#&]?[A-Za-z0-9_]+(?:[.-][A-Za-z0-9_]+)*$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const formatBytes = (bytes) => {
    const symbols = ['B', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']
    const exp = Math.floor(Math.log(bytes) / Math.log(1024))
    return (bytes / Math.pow(1024, exp)).toFixed(2) + ' ' + symbols[exp]
}

const readLog = async (channel, date) => {
    const logs = await getLogsPath()
    const full = path.resolve(path.join(logs, channel, date+".log"))
    const dirReal = await realpath(path.dirname(full)).catch(() => null)
    if (!dirReal || !(dirReal === logs || dirReal.startsWith(logs + path.sep))) throw new Error('path outside logs dir')
    const f = await readFile(full, 'utf8')
    return f.toString().split('\n')
}

const renderMessage = async (i, lineText) => {
    if (lineText.indexOf("-!- Irssi:") !== -1) return ''
    let timestamp = lineText.match(regex.timestamp),
        nick = regex.nick.exec(lineText),
        content = lineText.slice(nick ? nick.index+nick[0].length : timestamp ? 8 : 0)
    let html = `<div class="message" data-line="${i}">`
    html += timestamp ? `<span class="timestamp" title="Copy link to this message (Ctrl+Click to select more)">${htmlspecialchars(timestamp)}</span> ` : ""
    html += await parseNick(nick)

    if (content.indexOf("-!-") !== -1) {
        content = `<span class="content system"><i>${htmlspecialchars(content)}</i></span> `
    } else if (content.indexOf("*") === 2) {
        content = `<span class="content"><i>${htmlspecialchars(content)}</i></span>`
    } else {
        content = `<span class="content">${htmlspecialchars(content)}</span>`
    }

    if (content.search(regex.link) !== -1) {
        content = parseLinks(content)
    }

    return html + content + '</div>'
}

app.get('/', async (req,res) => {
    const logsRealPath = await getLogsPath()
    const dirs = await readdir(logsRealPath)
    const diskSpace = await checkDiskSpace(process.platform === 'win32' ? process.cwd().slice(0, 3) : '/mnt/disk1')
    res.render('index', {
        dirs: dirs,
        diskFree: formatBytes(diskSpace.free),
        diskTotal: formatBytes(diskSpace.size)
    })
})

app.post('/getlog', async (req, res) => {
    if (!req.body) return res.sendStatus(404)
    const {channel, date, search, offset, case_sensitive} = req.body
    if (!channel || !date || !CHANNEL_RE.test(channel) || !DATE_RE.test(date)) return res.sendStatus(400)
    try {
        const arr = await readLog(channel, date)
        let lineOffset = offset || 0
        let html = ''
        for (let i = lineOffset ; i < arr.length-1 ; i++) {
            if (search && (case_sensitive ? arr[i].indexOf(search) : arr[i].toLowerCase().indexOf(search.toLowerCase())) === -1) continue
            html += await renderMessage(i, arr[i])
        }
        return res.json(JSON.stringify({length: arr.length-1, html: html}))
    } catch {
        return res.sendStatus(404)
    }
})

/* ---------- Saved threads (static snapshots, auto-deleted after 7 days) ---------- */

const THREADS_PATH = path.join(__dirname, 'threads')
const THREAD_NAME_RE = /^[\p{L}\p{N}_-]{1,32}$/u
const THREAD_TTL_MS = 7 * 24 * 60 * 60 * 1000

const ensureThreadsDir = () => mkdir(THREADS_PATH, {recursive: true})

const BAD_THREAD_WORDS = [
    'nigg', 'nlgg', 'faggot', 'faggit', 'kike', 'chink', 'gook', 'spic',
    'tranny', 'trannies', 'tranni', 'wetback', 'towelhead', 'beaner', 'coon',
    'retard', 'rapist', 'rape',
    'pidor', 'pidaras', 'zhid', 'churk', 'hach', 'chernomaz', 'chernozhop',
    'uzkoglaz', 'kosoglaz', 'iznas'
]

/* Cyrillic > Latin transliteration: lets the slur list match Cyrillic names,
   mixed-script tricks ("нигgер") and turboleet ("п1дор") alike. */
const CYR_TRANSLIT = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
    и: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
    с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh',
    щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya'
}

const nameIsOffensive = (n) => {
    const norm = n.toLowerCase()
        .replace(/[013457@$]/g, (c) => ({'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a','$':'s'}[c]))
        .replace(/[а-яё]/g, (c) => CYR_TRANSLIT[c] ?? c)
        .replace(/[^a-z]/g, '')
    return BAD_THREAD_WORDS.some((w) => norm.includes(w))
}

const prepareThreadName = (name) => {
    if (typeof name !== 'string') return {name: '', rejected: false}
    const cleaned = name.trim()
        .replace(/[^\p{L}\p{N}_-]+/gu, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32)
    return {name: cleaned, rejected: !!cleaned && nameIsOffensive(cleaned)}
}

const threadNameTaken = async (base) => (await readdir(THREADS_PATH))
    .some((f) => f.toLowerCase() === base.toLowerCase() + '.json')

const randomThreadName = async () => {
    for (;;) {
        const candidate = `thread-${crypto.randomBytes(3).toString('hex')}`
        if (!(await threadNameTaken(candidate))) return candidate
    }
}

const sweepThreads = async () => {
    try {
        await ensureThreadsDir()
        const now = Date.now()
        for (const f of await readdir(THREADS_PATH)) {
            if (!f.endsWith('.json')) continue
            const s = await stat(path.join(THREADS_PATH, f))
            if (now - s.mtimeMs > THREAD_TTL_MS) await unlink(path.join(THREADS_PATH, f)).catch(() => {})
        }
    } catch {
        // best-effort sweep: missing dir / permission errors are non-fatal
    }
}

sweepThreads()
setInterval(sweepThreads, 24 * 60 * 60 * 1000).unref()

app.post('/thread', async (req, res) => {
    if (!req.body) return res.sendStatus(400)
    const {channel, date, lines, name} = req.body
    if (!channel || !date || !CHANNEL_RE.test(channel) || !DATE_RE.test(date)) return res.sendStatus(400)
    if (!Array.isArray(lines) || !lines.length || lines.length > 500
        || lines.some((n) => !Number.isInteger(n) || n < 0)) return res.sendStatus(400)
    const {name: threadName, rejected} = prepareThreadName(name)
    if (rejected) return res.status(400).json(JSON.stringify({error: 'name'}))
    try {
        await ensureThreadsDir()
        const arr = await readLog(channel, date)
        const unique = [...new Set(lines)].sort((a, b) => a - b)
        if (unique.some((n) => n >= arr.length-1)) return res.sendStatus(404)
        let html = ''
        for (const n of unique) html += await renderMessage(n, arr[n])
        if (!html) return res.sendStatus(400)
        if (threadName && await threadNameTaken(threadName)) return res.status(409).json(JSON.stringify({error: 'taken'}))
        const finalName = threadName || await randomThreadName()
        await writeFile(path.join(THREADS_PATH, finalName + '.json'),
            JSON.stringify({id: finalName, channel, date, lines: unique, html, count: unique.length, created: new Date().toISOString()}))
        return res.json(JSON.stringify({name: finalName}))
    } catch {
        return res.sendStatus(404)
    }
})

app.get('/thread/:name', async (req, res) => {
    if (!THREAD_NAME_RE.test(req.params.name)) return res.sendStatus(404)
    try {
        const file = path.join(THREADS_PATH, req.params.name + '.json')
        const [raw, s] = await Promise.all([readFile(file, 'utf8'), stat(file)])
        const thread = JSON.parse(raw)
        thread.expires = new Date(s.mtimeMs + THREAD_TTL_MS).toISOString().slice(0, 10)
        res.render('thread', {thread})
    } catch {
        return res.sendStatus(404)
    }
})

app.post('/check', async (req, res) => {
    if (!req.body) return res.sendStatus(404)
    const {channel, date} = req.body
    if (!channel || !date || !CHANNEL_RE.test(channel) || !DATE_RE.test(date)) return res.sendStatus(400)
    try {
        return res.status(200).send(((await readLog(channel, date)).length-1).toString())
    } catch {
        return res.sendStatus(404)
    }
})

app.get('/redirect/nickname/:username', async (req, res) => {
    const username = req.params.username
    if (!username || !/^[^/?#%"'<>\s]{1,64}$/.test(username)) return res.status(400).send('No username specified')
    const data = await fetch(`https://osu.ppy.sh/u/@${username}`, {method: 'HEAD'}).catch(() => null)
    if (!data) return res.status(502).send('osu! unreachable')
    if (data.status === 404 && username.search(regex.whiteSpace)) {
        return res.redirect(`https://osu.ppy.sh/u/@${username.replaceAll(regex.whiteSpace, '%20')}`)
    }
    return res.redirect(data.url || `https://osu.ppy.sh/u/@${username}`)
})

app.listen(process.env.PORT || 8080, () => {
    logger.ready('Server is ready and running at port 8080')
})

