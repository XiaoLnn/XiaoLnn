import { musicRequest, localSection, deadline, combineSignals } from './music.js?v=8'
import { initialHot } from './hot.js'
import { icon } from './icons.js'
import { selection } from './selection.js'
import { primary, providers, key, unique, restore, merge, empty, mixes, parseLRC } from './library.js'
const $ = (id) => document.getElementById(id),
  all = (sel) => [...document.querySelectorAll(sel)]
const escape = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (k) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[k],
  )
const clock = (n) => Math.floor((n || 0) / 60) + ':' + String(Math.floor(n || 0) % 60).padStart(2, '0')
const imgRoot = './assets/images/',
  coverIds = new Set(selection.map((t) => t.id))
const imageFor = (t, large = false) => {
  if (!large && t.source === 'netease' && coverIds.has(t.id)) return imgRoot + 'covers/' + t.id + '.webp'
  return t.cover
    ? t.source === 'netease' && t.cover.includes('126.net/')
      ? t.cover.split('?')[0] + '?param=' + (large ? '600y600' : '160y160')
      : t.cover
    : imgRoot +
        ['dusk.webp', 'moonsea.webp', 'night.webp', 'summer.webp'][
          [...String(t.id)].reduce((h, c) => h + c.charCodeAt(0), 0) % 4
        ]
}
const cover = (t) => '<img loading="lazy" src="' + escape(imageFor(t)) + '" alt="">'
const btn = (act, ic, label, cls = '', attr = '') =>
  '<button data-act="' +
  act +
  '" class="' +
  cls +
  '" title="' +
  escape(label) +
  '" aria-label="' +
  escape(label) +
  '" ' +
  attr +
  '>' +
  icon(ic) +
  '</button>'
const action = (act, ic, label, cls = 'pill', attr = '') =>
  '<button data-act="' +
  act +
  '" class="' +
  cls +
  '" ' +
  attr +
  '>' +
  icon(ic) +
  '<span>' +
  escape(label) +
  '</span></button>'
const pin = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
    return true
  } catch {
    return false
  }
}
const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d
  } catch {
    return d
  }
}
const store = 'nie-music-library-v3',
  oldKey = 'pikachu-music-library-v1'
let lib = empty(),
  historyList = [],
  toastTimer
