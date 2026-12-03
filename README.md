# irc-logger

[**irc-logger**](https://github.com/Rainbowtaves/irc-logger) is a Node.js web application that displays daily IRC logs collected by [irssi](https://irssi.org/) — a modern re-write of the classic PHP IRC-Logger, fast enough to serve multi-megabyte log files comfortably.

The log viewer runs as a static frontend backed by a tiny Express API. There are **no frontend frameworks** (no jQuery, Bootstrap or Semantic UI) — the UI is plain HTML + CSS + vanilla JS, dark-themed and tuned for both desktop and mobile.

## Features

- **Channel picker** with a search-as-you-type dropdown (type `#part-of-name` to filter, `Enter` selects the first match).
- **Built-in calendar** (custom vanilla-JS datepicker, `dd-mm-yyyy` display) with bootstrap-style zoom: click the title to go `days → months → years` (decade range), arrows step by the current unit; mobile cells are enlarged for touch.
- **Full-text search** with an optional case-sensitive mode; results are filtered server-side.
- **Permalink to any message**: click a message timestamp (hover shows a tooltip) — the link `?channel=…&date=…&line=NN` is copied to the clipboard and a toast confirms it. Opening such a link scrolls to and highlights the target message. `NN` is the physical line number in the `.log` file, so permalinks stay valid while new lines are appended.
- **Selection chains**: `Ctrl/⌘+click` a message (or long-press on touch) to start a chain — keep clicking messages, then copy a combined permalink (`&lines=a,b,c`) or save the selection as a **thread** (static snapshot at `/thread/<name>` titled with the name you gave it; the page also shows the exact deletion date). Threads auto-delete after 7 days. While a chain is active, a pill bar above the bottom edge shows the count and actions.
- **Live tail**: the app polls the log file every 10 s and appends new messages automatically (with optional auto-scroll to the bottom).
- **Scroll-to-bottom** floating button that appears whenever you've scrolled up in the log feed.
- Collapsible **mobile drawer** layout (burger button toggles the sidebar on narrow screens) and a working safe-area handling on phones.
- Server **timezone** in the log header (`Europe/Moscow (UTC+3)` — always visible above the feed and on thread pages) and **disk space** indicator in the sidebar.
- **Interaction hints** are shown in the sidebar above the disk indicator (timestamp click = permalink, `Ctrl/⌘+click` / long-press = selection chain).
- **Special users**: `approved.json` assigns icons and colors to certain nicknames (mods, voiced, notable users); `@` and `+` modes get their own badges.
- osu! game links are rendered as readable `[beatmap |> title]` chips; all other links become normal `<a>` chips.

## Environment variables

Copy [.env.example](.env.example) or create a `.env` in the project root:

| Variable | Default | Meaning |
|----------|---------|---------|
| `LOGSPATH` | `logs` | Path to the logs directory (a symlink or a real dir). Cloned/added channels appear as folders inside: `logs/<server tag>/<channel>/<YYYY-MM-DD>.log`. |
| `PORT` | `8080` | Web server port. |

## Setup

### Getting the logs in

1. Point irssi at daily rotated logs (see [the irssi section](#irssi-configuration)).
2. Create a symlink named `logs` in the project root, or set `LOGSPATH` to any path:

   ```bash
   ln -s ~/irclogs/<servername> logs
   ```

3. Run the app (this is all — the frontend is served by the same process):

   ```bash
   npm start
   ```

   `npm start` runs `prestart` (dependency install) automatically.

### irc logger/ (optional DB collector)

The `logger/` folder contains a standalone IRC bot that can additionally archive every incoming message into a database via [Prisma](https://www.prisma.io/) (schema: `logger/prisma/schema.prisma`, `message` + `user` + `channel` tables). To use it:

1. Create `logger/config.json` with `irc_server`, `irc_port`, `irc_username` and `irc_password`.
2. Set up Prisma: `cd logger && npx prisma generate` (and `prisma db push` for a fresh database).
3. Run `node logger/index.js` alongside the web app.

The web server itself never touches the database — it reads plain `.log` files only.

## Development

```bash
# Lint the codebase (ESLint flat config)
npm run lint

# PM2-managed development with auto-restart on file changes
npm run dev

# PM2 production: reload config + restart + attach logs
npm run prod
```

### PM2 ecosystem

This project has a [PM2 Ecosystem Config](https://pm2.keymetrics.io/docs/usage/application-declaration/) for handling crashes and restarts:

```bash
pm2 start irclogger.config.js    # add --watch to restart on changes
pm2 stop irclogger.config.js
pm2 restart irclogger.config.js
pm2 reload irclogger.config.js   # required after editing the config itself
pm2 save && pm2 startup          # (sudo) auto-start on server reboot
```

All CLI flags: [pm2 docs](https://pm2.io/docs/runtime/reference/pm2-cli/).

## HTTP API

| Method & path | Body / params | Response | Purpose |
|---------------|---------------|----------|---------|
| `GET /` | — | HTML page (ETA template `public/views/index.html`) with the channel list and disk usage | Main UI |
| `POST /getlog` | `{ channel, date, search?, case_sensitive?, offset? }` | `{ length, html }` (`length` = total line count, `html` = rendered messages from `offset`, filtered by `search`) | Load/refresh a single day's log |
| `POST /check` | `{ channel, date }` | Plain number | Fast line-count probe used by the live-tail poller |
| `POST /thread` | `{ channel, date, lines:[], name? }` | `{ name }` | Create a **saved thread** (static snapshot of selected log lines) with a unique, moderated name (empty name → auto-generated; letters/digits of any alphabet incl. Cyrillic field are accepted, spaces and symbols are sanitized to `-`, 32 chars max); threads live in `threads/` and auto-delete after 7 days |
| `GET /thread/:name` | — | HTML page with the thread snapshot only | Thread view; timestamps there link back into the full chat |
| `GET /redirect/nickname/:username` | — | 302 to `osu.ppy.sh/u/@<name>` (falls back to `%20`-escaped form for spaced nicks) | Nickname → osu! profile redirect used by every username chip |

Static assets are served from `/css`, `/js`, `/icons` and `/favicon.png` (all inside `public/`).

## Project structure

```
├── index.js               # Express server: templating, static assets, /getlog, /check, threads, redirects
├── functions.js           # Log-line parsing: timestamps, nicks (+ badges from approved.json), links
├── approved.json          # Nickname → icon/color map for special users
├── logger.js              # Server-side logger (chalk console output)
├── public/
│   ├── views/index.html   # ETA template — the single page of the app
│   ├── views/thread.html  # ETA template — saved thread (chain) page
│   ├── css/styles.css     # All styling: dark tokens, pink accents, drawer, calendar, feed, threads
│   ├── js/index.js        # Channel picker, search, permalinks, message chains, live tail, drawer, toast
│   ├── js/calendar.js     # Custom month-grid datepicker
│   ├── js/thread.js       # Thread page: timestamp → permalink into the full chat
│   ├── icons/             # Badges (GMT/voice/verified/bot/contributor) + GitHub mark
│   └── favicon.png
├── logs/                  # (symlink) `<server-tag>/<channel>/<YYYY-MM-DD>.log`
├── threads/               # runtime storage for saved threads (`.json` snapshots, auto-deleted after 7 days)
├── logger/                # Optional IRC collector + Prisma schema (see above)
│   ├── index.js
│   ├── lib/Client.js      # Minimal IRC client
│   └── prisma/schema.prisma
└── irclogger.config.js    # PM2 ecosystem file
```

Notes:

- Sidebar timezone text (`Europe/Moscow (UTC+3)`) is static — edit the `.tz-meta` block in `public/views/index.html` if your server lives elsewhere.
- Credits avatars load from `a.ppy.sh`; without internet access the pills simply show names.

## IRSSI Configuration

You can use any IRC client you want but it's recommended to use [IRSSI](https://irssi.org/). IRC client must have the same file (and filename) format and log directory structure as IRSSI.
Here's an example of logfile structure:
```text
--- Log opened Thu May 05 00:00:20 2022
00:00:24 -!- mode/#announce [+o Osu_Tatakae_Ouendan] by BanchoBot
00:13:51 -!- mode/#announce [+v GrilledCheeese] by BanchoBot
00:14:25 < BanchoBot> [http://osu.ppy.sh/s/1155707 Yuki - Rightfully (TV Chamber Freakout Version)] has been revived from eternal slumber by [http://osu.ppy.sh/u/4913259 _Nikson_].
00:18:23 < BanchoBot> [http://osu.ppy.sh/u/1688846 Emperorpenguin83] achieved rank #1 on [http://osu.ppy.sh/b/357544?m=0 nao - scarlet leap [Gu's Hard]] (osu!)
```

1. Configure irssi's logs settings:
   * `/SET autolog_level ALL -CRAP -CLIENTCRAP -CTCPS -JOINS -PARTS -QUITS -DCC -MSGS`
   * `/SET term_charset utf-8`
   * `/SET log_create_mode 755`
   * `/SET autolog_path ~/irclogs/$tag/$0/%Y-%m-%d.log`
   * `/SET autolog ON`
   * `/save`

   Note: `autolog_path` contains following variables:

   `$tag` is server name
   `$0` is channel name
   `%Y-%m-%d.log` is output file name (logs will be rolled everyday) (f.e. `2015-10-17.log`)

2. After all these steps make sure you have following entries in ~/.irssi/conf file:

   ```
   settings = {
     core = {
       log_create_mode = "755";
     };
     "fe-common/core" = {
       autolog_path = "~/irclogs/$tag/$0/%Y-%m-%d.log";
       AUTOLOG = "yes";
       autolog_level = "ALL -CRAP -CLIENTCRAP -CTCPS -JOINS -PARTS -QUITS -DCC -MSGS";
       term_charset = "utf-8";
   };
   ```

   More on irssi's logging in [irssi documentation](http://www.irssi.org/documentation).

3. Now create symbolic link in your website directory: `ln -s ~/irclogs/<servername> logs` and you are good to run these JS scripts :)

### About handling private channels

If you don't want to log some channels just `/part` them so irssi won't collect logs.
