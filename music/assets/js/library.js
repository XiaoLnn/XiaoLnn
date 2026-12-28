export const primary = { netease: '网易云音乐', qq: 'QQ 音乐', kugou: '酷狗音乐' }
export const providers = { ...primary, kuwo: '酷我音乐' }
export const key = (t) => t.source + '-' + t.id
export const unique = (a) => [...new Map(a.filter(Boolean).map((t) => [key(t), t])).values()]
export const empty = () => ({ version: 3, favorites: [], playlists: [] })
function safeImage(value) {
  try {
    const u = new URL(value)
    return ['http:', 'https:'].includes(u.protocol) ? u.href.replace(/^http:/, 'https:') : ''
  } catch {
    return ''
  }
}
export function restore(t) {
  if (!t || typeof t !== 'object' || !t.title) return null
  const source = Object.hasOwn(providers, t.source) ? t.source : 'legacy'
  const id = String(
    (source === 'qq' ? t.songMid || t.qqId : t.songid) ||
      t.id ||
      t.uid?.replace(/^(netease|qq|kugou|kuwo|joox)-/, '') ||
      '',
  )
  if (!id) return null
  return {
    source,
    id: id.slice(0, 96),
    title: String(t.title).slice(0, 400),
    artist: String(t.artist || '').slice(0, 300),
    album: String(t.album || '').slice(0, 400),
    cover: safeImage(t.cover),
    ...(typeof t.lookup === 'string' && Number.isInteger(t.position) && t.position > 0 && t.position <= 50
      ? { lookup: t.lookup.slice(0, 100), position: t.position }
      : {}),
    ...(source === 'kugou' && /^[a-z0-9]{3,32}$/i.test(t.pageId || '') ? { pageId: t.pageId } : {}),
    duration: Math.max(0, Number(t.duration) || 0),
  }
}
export function merge(base, data) {
  if (!Array.isArray(data?.favorites) && !Array.isArray(data?.playlists) && !Array.isArray(data?.tracks))
    throw Error('文件格式不正确，请使用 Nie Music 导出的 JSON')
  const list = structuredClone(base)
  const read = (tracks) => (Array.isArray(tracks) ? tracks.map(restore).filter(Boolean) : [])
  list.favorites = unique([...list.favorites, ...read(data.favorites)])
  for (const pl of Array.isArray(data.playlists) ? data.playlists : [data]) {
    if (!pl || !Array.isArray(pl.tracks)) continue
    const id = String(pl.id || crypto.randomUUID()),
      name = String(pl.name || '导入的歌单').slice(0, 100)
    const originPlatform = Object.hasOwn(providers, pl.originPlatform) ? pl.originPlatform : ''
    const originId = String(pl.originId || '')
    let target = list.playlists.find(
      (p) =>
        p.id === id ||
        (originPlatform && originId && p.originPlatform === originPlatform && p.originId === originId),
    )
    if (!target) {
      target = { id, name, originPlatform, originId, tracks: [] }
      list.playlists.push(target)
    }
    target.tracks = unique([...target.tracks, ...read(pl.tracks)])
  }
  return list
}
export const mixes = [
  {
    name: '落日漫游',
    img: 'dusk',
    text: '让海风和晚霞，陪你听首歌',
    order: [0, 4, 1, 6, 3, 11, 5, 2, 9, 7, 8, 14],
  },
  { name: '午夜公路', img: 'night', text: '霓虹灯下，夜色正好', order: [2, 12, 8, 10, 18, 16, 6, 21, 9, 17] },
  {
    name: '夏日来信',
    img: 'summer',
    text: '搭上慢车，听风吹过稻田',
    order: [1, 11, 7, 4, 13, 20, 14, 22, 0, 15],
  },
]
export function parseLRC(raw) {
  const lines = [],
    offset = Number(String(raw).match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0) / 1000
  for (const line of String(raw || '').split(/\r?\n/)) {
    const text = line.replace(/\[[^\]]+\]/g, '').trim()
    if (!text) continue
    for (const m of line.matchAll(/\[(\d+):(\d{1,2})(?:[.:](\d+))?\]/g)) {
      lines.push({ time: Number(m[1]) * 60 + Number(m[2]) + Number('0.' + (m[3] || 0)) - offset, text })
    }
  }
  return lines.sort((a, b) => a.time - b.time)
}
