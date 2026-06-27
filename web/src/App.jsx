import { useState, useRef, useEffect } from 'react'
import { extractVideoId, parseTranscriptXml } from '@shared/transcript.js'
import { buildPrompt, callClaude } from '@shared/claude.js'

const STORAGE_KEY = 'todowatch_api_key'

// 상태 타입
const STATE = {
  IDLE: 'idle',
  LOADING: 'loading',
  RESULT: 'result',
  ERROR: 'error',
}

export default function App() {
  const [url, setUrl] = useState('')
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(STORAGE_KEY) || '')
  const [showKey, setShowKey] = useState(false)
  const [state, setState] = useState(STATE.IDLE)
  const [loadingMsg, setLoadingMsg] = useState('')
  const [result, setResult] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [copied, setCopied] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  const saveApiKey = (val) => {
    setApiKey(val)
    localStorage.setItem(STORAGE_KEY, val)
  }

  const isYouTubeUrl = (s) => !!extractVideoId(s)

  const summarize = async () => {
    if (!apiKey.trim()) { setShowKey(true); return }

    const videoId = extractVideoId(url.trim())
    if (!videoId) return

    setState(STATE.LOADING)
    setLoadingMsg('영상 정보 가져오는 중...')

    try {
      // 1. 서버 프록시로 자막 가져오기
      setLoadingMsg('자막 가져오는 중...')
      const proxyRes = await fetch(`/api/transcript?v=${videoId}`)
      if (!proxyRes.ok) {
        const err = await proxyRes.json().catch(() => ({}))
        throw new Error(err.error || '자막을 가져올 수 없습니다.')
      }

      const { captionUrl, title, author } = await proxyRes.json()

      if (!captionUrl) {
        throw new Error('이 영상에는 자막이 없습니다.\n자막이 있는 영상에서만 요약 가능합니다.')
      }

      // 2. 자막 XML fetch (프록시 통해서)
      const xmlRes = await fetch(`/api/caption?url=${encodeURIComponent(captionUrl)}`)
      if (!xmlRes.ok) throw new Error('자막 내용을 가져올 수 없습니다.')
      const xml = await xmlRes.text()
      const transcript = parseTranscriptXml(xml)

      if (!transcript) throw new Error('자막 내용이 비어있습니다.')

      // 3. Claude 요약
      setLoadingMsg('AI 요약 중...')
      const prompt = buildPrompt({ videoId, title, author }, transcript)
      const markdown = await callClaude(apiKey, prompt)

      setResult(markdown)
      setState(STATE.RESULT)
    } catch (e) {
      setErrorMsg(e.message)
      setState(STATE.ERROR)
    }
  }

  const handleCopy = async () => {
    await navigator.clipboard.writeText(result)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const reset = () => {
    setState(STATE.IDLE)
    setResult('')
    setErrorMsg('')
    setUrl('')
  }

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-[#e0e0e0] flex flex-col items-center px-4 py-10">
      <div className="w-full max-w-xl">

        {/* 헤더 */}
        <header className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <span className="text-3xl">📋</span>
            <div>
              <h1 className="text-xl font-bold text-white">TodoWatch</h1>
              <p className="text-xs text-[#666]">유튜브 영상을 AI로 요약</p>
            </div>
          </div>
          <button
            onClick={() => setShowKey(v => !v)}
            className="text-sm px-3 py-1.5 rounded-lg bg-[#1a1a1a] border border-[#333] text-[#888] hover:text-white transition-colors"
          >
            ⚙️ API 키
          </button>
        </header>

        {/* API 키 설정 */}
        {showKey && (
          <div className="mb-6 p-4 bg-[#1a1a1a] border border-[#333] rounded-xl">
            <label className="block text-xs text-[#888] font-semibold uppercase tracking-wider mb-2">
              Claude API Key
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                value={apiKey}
                onChange={e => saveApiKey(e.target.value)}
                placeholder="sk-ant-api03-..."
                className="flex-1 bg-[#0f0f0f] border border-[#444] rounded-lg px-3 py-2 text-sm text-[#e0e0e0] outline-none focus:border-red-500"
              />
              <button
                onClick={() => setShowKey(false)}
                className="px-4 py-2 bg-[#3ea6ff] text-black font-semibold rounded-lg text-sm hover:bg-[#65b8ff]"
              >
                확인
              </button>
            </div>
          </div>
        )}

        {/* IDLE: URL 입력 */}
        {state === STATE.IDLE && (
          <div>
            <div className="mb-3">
              <label className="block text-xs text-[#888] font-semibold uppercase tracking-wider mb-2">
                YouTube URL
              </label>
              <input
                ref={inputRef}
                type="url"
                value={url}
                onChange={e => setUrl(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && isYouTubeUrl(url) && summarize()}
                placeholder="https://www.youtube.com/watch?v=..."
                className="w-full bg-[#1a1a1a] border border-[#333] rounded-xl px-4 py-3 text-sm text-[#e0e0e0] outline-none focus:border-red-500 transition-colors"
              />
            </div>
            <button
              onClick={summarize}
              disabled={!isYouTubeUrl(url)}
              className="w-full py-3 bg-[#ff0000] text-white font-bold rounded-xl text-sm hover:bg-[#e60000] transition-all disabled:opacity-30 disabled:cursor-not-allowed"
            >
              ✨ AI 요약하기
            </button>
          </div>
        )}

        {/* LOADING */}
        {state === STATE.LOADING && (
          <div className="text-center py-14">
            <div className="w-10 h-10 border-4 border-[#282828] border-t-red-500 rounded-full animate-spin mx-auto mb-4" />
            <p className="text-[#666] text-sm">{loadingMsg}</p>
          </div>
        )}

        {/* RESULT */}
        {state === STATE.RESULT && (
          <div>
            <pre className="bg-[#1a1a1a] border border-[#282828] rounded-xl p-4 text-xs leading-relaxed whitespace-pre-wrap break-words text-[#ccc] font-mono max-h-[60vh] overflow-y-auto mb-3">
              {result}
            </pre>
            <div className="flex gap-2">
              <button
                onClick={handleCopy}
                className={`flex-1 py-3 font-bold rounded-xl text-sm transition-all ${
                  copied
                    ? 'bg-green-500 text-black'
                    : 'bg-[#ff0000] text-white hover:bg-[#e60000]'
                }`}
              >
                {copied ? '✅ 복사됨!' : '📋 마크다운 복사'}
              </button>
              <button
                onClick={reset}
                className="px-5 py-3 bg-[#1a1a1a] text-[#888] border border-[#333] rounded-xl text-sm hover:text-white hover:border-[#555] transition-colors"
              >
                ↩ 다시
              </button>
            </div>
          </div>
        )}

        {/* ERROR */}
        {state === STATE.ERROR && (
          <div className="bg-[#1f0f0f] border border-[#5a2020] rounded-xl p-5 text-center">
            <p className="text-2xl mb-3">⚠️</p>
            <p className="text-[#ff8080] text-sm leading-relaxed mb-4 whitespace-pre-wrap">{errorMsg}</p>
            <div className="flex gap-2">
              <button
                onClick={() => { setState(STATE.IDLE); setErrorMsg('') }}
                className="flex-1 py-2.5 bg-[#282828] text-[#e0e0e0] rounded-lg text-sm hover:bg-[#333]"
              >
                ← 돌아가기
              </button>
              <button
                onClick={summarize}
                className="flex-1 py-2.5 bg-[#ff0000] text-white rounded-lg text-sm font-semibold hover:bg-[#e60000]"
              >
                다시 시도
              </button>
            </div>
          </div>
        )}

        {/* 안내 */}
        {state === STATE.IDLE && (
          <p className="text-center text-xs text-[#444] mt-6">
            자막이 있는 영상만 요약 가능합니다
          </p>
        )}

      </div>
    </div>
  )
}
