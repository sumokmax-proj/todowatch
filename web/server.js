import express from 'express'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PORT = parseInt(process.env.PORT || '3200', 10)
const DIST = join(__dirname, 'dist')

const app = express()

/* ── Security headers ── */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.anthropic.com;"
  )
  next()
})

/* ── API: 유튜브 영상 정보 + 자막 URL 조회 ── */
// 웹앱에서 직접 youtube.com 접근 시 CORS 차단 → 서버가 대신 요청
app.get('/api/transcript', async (req, res) => {
  const { v: videoId } = req.query
  if (!videoId) return res.status(400).json({ error: 'videoId(v) required' })

  try {
    const ytRes = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.8',
      },
    })

    if (!ytRes.ok) throw new Error(`YouTube fetch failed: ${ytRes.status}`)

    const html = await ytRes.text()

    // ytInitialPlayerResponse JSON 추출
    const match = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});\s*(?:var|const|let|window)/)
    if (!match) throw new Error('ytInitialPlayerResponse not found')

    const playerResponse = JSON.parse(match[1])
    const vd = playerResponse?.videoDetails
    const tracks = playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks || []

    // 자막 우선순위: 한국어 > 영어 > 첫 번째
    const track =
      tracks.find(t => t.languageCode === 'ko') ||
      tracks.find(t => t.languageCode === 'en') ||
      tracks[0]

    res.json({
      videoId,
      title: vd?.title || '',
      author: vd?.author || '',
      captionUrl: track?.baseUrl || null,
      hasCaption: tracks.length > 0,
    })
  } catch (e) {
    console.error('[transcript]', e.message)
    res.status(500).json({ error: e.message })
  }
})

/* ── API: 자막 XML 프록시 (CORS 우회) ── */
app.get('/api/caption', async (req, res) => {
  const { url } = req.query
  if (!url) return res.status(400).json({ error: 'url required' })

  // 허용된 도메인만 프록시 (보안)
  if (!url.startsWith('https://www.youtube.com/') && !url.startsWith('https://youtube.com/')) {
    return res.status(403).json({ error: 'Forbidden domain' })
  }

  try {
    const r = await fetch(url)
    const xml = await r.text()
    res.type('text/xml').send(xml)
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

/* ── Health check ── */
app.get('/health', (req, res) =>
  res.json({ status: 'ok', port: PORT, ts: new Date().toISOString() })
)

/* ── Static (빌드 결과물) ── */
app.use(express.static(DIST, { maxAge: '1h', index: false }))
app.get('*', (req, res) => res.sendFile(join(DIST, 'index.html')))

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n📋 TodoWatch 웹 서버 시작`)
  console.log(`   Local  : http://localhost:${PORT}`)
  console.log(`   Network: http://0.0.0.0:${PORT}\n`)
})
