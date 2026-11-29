// Normalises an X / Twitter link (profile, post, community). Returns '' when empty, null when it is not an X link.
export function xLink(v) {
  v = String(v || '').trim()
  if (!v) return ''
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v
  try {
    const u = new URL(v)
    const h = u.hostname.toLowerCase().replace(/^(www|mobile|m)\./, '')
    const path = u.pathname.replace(/\/+$/, '')
    if ((h === 'x.com' || h === 'twitter.com') && /^\/[A-Za-z0-9_]/.test(path)) return ('https://x.com' + path).slice(0, 200)
  } catch {}
  return null
}
