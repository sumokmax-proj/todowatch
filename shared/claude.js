// Claude API 호출 + 프롬프트 생성
// extension / web 양쪽에서 사용

const MAX_TRANSCRIPT_CHARS = 14000

/**
 * 영상 정보 + 자막 → Claude 프롬프트 생성
 */
export function buildPrompt(info, transcript) {
  const text =
    transcript.length > MAX_TRANSCRIPT_CHARS
      ? transcript.slice(0, MAX_TRANSCRIPT_CHARS) + '...(이하 생략)'
      : transcript

  const today = new Date().toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
  const url = `https://www.youtube.com/watch?v=${info.videoId}`

  return `다음 유튜브 영상의 자막을 바탕으로 한국어로 요약해주세요.

영상 제목: ${info.title}
채널: ${info.author}

자막:
${text}

반드시 아래 마크다운 형식으로만 응답하세요 (앞뒤 설명 없이):

# ${info.title}

> 📺 ${url}
> 👤 ${info.author}
> 📅 ${today}

## 요약
(핵심 내용 3~5문장)

## 핵심 포인트
- (포인트 1)
- (포인트 2)
- (포인트 3)
- (포인트 4, 있을 경우)
- (포인트 5, 있을 경우)

## 태그
#태그1 #태그2 #태그3`
}

/**
 * Claude API 호출 (브라우저에서 직접 호출)
 */
export async function callClaude(apiKey, prompt) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 1024,
      messages: [{ role: 'user', content: prompt }],
    }),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err?.error?.message || `API 오류 ${res.status}`)
  }

  const data = await res.json()
  return data.content?.[0]?.text?.trim() || ''
}