try {
  lib = merge(empty(), read(store, read(oldKey, empty())))
  historyList = read('nie-recent', []).map(restore).filter(Boolean)
} catch {}
function save(next = lib) {
  if (!pin(store, next)) {
    try { localStorage.removeItem('nie-metadata-v1-lyrics') } catch {}
    if (pin(store, next)) { lib = next; return true }
    toast('浏览器空间不足，请先导出备份')
    return false
  }
  lib = next
  return true
}
function toast(msg) {
  const target = $('modal').open ? $('modal') : document.body
  const notice = $('toast')
  if (!notice || notice.parentElement !== target) {
    notice?.remove()
    target.insertAdjacentHTML('beforeend', '<div id="toast" role="status"></div>')
  }
  const hint = $('toast')
  hint.textContent = msg
  hint.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (hint.hidden = true), 3600)
}
// GitHub Pages can call Luosu directly. The hosted preview uses the same resolver at /api/.
const bridge = (() => {
  const setting = document.querySelector('meta[name="nie-api"]')?.content.trim()
  if (!setting) return null
  try {
    const u = new URL(setting, location.href)
    if (u.protocol !== 'https:' && u.origin !== location.origin) return null
    u.search = u.hash = ''
    u.pathname = u.pathname.replace(/\/*$/, '/')
    return u
  } catch {
    return null
  }
})()
async function readSearch(response, preview) {
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      const lines = buffer.split('\n')
      buffer = done ? '' : lines.pop()
      for (const line of lines) {
        if (!line.trim()) continue
        const data = JSON.parse(line)
        if (data.error) throw Error(data.error)
        if (data.preview) preview(data.preview)
        else if (Array.isArray(data.tracks)) return data
      }
      if (done) break
    }
  } finally {
    reader.releaseLock()
  }
  throw Error('搜索连接中断，请重试')
}
// This deployment uses the public resolver. Only contact a separately
// configured QQ handler when explicitly enabled by the site operator.
const useQQHandler = document.querySelector('meta[name="nie-qq-handler"]')?.content === 'enabled'
let qqUnavailableUntil = 0
async function requestData(action, params, signal, preview) {
  if (bridge && useQQHandler && action==='play' && params.source==='qq' && !params.alternate && Date.now() >= qqUnavailableUntil) {
    try {
      const res=await fetch(new URL('qq',bridge),{
        method:'POST', credentials:'omit', redirect:'error', cache:'no-store',
        signal:signal ? combineSignals([signal,deadline(4000)]) : deadline(4000),
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mid:params.id,yz:params.yz})
      })
      if (res.status === 503 && (await res.json()).stage === 'missing_cookie')
        qqUnavailableUntil = Date.now() + 600000
      if (res.ok) {
        const data=await res.json()
        if (data.source==='qq' && data.urls?.length && !data.preview) return data
      }
    } catch(e) { if (signal?.aborted) throw e }
  }
  if (!bridge) return musicRequest(action, params, signal)
  const endpoint = new URL('music', bridge)
  endpoint.search = new URLSearchParams({ action, ...params })
  if (preview && typeof ReadableStream !== 'undefined' && typeof TextDecoder !== 'undefined' &&
      typeof Response !== 'undefined' && 'body' in Response.prototype) endpoint.searchParams.set('progress', '1')
  let response
  try {
    response = await fetch(endpoint, {
      cache: 'no-store',
      credentials: 'same-origin',
      signal,
      headers: { Accept: 'application/json' },
    })
  } catch (e) {
    if (signal?.aborted) throw e
    throw Error('跨域代理连接失败，请检查 接口地址及部署状态')
  }
  if (response.status === 429) {
    const seconds = Number(response.headers.get('Retry-After')) || 60
    apiCooldown = Date.now() + Math.min(60, Math.max(1, seconds)) * 1000
    throw Error('请求过于频繁，请稍后重试')
  }
  if (preview && response.ok && response.headers.get('content-type')?.includes('application/x-ndjson'))
    return readSearch(response, preview)
  if (!response.headers.get('content-type')?.includes('application/json')) {
    if (response.status === 401 || response.status === 403) throw Error('代理拒绝访问，请检查 后台的 PAGES_ORIGIN 设置')
    throw Error('代理没有返回 JSON，请检查 API 路由和部署日志')
  }
  const data = await response.json()
  if (!response.ok || data.error) throw Object.assign(Error(data.error || '接口没有返回数据'), {status:response.status})
  return data
}
function candidates(urls) {
  const options = [], proxies = []
  for (const address of urls || []) {
    let direct
    try {
      direct = new URL(address)
    } catch {
      continue
    }
    if (direct.protocol !== 'https:' || direct.username || direct.password) continue
    options.push(direct.href)
    if (bridge) {
      const stream = new URL('media', bridge)
      stream.searchParams.set('u', direct.href)
      proxies.push(stream.href)
    }
  }
  return [...new Set([...options, ...proxies])]
}
async function startMedia(media, urls, alive) {
  const list = candidates(urls)
  const qq = urls?.some(url => {
    try { return /(^|\.)(qq\.com|qqmusic\.com)$/.test(new URL(url).hostname) }
    catch { return false }
  })
  for (const src of list) {
    if (!alive()) return 'cancelled'
    let timeout
    try {
      try { if(navigator.audioSession) navigator.audioSession.type='playback' } catch {}
      media.preload='auto'
      media.src = src
      await Promise.race([
        media.play(),
        new Promise((_, reject) => {
          const first = src === list[0] && list.length > 1
          const limit = qq ? (first ? 3500 : 7500) : (first ? 4800 : 13000)
          timeout = setTimeout(() => reject(Error('媒体加载超时')), limit)
        }),
      ])
      return alive() ? 'playing' : 'cancelled'
    } catch (e) {
      if (!alive()) return 'cancelled'
      if (e.name === 'NotAllowedError') return 'gesture'
      media.pause()
      media.removeAttribute('src')
      media.load()
    } finally {
      clearTimeout(timeout)
    }
  }
  return 'failed'
}
// Store metadata only. Keep search history in this tab and expire lyrics after a day.
const metadataTTL = { search: 600000, lyrics: 86400000, popular: 1800000, chart: 600000, playlist: 600000 }
const pendingRequests = new Map()
const memoryCache = new Map()
function metadataKey(action, params) {
  const query = new URLSearchParams(params)
  query.delete('refresh')
  query.sort()
  return JSON.stringify([bridge?.href, action, query.toString()])
}
function cachedMetadata(action, key, value) {
  const bucket = 'nie-metadata-v1-' + action
  const now = Date.now()
  if (!value) {
    const hit = memoryCache.get(key)
    if (hit?.until > now) return JSON.parse(hit.json)
    memoryCache.delete(key)
  }
  const remember = entry => {
    if (memoryCache.size >= 96) memoryCache.delete(memoryCache.keys().next().value)
    memoryCache.set(key, entry)
  }
  const entry = value && { key, until: now + metadataTTL[action], json: JSON.stringify(value) }
  if (entry) {
    if (entry.json.length > 120000 || key.length > 1500) return
    remember(entry)
  }
  try {
    const storage = action === 'lyrics' ? localStorage : sessionStorage
    const rows = JSON.parse(storage.getItem(bucket) || '[]').filter(row => row.until > now)
    if (!entry) {
      const hit = rows.find(row => row.key === key)
      if (hit) {
        const result = JSON.parse(hit.json)
        remember(hit)
        return result
      }
      return
    }
    let size = 0
    const keep = []
    for (const row of [entry, ...rows]) {
      if (row !== entry && row.key === key) continue
      size += row.key.length + row.json.length
      if (keep.length >= 32 || size > 300000) break
      keep.push(row)
    }
    storage.setItem(bucket, JSON.stringify(keep))
  } catch { /* Private browsing or full storage: keep the in-memory cache. */ }
}
function cacheable(action, params, data) {
  if (!data || data.offline || data.limited || data.partial || data.error) return false
  if (action === 'lyrics') return !!data.lrc?.trim()
  if (action === 'popular') return data.playlists?.length >= 3
  if (action === 'search' && !params.mid && data.tracks?.length <= 2) return false
  return data.tracks?.length > 0 && !data.tracks.some(t => t.urls || t.url || t.playUrl)
}
let apiCooldown = 0
async function api(action, params, signal, preview) {
  if (signal?.aborted) throw signal.reason || new DOMException('Cancelled','AbortError')
  const ttl = metadataTTL[action]
  // User-supplied playlist links and time-sensitive media never enter storage.
  const persist = ttl && !params.link
  const key = metadataKey(action, params)
  if (persist && !params.refresh) {
    const hit = cachedMetadata(action, key)
    if (hit) return hit
  }
  if (Date.now() < apiCooldown) throw Error('请求过于频繁，请稍后重试')
  if (!ttl && !['comments','play'].includes(action)) return fetchData(action, params, signal, preview)
  let job = pendingRequests.get(key)
  if (!job) {
    const controller = new AbortController()
    job = { controller, listeners: new Set() }
    pendingRequests.set(key, job)
    const notify = tracks => {
      for (const listener of job.listeners) listener.preview?.(tracks)
    }
    job.promise = fetchData(action, params, controller.signal, preview ? notify : null)
      .then(data => {
        if (!controller.signal.aborted && persist && cacheable(action, params, data))
          cachedMetadata(action, key, data)
        return data
      }).finally(() => {
        if (pendingRequests.get(key) === job) pendingRequests.delete(key)
      })
  }
  // Cancelling one view must not cancel a request still used by another view.
  return new Promise((resolve, reject) => {
    const listener = { preview }
    job.listeners.add(listener)
    const detach = () => {
      signal?.removeEventListener('abort', abort)
      job.listeners.delete(listener)
    }
    function abort() {
      detach()
      reject(signal.reason)
      if (!job.listeners.size) {
        if (pendingRequests.get(key) === job) pendingRequests.delete(key)
        job.controller.abort()
      }
    }
    signal?.addEventListener('abort', abort, { once: true })
    job.promise.then(data => { detach(); resolve(data) }, error => { detach(); reject(error) })
  })
}
async function fetchData(action, params, signal, preview) {
  const timer = deadline(
    action === 'play' && params.source === 'qq' ? 20000 :
    action === 'playlist' ? 50000 : ['lyrics', 'search', 'play'].includes(action) ? 44000 : 22000,
  )
  const names = {
    search: '搜索',
    play: '歌曲播放',
    lyrics: '歌词',
    chart: '排行榜',
    playlist: '歌单',
    popular: '热门歌单',
    quote: '语录',
    radar: '雷达',
    duck: '随机唱鸭',
    comments: '热评',
  }
  try {
    const data = await requestData(action, params, signal ? combineSignals([timer, signal]) : timer, preview)
    if (!data || typeof data !== 'object') throw new SyntaxError()
    return data
  } catch (e) {
    if (signal?.aborted) throw e
    const reason = timer.aborted
      ? '请求超时，请重试'
      : e instanceof SyntaxError
        ? '返回内容有误，请稍后重试'
        : e instanceof TypeError
          ? '网络不可用，请检查连接'
          : e.message
    throw Object.assign(Error((names[action] || '音乐服务') + ' · ' + reason), {status:e.status})
  }
}
document.addEventListener(
  'error',
  (e) => {
    const img = e.target
    if (img.tagName !== 'IMG' || img.src.endsWith('logo.svg')) return
    if (img.id === 'largeCover' && imageFor(current) !== img.getAttribute('src')) img.src = imageFor(current)
    else img.src = imgRoot + 'logo.svg'
  },
  true,
)
all('[data-icon]').forEach((el) => {
  el.innerHTML = icon(el.dataset.icon)
  el.title = el.getAttribute('aria-label') || ''
})
const names = {
  home: '发现音乐',
  chart: '排行榜',
  comment: '网易云热评',
  heart: '我喜欢的',
  recent: '最近播放',
  queue: '播放队列',
  library: '音乐库',
  search: '搜索结果',
}
let hotItems = initialHot,
  hotOffset = 0,
  hotSelected = null,
  hotAutoplay = false,
  hotLastUpdated = 0,
  hotRequest = null
const hotCovers = new Map(initialHot.map((p) => [p.id, p.cover]))
const hotCache = new Map()
let page = 'home',
  tab = 'netease',
  chartTab = 'hot',
  bannerIndex = 0,
  listIndex = 0,
  query = '',
  directMid = '',
  drawToken = 0,
  activeList = [],
  batchIndex = 0
let queues = mixes[0].order.map((i) => selection[i]),
  index = 0,
  current = queues[0],
  mode = read('nie-mode', 'list'),
  isBusy = false,
  quality = '',
  isPreview = false
const audio = $('audio'),
  favorites = (t) => lib.favorites.some((s) => key(t) === key(s))
let positionStamp=0
function syncSession(media, time, duration) {
  const session=navigator.mediaSession
  if (!session) return
  if (duration>0 && Number.isFinite(duration) && (Date.now()-positionStamp>1000 || media.paused)) {
    positionStamp=Date.now()
    try { session.setPositionState?.({duration,position:Math.min(duration,Math.max(time,0)),playbackRate:media.playbackRate}) } catch {}
  }

}
try { if (navigator.audioSession) navigator.audioSession.type='playback' } catch {}
function refreshSystemSession(){
  try { if(navigator.audioSession) navigator.audioSession.type='playback' } catch {}
  const session=navigator.mediaSession
  if(!session) return
  const media=activeMedia()
  if(!duckSession && window.MediaMetadata){
    try{
      const artwork=[...new Set([imageFor(current,true),imageFor(current),imgRoot+'share-logo.png'])].map(src=>({src:new URL(src,location.href).href}))
      session.metadata=new MediaMetadata({title:current.title||'Nie Music',artist:current.artist||'',album:current.album||'Nie Music',artwork})
    }catch{}
  }
  try{session.playbackState=media.paused||media.ended?'paused':'playing'}catch{}
  positionStamp=0
  syncSession(media,media.currentTime||0,media.duration)
}
document.addEventListener('visibilitychange',refreshSystemSession)
window.addEventListener('pageshow',refreshSystemSession)
for(const event of ['play','playing','pause','loadedmetadata','durationchange','seeked','ended']){
  audio.addEventListener(event,refreshSystemSession)
}

let currentComment = current,
  comments = [],
  chartCache = {},
  results = {},
  pages = {},
  more = {},
  viewController
const navLink = (p, name = names[p]) =>
  '<button class="navlink ' +
  (p === page ? 'active' : '') +
  '" data-page="' +
  p +
  '">' +
  icon(p) +
  '<span>' +
  name +
  '</span></button>'
function renderSide() {
  $('nav').innerHTML =
    ['home', 'chart', 'comment'].map((p) => navLink(p)).join('') +
    '<div class="navtitle">我的音乐</div>' +
    ['heart', 'recent', 'queue'].map((p) => navLink(p)).join('')
  $('myLists').innerHTML = lib.playlists.length ? '<div class="navtitle">我的歌单</div>' + listsHTML() : ''
  renderHot()
  $('phone').innerHTML = ['home', 'chart', 'comment', 'library']
    .map((p, i) => navLink(p, ['发现', '排行', '热评', '音乐库'][i]))
    .join('')
}
function playCount(n) {
  return n >= 1e8
    ? (n / 1e8).toFixed(1).replace(/\.0$/, '') + '亿'
    : n >= 1e4
      ? Math.floor(n / 1e4) + '万'
      : String(n)
}
function dailyNumber() {
  const d = new Date()
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000)
}
function hotBatch() {
  const pool = uniqueHot(hotItems)
  return [0, 1, 2].map(i => pool[(dailyNumber() * 3 + hotOffset + i) % pool.length]).filter(Boolean)
}
function uniqueHot(items) { return [...new Map(items.map(p => [p.id, p])).values()] }
const bannerLoads = new Map()
function playlistArtwork(p) {
  const saved = hotCache.get(p.id) || localSection('playlist', 'netease', p.id)
  if (!saved?.tracks?.length && !bannerLoads.has(p.id) && !hotCache.has(p.id)) {
    bannerLoads.set(p.id, api('playlist', {source:'netease',id:p.id}).then(data => {
      if (data?.tracks?.length) {
        hotCache.set(p.id,data)
        if (page === 'home' && hotBatch()[bannerIndex-1]?.id === p.id) hero()
      }
    }).catch(() => {}))
  }
  const covers = [...new Set((saved?.tracks || []).filter(t=>t.cover || coverIds.has(t.id)).map(t=>imageFor(t)))]
  if (!covers.length) return [hotCover(p)]
  const start = dailyNumber() % covers.length
  return [...covers.slice(start), ...covers.slice(0,start)].slice(0,8)
}
function hotCover(p) {
  return hotCovers.get(p.id) === p.cover
    ? imgRoot + 'hot/' + p.id + '.jpg'
    : p.cover.split('?')[0] + '?param=240y240'
}
function hotCard(p) {
  const full = escape(p.name)
  const selected = page === 'hotList' && hotSelected?.id === p.id
  return (
    '<button class="hotCard ' +
    (selected ? 'active' : '') +
    '" title="' +
    full +
    '" aria-label="' +
    full +
    '" data-hot="' +
    p.id +
    '"><span class="hotArt"><img src="' +
    escape(hotCover(p)) +
    '" alt="">' +
    icon('play') +
    '</span><span class="hotInfo"><b>' +
    full +
    '</b><small>' +
    icon('headset') +
    playCount(p.plays) +
    '</small></span></button>'
  )
}
function renderHot() {
  for (const zone of all('.hotZone')) {
    zone.innerHTML =
      '<div class="hotHeading"><h2>网易云热门歌单</h2>' +
      btn('rotateHot', 'refresh', '换一批热门歌单') +
      '</div><div class="hotGrid">' +
      hotBatch().map(hotCard).join('') +
      '</div>'
  }
}
async function refreshPopular() {
  if (hotRequest) return hotRequest
  hotRequest = api('popular', {})
    .then(({ playlists }) => {
      if (!Array.isArray(playlists) || playlists.length < 3) throw Error('热门歌单暂时无法更新')
      // Do not replace a list or banner that someone has already started browsing.
      if (!hotOffset && !bannerIndex && page !== 'hotList') {
        hotItems = playlists
        renderHot()
        if (page === 'home') hero()
      }
      hotLastUpdated = Date.now()
    })
    .catch((e) => toast(e.message + '，已保留上次歌单'))
    .finally(() => {
      hotRequest = null
    })
  return hotRequest
}
function rotateHot() {
  hotOffset = hotOffset + 3 >= hotItems.length ? 0 : hotOffset + 3
  renderHot()
  if (page === 'home') {
    bannerIndex = 0
    hero()
  }
  if (!hotOffset && Date.now() - hotLastUpdated > 300000) refreshPopular()
}
function openHot(id, autoplay) {
  hotSelected = hotItems.find((p) => p.id === id)
  if (!hotSelected) return toast('歌单已更新，请重新选择')
  hotAutoplay = autoplay
  go('hotList')
}
async function loadPopularPlaylist(token) {
  const p = hotSelected
  if (!p) return go('home')
  const autoplay = hotAutoplay
  hotAutoplay = false
  const before = playID
  $('view').innerHTML =
    '<section class="hotDetail glass"><img alt="" src="' +
    escape(hotCover(p)) +
    '"><div><small>' +
    playCount(p.plays) +
    ' 次播放 · ' +
    p.total +
    ' 首</small><h2>' +
    escape(p.name) +
    '</h2><div id="hotActions"></div></div></section><div id="tracks"></div>'
  const cached = hotCache.get(p.id)
  const saved = cached || localSection('playlist', 'netease', p.id)
  const draw = (data) => {
    if (token !== drawToken || data.id !== p.id || !data.tracks?.length) return
    hotCache.set(p.id, data)
    if (hotCache.size > 6) hotCache.delete(hotCache.keys().next().value)
    const existing = lib.playlists.find((t) => t.originPlatform === 'netease' && t.originId === p.id)
    $('hotActions').innerHTML =
      action('playAll', 'play', '播放全部', 'pill white') +
      action('saveHot', existing ? 'check' : 'plus', existing ? '已收藏' : '收藏歌单')
    showTracks(data.tracks)
    if (data.offline || data.partial) {
      const count = data.tracks.length
      listHint(
        (data.offline ? '已收录 ' : '当前可读取 ') +
          count +
          ' 首' +
          (data.total > count ? '，歌单共 ' + data.total + ' 首' : ''),
      )
    }
    if (autoplay && playID === before && !$('modal').open) playCollection(data.tracks)
  }
  if (saved) draw(saved)
  else status('正在读取网易云歌单…')
  if (cached && !cached.offline) return
  try {
    const live = await api('playlist', { source: 'netease', id: p.id }, viewController.signal)
    if (token !== drawToken || !live?.tracks?.length || (live.offline && saved)) return
    if (saved && live.tracks.length < saved.tracks.length) return
    hotCache.set(p.id, live)
    if (!saved || !autoplay || playID===before) draw(live)
  } catch (e) {
    if (token === drawToken && !saved) status(e.message, true)
  }
}
function listHint(message) {
  const line = document.createElement('div')
  line.className = 'searchinfo'
  line.textContent = message
  $('tracks').prepend(line)
}
function saveHot() {
  const p = hotSelected
  const data = p && hotCache.get(p.id)
  if (!data) return
  const i = lib.playlists.findIndex((t) => t.originPlatform === 'netease' && t.originId === p.id)
  if (i !== -1) {
    listIndex = i
    return go('list')
  }
  importList({
    id: crypto.randomUUID(),
    originPlatform: 'netease',
    originId: p.id,
    name: data.name || p.name,
    tracks: data.tracks,
  })
}
function listsHTML() {
  return lib.playlists
    .map(
      (p, i) =>
        '<button class="navlink pl ' +
        (page === 'list' && listIndex === i ? 'active' : '') +
        '" data-list="' +
        i +
        '">' +
        (p.tracks[0] ? cover(p.tracks[0]) : icon('note')) +
        '<span>' +
        escape(p.name) +
        '</span></button>',
    )
    .join('')
}
function go(p, opts = {}) {
  if (p === 'list' && !lib.playlists[listIndex]) p = 'library'
  hideNow()
  closeModal()
  page = p
  if (!opts.keep) {
    tab = p === 'search' ? 'qq' : 'netease'
    chartTab = 'hot'
    batchIndex = 0
  }
  if (p === 'comment') {
    if (opts.track) currentComment = opts.track
    else currentComment = current
  }
  if (p !== 'search') {
    $('query').value = ''
    searchUI()
  }
  renderSide()
  renderPage()
}
function renderPage() {
  visibleRows=40
  bottom.disconnect()
  const token = ++drawToken
  viewController?.abort()
  viewController = new AbortController()
  const view = $('view')
  $('duckPanel').hidden = true
  $('scroll').scrollTop = 0
  activeList = []
  const title = names[page] || (page === 'hotList' ? '网易云热门歌单' : lib.playlists[listIndex]?.name)
  $('pageTitle').textContent = title
  document.title = title + ' · Nie Music'
  switch (page) {
    case 'home':
      view.innerHTML =
        '<div id="banner"></div>' +
        dailyCard() +
        '<section id="homeHot"  class="hotZone" aria-label="网易云热门歌单"></section><section class="songs"><div class="sectionhead"><h2>推荐单曲</h2>' +
        filters() +
        btn('refresh', 'refresh', '换一批', 'glass round') +
        '</div><div id="tracks"></div></section>'
      hero()
      renderHot()
      if (tab === 'netease') showRecommended()
      else loadChart(token)
      break
    case 'chart':
      view.innerHTML =
        '<div class="bar">' +
        filters() +
        (tab === 'kuwo'
          ? '<b>每日最新单曲</b>'
          : '<div class="tabs">' +
            ['hot', 'new', 'rising']
              .map(
                (k, i) =>
                  '<button data-chart="' +
                  k +
                  '" class="' +
                  (chartTab === k ? 'selected' : '') +
                  '">' +
                  ['热歌榜', tab === 'kugou' ? '网络红歌榜' : '新歌榜', '飙升榜'][i] +
                  '</button>',
              )
              .join('') +
            '</div>') +
        btn('refresh', 'refresh', '刷新', 'round glass') +
        '</div><div id="tracks"></div>'
      loadChart(token)
      break
    case 'search':
      view.innerHTML =
        '<div class="bar">' +
        (directMid ? '<b>QQ 音乐 · MID ' + escape(directMid) + '</b>' : filters(true)) +
        '</div><div id="tracks"></div>'
      results = {}
      localResults = {}
      qqCatalog = false
      pages = {}
      more = {}
      loadSearch(token)
      break
    case 'comment':
      view.innerHTML = '<div id="commentTop"></div><div id="tracks"></div>'
      loadComments(token)
      break
    case 'hotList':
      loadPopularPlaylist(token)
      break
    case 'library':
      view.innerHTML =
        '<div class="libraryPage glass">' +
        ['heart', 'recent', 'queue'].map((p) => navLink(p)).join('') +
        '<section id="libraryHot" class="hotZone" aria-label="网易云热门歌单"></section><div class="navtitle">我的歌单' +
        btn('create', 'plus', '新建歌单') +
        '</div>' +
        listsHTML() +
        action('import', 'import', '导入歌单', 'navlink') +
        action('export', 'library', '导出音乐库', 'navlink') +
        '</div>'
      renderHot()
      break
    default: {
      const pl = lib.playlists[listIndex]
      const tracks =
        {
          heart: lib.favorites,
          recent: historyList,
          queue: queues,
          list: pl?.tracks,
        }[page] || []
      let actions =
        action('playAll', 'play', '播放全部', 'pill primary') + action('randomAll', 'shuffle', '随机播放')
      if (page === 'list')
        actions +=
          btn('rename', 'edit', '重命名', 'round glass') +
          btn('delete', 'trash', '删除歌单', 'round glass') +
          btn('exportList', 'import', '导出歌单', 'round glass')
      if (page === 'recent' || page === 'queue')
        actions += action('clear', 'trash', page === 'queue' ? '清空待播' : '清空记录')
      view.innerHTML =
        '<div class="bar">' +
        actions +
        '<span class="count">共 ' +
        tracks.length +
        ' 首</span></div><div id="tracks"></div>'
      showTracks(tracks, {
        empty: {
          heart: '点击歌曲旁的爱心，把喜欢的音乐留在这里',
          list: '在歌曲菜单中选择「加入歌单」',
          recent: '播放过的音乐会出现在这里',
        }[page],
      })
      break
    }
  }
}
const quoteTypes = ['安慰语录', '爱情语录', '伤感语录', '毒鸡汤', '舔狗日记', '随机一言']
let quoteType = read('nie-quote', '安慰语录'),
  quoteText = '戴上耳机，让今天慢下来。',
  quoteSeq = 0
if (!quoteTypes.includes(quoteType)) quoteType = quoteTypes[0]
function dailyCard() {
  const today = new Date()
  const stamp = [today.getMonth() + 1, today.getDate()].map((x) => String(x).padStart(2, '0')).join(' / ')
  return (
    '<section class="dailyCard glass" aria-label="每日语录"><button class="dailyRead" data-act="quotes" title="查看全文与分类"><span aria-hidden="true" class="quoteMark">“</span><span class="dailyDate"><b>每日语录</b><small>' +
    stamp +
    '</small></span><span id="dailyWords" aria-live="polite">' +
    escape(quoteText) +
    '</span></button><div class="dailyTools"><button data-act="quotes" class="dailyType"><span id="dailyKind">' +
    escape(quoteType) +
    '</span>' +
    icon('down') +
    '</button>' +
    btn('newQuote', 'refresh', '换一句语录', 'nextQuote') +
    '</div></section>'
  )
}
async function newQuote(type = quoteType, quiet = false) {
  const token = ++quoteSeq
  if ($('quoteFull')) $('quoteFull').textContent = '正在寻找一句话…'
  try {
    const data = await api('quote', { type })
    if (token !== quoteSeq) return
    quoteText = data.text
    quoteType = type
    pin('nie-quote', type)
    pin('nie-quote-today', { day: new Date().toDateString(), type, text: quoteText })
  } catch {
    if (token !== quoteSeq) return
    toast(quiet ? '语录暂时不可用，已显示默认语录' : '语录暂时不可用，已保留上一句')
  }
  if ($('dailyWords')) $('dailyWords').textContent = quoteText
  if ($('dailyKind')) $('dailyKind').textContent = quoteType
  if ($('modal').open && modalMode === 'quotes') quotes()
}
function quotes() {
  modal(
    '每日语录',
    '<blockquote id="quoteFull">' +
      escape(quoteText) +
      '</blockquote><div class="categories">' +
      quoteTypes
        .map(
          (t) =>
            '<button class="pill ' +
            (t === quoteType ? 'chosen' : '') +
            '" data-quote="' +
            t +
            '">' +
            t +
            '</button>',
        )
        .join('') +
      '</div>' +
      action('newQuote', 'refresh', '换一句', 'pill primary'),
    'quotes',
  )
}
let radio = false,
  radarPending = false,
  radarController = null,
  radarAttempt = 0,
  radarRefreshed = false,
  radarResumed = false,
  viaSource = ''
const bannerDay=()=>new Date().toDateString()
let bannerDaily=read('nie-banner-charts-v1',null), bannerLoading=false, bannerAttempt=0
function dailyShuffle(items,seed){
  const a=items.slice()
  let n=2166136261
  for(const c of seed) n=Math.imul(n^c.charCodeAt(0),16777619)
  for(let i=a.length-1;i>0;i--){
    n=(Math.imul(n,1664525)+1013904223)>>>0
    const j=n%(i+1);[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
async function refreshBannerCharts(){
  const day=bannerDay()
  if(bannerLoading || (bannerDaily?.day===day && bannerDaily.complete) || Date.now()-bannerAttempt<60000) return
  bannerLoading=true;bannerAttempt=Date.now()
  try{
    const sources=['netease','qq']
    const results=await Promise.allSettled(sources.map(source=>api('chart',{source,tab:'hot'})))
    const previous=bannerDaily?.pools||{}
    const pools={}
    let complete=true
    sources.forEach((source,i)=>{
      const result=results[i].status==='fulfilled'?results[i].value:null
      const covers=[...new Set((result?.tracks||[]).filter(t=>t.cover).map(t=>imageFor(t,true)))]
      pools[source]=covers.length?covers:previous[source]||[]
      if(!covers.length||result?.offline) complete=false
    })
    if(pools.netease.length||pools.qq.length){
      bannerDaily={day,pools,complete}
      pin('nie-banner-charts-v1',bannerDaily)
      if(page==='home' && $('banner')) hero()
    }
  }finally{bannerLoading=false}
}
function bannerArtwork(index,fallback){
  const day=bannerDay(),pools=bannerDaily?.pools||{}
  const used=new Set(),slides=[]
  const lists=['netease','qq'].map(source=>dailyShuffle(pools[source]||[],day+source))
  for(let slide=0;slide<=index;slide++){
    const images=[]
    for(let j=0;j<8;j++){
      const first=lists[j%2],second=lists[1-j%2]
      const url=first.find(u=>!used.has(u))||second.find(u=>!used.has(u))
      if(url){used.add(url);images.push(url)}
    }
    slides.push(images)
  }
  const images=slides[index]||[]
  return images.length?images:fallback().slice(0,8)
}
setInterval(()=>{if(page==='home' && $('banner') && bannerDaily?.day!==bannerDay()){hero()}},60000)
function hero() {
  const batch = hotBatch()
  const choice = batch[bannerIndex - 1]
  const artwork = bannerArtwork(bannerIndex, () => choice ? playlistArtwork(choice) : [...new Set(recommendedTracks().map(t=>imageFor(t)))])
  void refreshBannerCharts()
  const collage = artwork.map(url => '<img alt="" src="' + escape(url) + '" decoding="async">').join('')
  const sub = choice ? '<p>' + playCount(choice.plays) + '次播放 · ' + choice.total + ' 首</p>' : ''
  const actions = choice
    ? action('hotPlay', 'play', '播放全部', 'pill white', 'data-hot="' + choice.id + '"') +
      action('hotOpen', 'library', '查看歌单', 'pill duckBtn', 'data-hot="' + choice.id + '"')
    : action('radar', 'play', radio ? '换一首' : '开启雷达', 'pill white') +
      action('duck', 'mic', '随机唱鸭', 'pill duckBtn')
  $('banner').innerHTML =
    '<section class="hero ' +
    (choice ? 'featured' : 'radar') +
    ' albumHero"><div class="albumMosaic mosaic' + Math.min(8,artwork.length) + '" aria-hidden="true">' + collage + '</div><div class="heroBody"><div class="eyebrow">' +
    (choice ? icon('wave') + '网易云热门歌单' : icon('radar') + '为你推荐') +
    '</div><h2>' +
    escape(choice?.name || '音乐雷达') +
    '</h2>' +
    sub +
    '<div class="heroButtons">' +
    actions +
    '</div></div><div class="dots">' +
    [{ name: '音乐雷达' }, ...batch]
      .map(
        (x, i) =>
          '<button data-slide="' +
          i +
          '" class="' +
          (i === bannerIndex ? 'selected' : '') +
          '" aria-label="' +
          escape(i ? '切换横幅 · ' + x.name : x.name) +
          '"></button>',
      )
      .join('') +
    '</div></section>'
  if (radarPending) radarBusy(true)
  if (!quoteSeq) {
    const saved = read('nie-quote-today', null)
    if (
      saved?.day === new Date().toDateString() &&
      saved.type === quoteType &&
      typeof saved.text === 'string'
    ) {
      quoteSeq++
      quoteText = saved.text
      $('dailyWords').textContent = quoteText
    } else newQuote(quoteType, true)
  }
}
function filters(combined = false) {
  return (
    '<div class="platforms glass">' +
    Object.entries(combined ? { qq: primary.qq, ...primary } : primary)
      .map(
        ([s, label]) =>
          '<button data-source="' +
          s +
          '" class="' +
          (s === tab ? 'selected' : '') +
          '">' +
          (s === 'all' ? '' : '<span class="dot ' + s + '"></span>') +
          label +
          '</button>',
      )
      .join('') +
    '</div>'
  )
}
function recommendedTracks() {
  const order = [0, 4, 2, 20, 3, 13, 5, 9, 11, 1, 16, 19, 21, 6, 22, 18, 12, 10, 17, 14, 8, 7, 15, 23]
  const n = ((dailyNumber() + batchIndex) % 3) * 8
  return order.slice(n, n + 8).map((i) => selection[i]).filter(Boolean)
}
function showRecommended() {
  showTracks(recommendedTracks())
  if (page === 'home') hero()
}
function status(message, retry = false) {
  $('tracks').innerHTML =
    '<div class="empty">' + escape(message) + (retry ? action('refresh', 'refresh', '重试') : '') + '</div>'
}
let visibleRows = 40
const bottom = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting && e.target.isConnected) {
    bottom.unobserve(e.target)
    e.target.click()
  }
}, {root:$('scroll'),rootMargin:'0px 0px 180px'})
function watchMore(box, run) {
  box.insertAdjacentHTML('beforeend',action('moreRows','plus','加载更多','pill loadMore'))
  const b=box.lastElementChild
  b.onclick=async e=>{
    e.stopPropagation()
    if (b.disabled) return
    b.disabled=true
    try { await run() } catch {
      b.disabled=false
      b.textContent='加载失败，点击重试'
    }
  }
  bottom.observe(b)
}
async function nextChart(result) {
  const token=drawToken, ck=tab+chartTab, next=(result.page || 1)+1
  const data=await api('chart',{source:tab,tab:chartTab,page:next},viewController.signal)
  if (token!==drawToken || chartCache[ck]!==result) return
  const items=unique([...result.tracks,...data.tracks])
  result.more=next<50 && data.more && items.length>result.tracks.length
  result.page=next
  result.tracks=items
  visibleRows+=40
  showTracks(items)
}
function showTracks(tracks, options = {}) {
  bottom.disconnect()
  activeList = tracks
  const box = $('tracks')
  if (!tracks.length) {
    status(options.empty || '暂时没有歌曲', options.retry)
    return
  }
  const isHome = page === 'home'
  box.innerHTML =
    '<div class="songgrid ' +
    (isHome ? 'duo' : '') +
    '">' +
    tracks.slice(0,visibleRows)
      .map((t, i) => {
        const playing = !duckSession && key(current) === key(t),
          liked = favorites(t)
        return (
          '<div class="row ' +
          (playing ? 'currentRow' : '') +
          '" data-row="' +
          i +
          '"><button class="rowmain" data-act="track" aria-label="播放 ' +
          escape(t.title) +
          '">' +
          (page === 'chart' ? '<span class="rank">' + (i + 1) + '</span>' : '') +
          '<span class="thumb">' +
          cover(t) +
          '<span>' +
          icon('play') +
          '</span></span><span class="desc"><b>' +
          escape(t.title) +
          '</b><small>' +
          escape(t.artist || '未知歌手') +
          '</small></span></button>' +
          (!isHome
            ? '<span class="album">' +
              escape(t.album) +
              '</span><span class="service">' +
              (providers[t.source] || '旧版歌曲') +
              '</span>'
            : '') +
          '<time>' +
          (t.duration ? clock(t.duration) : '–:–') +
          '</time>' +
          btn('rowFav', 'heart', liked ? '取消喜欢' : '喜欢', liked ? 'liked' : '') +
          btn('more', 'more', '更多操作') +
          '</div>'
        )
      })
      .join('') +
    '</div>'
  if (tracks.length>visibleRows) watchMore(box,()=>{
    visibleRows+=40
    const info=box.querySelector('.searchinfo')
    showTracks(tracks,options)
    if (info) box.prepend(info)
  })
  else if (page==='chart' && chartCache[tab+chartTab]?.more) watchMore(box,()=>nextChart(chartCache[tab+chartTab]))
  else if (page==='search' && options.more) watchMore(box,()=>loadSearch(drawToken,true))
}
async function loadChart(token, force = false) {
  const source = tab,
    which = chartTab,
    ck = source + which
  const saved = chartCache[ck] || localSection('chart', source, which)
  const before = playID
  const draw = (result) => {
    const items = result.tracks
    if (!items?.length || token !== drawToken) return
    const start = (batchIndex * 8) % items.length
    showTracks(page === 'home' ? items.slice(start).concat(items).slice(0, 8) : items)
    if (result.offline && page === 'chart') listHint('榜单精选 · ' + items.length + ' 首')
  }
  if (saved) draw(saved)
  else status('正在读取歌曲…')
  if (chartCache[ck] && !force) return
  try {
    const result = await api('chart', { source, tab: which, ...(force ? { refresh: Date.now() } : {}) }, viewController.signal)
    if (token !== drawToken || !result?.tracks?.length) return
    chartCache[ck] = result
    if (!saved || (!result.offline && (page==='chart' || playID === before)))
      draw(result)
  } catch (e) {
    if (token === drawToken && !saved) status(e.message, true)
  }
}
let localResults = {}, qqCatalog = false
async function searchPage(params, signal, preview) {
  if (params.local) return musicRequest('search', params, signal)
  if (!preview || !bridge) return api('search', params, signal)
  // Keep the first rows usable if a mobile network buffers or truncates the stream.
  const stream = new AbortController()
  const timer = setTimeout(() => stream.abort(), 15000)
  try {
    return await api('search', params, combineSignals([signal, stream.signal]), preview)
  } catch (e) {
    if (signal.aborted) throw e
    return api('search', params, signal)
  } finally {
    clearTimeout(timer)
  }
}
async function loadSearch(token, extra = false) {
  const source = Object.hasOwn(primary, tab) ? tab : 'qq'
  if (extra && !more[source]) return
  const signal = viewController.signal
  const pageNo = (pages[source] || 0) + 1
  const direct = source === 'qq' && directMid && directMid === query
  const params = { ...(direct ? { mid: query } : { q: query }), source, page: pageNo, local: !!localResults[source] }
  if (source === 'qq' && extra && qqCatalog) params.catalog = 'qq'
  const cached = cachedMetadata('search', metadataKey('search', params))
  const fresh = !!cached
  const previous = extra ? activeList : []
  let partial = [], localTimer
  function preview(tracks) {
    if (token !== drawToken || !tracks.length) return
    clearTimeout(localTimer)
    partial = tracks
    showTracks(tracks)
    listHint('已显示 ' + tracks.length + ' 首 · 正在补全歌曲信息…')
  }
  if (!extra && !fresh) {
    status('正在搜索…')
    if (!direct) {
      // Reuse the bundled catalogue without making another network request.
      localTimer = setTimeout(async () => {
        try {
          const local = await musicRequest('search', { ...params, local: true }, signal)
          if (!partial.length && !signal.aborted) preview(local.tracks.slice(0, 8))
        } catch {}
      }, 120)
    }
  }
  try {
    const data = fresh ? cached : await searchPage(params, signal, extra || direct ? null : preview)
    if (token !== drawToken) return
    // Keep visible matches in place as details arrive. Remove local-only suggestions.
    const final = new Map(data.tracks.map(t => [key(t), t]))
    const retained = partial.map(t => final.get(key(t))).filter(Boolean)
    const tracks = unique([...previous, ...retained, ...data.tracks])
    results[source] = tracks
    pages[source] = pageNo
    more[source] = data.more && pageNo < 50 && tracks.length > previous.length
    if (source === 'qq') qqCatalog = data.catalog === 'qq'
    localResults[source] = data.offline
    if (!tracks.length) {
      activeList = []
      status(data.offline ? '本地曲库未找到匹配歌曲，可重试在线搜索' : '没有匹配的歌曲，试试更短的关键词', data.offline)
      return
    }
    const box = $('tracks')
    if (partial.length && partial.length <= visibleRows && tracks.length === retained.length && partial.length === retained.length) {
      // Preserve focus and pending taps when only metadata changes.
      activeList = tracks
      box.querySelector('.searchinfo')?.remove()
      box.querySelectorAll('[data-row]').forEach(row => {
        const t = tracks[+row.dataset.row]
        row.querySelector('.desc b').textContent = t.title
        row.querySelector('.desc small').textContent = t.artist || '未知歌手'
        row.querySelector('.album').textContent = t.album || ''
        row.querySelector('.rowmain').setAttribute('aria-label', '播放 ' + t.title)
        row.querySelector('time').textContent = t.duration ? clock(t.duration) : '–:–'
        const img = row.querySelector('img')
        if (img.getAttribute('src') !== imageFor(t)) img.src = imageFor(t)
      })
      if (more[source]) watchMore(box, () => loadSearch(token, true))
    } else showTracks(tracks, { more: more[source] })
    listHint(['找到 ' + tracks.length + ' 首', data.offline && '仅本地曲库',
      data.limited && 'QQ 音乐正在使用备用搜索'].filter(Boolean).join(' · '))
    if (data.offline || data.limited || (!direct && tracks.length <= 2 && !more[source])) {
      box.querySelector('.searchinfo')?.insertAdjacentHTML('beforeend', action('refresh', 'refresh', '重新搜索'))
    }
  } catch (e) {
    if (token !== drawToken) return
    if (extra) throw e
    if (!partial.length) return status(e.message, true)
    results[source] = partial
    const info = $('tracks').querySelector('.searchinfo')
    if (info) info.innerHTML = '仅显示部分结果 ' + action('refresh', 'refresh', '重新搜索')
  } finally {
    clearTimeout(localTimer)
  }
}
async function loadComments(token) {
  const original = currentComment
  let t = original
  $('commentTop').innerHTML =
    '<section class="commenthead glass">' +
    cover(t) +
    '<div><small>网易云音乐 · 热评</small><h2>' +
    escape(t.title) +
    '</h2><p>' +
    escape(t.artist) +
    '</p></div>' +
    btn('commentPlay', 'play', '播放歌曲', 'white round') +
    action('changeComment', 'refresh', '刷新热评') +
    '</section>'
  if (t.source !== 'netease' || !/^\d+$/.test(t.id)) {
    status('正在匹配当前歌曲的网易云热评…')
    try { t = await matchingNet(original, viewController.signal) } catch { t = null }
    if (token !== drawToken) return
    if (!t || !/^\d+$/.test(t.id)) { status('未找到同名同歌手的网易云版本，暂无热评', true); return }
  }
  const saved = localSection('comments', 'netease', t.id)
  const draw = (d) => {
    comments = d.comments
    if (!comments.length) {
      status(d.offline ? '暂时无法更新这首歌的热评' : '这首歌还没有热评')
      $('tracks').insertAdjacentHTML(
        'beforeend',
        '<div class="searchinfo">' +
          action('changeComment', 'refresh', '换一首') +
          '<a class="plain" href="' +
          escape(sourceLink(t)) +
          '" target="_blank" rel="noopener noreferrer">在网易云查看</a></div>',
      )
      return
    }
    $('tracks').innerHTML =
      '<div class="comments">' +
      comments
        .map(
          (c) =>
            '<article class="comment glass"><div><img alt="" loading="lazy" src="' +
            escape(c.avatar || imgRoot + 'logo.svg') +
            '"><span><b>' +
            escape(c.name) +
            '</b><small>' +
            (c.time ? new Date(c.time).toLocaleDateString('zh-CN') : '') +
            '</small></span><span class="likes">' +
            icon('thumb') +
            c.likes.toLocaleString() +
            '</span></div><p>' +
            escape(c.content) +
            '</p></article>',
        )
        .join('') +
      '</div>'
    if (d.offline) listHint('精选热评')
  }
  if (saved) draw(saved)
  else status('正在加载热评…')
  try {
    const data = await api('comments', { id: t.id }, viewController.signal)
    if (token !== drawToken) return
    if (!saved || (!data.offline && $('scroll').scrollTop < 30)) draw(data)
  } catch (e) {
    if (token === drawToken && !saved) draw({ comments: [], offline: true })
  }
}

let playController,
  playID = 0,
  lyricID = 0,
  lyricList = [],
  lineIndex = -1,
  scrollUntil = 0
let lyricSize = read('nie-lyric-size', 30),
  translated = read('nie-translated', false),
  traditional = false
const isNow = () => !$('now').hidden
const sourceLink = (t) =>
  t.source === 'netease'
    ? t.id.startsWith('lookup-')
      ? 'https://music.163.com/#/search/m/?s=' + encodeURIComponent(t.title + ' ' + t.artist)
      : 'https://music.163.com/#/song?id=' + encodeURIComponent(t.id)
    : t.source === 'qq'
      ? 'https://y.qq.com/n/ryqq/songDetail/' + encodeURIComponent(t.id)
      : t.source === 'kugou'
        ? t.pageId
          ? 'https://www.kugou.com/mixsong/' + encodeURIComponent(t.pageId) + '.html'
          : t.id.startsWith('lookup-')
            ? 'https://www.kugou.com/yy/html/search.html#searchType=song&searchKeyWord=' +
              encodeURIComponent(t.title + ' ' + t.artist)
            : 'https://www.kugou.com/song/#hash=' + encodeURIComponent(t.id)
        : 'https://www.kuwo.cn/play_detail/' + encodeURIComponent(t.id)
function activeMedia() {
  return duckSession?.media || audio
}
function updateTrack() {
  if (duckSession) return paintDuck()
  $('trackName').textContent = current.title
  $('by').textContent =
    current.artist + (viaSource ? ' · ' + providers[viaSource] : '') + (isPreview ? ' · 试听' : '')
  $('art').src = imageFor(current)
  $('detail').title = current.title + ' · ' + current.artist
  $('fav').innerHTML = icon('heart')
  $('fav').classList.toggle('liked', favorites(current))
  $('fav').title = favorites(current) ? '取消喜欢' : '喜欢'
  $('fav').setAttribute('aria-label', $('fav').title)
  all('.row').forEach((el) => {
    const t = activeList[Number(el.dataset.row)]
    if (!t) return
    el.classList.toggle('currentRow', key(current) === key(t))
    const b = el.querySelector('[data-act=rowFav]')
    b.classList.toggle('liked', favorites(t))
    b.title = favorites(t) ? '取消喜欢' : '喜欢'
    b.setAttribute('aria-label', b.title)
  })
  if ('mediaSession' in navigator && window.MediaMetadata) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: current.artist,
      album: current.album,
      artwork: [{ src: new URL(imageFor(current), location.href).href }],
    })
  }
  updateControls()
}
function updateControls() {
  const media = activeMedia(),
    playing = !media.paused && !media.ended
  $('play').innerHTML = isBusy ? '<span class="spinner"></span>' : icon(playing ? 'pause' : 'play')
  $('play').title = isBusy ? '取消加载' : playing ? '暂停' : '播放'
  $('play').setAttribute('aria-label', $('play').title)
  document.body.classList.toggle('playing', playing)
  const shuffle = document.querySelector('[data-act=shuffle]'),
    repeat = document.querySelector('[data-act=repeat]')
  shuffle.classList.toggle('on', mode === 'shuffle')
  repeat.classList.toggle('on', ['single', 'list'].includes(mode))
  repeat.innerHTML = icon(mode === 'single' ? 'single' : 'repeat')
  repeat.title = { single: '单曲循环', list: '列表循环', normal: '顺序播放', shuffle: '随机播放' }[mode]
  repeat.setAttribute('aria-label', repeat.title)
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'
  progress()
}
const rangeFill = (el) => el.style.setProperty('--pct', (el.value / el.max) * 100 + '%')
function progress() {
  const media = activeMedia(),
    duration = Number.isFinite(media.duration) ? media.duration : duckSession ? 0 : current.duration || 0,
    time = media.currentTime || 0
  syncSession(media,time,duration)
  $('length').textContent = clock(duration)
  $('elapsed').textContent = clock(time)
  $('seek').value = duration ? (time / duration) * 1000 : 0
  rangeFill($('seek'))
  if (isNow() && lyricList.length) {
    let i = Math.max(
      0,
      lyricList.findLastIndex((l) => l.time <= time + 0.08),
    )
    if (i !== lineIndex) {
      for (let j = lineIndex - 1; j <= lineIndex + 1; j++) $('line' + j)?.classList.remove('singing', 'near')
      $('line' + i)?.classList.add('singing')
      for (const j of [i - 1, i + 1]) $('line' + j)?.classList.add('near')
      const initial = lineIndex === -1
      const advance = !initial && i === lineIndex + 1 && !media.seeking
      lineIndex = i
      if (Date.now() > scrollUntil) centerLyric(initial, advance)
    }
  }
}
let followTimer
const lyricMotion = new Map()
function stopLyricMotion() {
  for (const animation of lyricMotion.values()) animation.cancel()
  lyricMotion.clear()
}
function centerLyric(immediate = false, advance = false) {
  const box = $('lyrics'),
    el = $('line' + lineIndex)
  if (!box?.clientHeight || !el || !lyricList.length || Date.now() < scrollUntil) return
  const pad = Math.ceil(box.clientHeight / 2) + 'px'
  if (box.style.getPropertyValue('--pad') !== pad) box.style.setProperty('--pad', pad)
  const top = Math.max(0, el.offsetTop + (el.offsetHeight - box.clientHeight) / 2)
  const delta = top - box.scrollTop
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!advance || immediate || reduce || !el.animate || !CSS.supports('translate','0 1px') ||
      delta < 1 || delta > box.clientHeight * 0.8) {
    stopLyricMotion()
    box.scrollTo({ top, behavior: immediate || reduce ? 'instant' : 'smooth' })
    return
  }

  // Commit the scroll once. Animate only rows crossing the viewport, from their
  // current visual positions so that fast lines can interrupt the previous move.
  const rows = []
  const low = box.scrollTop - 40, high = top + box.clientHeight + 40
  for (const direction of [-1, 1]) {
    for (let i = direction < 0 ? lineIndex - 1 : lineIndex; i >= 0 && i < lyricList.length; i += direction) {
      const row = $('line' + i)
      if (!row || row.offsetTop > high || row.offsetTop + row.offsetHeight < low) break
      const shift = lyricMotion.has(row) ? parseFloat(getComputedStyle(row).translate.split(' ')[1]) || 0 : 0
      rows.push({ row, distance: i - lineIndex, shift })
    }
  }
  stopLyricMotion()
  box.scrollTo({ top, behavior: 'instant' })
  const gap = (lyricList[lineIndex + 1]?.time ?? lyricList[lineIndex].time + 1) - lyricList[lineIndex].time
  const duration = Math.max(210, Math.min(580, gap * 780))
  const lift = Math.min(box.clientWidth < 500 ? 3 : 5, delta * 0.06) * duration / 580
  for (const {row, distance, shift} of rows) {
    const delay = Math.min(5, Math.max(0, distance)) * duration * 0.045
    const bounce = distance === 0 ? lift : lift * 0.35
    const animation = row.animate([
      {translate: '0 ' + (delta + shift) + 'px', easing: 'cubic-bezier(.22,.64,.28,1)'},
      {translate: '0 ' + -bounce + 'px', offset: 0.72, easing: 'ease-in-out'},
      {translate: '0 0'}
    ], {duration, delay, fill: 'backwards'})
    lyricMotion.set(row, animation)
    animation.onfinish = () => {
      if (lyricMotion.get(row) === animation) lyricMotion.delete(row)
    }
  }
}
function browseLyrics() {
  scrollUntil = Date.now() + 4200
  clearTimeout(followTimer)
  followTimer = setTimeout(() => centerLyric(), 4250)
}
const lyricObserver = new ResizeObserver(() => centerLyric(true))
function setVolume(value) {
  const v = Math.min(100, Math.max(0, Number(value)))
  try {
    audio.volume = v / 100
  } catch {}
  audio.muted = !v
  if (duckSession) {
    try {
      duckSession.media.volume = v / 100
    } catch {}
    duckSession.media.muted = !v
  }
  $('volume').value = v
  rangeFill($('volume'))
  document.querySelector('[data-act=mute]').innerHTML = icon(v ? 'loud' : 'muted')
  if (v) pin('nie-last-volume', v)
  pin('nie-volume', v)
}
function seek(seconds) {
  const media = activeMedia()
  if (Number.isFinite(seconds) && Number.isFinite(media.duration))
    media.currentTime = Math.max(0, Math.min(seconds, media.duration))
}
let recoverQQStream = null
function stopLoad() {
  recoverQQStream = null
  cancelRadar()
  if (duckSession) stopDuck(false)
  playID++
  playController?.abort()
  isBusy = false
  audio.pause()
  audio.removeAttribute('src')
  audio.load()
  updateControls()
}
const levels = {
  netease: [['jymaster','超清母带'],['hires','Hi-Res'],['lossless','无损'],['exhigh','极高']],
  qq: [['master','臻品母带'],['hires','Hi-Res'],['sq','无损'],['hq','高品质']]
}
const preference = s => {
  const saved=read('quality-'+s,'')
  return levels[s]?.some(([v])=>v===saved) ? saved : s==='netease'?'hires':'hq'
}
let downloadSong
function qualityMenu(t = current, download = false) {
  if (duckSession) return toast('唱鸭仅提供原始流')
  const choices = levels[t.source]
  if (!choices && !download) return toast('该平台仅提供默认音质')
  if (download) {downloadSong=t;downloadWorker ||= prepareDownload()}
  const entries = choices || [['best','原始音源']]
  const selected = download ? (t.source==='netease'?'hires':entries[0][0]) : preference(t.source)
  const cards = entries.map(([v,label]) =>
    '<button class="soundTile" aria-pressed="'+(selected===v)+'" data-act="'+(download?'pickAudio':'setQuality')+
    '" data-quality="'+v+'" data-source="'+escape(t.source)+'"><small>'+escape(v.toUpperCase())+
    '</small><strong>'+escape(label)+'</strong>'+icon('check')+'</button>').join('')
  modal(download?'下载歌曲':'播放音质',
    '<div class="soundSong">'+cover(t)+'<div><strong>'+escape(t.title)+'</strong><small>'+
    escape(t.artist+' · '+providers[t.source])+'</small></div></div>'+
    '<div class="soundGrid">'+cards+'</div>'+
    (download ? '<p class="soundNote">'+(choices?'优先下载 FLAC，缺少时保留原格式。':'保留原始音频格式。')+'</p>'+
      action('saveAudio','down','下载到设备','soundSave') :
      '<p class="soundNote">当前音源 · '+escape(qualityName(quality) || (isBusy ? '正在解析' : '默认音质'))+'</p>'))
}
async function changeQuality(source, value) {
  closeModal()
  pin('quality-'+source,value)
  if (duckSession || current.source!==source || !audio.src || isBusy) return toast('下次播放时使用所选音质')
  const time = audio.currentTime, paused = audio.paused, wasRadio = radio
  const job = playAt(queues,index,null,0,{time,paused})
  const id = playID
  await job
  if (playID!==id || !audio.src) return
  radioState(wasRadio)

}
function mediaParams(t) {
  return {
    source: t.source,
    ...(levels[t.source] ? {yz:preference(t.source)} : {}),
    id: t.id,
    ...(t.source === 'qq' ? { mid: t.id } : {}),
    title: t.title,
    artist: t.artist,
    duration: t.duration,
    ...(t.lookup ? { lookup: t.lookup, position: t.position } : {}),
  }
}
const playbackCache=new Map()
// QQ MIDs identify a recording across search, playlists and history.
const playbackKey=(t,yz=mediaParams(t).yz)=>JSON.stringify(
  t.source==='qq' ? [key(t),yz] : [key(t),yz,t.lookup,t.position]
)
async function qqSearchMatch(t, signal) {
  try {
    const result = await api('search', {source:'qq', q:t.title.slice(0,100)}, combineSignals([signal, deadline(6500)]))
    const hit = result.tracks?.find(x => x.source === 'qq' && x.id === t.id &&
      x.lookup && Number.isInteger(x.position) && x.position >= 1 && x.position <= 60 &&
      (!x.duration || !t.duration || Math.abs(x.duration-t.duration) <= 5))
    if (hit) return {...t, lookup:hit.lookup, position:hit.position, artist:hit.artist || t.artist}
  } catch { /* Keep the original MID if search is unavailable. */ }
}
function cachedPlay(t, yz = mediaParams(t).yz) {
  const params = mediaParams(t)
  if (yz) params.yz = yz
  // FC's download flag limits play resolution to the original provider.
  // It returns JSON only. Preloading uses this same path.
  if (t.source === 'qq' && bridge) params.download = '1'
  const k=playbackKey(t,yz), hit=playbackCache.get(k)
  // A newly verified search position can resolve a previous MID-only miss.
  const hint = JSON.stringify([t.lookup,t.position])
  if (hit && hit.until>Date.now() && (!hit.miss || !t.lookup || hit.miss === hint)) return hit.promise
  if (playbackCache.size>=12) playbackCache.delete(playbackCache.keys().next().value)
  const entry={until:Date.now()+60000}
  const discard=()=>{ if(playbackCache.get(k)===entry) playbackCache.delete(k) }
  entry.promise=api('play',params).then(data=>{
    // Older resolvers can still return a successful cross-catalogue match.
    if (t.source === 'qq' && (data.alternate || data.source !== 'qq')) {
      discard()
      throw Object.assign(new Error('QQ 音乐暂时没有返回该版本'), {status:422})
    }
    if (!data.urls?.length || data.preview || data.alternate) discard()
    else if (t.source==='qq') entry.until = Date.now() + 60000
    return data
  },e=>{
    if (t.source === 'qq' && e.status === 422) {
      entry.miss = hint
      entry.until = Date.now()+15000
    } else discard()
    throw e
  })
  playbackCache.set(k,entry)
  return entry.promise
}
let warmedID=-1
audio.addEventListener('timeupdate',()=>{
  if (warmedID===playID || duckSession || radio || isBusy || audio.paused || navigator.connection?.saveData ||
      !Number.isFinite(audio.duration) || audio.duration-audio.currentTime>20 || !['normal','list'].includes(mode)) return
  const next=queues[index+1] || (mode==='list' && queues[0])
  if (!next || queues.length<2) return
  warmedID=playID
  cachedPlay(next).catch(()=>{})
})
// Start resolving when a user presses a track, without buffering the audio.
document.addEventListener('pointerdown', e=>{
  if(e.button!==0 || navigator.connection?.saveData) return
  const row=e.target.closest('[data-act="track"]')?.closest('[data-row]')
  if(!row) return
  const t=activeList[+row.dataset.row]
  if(!t || (page==='queue' && +row.dataset.row===index)) return
  if(e.pointerType==='touch') {
    const start=()=>{cleanup();cachedPlay(t).catch(()=>{})}
    const cleanup=()=>{
      row.removeEventListener('pointerup',start)
      row.removeEventListener('pointercancel',cleanup)
    }
    row.addEventListener('pointerup',start,{once:true})
    row.addEventListener('pointercancel',cleanup,{once:true})
  } else cachedPlay(t).catch(()=>{})
})
function radarBusy(busy) {
  radarPending = busy
  const btn = document.querySelector('[data-act=radar]')
  if (!btn) return
  btn.disabled = busy
  btn.setAttribute('aria-busy', String(busy))
  btn.querySelector('span').textContent = busy ? '搜索中…' : radio ? '换一首' : '开启雷达'
}
function radioState(value) {
  radio = value
  const label = document.querySelector('[data-act=radar] span')
  if (label) label.textContent = value ? '换一首' : '开启雷达'
}
function cancelRadar() {
  radarController?.abort()
  radarController = null
  radarBusy(false)
}
function curatedRadar(exclude) {
  const pool = unique([...(chartCache.neteasehot?.tracks || []), ...selection])
    .filter(t => t.source === 'netease' && /^\d+$/.test(t.id) && !exclude.has(key(t)))
  const fresh = pool.filter(t => !historyList.slice(0, 8).some(h => key(h) === key(t)))
  const choices = fresh.length ? fresh : pool
  return choices[Math.floor(Math.random() * choices.length)]
}
async function playRadar(attempt = 0, resume = null) {
  if (radarPending) return
  const run = playID
  const controller = new AbortController()
  radarController = controller
  const alive = () => run === playID && !controller.signal.aborted
  const exclude = new Set([key(current)])
  const budget = deadline(24000)
  radarBusy(true)
  try {
    let data
    if (resume) data = { track: current }
    else if (!attempt) {
      try {
        data = await api('radar', {}, combineSignals([controller.signal, deadline(11000)]))
      } catch {
        if (!alive()) return
      }
    }
    // Keep the current audio playing until a recommendation has a stream URL.
    for (; attempt < 3 && alive() && !budget.aborted; attempt++) {
      if (!data?.track || (!resume && exclude.has(key(data.track)))) {
        data = { track: curatedRadar(exclude), curated: true }
      }
      const track = data.track
      if (!track) break
      exclude.add(key(track))
      let refreshed = false
      if (!data.urls?.length || data.preview) {
        try {
          const media = await api('play', { ...mediaParams(track), radar: '1', yz: 'standard' },
            combineSignals([controller.signal, budget, deadline(12500)]))
          data = { ...data, ...media }
          refreshed = true
        } catch {
          if (!alive()) return
        }
      }
      if (!alive()) return
      if (data.urls?.length && !data.preview) {
        if (data.curated) toast('雷达暂时不可用，改播网易云精选')
        return playAt([track], 0, { ...data, attempt, refreshed }, 0, resume)
      }
      data = null
      resume = null
    }
    if (alive()) {
      if (!audio.src || audio.error || audio.ended) radioState(false)
      toast('雷达暂时没有可播放的歌曲，请稍后再试')
    }
  } finally {
    if (radarController === controller) cancelRadar()
  }
}
function recoverRadar(time = 0) {
  if (!radarRefreshed || (time > 0 && !radarResumed)) return playRadar(radarAttempt, { time, paused: false })
  if (radarAttempt < 2) return playRadar(radarAttempt + 1)
  radioState(false)
  toast('雷达音频连接中断，请稍后再试')
}
function playCollection(list, start = 0) {
  return playAt(list, start, null, Math.min(5, list.length - 1))
}
async function playAt(list, i = 0, payload = null, skip = 0, resume = null) {
  if (!list?.[i]) return toast('请先选择一首歌曲')
  stopLoad()
  radioState(!!payload)
  radarAttempt = payload?.attempt || 0
  radarRefreshed = !!payload?.refreshed
  radarResumed = !!(payload && resume)
  viaSource = ''
  const id = playID
  playController = new AbortController()
  queues = list.slice()
  index = i
  current = queues[i]
  if(page==='comment' && key(currentComment)!==key(current)) { currentComment=current; renderPage() }
  quality = ''
  isPreview = false
  isBusy = true
  updateTrack()
  if (page === 'queue') renderPage()
  if (payload?.lrc) saveLyrics(lyricsFor(current), payload)
  if (isNow()) showNow()
  if (
    !providers[current.source] ||
    (current.source !== 'kugou' &&
      !(current.source === 'netease' && current.id.startsWith('lookup-') && current.lookup) &&
      !(current.source === 'qq' ? /^[\w]{6,32}$/ : /^\d+$/).test(current.id))
  ) {
    isBusy = false
    updateControls()
    return findSimilar(current)
  }
  try {
    const controller = playController
    const sourceTrack = current
    const alive = () => id === playID && !controller.signal.aborted
    // A failed high-quality URL says nothing about other encodings of this MID.
    // Never persist a lower preference or reuse it for a high-quality download.
    const preferred = mediaParams(sourceTrack).yz
    const canRetryHQ = !payload && sourceTrack.source === 'qq' && preferred !== 'hq'
    let usingHQ = canRetryHQ && !!resume?.retryHQ
    // HQ can be unavailable even when SQ works for this exact MID.
    // Never retry a previously selected SQ, or upgrade in data saver mode.
    const canTrySQ = !payload && sourceTrack.source === 'qq' && preferred !== 'sq' &&
      !navigator.connection?.saveData
    let lookupTrack = sourceTrack
    let needsLookup = bridge && !payload && sourceTrack.source === 'qq' &&
      sourceTrack.title && !(sourceTrack.lookup && sourceTrack.position)
    let retrySQ = false
    let alternate = false
    const tried = new Set()
    while (alive()) {
      const yz = retrySQ ? 'sq' : usingHQ ? 'hq' : preferred
      let data
      try {
        if (payload?.urls?.length) data = payload
        else if (alternate) data = await api('play', { ...mediaParams(sourceTrack), alternate: true }, controller.signal)
        else data = await cachedPlay(lookupTrack, yz)
      } catch (error) {
        if (!alive()) return
        if (needsLookup && error.status === 422) {
          needsLookup = false
          const match = await qqSearchMatch(sourceTrack, controller.signal)
          if (!alive()) return
          if (match) {
            lookupTrack = match
            // Try the numbered lookup on SQ itself before falling back to HQ.
            if (yz === 'sq' || (yz === 'hq' && !canTrySQ)) continue
          }
        }
        if (canTrySQ && yz === 'hq' && error.status === 422) {
          retrySQ = true
          toast('当前音质不可用，正在尝试 QQ 音乐无损音源')
          continue
        }
        if (canRetryHQ && !usingHQ && !alternate && error.status === 422) {
          usingHQ = true
          continue
        }
        throw error
      }
      if (!alive()) return
      quality = data.quality || ''
      isPreview = !!data.preview
      viaSource = data.source && data.source !== sourceTrack.source ? data.source : ''
      if (!current.cover && data.cover) current.cover = data.cover
      if (!current.duration && data.duration) current.duration = data.duration
      if (data.language) current.language = data.language
      if (data.lrc || data.translation || data.language) {
        const entry = lyricsFor(sourceTrack)
        if (!entry.data) {
          if (saveLyrics(entry, data) && isNow()) loadLyrics()
        } else {
          const d = entry.data
          if (!d.trans.length && data.translation) d.trans = parseLRC(data.translation)
          if (data.language && !d.language) {
            d.language = data.language
            d.lang = lyricLanguage(current, d)
          }
          if (d === lyricData && isNow() && translated && !d.helper && !d.task && (data.language || d.trans.length)) {
            d.failed = false
            renderLyric()
          }
        }
      }
      updateTrack()
      refreshTrackMeta()
      if (resume) audio.addEventListener('loadedmetadata',()=>{
        if (alive() && resume.time<audio.duration) audio.currentTime=resume.time
      },{once:true,signal:controller.signal})
      const fresh = (data.urls || []).filter(url => !tried.has(url))
      fresh.forEach(url => tried.add(url))
      const result = await startMedia(audio, fresh, alive)
      if (alive() && resume?.paused) audio.pause()
      if (!alive()) return
      if (result === 'failed') {
        playbackCache.delete(playbackKey(sourceTrack, yz))
        if (payload || alternate || data.alternate || sourceTrack.source === 'kuwo') break
        if (canRetryHQ && !usingHQ) usingHQ = true
        else if (sourceTrack.source === 'qq') break
        else alternate = true
        continue
      }
      if (canRetryHQ && !usingHQ && !alternate && !viaSource && !isPreview) {
        // Some players report a dropped FLAC connection after play() resolved.
        recoverQQStream = () => {
          if (!alive()) return
          playbackCache.delete(playbackKey(sourceTrack, preferred))
          return playAt(queues, index, null, 0, {time:audio.currentTime || 0, retryHQ:true})
        }
      }
      isBusy = false
      updateControls()
      if (result === 'gesture') toast(isNow()?'轻点右上角更多，选择继续播放':'轻点底部播放键继续听歌')
      else if (isPreview) toast('平台仅提供试听片段')
      else if (viaSource) toast('正在播放' + providers[viaSource] + '的同名同歌手版本')
      else if (retrySQ || usingHQ) toast('本曲已切换到 QQ 音乐其他音质，默认设置不变')
      return
    }
    throw Error('音频暂时无法播放，可在歌曲菜单中搜索其他版本')
  } catch (e) {
    if (id === playID) {
      isBusy = false
      updateControls()
      if (payload) return recoverRadar(resume?.time || 0)
      if (skip > 0 && i + 1 < list.length) {
        toast('这首歌暂时无法播放，正在尝试下一首')
        return playAt(list, i + 1, null, skip - 1)
      }
      if ((e.status === 422 || e.message.includes('公开音源') || e.message.includes('音频暂时无法播放')) && !$('modal').open) {
        selectedSong = current
        const normalized = (s) =>
          String(s || '')
            .normalize('NFKC')
            .toLowerCase()
            .replace(/\s/g, '')
        alternatives = Object.keys(primary)
          .filter((source) => source !== current.source)
          .map((source) =>
            [...queues, ...Object.values(results).flat()].find(
              (t) =>
                t.source === source &&
                normalized(t.title) === normalized(current.title) &&
                normalized(t.artist) === normalized(current.artist) &&
                (!current.duration || !t.duration || Math.abs(current.duration - t.duration) < 5),
            ),
          )
          .filter(Boolean)
        modal(
          '该版本暂时无法播放',
          '<p>' +
            escape(current.title) +
            ' · ' +
            escape(current.artist) +
            '</p><p>' +
            escape(current.source === 'qq' && e.status === 422
              ? '暂时无法获取 QQ 音乐音源。你可以手动选择其他版本，或在 QQ 音乐中打开。' : e.message) +
            '</p>' +
            (alternatives.length
              ? '<div class="quickSources">' +
                alternatives
                  .map((t, i) =>
                    action(
                      'alternate',
                      'play',
                      '试播' + providers[t.source] + '的同名版本',
                      'pill',
                      'data-index="' + i + '"',
                    ),
                  )
                  .join('') +
                '</div>'
              : '') +
            action('versions', 'search', '搜索其他版本', 'pill primary') +
            '<a class="plain" rel="noopener noreferrer" target="_blank" href="' +
            escape(sourceLink(current)) +
            '">在' +
            providers[current.source] +
            '打开</a>',
        )
      } else toast(e.message)
    }
  }
}
function toggle() {
  if (radarPending) cancelRadar()
  if (duckSession) {
    if (isBusy) return stopDuck(true)
    const media = activeMedia()
    if (!media.paused) return media.pause()
    if (media.ended) media.currentTime = 0
    return media.play().catch(() => toast('这段清唱暂时无法播放，请换一个'))
  }
  if (isBusy) {
    radioState(false)
    return stopLoad()
  }
  if (!audio.paused) {
    audio.pause()
    return
  }
  if (!audio.src || audio.error) return radio ? recoverRadar(audio.currentTime || 0) : playAt(queues, index)
  audio.play().catch(() => {
    if (!isBusy) playAt(queues, index)
  })
}
function switchTrack(step, ended = false) {
  if (duckSession) return step > 0 ? singDuck(0, $('duckPanel').hidden) : stopDuck(true)
  if (ended && radarPending) return
  if (radio && step > 0 && (!ended || mode !== 'single')) return playRadar()
  if (!queues.length) return
  if (ended && mode === 'normal' && index === queues.length - 1) return
  let i = (index + step + queues.length) % queues.length
  if (mode === 'shuffle' && queues.length > 1)
    i = (index + 1 + Math.floor(Math.random() * (queues.length - 1))) % queues.length
  if (ended && mode === 'single') i = index
  if (ended && ['list', 'normal'].includes(mode) && queues.every((t) => t.source === 'netease'))
    return playCollection(queues, i)
  playAt(queues, i)
}
function changeMode(value) {
  mode = value
  pin('nie-mode', mode)
  updateControls()
  toast({ single: '单曲循环', list: '列表循环', normal: '顺序播放', shuffle: '随机播放' }[mode])
}
function like(t) {
  const on = favorites(t)
  const next = {
    ...lib,
    favorites: on ? lib.favorites.filter((s) => key(t) !== key(s)) : [t, ...lib.favorites],
  }
  if (!save(next)) return
  if (page === 'heart') showTracks(lib.favorites, { empty: '点击歌曲旁的爱心，把喜欢的音乐留在这里' })
  updateTrack()
  toast(on ? '已取消喜欢' : '已加入「我喜欢的」')
}
audio.addEventListener('playing', () => {
  if (duckSession) {
    audio.pause()
    return
  }
  historyList = unique([current, ...historyList]).slice(0, 150)
  pin('nie-recent', historyList)
  if (page === 'recent') showTracks(historyList)
  updateControls()
})
audio.addEventListener('error', () => {
  if (isBusy || duckSession || !audio.getAttribute('src') || !audio.error) return
  if (radio) return recoverRadar(audio.currentTime || 0)
  if (recoverQQStream && [2,3,4].includes(audio.error.code)) {
    const retry = recoverQQStream
    recoverQQStream = null
    return retry()
  }
  toast('播放中断，请重新播放或切换版本')
})
audio.addEventListener('pause', updateControls)
audio.addEventListener('timeupdate', progress)
audio.addEventListener('loadedmetadata', () => {
  if (current.duration > 60 && audio.duration > 0 && audio.duration < current.duration * 0.7) {
    isPreview = true
    updateTrack()
    refreshTrackMeta()
    toast('此版本仅返回 ' + clock(audio.duration) + ' 的片段')
  }
  progress()
})
audio.addEventListener('ended', () => switchTrack(1, true))
$('volume').oninput = (e) => setVolume(e.target.value)
$('seek').oninput = (e) => seek((activeMedia().duration * e.target.value) / 1000)
if ('mediaSession' in navigator) {
  for (const [act, fn] of Object.entries({
    play: () => { const media=activeMedia(); if(media.paused){ if(media.getAttribute('src')&&!media.error) media.play().catch(()=>{}); else if(!isBusy) toggle() } },
    pause: () => { cancelRadar(); activeMedia().pause() },
    previoustrack: () => switchTrack(-1),
    nexttrack: () => switchTrack(1),
    seekto: (d) => seek(d.seekTime),
    seekforward: (d) => seek(activeMedia().currentTime + (d.seekOffset || 10)),
    seekbackward: (d) => seek(activeMedia().currentTime - (d.seekOffset || 10)),
  })) {
    try {
      navigator.mediaSession.setActionHandler(act, fn)
    } catch {}
  }
}
function hideNow() {
  stopLyricMotion()
  lyricObserver.disconnect()
  clearTimeout(followTimer)
  for (const el of all('main,#side,#phone')) el.inert = false
  $('now').hidden = true
  $('now').innerHTML = ''
  document.body.classList.remove('expanded')
  lyricID++
  lyricList = []
}
function qualityName(value) {
  const q = String(value || '').trim().toLowerCase()
  if (/master|母带/.test(q)) return '母带'
  if (/hi[-_ ]?res|高清无损|高解析/.test(q)) return '高清无损'
  if (/lossless|无损|flac|alac|^sq$/.test(q)) return '无损'
  if (/exhigh|极高/.test(q)) return '极高'
  if (/^hq$|高品[质量]|超高/.test(q)) return '高品质'
  if (/standard|标准/.test(q)) return '标准'
  const rate = q.match(/(\d+(?:\.\d+)?)\s*k(?:bps|b\/s)/)
  // Bitrate alone cannot establish lossless or Hi-Res playback.
  if (rate && +rate[1] > 0) return +rate[1] >= 256 ? '高品质' : '标准'
  return ''
}
function refreshTrackMeta() {
  if (!$('nowMeta')) return
  $('nowSource').textContent = [providers[viaSource || current.source], isPreview ? '试听' : ''].filter(Boolean).join(' · ')
  $('nowQuality').textContent = qualityName(quality) || '音质'
}
function showNow() {
  const box = $('now')
  box.hidden = false
  document.body.classList.add('expanded')
  box.scrollTop = 0
  box.classList.add('showArt')
  box.classList.toggle('focused', read('nie-focus', true))
  for (const el of all('main,#side,#phone')) el.inert = true
  box.innerHTML =
    '<div class="wash"></div><div class="nowNav">' +
    btn('now', 'down', '收起播放页', 'glass round') +
    '<span>' +
    (radio ? '音乐雷达' : '正在播放') +
    '</span>' +
    btn('moreCurrent', 'more', '更多操作', 'glass round') +
    '</div><div class="nowBody"><div class="nowAlbum"><button class="coverToggle" data-act="artToggle" title="切换封面和歌词" aria-label="切换封面和歌词"><img id="largeCover" alt="专辑封面"></button><h2>' +
    escape(current.title) +
    '</h2><p><span class="nowArtist">' +
    escape(current.artist) +
    '</span><span id="nowSource"></span></p><button id="nowMeta" data-act="quality" title="选择播放音质">' +
    icon('wave') + '<span id="nowQuality"></span></button></div><section class="lyricArea"><div id="lyrics">正在加载歌词…</div><div id="ltools"></div></section></div>'
  refreshTrackMeta()
  $('largeCover').src = imageFor(current, true)
  box.querySelector('.wash').style.backgroundImage =
    'url("' + encodeURI(imageFor(current)).replaceAll('"', '%22') + '")'
  lyricObserver.disconnect()
  lyricObserver.observe($('lyrics'))
  $('lyrics').onwheel = $('lyrics').ontouchstart = $('lyrics').ontouchmove = browseLyrics
  loadLyrics()
}
// The view can close while a request is in flight. Only its render token expires.
const lyricCache = new Map()
function lyricsFor(song) {
  const id = JSON.stringify([key(song), String(song.id).startsWith('lookup-') ? song.lookup : ''])
  const saved = lyricCache.get(id)
  const entry = saved && saved.until > Date.now() ? saved : { until: Date.now() + metadataTTL.lyrics }
  lyricCache.delete(id)
  if (lyricCache.size >= 32) lyricCache.delete(lyricCache.keys().next().value)
  lyricCache.set(id, entry)
  return entry
}
function saveLyrics(entry, data) {
  const lines = parseLRC(data.lrc)
  if (!lines.length) return false
  entry.data = { lines, trans: parseLRC(data.translation), matched: data.matched, language: data.language }
  return true
}
function fetchLyrics(song, entry) {
  if (!entry.pending) {
    entry.pending = api('lyrics', mediaParams(song)).then(data => {
      entry.nativeChecked = true
      if (!entry.data) {
        if (!saveLyrics(entry, data)) entry.nativeEmptyUntil = Date.now() + 60000
      } else if (!entry.data.trans.length && data.translation) {
        // Playback may have supplied the original text before the lyric request completed.
        entry.data.trans = parseLRC(data.translation)
      }
    }).finally(() => { entry.pending = null })
  }
  return entry.pending
}
async function resolveLyrics(song, entry) {
  try {
    if (!(entry.nativeEmptyUntil > Date.now())) await fetchLyrics(song, entry)
  } catch (e) {
    if (song.source === 'netease') throw e
  }
  if (!entry.data && ['kuwo', 'qq', 'kugou'].includes(song.source)) {
    const match = await matchingNet(song)
    if (match && !entry.data) {
      const data = await api('lyrics', { source: 'netease', id: match.id })
      if (!entry.data) saveLyrics(entry, { ...data, matched: '网易云' })
    }
  }
  if (!entry.data) entry.emptyUntil = Date.now() + 60000
}
let lyricData = null
async function loadLyrics(retry = false) {
  const token = ++lyricID, song = current, entry = lyricsFor(song)
  lyricData = null
  lyricList = []
  lineIndex = -1
  scrollUntil = 0
  try {
    if (!entry.data && (retry || !(entry.emptyUntil > Date.now()))) {
      if (retry) entry.nativeEmptyUntil = 0
      $('lyrics').textContent = '正在加载歌词…'
      entry.loading ||= resolveLyrics(song, entry).finally(() => { entry.loading = null })
      await entry.loading
    }
    if (token !== lyricID || !isNow()) return
    lyricData = entry.data || { lines: [], trans: [] }
    renderLyric()
  } catch {
    if (token === lyricID && isNow()) $('lyrics').innerHTML = '歌词暂时不可用' + action('reloadLyric', 'refresh', '重试')
  }
}
async function matchingNet(t, signal) {
  const data = await api('search', {
    source: 'netease',
    q: (t.title + ' ' + t.artist.split(/[,、/&]/)[0]).slice(0, 100),
  }, signal)
  const eq = (s) => s.toLowerCase().replace(/\s/g, '')
  return data.tracks.find(
    (x) =>
      eq(x.title) === eq(t.title) &&
      eq(x.artist.split('/')[0]) === eq(t.artist.split(/[,、/&]/)[0]) &&
      (!t.duration || !x.duration || Math.abs(t.duration - x.duration) < 5),
  )
}
let converter
function lyricLanguage(song, d) {
  const tag = [d.language, song.language, song.title, song.album].join(' ')
  if (/粤语|粵語|广东话|廣東話|粤版|粵版|cantonese|\byue\b/i.test(tag)) return 'yue'
  if (/国语|國語|普通话|普通話|mandarin/i.test(tag)) return 'zh'
  const text = d.lines.map(l => l.text).filter(t =>
    !/^(作[词詞曲]|编曲|編曲|制作人|歌手|演唱|词|曲|lyrics|composer|producer)\s*[：:]/i.test(t)
  ).join(' ')
  if (/[ぁ-ヿ]/u.test(text) || /日语|日語|japanese/i.test(tag)) return 'ja'
  if (/[가-힣]/u.test(text) || /韩语|韓語|korean/i.test(tag)) return 'ko'
  if (/[嘅佢咗喺冇啲乜唔嗰畀咁啱嚟嘢攞睇]/u.test(text)) return 'yue'
  if (/英语|英語|english/i.test(tag)) return 'en'
  const han = (text.match(/\p{Script=Han}/gu) || []).length
  if (han && han * 4 >= (text.match(/\p{L}/gu) || []).length) return 'han'
  return 'foreign'
}
function alignTranslation(lines, trans) {
  let j = 0
  return lines.map(line => {
    while (j + 1 < trans.length && Math.abs(trans[j+1].time - line.time) < Math.abs(trans[j].time - line.time)) j++
    const t = trans[j]
    return t && Math.abs(t.time - line.time) < 0.35 && t.text !== line.text && /\p{Script=Han}/u.test(t.text)
      ? t.text : ''
  })
}
async function localTranslation(d) {
  if (!globalThis.Translator) return []
  let sourceLanguage = d.lang
  if (sourceLanguage === 'foreign') {
    if (!globalThis.LanguageDetector || await LanguageDetector.availability() !== 'available') return []
    const detector = await LanguageDetector.create()
    try {
      const [best] = await detector.detect(d.lines.map(l => l.text).join(' ').slice(0, 1800))
      if (!best || best.confidence < 0.5) return []
      sourceLanguage = best.detectedLanguage
    } finally { detector.destroy() }
  }
  const options = { sourceLanguage, targetLanguage: 'zh' }
  if (await Translator.availability(options) !== 'available') return []
  const translator = await Translator.create(options)
  const memo = new Map(), output = []
  try {
    for (const { text } of d.lines) {
      if (!translated || d !== lyricData || !isNow()) return []
      if (!memo.has(text)) memo.set(text, await translator.translate(text))
      output.push(memo.get(text))
    }
    return output
  } finally { translator.destroy() }
}
// Compact sing-along spelling. Only rewrite dictionary syllables, never literal lyric digits.
function cantoneseReading(jyut, text) {
  if (!/\p{Script=Han}/u.test(text)) return ''
  let result = '', hasReading = false
  for (const [char, reading] of jyut.getJyutpingList(text)) {
    if (!reading) {
      result += char
      continue
    }
    hasReading = true
    const syllable = reading.toLowerCase().replace(/[1-6]$/, '')
    const compact = syllable === 'syut' ? 'sv' : syllable
      .replace(/eoi$/, 'ui').replace(/eon$/, 'un').replace(/aa/g, 'a').replace(/yu/g, 'v')
    result += ' ' + compact + ' '
  }
  return hasReading ? result.trim().replace(/\s+/g, ' ').replace(/ +([，。！？、,.!?])/g, '$1') : ''
}
async function prepareHelper(song, d) {
  if (d.lang === 'yue' || d.lang === 'han') {
    const { default: jyut } = await import('https://cdn.jsdelivr.net/npm/to-jyutping@3.1.1/dist/index.mjs')
    return d.lines.map(({ text }) => cantoneseReading(jyut, text))
  }
  const entry = lyricsFor(song)
  if (!d.trans.length && !entry.nativeChecked && !d.matched) {
    await fetchLyrics(song, entry).catch(() => {})
  }
  let rows = alignTranslation(d.lines, d.trans)
  if (rows.some(Boolean)) return rows
  if (!d.matched && song.source !== 'netease' && d === lyricData && translated) {
    try {
      const match = await matchingNet(song, deadline(9000))
      if (match && translated && d === lyricData) {
        const data = await api('lyrics', { source: 'netease', id: match.id }, deadline(9000))
        const other = parseLRC(data.lrc)
        const text = alignTranslation(other, parseLRC(data.translation))
        const byText = new Map(other.map((line, i) => [line.text, text[i]]).filter(pair => pair[1]))
        rows = d.lines.map(l => byText.get(l.text) || '')
        if (rows.some(Boolean)) return rows
      }
    } catch {}
  }
  return localTranslation(d)
}
function showHelper(song, d) {
  if (d.task) return
  const cantonese = d.lang === 'yue' || d.lang === 'han'
  d.task = prepareHelper(song, d).then(rows => {
    if (rows.some(Boolean)) d.helper = rows
  }).catch(() => {}).finally(() => {
    d.task = null
    if (d !== lyricData || !translated || !isNow()) return
    const button = $('ltools').querySelector('[data-act="translate"]')
    button?.removeAttribute('aria-busy')
    if (!d.helper) {
      d.failed = true
      button?.classList.remove('on')
      button?.setAttribute('aria-pressed', 'false')
      toast(cantonese ? '粤语注音加载失败，点击「译」重试' : '暂时没有可用的中文译文')
      return
    }
    // Keep the current line, scroll position and cover mode while adding the second line.
    d.helper.forEach((text, i) => {
      const row = $('line' + i)
      if (text && row && !row.querySelector('small')) {
        const small = document.createElement('small')
        if (cantonese) small.className = 'cantoneseReading'
        small.textContent = text
        row.append(small)
      }
    })
    centerLyric(true)
  })
}
async function renderLyric() {
  if (!$('lyrics') || !lyricData) return
  const d = lyricData,
    { lines } = d
  d.lang ||= lyricLanguage(current, d)
  const cantonese = d.lang === 'yue' || d.lang === 'han'
  const enabled = translated && !d.failed && d.lang !== 'zh' && (d.lang !== 'han' || !!d.manual)
  if (enabled && !d.helper && !cantonese && d.trans.length) {
    const rows = alignTranslation(lines, d.trans)
    if (rows.some(Boolean)) d.helper = rows
  }
  lyricList = lines
  lineIndex = -1
  scrollUntil = 0
  $('now').classList.toggle('showArt', !lines.length)
  $('lyrics').style.setProperty('--lyric', lyricSize + 'px')
  $('lyrics').innerHTML = lines.length
    ? lines
        .map((l, i) => {
          const helper = enabled && d.helper?.[i]
          return (
            '<button id="line' +
            i +
            '" data-time="' +
            l.time +
            '">' +
            escape(converter ? converter(l.text) : l.text) +
            (helper ? (cantonese ? '<small class="cantoneseReading">' : '<small>') + escape(helper) + '</small>' : '') +
            '</button>'
          )
        })
        .join('')
    : '暂无同步歌词' + action('reloadLyric', 'refresh', '重试')
  $('ltools').innerHTML = !lines.length
    ? ''
    : btn('focusLyrics', 'focus', '切换全屏居中歌词', 'centerTool') +
      (d.matched ? '<small>' + escape(d.matched) + '匹配</small>' : '') +
      '<button data-act="smaller">A−</button><button data-act="larger">A+</button><button data-act="script">' +
      (traditional ? '简' : '繁') +
      '</button><button data-act="translate" aria-label="' + (cantonese ? '粤语注音' : '中文翻译') +
      '" class="' + (enabled ? 'on' : '') + '" aria-pressed="' + !!enabled + '"' +
      (enabled && !d.helper ? ' aria-busy="true"' : '') + '>译</button>'
  if (lines.length && enabled && !d.helper) showHelper(current, d)
  progress()
}
async function lyricTool(act) {
  try {
    if (act === 'script') {
      const cc = await import('https://cdn.jsdelivr.net/npm/opencc-js@1.0.5/dist/esm/full.js')
      traditional = !traditional
      converter = cc.Converter({ from: traditional ? 'cn' : 'tw', to: traditional ? 'tw' : 'cn' })
    } else if (act === 'translate') {
      const d = lyricData
      if (!d?.lines.length) return
      if (d.lang === 'zh') return toast('这首歌是普通话，已显示中文原词')
      translated = d.failed || (d.lang === 'han' && !d.manual) || !translated
      d.manual = true
      d.failed = false
      pin('nie-translated', translated)
    } else {
      lyricSize = Math.max(16, Math.min(38, lyricSize + (act === 'larger' ? 2 : -2)))
      pin('nie-lyric-size', lyricSize)
    }
    renderLyric()
  } catch {
    toast('歌词辅助组件暂时不可用')
  }
}

