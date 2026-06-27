import { parseTranscriptXml } from '../shared/transcript.js'
import { buildPrompt, callClaude } from '../shared/claude.js'

const $ = id => document.getElementById(id)

let currentResult = ''
let currentVideoInfo = null

// ── 초기화 ──────────────────────────────────────────
async function init() {
  const { apiKey } = await chrome.storage.local.get('apiKey')
  if (apiKey) $('api-key-input').value = apiKey
  else showSettings()

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const isYouTube = tab?.url?.includes('youtube.com/watch')

  if (!isYouTube) { show('not-youtube'); return }

  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'MAIN',
      func: () => {
        const r = window.ytInitialPlayerResponse
        const vd = r?.videoDetails
        const tracks = r?.captions?.playerCaptionsTracklistRenderer?.captionTracks || []
        const track =
          tracks.find(t => t.languageCode === 'ko') ||
          tracks.find(t => t.languageCode === 'en') ||
          tracks[0]
        return {
          title: vd?.title || document.title,
          author: vd?.author || '',
          videoId: vd?.videoId || '',
          captionUrl: track?.baseUrl || null,
          hasCaption: tracks.length > 0,
        }
      },
    })

    currentVideoInfo = result
    $('video-title').textContent = result.title
    $('video-author').textContent = result.author
    show('main-panel')
  } catch {
    show('not-youtube')
  }
}

// ── 요약 실행 ────────────────────────────────────────
async function summarize() {
  const { apiKey } = await chrome.storage.local.get('apiKey')
  if (!apiKey) { showSettings(); return }

  if (!currentVideoInfo?.hasCaption) {
    showError('이 영상에는 자막이 없습니다.\n자막이 있는 영상에서만 요약 가능합니다.')
    return
  }

  hide('main-panel')
  show('loading')

  try {
    setLoading('자막 가져오는 중...')
    const res = await fetch(currentVideoInfo.captionUrl)
    if (!res.ok) throw new Error('자막을 가져올 수 없습니다.')
    const xml = await res.text()
    const transcript = parseTranscriptXml(xml)
    if (!transcript) throw new Error('자막 내용이 비어있습니다.')

    setLoading('AI 요약 중...')
    const prompt = buildPrompt(currentVideoInfo, transcript)
    const markdown = await callClaude(apiKey, prompt)

    currentResult = markdown
    $('result-text').textContent = markdown
    hide('loading')
    show('result-panel')
  } catch (e) {
    hide('loading')
    showError(e.message)
  }
}

// ── UI 헬퍼 ─────────────────────────────────────────
function show(id) { $(id)?.classList.remove('hidden') }
function hide(id) { $(id)?.classList.add('hidden') }
function setLoading(msg) { $('loading-msg').textContent = msg }
function showSettings() { $('settings-panel')?.classList.remove('hidden') }
function showError(msg) { $('error-msg').textContent = msg; show('error-panel') }

// ── 이벤트 ──────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  init()

  $('btn-settings').addEventListener('click', () =>
    $('settings-panel').classList.toggle('hidden'))

  $('btn-save-key').addEventListener('click', async () => {
    const key = $('api-key-input').value.trim()
    if (!key) return
    await chrome.storage.local.set({ apiKey: key })
    hide('settings-panel')
  })

  $('api-key-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') $('btn-save-key').click()
  })

  $('btn-summarize').addEventListener('click', summarize)

  $('btn-copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(currentResult)
    $('btn-copy').textContent = '✅ 복사됨!'
    $('btn-copy').classList.add('copied')
    setTimeout(() => {
      $('btn-copy').textContent = '📋 마크다운 복사'
      $('btn-copy').classList.remove('copied')
    }, 2000)
  })

  $('btn-reset').addEventListener('click', () => {
    hide('result-panel'); hide('error-panel'); show('main-panel')
    currentResult = ''
  })

  $('btn-retry').addEventListener('click', () => {
    hide('error-panel'); summarize()
  })
})
