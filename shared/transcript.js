// YouTube 자막 관련 공통 유틸
// extension / web 양쪽에서 사용

/**
 * YouTube URL 또는 문자열에서 video ID 추출
 * 지원: watch?v=, youtu.be/, /shorts/
 */
export function extractVideoId(input) {
  if (!input) return null
  const patterns = [
    /[?&]v=([^&#]+)/,
    /youtu\.be\/([^?&#]+)/,
    /\/shorts\/([^?&#]+)/,
  ]
  for (const p of patterns) {
    const m = input.match(p)
    if (m) return m[1]
  }
  return null
}

/**
 * YouTube timedtext XML → 순수 텍스트
 */
export function parseTranscriptXml(xml) {
  const parser = new DOMParser()
  const doc = parser.parseFromString(xml, 'text/xml')
  return Array.from(doc.querySelectorAll('text'))
    .map(n =>
      n.textContent
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/<[^>]+>/g, '')
        .trim()
    )
    .filter(Boolean)
    .join(' ')
}