// Optional, same-origin compatibility with a separately deployed Nie review service.
const reviewPath = document.querySelector('meta[name="nie-review"]')?.content
async function review(song) {
  if (!reviewPath || new URL(reviewPath, location.href).origin !== location.origin) return
  const saved = read('nie-review-' + key(song), null)
  if (saved) return modal('AI 乐评', '<p>' + escape(saved) + '</p>')
  modal('AI 乐评', '<p id="reviewText">正在生成乐评…</p>', 'review')
  const panel = $('reviewText')
  try {
    const r = await fetch(reviewPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: song.title,
        artist: song.artist,
        album: song.album,
        source: providers[song.source],
      }),
      signal: deadline(29000),
    })
    const d = await r.json()
    if (!r.ok || !d.review) throw Error()
    panel.textContent = d.review
    pin('nie-review-' + key(song), d.review)
  } catch {
    panel.textContent = '乐评服务暂时不可用，请稍后再试。'
  }
}
let duckSession = null,
  alternatives = []
let selectedSong,
  modalMode = '',
  importSerial = 0
let anchorPoint
document.addEventListener('click', e=>{
  const b=e.target.closest('button,a,input')
  if (!b || $('modal').contains(b)) return
  const r=b.getBoundingClientRect()
  anchorPoint={x:e.detail?e.clientX:r.left+r.width/2,y:e.detail?e.clientY:r.top+r.height/2,
    top:r.top,bottom:r.bottom}
},true)
function placeSheet(){
  const box=$('modal')
  if (!box.open) return
  const v=window.visualViewport, w=v?.width||innerWidth, h=v?.height||innerHeight
  const ox=v?.offsetLeft||0, oy=v?.offsetTop||0
  box.style.maxHeight=Math.min(580,h*.77)+'px'
  box.style.maxWidth=Math.max(100,w-24)+'px'
  const a=anchorPoint||{x:w/2,y:h/2,top:h/2,bottom:h/2}
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))
  const width=box.offsetWidth,height=box.offsetHeight
  const x=clamp(a.x-width*.5,ox+12,ox+w-width-12)
  const below=oy+h-a.bottom, above=a.top-oy
  const y=clamp(below>=height+22 || below>=above ? a.bottom+9 : a.top-height-9,oy+12,oy+h-height-12)
  box.style.left=x+'px'
  box.style.top=y+'px'
  box.style.transformOrigin=clamp(a.x-x,0,width)+'px '+clamp(a.y-y,0,height)+'px'
}
new ResizeObserver(placeSheet).observe($('dialogContent'))
window.addEventListener('resize',placeSheet)
window.visualViewport?.addEventListener('resize',placeSheet)
window.visualViewport?.addEventListener('scroll',placeSheet)
function modal(title, content, mode = '') {
  $('modal').scrollTop=0
  modalMode = mode
  $('dialogContent').innerHTML =
    '<div class="modalTitle"><h2>' +
    escape(title) +
    '</h2>' +
    btn('close', 'close', '关闭') +
    '</div>' +
    content
  if (!$('modal').open) $('modal').showModal()
  placeSheet()
  $('dialogContent').querySelector('input,textarea')?.focus({preventScroll:true})
}
function closeModal() {
  importSerial++
  $('modal').close()
  modalMode = ''
}
function nameModal(mode) {
  const renaming = mode === 'rename'
  modal(
    renaming ? '重命名歌单' : '新建歌单',
    '<form id="nameForm"><input id="playlistName" required maxlength="60" placeholder="歌单名称" value="' +
      (renaming ? escape(lib.playlists[listIndex].name) : '') +
      '"><button class="pill primary">保存</button></form>',
    mode,
  )
}
function saveName() {
  const name = $('playlistName').value.trim()
  if (!name) return
  if (modalMode === 'rename') {
    lib.playlists[listIndex].name = name
    save()
    go('list')
    return
  }
  const tracks = modalMode === 'newWithSong' ? [selectedSong] : []
  lib.playlists.unshift({ id: crypto.randomUUID(), name, tracks })
  save()
  listIndex = 0
  go('list')
}
function addTracks(i, tracks) {
  const p = lib.playlists[i],
    before = p.tracks.length
  p.tracks = unique([...p.tracks, ...tracks])
  if (!save()) return
  closeModal()
  renderSide()
  if ((page === 'list' && i === listIndex) || page === 'library') renderPage()
  toast(p.tracks.length === before ? '歌曲已在歌单中' : '已加入「' + p.name + '」')
}
async function tagged(blob, ext, t, data) {
  if (!['mp3','flac'].includes(ext)) return blob
  const encoder = new TextEncoder(), str = s=>encoder.encode(s || '')
  const num = n=>new Uint8Array([n>>>24,n>>>16,n>>>8,n])
  const byte = n=>new Uint8Array([n])
  const sync = n=>new Uint8Array([n>>>21,(n>>>14)&127,(n>>>7)&127,n&127])
  const readBytes = async (a,n)=>new Uint8Array(await blob.slice(a,a+n).arrayBuffer())
  const header = await readBytes(0,10)
  const lyricText = x => typeof x === 'string' ? x.trim() : typeof x?.lyric === 'string' ? x.lyric.trim() : ''
  let lyrics = lyricText(data.lrc) || lyricText(data.lyrics), pic, mime, width=0, height=0
  await Promise.allSettled([
    (async()=>{
      if (lyrics) return
      const x=await api('lyrics',mediaParams(t),deadline(12000))
      lyrics=lyricText(x.lrc)||lyricText(x.lyrics)||lyricText(x.lyric)
    })(),
    (async()=>{
      const urls=[]
      for (const cover of [...new Set([data.cover,t.cover,imageFor(t,true)].filter(Boolean))]) {
        const u=new URL(cover,location.href)
        if (!['https:','http:'].includes(u.protocol)) continue
        if (bridge && u.origin!==location.origin) {
          const proxy=new URL('music',bridge)
          proxy.search=new URLSearchParams({action:'art',u:u.href})
          urls.push(proxy.href)
        }
        urls.push(u.href)
      }
      const signal=deadline(15000)
      for (const url of urls) {
        try {
          const r=await fetch(url,{signal:combineSignals([signal,deadline(4500)])})
          if (!r.ok) continue
          const b=await r.blob()
          if (!b.size || b.size>12000000) continue
          const bitmap=await createImageBitmap(b)
          try {
            const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height))
            const canvas=document.createElement('canvas')
            canvas.width=width=Math.max(1,Math.round(bitmap.width*scale))
            canvas.height=height=Math.max(1,Math.round(bitmap.height*scale))
            const ctx=canvas.getContext('2d')
            ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height)
            ctx.drawImage(bitmap,0,0,width,height)
            pic=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9))
            if(pic?.size){mime='image/jpeg';break}
          } finally {bitmap.close()}
        } catch {}
      }
    })()
  ])
  if (ext==='mp3') {
    const frame=(key,...parts)=>{
      const body=new Blob(parts)
      return new Blob([key,sync(body.size),byte(0),byte(0),body])
    }
    const frames=[frame('TIT2',byte(3),str(t.title)),frame('TPE1',byte(3),str(t.artist))]
    if (t.album) frames.push(frame('TALB',byte(3),str(t.album)))
    if (lyrics) frames.push(frame('USLT',byte(3),'und',byte(0),str(lyrics)))
    if (pic) frames.push(frame('APIC',byte(3),mime,byte(0),byte(3),byte(0),pic))
    const body=new Blob(frames)
    const hasID=String.fromCharCode(...header.slice(0,3))==='ID3'
    if (!hasID && !(header[0]===255 && (header[1]&224)===224)) return blob
    const start=hasID?10+header.slice(6).reduce((v,b)=>v*128+b,0)+(header[3]===4 && header[5]&16?10:0):0
    if (start>=blob.size) return blob
    return new Blob(['ID3',byte(4),byte(0),byte(0),sync(body.size),body,blob.slice(start)],{type:blob.type})
  }
  if (String.fromCharCode(...header.slice(0,4))!=='fLaC') return blob
  const blocks=[]
  let pos=4
  for (;;) {
    const h=await readBytes(pos,4)
    const size=h[1]*65536+h[2]*256+h[3], type=h[0]&127
    if (h.length!==4 || pos+size+4>=blob.size || blocks.length>256) return blob
    if (type!==4 && !(type===6 && pic)) blocks.push(byte(type),blob.slice(pos+1,pos+4+size))
    pos+=size+4
    if (h[0]&128) break
  }
  if (pic) {
    const image=new Blob([num(3),num(mime.length),mime,num(0),num(width),num(height),num(24),num(0),num(pic.size),pic])
    blocks.push(byte(6),num(image.size).slice(1),image)
  }
  const field=b=>[num(b.length).reverse(),b]
  const values=Object.entries({TITLE:t.title,ARTIST:t.artist,ALBUM:t.album,LYRICS:lyrics}).filter(([,v])=>v)
  const comments=new Blob([...field(str('Nie Music')),num(values.length).reverse(),...values.flatMap(([k,v])=>field(str(k+'='+v)))])
  return new Blob(['fLaC',...blocks,byte(132),num(comments.size).slice(1),comments,blob.slice(pos)],{type:blob.type})
}
async function audioFormat(blob,url) {
  const head=new Uint8Array(await blob.slice(0,10).arrayBuffer())
  const tag=String.fromCharCode(...head)
  if (tag.startsWith('fLaC')) return 'flac'
  if (tag.startsWith('ID3') || (head[0]===255 && (head[1]&254)===250)) return 'mp3'
  if (tag.slice(4,8)==='ftyp') return 'm4a'
  if (tag.startsWith('OggS')) return 'ogg'
  if (tag.startsWith('RIFF')) return 'wav'
  if (head[0]===255 && (head[1]&246)===240) return 'aac'
  if (/flac/i.test(blob.type)) return null
  return /mpeg|mp3/i.test(blob.type)?'mp3':new URL(url).pathname.match(/\.(mp3|m4a|wav|ogg|aac)$/i)?.[1]
}
const downloadScope = new URL('./__download/',location.href)
let downloadWorker
async function prepareDownload(){
  if (!navigator.serviceWorker || !window.isSecureContext) return null
  try {
    const reg=await navigator.serviceWorker.register('./download-sw.js',{scope:downloadScope.href})
    if (reg.active?.state==='activated') return reg.active
    const sw=reg.installing || reg.waiting || reg.active
    return await new Promise(resolve=>{
      const timer=setTimeout(()=>resolve(null),4500)
      sw?.addEventListener('statechange',()=>{
        if(sw.state==='activated'){clearTimeout(timer);resolve(sw)}
      })
    })
  } catch { return null }
}
// Read the file progressively. Small ranges also fit the serverless media relay.
async function openAudio(url) {
  const controller=new AbortController()
  const stop=()=>{clearTimeout(timer);controller.abort()}
  let offset=0,total=0,reader,end,part=false,timer
  const arm=()=>{clearTimeout(timer);timer=setTimeout(stop,30000)}
  async function open(){
    arm()
    const r=await fetch(url,{headers:{Range:'bytes='+offset+'-'+(offset+2097151)},signal:controller.signal,credentials:'omit'})
    const type=r.headers.get('content-type')||''
    if(!r.body || !/^(audio\/|application\/octet-stream)/i.test(type)) throw Error('无效的音频响应')
    part=r.status===206
    if(part){
      const range=/^bytes (\d+)-(\d+)\/(\d+)$/i.exec(r.headers.get('content-range')||'')
      if(!range || +range[1]!==offset || +range[2]<offset || +range[2]>=+range[3] || (total && total!==+range[3])) throw Error('分段信息不完整')
      total=+range[3]
      end=+range[2]+1
    } else {
      if(offset || r.status!==200) throw Error('音源不可用')
      end=total=Number(r.headers.get('content-length'))||0
    }
    reader=r.body.getReader()
    clearTimeout(timer)
    return type
  }
  async function read(){
    for(;;){
      arm()
      const {value,done}=await reader.read()
      clearTimeout(timer)
      if(!done){
        offset+=value.byteLength
        if(end && offset>end) throw Error('分段大小异常')
        return value
      }
      if(end && offset!==end) throw Error('下载中断')
      if(!part || offset>=total) return null
      await open()
    }
  }
  try {
    const type=await open()
    const head=[]
    let size=0
    while(size<10){
      const chunk=await read()
      if(!chunk) throw Error('音频为空')
      head.push(chunk);size+=chunk.length
    }
    const ext=await audioFormat(new Blob(head,{type}),url)
    if(!ext) throw Error('无法识别格式')
    return {ext,total,read,stop,head,type}
  } catch(e){clearTimeout(timer);stop();throw e}
}
async function prepareHeader(file,t,data){
  const {head,read,type,ext}=file
  let size=head.reduce((n,b)=>n+b.length,0)
  if(['flac','mp3'].includes(ext)){
    // Only buffer metadata, plus at least one audio byte for the tag writer.
    let pos=ext==='flac'?4:0
    while(pos<5000000){
      const need=pos+(ext==='flac'?4:10)
      while(size<need){const b=await read();if(!b) break;head.push(b);size+=b.length}
      if(size<need) break
      const h=new Uint8Array(await new Blob(head).slice(pos,need).arrayBuffer())
      if(ext==='mp3') pos=h[0]===73?10+h.slice(6).reduce((a,b)=>a*128+b,0)+(h[3]===4 && h[5]&16?10:0):0
      else pos+=4+h[1]*65536+h[2]*256+h[3]
      if(pos>=5000000) break
      if(ext==='mp3'||h[0]&128){
        while(size<=pos){const b=await read();if(!b) break;head.push(b);size+=b.length}
        break
      }
    }
  }
  const raw=new Blob(head,{type})
  const out=await tagged(raw,ext,t,data).catch(()=>{toast('标签写入失败，将保留原始音频');return raw})
  if (!['mp3','flac'].includes(ext)) toast('当前格式暂不支持内嵌歌词和封面，将保留原始音频')
  file.size=file.total?file.total+out.size-raw.size:0
  file.first=new Uint8Array(await out.arrayBuffer())
  head.length=0
}
async function sendDownload(file,name,meter){
  let bytes=0
  async function next(){
    const b=file.first || await file.read()
    file.first=null
    if(b){
      bytes+=b.length
      meter.textContent='下载中 · '+(file.size?Math.floor(bytes*100/file.size)+'% · ':'')+(bytes/1048576).toFixed(1)+' MB'
    }
    return b
  }
  const sw=await downloadWorker
  if(sw){
    const id=crypto.randomUUID(), frame=document.createElement('iframe')
    frame.hidden=true
    const {port1,port2}=new MessageChannel()
    const started=await new Promise(resolve=>{
      const timeout=setTimeout(()=>{port1.close();frame.remove();resolve(false)},4500)
      port1.onmessage=async({data})=>{
        if(data==='ready'){
          frame.src=new URL(id,downloadScope).href
          document.body.append(frame)
        } else if(data==='pull'){
          clearTimeout(timeout)
          resolve(true)
          try{
            const b=await next()
            if(b){port1.postMessage(b);return}
            port1.postMessage('end')
          }catch{port1.postMessage('error');toast('下载中断，请重试')}
        } else if(data!=='cancel') return
        if(data==='ready') return
        file.stop()
        meter.remove()
        port1.close()
        setTimeout(()=>frame.remove(),30000)
      }
      try{sw.postMessage({id,name,size:file.size},[port2])}catch{clearTimeout(timeout);resolve(false)}
    })
    if(started) return
    port1.close()
    frame.remove()
  }
  // Older browsers can still show page-level byte progress.
  const chunks=[]
  for(;;){const b=await next();if(!b)break;chunks.push(b)}
  const link=document.createElement('a')
  link.download=name
  link.href=URL.createObjectURL(new Blob(chunks,{type:file.type}))
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
  file.stop()
  meter.remove()
}
async function downloadTrack(t,choice){
  if(!t || !providers[t.source]) return toast('当前没有可下载的歌曲')
  downloadWorker ||= prepareDownload()
  const meter=document.createElement('div')
  meter.className='downloadMeter'
  document.body.append(meter)
  let fallback,selected
  try{
    const prefer=levels[t.source] && !['hq','exhigh'].includes(choice)
    const options=prefer?[...new Set([choice,t.source==='qq'?'sq':'lossless',...levels[t.source].map(([v])=>v)])]:[choice]
    const seen=new Set()
    for(const yz of options){
      meter.textContent='正在获取音源 · '+yz.toUpperCase()
      const hit=playbackCache.get(playbackKey(t,yz))
      let data=hit?.until>Date.now()?await hit.promise.catch(()=>null):null
      if(!data?.urls?.length || data.preview || data.source!==t.source)
        data=await api('play',{...mediaParams(t),yz,download:'1'}).catch(()=>null)
      if(!data?.urls?.length || data.preview || data.source!==t.source) continue
      for(const url of candidates(data.urls)){
        if(seen.has(url)) continue
        seen.add(url)
        const file=await openAudio(url).catch(()=>null)
        if(!file) continue
        if(!prefer || file.ext==='flac'){selected={file,data};break}
        file.stop()
        fallback ||= {url,data}
        break
      }
      if(selected || (fallback && ['lossless','sq'].includes(yz))) break
    }
    if(!selected && fallback) selected={file:await openAudio(fallback.url),data:fallback.data}
    if(!selected) throw Error('没有可下载的完整音源')
    const {file,data}=selected
    meter.textContent='正在准备 '+file.ext.toUpperCase()+' · '+t.title
    await prepareHeader(file,t,data)
    const name=(t.title+' - '+t.artist).replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,140)+'.'+file.ext
    await sendDownload(file,name,meter)
  }catch(e){selected?.file.stop();meter.remove();toast(e.message || '下载失败')}
}
function songMenu(t) {
  selectedSong = t
  modal(
    t.title,
    '<div class="songmeta">' +
      cover(t) +
      '<span>' +
      escape([t.artist, t.album, providers[t.source]].filter(Boolean).join(' · ')) +
      '</span></div><div class="menu">' +
      (isNow() ? action('play',audio.paused?'play':'pause',audio.paused?'继续播放':'暂停播放','')+action('prev','prev','上一首','')+action('next','next','下一首','')+action('quality','wave','播放音质','') : '') +
      action('downloadSelected', 'down', '下载歌曲', '') +
      action('playNext', 'queue', '下一首播放', '') +
      action('addSong', 'plus', '加入歌单', '') +
      action('likeSelected', 'heart', favorites(t) ? '取消喜欢' : '我喜欢', '') +
      action('showComment', 'comment', '查看网易云热评', '') +
      action('versions', 'search', '搜索其他版本', '') +
      (reviewPath ? action('review', 'wave', 'AI 乐评', '') : '') +
      (providers[t.source]
        ? '<a rel="noopener noreferrer" target="_blank" href="' +
          escape(sourceLink(t)) +
          '">' +
          icon('link') +
          '在' +
          providers[t.source] +
          '打开</a>'
        : '') +
      (page === 'list' && lib.playlists[listIndex].tracks.some((s) => key(s) === key(t))
        ? action('removeSong', 'trash', '从此歌单移除', 'danger')
        : '') +
      (page === 'queue' && key(t) !== key(current)
        ? action('removeQueued', 'trash', '从队列移除', 'danger')
        : '') +
      '</div>',
  )
}
function addSong() {
  modal(
    '加入歌单',
    '<div class="menu">' +
      action('newWithSong', 'plus', '新建歌单', '') +
      lib.playlists.map((p, i) => action('append', 'note', p.name, '', 'data-index="' + i + '"')).join('') +
      '</div>',
  )
}
function findSimilar(t) {
  closeModal()
  $('query').value = t.title.slice(0, 100)
  startSearch()
}
function importDialog() {
  modal(
    '导入歌单',
    '<form id="parseForm"><label>歌单分享链接或数字 ID<textarea id="link" placeholder="粘贴网易云、QQ 音乐或酷我音乐的歌单分享内容" rows="3" required maxlength="2048"></textarea></label><label>数字 ID 所属平台<select id="platform">' +
      Object.entries(providers)
        .filter(([s]) => s !== 'kugou')
        .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
        .join('') +
      '</select></label><input id="customName" maxlength="60" placeholder="歌单名称（可选）"><small id="importStatus" role="status">粘贴链接时会自动识别平台。</small><button class="pill primary" id="parseBtn">解析歌单</button></form>' +
      action('pickFile', 'import', '从 JSON 备份导入', 'plain'),
    'import',
  )
  $('link').oninput = () => {
    const text = $('link').value.trim()
    const kind = /qq\.com|qq\.cn/i.test(text)
      ? 'qq'
      : /kuwo\.cn/i.test(text)
        ? 'kuwo'
        : /163\.com|163cn\.tv/i.test(text)
          ? 'netease'
          : ''
    if (kind) $('platform').value = kind
    $('platform').disabled = !!kind
    $('importStatus').textContent = kind ? '已识别为' + providers[kind] + '歌单' : '纯数字 ID 请手动选择平台'
  }
}
let parsedList
async function parsePlaylist() {
  const n = ++importSerial
  let link = $('link').value.trim()
  const source = $('platform').value,
    custom = $('customName').value.trim()
  if (!link) return
  if (source === 'qq') {
    const shared = link.match(/https?:\/\/[^\s<>"“”]+/i)?.[0]
    if (shared) {
      try {
        const u = new URL(shared.replace(/[，。；、）]+$/, ''))
        if (/(^|\.)qq\.(com|cn)$/i.test(u.hostname)) {
          const id = u.searchParams.get('disstid') || u.searchParams.get('dissid') || u.searchParams.get('playlistId') || (/\/(?:playlist\.html|playlist|playsquare)(?:\/|$)/i.test(u.pathname) ? u.searchParams.get('id') : null) || u.pathname.match(/\/(?:playlist|playsquare)\/(\d+)/i)?.[1]
          link = id && /^\d+$/.test(id) ? id : u.href
        }
      } catch {}
    }
  }
  $('parseBtn').disabled = true
  $('parseBtn').textContent = '解析中…'
  $('importStatus').textContent = '正在读取公开歌单，请稍候'
  try {
    const p = await api('playlist', { link, source })
    if (n !== importSerial) return
    if (!Array.isArray(p?.tracks) || !p.tracks.length) throw Error('未读取到歌曲，请确认歌单公开且链接或 ID 正确。QQ 分享短链接失败时可尝试完整链接或数字 ID。')
    const match = lib.playlists.find((t) => t.originId === p.id && t.originPlatform === p.source)
    parsedList = {
      id: match?.id || crypto.randomUUID(),
      originId: p.id,
      originPlatform: p.source,
      name: custom || match?.name || p.name,
      tracks: p.tracks,
    }
    modal(
      '确认导入',
      '<h3>' +
        escape(parsedList.name) +
        '</h3><p>' +
        providers[p.source] +
        ' · 已读取 ' +
        p.tracks.length +
        ' 首' +
        (p.partial ? '，歌单标注 ' + p.total + ' 首。部分歌曲暂时无法读取。' : '') +
        '</p>' +
        (match ? '<p>将合并到已有歌单并保留原有歌曲。</p>' : '') +
        '<div class="preview">' +
        p.tracks
          .slice(0, 5)
          .map((t) => '<div>' + cover(t) + '<span>' + escape(t.title + ' · ' + t.artist) + '</span></div>')
          .join('') +
        '</div>' +
        action('confirmImport', 'check', '确认导入', 'pill primary'),
      'preview',
    )
  } catch (e) {
    if (n !== importSerial) return
    $('importStatus').textContent = e.message
    $('parseBtn').textContent = '重新解析'
    $('parseBtn').disabled = false
  }
}
function importList(p) {
  const next = merge(lib, { playlists: [p] })
  if (!save(next)) return
  listIndex = lib.playlists.findIndex((t) => t.id === p.id)
  go('list')
  toast('已保存「' + p.name + '」')
}
function exportFile(only = false) {
  const data = only ? { version: 3, playlists: [lib.playlists[listIndex]] } : lib
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  a.download = 'Nie-Music-' + (only ? 'playlist' : 'library') + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}
$('file').onchange = async (e) => {
  const f = e.target.files[0]
  e.target.value = ''
  if (!f) return
  try {
    if (f.size > 12 * 1024 * 1024) throw Error('请选择 12 MB 以内的 JSON 备份')
    const next = merge(lib, JSON.parse(await f.text()))
    if (save(next)) {
      go('library')
      toast('音乐库已合并，重复歌曲已跳过')
    }
  } catch (e) {
    $('importStatus').textContent = e instanceof SyntaxError ? '文件不是有效的 JSON' : e.message
  }
}
function settings() {
  modal(
    '设置',
    '<div class="menu">' +
      action('import', 'import', '导入歌单', '') +
      action('export', 'library', '导出收藏和歌单', '') +
      action('shortcut', 'queue', '键盘快捷键', '') +
      action(
        'contrast',
        'wave',
        document.body.classList.contains('contrast') ? '恢复透明效果' : '减少透明效果',
        '',
      ) +
      '<a class="settingsAuthor" href="https://xiaolnne.shop/profile/" target="_blank" rel="noopener noreferrer">关于作者 <span aria-hidden="true">↗</span></a></div><p>收藏、历史和歌单保存在当前浏览器中。更换设备前请导出备份。</p><small>Nie Music · 5.0</small>',
  )
}
function searchUI() {
  const text = $('query').value.trim()
  $('searchClear').hidden = !text
  $('searchBox').querySelector('kbd').hidden = !!text
}
function qqMidFromInput(text) {
  return (
    text.match(/^mid\s*[:=：]\s*([a-zA-Z0-9]{6,32})$/i)?.[1] ||
    text.match(
      /^https?:\/\/y\.qq\.com\/(?:n\/ryqq\/songDetail\/|n\/yqq\/song\/)([a-zA-Z0-9]{6,32})(?:\.html|[?#/]|$)/i,
    )?.[1] ||
    text.match(/^00[A-Za-z0-9]{12}$/)?.[0] ||
    ''
  )
}
function startSearch() {
  const text = $('query').value.trim()
  if (!text) {
    $('query').focus()
    return
  }
  const mid = qqMidFromInput(text)
  directMid = mid
  if (mid) {
    $('query').blur()
    searchUI()
    query = mid
    tab = 'qq'
    go('search', { keep: true })
    return
  }
  if (/https?:\/\//.test(text)) {
    importDialog()
    $('link').value = text
    $('link').oninput()
    return
  }
  $('query').blur()
  searchUI()
  query = text
  go('search')
}
document.addEventListener('submit', (e) => {
  e.preventDefault()
  if (e.target.id === 'searchBox') startSearch()
  if (e.target.id === 'nameForm') saveName()
  if (e.target.id === 'parseForm') parsePlaylist()
})
$('query').oninput = searchUI
$('modal').onclose = () => {
  importSerial++
}
$('modal').onclick = (e) => {
  if (e.target === $('modal')) closeModal()
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button')
  if (!b) return
  const d = b.dataset,
    a = d.act,
    row = b.closest('[data-row]'),
    i = row ? +row.dataset.row : 0
  if (d.quote) return newQuote(d.quote)
  if (a === 'quotes') return quotes()
  if (a === 'newQuote') return newQuote()
  if (a === 'hideDuck') return foldDuck(true)
  if (a === 'exitDuck') return stopDuck(true)
  if (a === 'quality') return qualityMenu()
  if ($('modal').open && ['play','next','prev'].includes(a)) closeModal()
  if (a === 'setQuality') return changeQuality(d.source,d.quality)
  if (a === 'pickAudio') {
    for (const tile of all('#modal .soundTile')) tile.setAttribute('aria-pressed',String(tile===b))
    return
  }
  if (a === 'saveAudio') {
    const choice=$('modal').querySelector('.soundTile[aria-pressed=true]').dataset.quality
    closeModal()
    return downloadTrack(downloadSong,choice)
  }
  if (a === 'downloadCurrent') return qualityMenu(current,true)
  if (a === 'downloadSelected') {closeModal();return qualityMenu(selectedSong,true)}
  if (a === 'duck') return singDuck()
  if (a === 'radar') return playRadar()
  if (d.page) return go(d.page)
  if (d.list !== undefined) {
    listIndex = +d.list
    return go('list')
  }
  if (a === 'rotateHot') return rotateHot()
  if (d.hot) return openHot(d.hot, a === 'hotPlay')
  if (a === 'saveHot') return saveHot()
  if (d.slide !== undefined) {
    bannerIndex = +d.slide
    return hero()
  }
  if (d.source) {
    if (page === 'search' && tab === d.source) return
    tab = d.source
    batchIndex = 0
    chartTab = 'hot'
    return renderPage()
  }
  if (d.chart) {
    chartTab = d.chart
    return renderPage()
  }
  if (d.time !== undefined) {
    scrollUntil = 0
    if (!Number.isFinite(audio.duration)) {
      const song = key(current),
        time = +d.time
      if (!isBusy) toggle()
      audio.addEventListener(
        'loadedmetadata',
        () => {
          if (song === key(current)) seek(time)
        },
        { once: true },
      )
    } else {
      seek(+d.time)
      if (audio.paused && !isBusy) toggle()
    }
    return
  }
  switch (a) {
    case 'searchClear':
      $('query').value = ''
      searchUI()
      if (page === 'search') go('home')
      else $('query').focus()
      break
    case 'fullscreen':
      try {
        if (document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
      } catch {
        toast('浏览器暂不支持全屏')
      }
      break
    case 'play':
      toggle()
      break
    case 'prev':
      switchTrack(-1)
      break
    case 'next':
      switchTrack(1)
      break
    case 'now':
      if (duckSession) return foldDuck(!$('duckPanel').hidden)
      isNow() ? hideNow() : showNow()
      break
    case 'queue':
      go('queue')
      break
    case 'track':
      if (!duckSession && page === 'queue' && i === index) toggle()
      else playAt(activeList, i)
      break
    case 'playAll':
      playCollection(activeList)
      break
    case 'randomAll':
      changeMode('shuffle')
      playAt(activeList, Math.floor(Math.random() * activeList.length))
      break
    case 'fav':
      if (duckSession) return stopDuck(true)
      like(current)
      break
    case 'rowFav':
      like(activeList[i])
      break
    case 'mute':
      setVolume(audio.volume > 0 ? 0 : read('nie-last-volume', 75))
      break
    case 'shuffle':
      changeMode(mode === 'shuffle' ? 'list' : 'shuffle')
      break
    case 'repeat':
      changeMode(mode === 'list' ? 'single' : mode === 'single' ? 'normal' : 'list')
      break
    case 'refresh':
      if (page === 'home') {
        batchIndex++
        if (tab === 'netease') showRecommended()
        else if (chartCache[tab + chartTab]) loadChart(drawToken)
        else renderPage()
      } else {
        if (page === 'chart') {
          delete chartCache[tab + chartTab]
          loadChart(drawToken, true)
          break
        }
        renderPage()
      }
      break
    case 'loadMore':
      loadSearch(drawToken, true)
      break
    case 'commentPlay':
      if(key(currentComment)===key(current)) { if(audio.paused && !isBusy) toggle() }
      else playAt(unique([currentComment, ...selection]))
      break
    case 'changeComment':
      currentComment = current
      renderPage()
      break
    case 'settings':
      settings()
      break
    case 'shortcut':
      modal(
        '键盘快捷键',
        '<div class="keys">' +
          Object.entries({
            Space: '播放或暂停',
            'P / N': '上一首或下一首',
            '← / →': '快退或快进 5 秒',
            '↑ / ↓': '调整音量',
            F: '喜欢歌曲',
            M: '静音',
            L: '同步歌词',
            '/': '搜索',
            Esc: '返回',
          })
            .map(([key, v]) => '<div><kbd>' + key + '</kbd>' + v + '</div>')
            .join('') +
          '</div>',
      )
      break
    case 'contrast':
      pin('nie-contrast', document.body.classList.toggle('contrast'))
      settings()
      break
    case 'close':
      closeModal()
      break
    case 'more':
      songMenu(activeList[i])
      break
    case 'moreCurrent':
      songMenu(current)
      break
    case 'likeSelected':
      like(selectedSong)
      closeModal()
      break
    case 'alternate': {
      const t = alternatives[+d.index]
      if (!t) return
      closeModal()
      const list = [...queues]
      list[index] = t
      return playAt(list, index)
    }
    case 'versions':
      findSimilar(selectedSong)
      break
    case 'showComment': {
      const t = selectedSong
      closeModal()
      if (t.source === 'netease') return go('comment', { track: t })
      const before = drawToken
      toast('正在匹配网易云歌曲…')
      const match = await matchingNet(t).catch(() => null)
      if (before === drawToken) {
        if (match) go('comment', { track: match })
        else toast('没有找到相同的网易云版本')
      }
      break
    }
    case 'playNext': {
      if (key(selectedSong) === key(current)) {
        closeModal()
        return toast('这首歌已是当前曲目')
      }
      queues = queues.filter((t) => key(t) !== key(selectedSong))
      index = queues.findIndex((t) => key(t) === key(current))
      queues.splice(index + 1, 0, selectedSong)
      if (mode === 'shuffle' || mode === 'single') changeMode('list')
      closeModal()
      if (page === 'queue') renderPage()
      toast('已设为下一首')
      break
    }
    case 'review':
      review(selectedSong)
      break
    case 'addSong':
      addSong()
      break
    case 'newWithSong':
      nameModal('newWithSong')
      break
    case 'append':
      addTracks(+d.index, [selectedSong])
      break
    case 'removeSong':
      lib.playlists[listIndex].tracks = lib.playlists[listIndex].tracks.filter(
        (s) => key(s) !== key(selectedSong),
      )
      save()
      go('list')
      break
    case 'removeQueued':
      queues = queues.filter((t) => key(t) !== key(selectedSong))
      index = queues.findIndex((t) => key(t) === key(current))
      go('queue')
      break
    case 'create':
      nameModal('new')
      break
    case 'rename':
      nameModal('rename')
      break
    case 'delete':
      modal(
        '删除歌单',
        '<p>确定删除「' +
          escape(lib.playlists[listIndex].name) +
          '」吗？</p>' +
          action('confirmDelete', 'trash', '确认删除', 'pill primary'),
      )
      break
    case 'confirmDelete':
      lib.playlists.splice(listIndex, 1)
      save()
      go('library')
      break
    case 'clear':
      modal(
        page === 'queue' ? '保留当前歌曲并清空队列？' : '清空最近播放记录？',
        action('confirmClear', 'trash', '确认清空', 'pill primary'),
      )
      break
    case 'confirmClear':
      if (page === 'queue') {
        queues = [current]
        index = 0
      } else {
        historyList = []
        pin('nie-recent', [])
      }
      closeModal()
      renderPage()
      break
    case 'import':
      importDialog()
      break
    case 'export':
      exportFile()
      break
    case 'exportList':
      exportFile(true)
      break
    case 'pickFile':
      $('file').click()
      break
    case 'confirmImport':
      importList(parsedList)
      break
    case 'focusLyrics':
      toggleFocus()
      break
    case 'artToggle':
      if (window.matchMedia('(max-width:680px)').matches && lyricList.length) {
        $('now').classList.toggle('showArt')
        lineIndex = -1
        progress()
      } else if (lyricList.length) toggleFocus()
      else songMenu(current)
      break
    case 'reloadLyric':
      loadLyrics(true)
      break
    case 'script':
    case 'translate':
    case 'smaller':
    case 'larger':
      lyricTool(a)
      break
  }
})
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || $('modal').open) return
  if (e.key === 'Escape') {
    if (duckSession && !$('duckPanel').hidden) foldDuck(true)
    else if (isNow()) hideNow()
    else if (page === 'search') go('home')
    else $('query').blur()
    return
  }
  if (e.target.closest('input,textarea,select,[contenteditable=true]')) return
  const k = e.key.toLowerCase()
  const fn = {
    ' ': toggle,
    n: () => switchTrack(1),
    p: () => switchTrack(-1),
    f: () => (duckSession ? foldDuck(false) : like(current)),
    m: () => setVolume(audio.volume ? 0 : read('nie-last-volume', 75)),
    l: () => (duckSession ? foldDuck(!$('duckPanel').hidden) : isNow() ? hideNow() : showNow()),
    '/': () => {
      hideNow()
      $('query').focus()
    },
    arrowleft: () => seek(activeMedia().currentTime - 5),
    arrowright: () => seek(activeMedia().currentTime + 5),
    arrowup: () => setVolume(audio.volume * 100 + 5),
    arrowdown: () => setVolume(audio.volume * 100 - 5),
  }[k]
  if (typeof fn === 'function') {
    e.preventDefault()
    fn()
  }
})
if (read('nie-contrast', false)) document.body.classList.add('contrast')
setVolume(read('nie-volume', 75))
renderSide()
renderPage()
updateTrack()
refreshPopular()

function toggleFocus() {
  $('now').classList.toggle('focused')
  pin('nie-focus', $('now').classList.contains('focused'))
  scrollUntil = 0
  centerLyric(true)
}
function foldDuck(hide) {
  $('duckPanel').hidden = hide
  if (!hide) $('scroll').scrollTop = 0
}
function paintDuck() {
  const d = duckSession.data
  const title = d?.title && d.title !== '唱鸭' ? d.title : d?.video ? '随机唱鸭 · 清唱视频' : '随机唱鸭'
  const artist = d?.artist || '正在寻找一段清唱…'
  const cover = d?.cover || imgRoot + 'moonsea.webp'
  $('trackName').textContent = title
  $('by').textContent = artist
  $('detail').title = title + ' · ' + artist + ' · 展开或收起唱鸭'
  $('art').src = cover
  $('singerPhoto').src = cover
  $('singer').textContent = artist
  $('clipType').textContent = d ? (d.video ? '清唱视频' : '清唱音频') : '正在加载'
  $('fav').innerHTML = icon('close')
  $('fav').classList.remove('liked')
  $('fav').title = '返回音乐'
  $('fav').setAttribute('aria-label', '返回音乐')
  all('.currentRow').forEach((el) => el.classList.remove('currentRow'))
  if ('mediaSession' in navigator && window.MediaMetadata)
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist,
      album: '随机唱鸭',
      artwork: [{ src: new URL(cover, location.href).href }],
    })
  updateControls()
}
function releaseClip(media) {
  media.onplaying =
    media.onpause =
    media.ontimeupdate =
    media.onloadedmetadata =
    media.ondurationchange =
      null
  media.onerror = media.onended = media.onvolumechange = null
  media.pause()
  media.removeAttribute('src')
  media.load()
  if (media.tagName === 'VIDEO') media.hidden = true
}
function stopDuck(restore = false) {
  const old = duckSession
  if (!old) return
  duckSession = null
  old.controller.abort()
  releaseClip(old.media)
  $('stage').classList.remove('video', 'started')
  foldDuck(true)
  document.body.classList.remove('duckActive')
  isBusy = false
  updateTrack()
  if (restore && old.resume && audio.src) audio.play().catch(() => toast('点播放继续听歌'))
}
function bindClip(s, clip) {
  const media = clip.video ? $('clip') : $('duckAudio')
  s.media = media
  s.data.video = clip.video
  const active = () => duckSession === s && s.media === media
  $('stage').classList.toggle('video', clip.video)
  $('clip').hidden = !clip.video
  if (clip.video) {
    media.controls = true
    media.playsInline = true
    media.poster = s.data.cover || ''
  }
  try {
    media.volume = audio.volume
  } catch {}
  media.muted = audio.muted
  paintDuck()
  media.onplaying = () => {
    if (!active()) return
    isBusy = false
    $('stage').classList.add('started')
    updateControls()
  }
  media.onpause = () => {
    if (!active()) return
    $('stage').classList.remove('started')
    updateControls()
  }
  media.ontimeupdate =
    media.onloadedmetadata =
    media.ondurationchange =
      () => {
        if (active()) progress()
      }
  media.onvolumechange = () => {
    if (active() && (media.volume !== audio.volume || media.muted !== audio.muted))
      setVolume(media.muted ? 0 : Math.round(media.volume * 100))
  }
  media.onended = () => {
    if (!active()) return
    if (mode === 'single') return toggle()
    if (mode === 'normal') return stopDuck(true)
    return singDuck(0, $('duckPanel').hidden)
  }
  return media
}
const recentClips=[]
const clipKey=c=>{
  const u=new URL(c.url)
  return u.pathname==='/' ? u.origin+u.search : u.pathname
}
async function freshDuck(signal) {
  for (let attempt=0;attempt<4;attempt++) {
    const next=await api('duck',{nonce:crypto.randomUUID()},signal)
    if (signal.aborted) return
    const clips=next.clips?.length?next.clips:[next]
    if (!clips.some(c=>recentClips.includes(clipKey(c)))) return next
  }
}
async function singDuck(retry = 0, folded = false) {
  cancelRadar()
  const resume = duckSession?.resume ?? (!audio.paused && !isBusy)
  if (duckSession) stopDuck(false)
  if (isBusy) {
    radioState(false)
    stopLoad()
  }
  if (isNow()) hideNow()
  playID++
  playController?.abort()
  audio.pause()
  const s = (duckSession = { resume, controller: new AbortController(), media: $('duckAudio'), data: null })
  const alive = () => s === duckSession && !s.controller.signal.aborted
  $('duckWave').innerHTML = Array.from(
    { length: 23 },
    (_, i) =>
      '<i style="--v:' +
      Math.round(10 + 22 * Math.pow(Math.sin(i * 0.51), 2)) +
      'px;--n:' +
      i * 61 +
      'ms"></i>',
  ).join('')
  document.body.classList.add('duckActive')
  foldDuck(folded)
  isBusy = true
  paintDuck()
  const fail = (e) => {
    if (!alive()) return
    if (!retry) return singDuck(1, $('duckPanel').hidden)
    stopDuck(true)
    toast(e?.message || '唱鸭媒体已失效，点击随机唱鸭可再换一段')
  }
  try {
    const data=await freshDuck(s.controller.signal)
    if (!alive()) return
    if (!data) {stopDuck(true);return toast('唱鸭暂时只返回重复内容，请稍后再试')}
    s.data = data
    for (const clip of data.clips?.length ? data.clips : [data]) {
      if (!alive()) return
      const media = bindClip(s, clip)
      const state = await startMedia(media, [clip.url], alive)
      if (!alive()) return
      if (state === 'failed') {
        releaseClip(media)
        continue
      }
      recentClips.unshift(...(data.clips?.length?data.clips:[data]).map(clipKey))
      recentClips.splice(12)
      media.onerror = () => fail()
      isBusy = false
      updateControls()
      if (state === 'gesture') toast('轻点底部播放键，听这段清唱')
      return
    }
    fail()
  } catch (e) {
    fail(e)
  }
}
if (matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches) {
  let frame = 0,
    previous
  document.addEventListener(
    'pointermove',
    (e) => {
      const target = e.target.closest('.glass,.duckBtn')
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (previous && target !== previous) {
          previous.style.removeProperty('--gx')
          previous.style.removeProperty('--gy')
        }
        previous = target
        if (!target) return
        const r = target.getBoundingClientRect()
        target.style.setProperty('--gx', e.clientX - r.left + 'px')
        target.style.setProperty('--gy', e.clientY - r.top + 'px')
      })
    },
    { passive: true },
  )
}
