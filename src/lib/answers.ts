// Decides whether a typed answer is right. Used by Learn and the practice test.

export type Note = '' | 'accent' | 'typo'

export interface Verdict {
  correct: boolean
  /** Why an answer that is not an exact match was still accepted. */
  note: Note
  /** The spelling to show. */
  answer: string
}

const superscripts = '⁰¹²³⁴⁵⁶⁷⁸⁹'

/** Text in a form where capitals, spacing, ending punctuation and typing style no longer matter. */
export function normalize(text: string): string {
  const plain = text
    // What a keyboard can type for exponents and fractions: x² is x^2, 1½ is 1 1/2.
    .replace(
      /⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,
      (run) => '^' + run.replace('⁻', '-').replace(/[^-]/g, (c) => String(superscripts.indexOf(c))),
    )
    .replace(
      /(\d?)([¼-¾⅐-⅞])/g,
      (_, whole: string, part: string) => (whole ? whole + ' ' : '') + part.normalize('NFKC'),
    )
    .normalize('NFC')
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[−–—⁄]/g, (c) => (c === '⁄' ? '/' : '-'))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
  const trimmed = plain
    .replace(/^[¿¡]+/, '')
    // "5!" is a factorial, so an exclamation point after a digit stays.
    .replace(/(?:[.,;:?…\s]|(?<!\d)!)+$/, '')
    .trim()
  return trimmed || plain
}

/** Removes accents from letters only, so ≠ does not turn into =. */
function withoutAccents(text: string): string {
  return text
    .normalize('NFD')
    .replace(/(\p{L})[\u0300-\u036f]+/gu, '$1')
    .normalize('NFC')
}

const numbers = (text: string) => (text.match(/\d+(?:[.,:/]\d+)*/g) ?? []).join(' ')

/** Signs that change the meaning: + = < % and a minus that is not a hyphen inside a word. */
const signs = (text: string) =>
  text.replace(/(?<=\p{L})-(?=\p{L})/gu, '').replace(/[\p{L}\p{M}\p{N}\s'"().,;:!?/]/gu, '')

/** True when one added, missing, wrong or swapped letter separates two words. */
function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let start = 0
  while (start < a.length && a[start] === b[start]) start++
  const restA = a.slice(start)
  const restB = b.slice(start)
  return (
    restA.slice(1) === restB.slice(1) ||
    restA.slice(1) === restB ||
    restA === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2))
  )
}

function isSmallTypo(given: string, answer: string): boolean {
  if (numbers(given) !== numbers(answer) || signs(given) !== signs(answer)) return false
  const givenWords = given.split(' ')
  const answerWords = answer.split(' ')
  // A missing or extra space counts as the one slip.
  if (givenWords.length !== answerWords.length) return answer.length >= 5 && oneSlip(given, answer)

  // Short words must be exact: "el" for "la" or "cat" for "car" is a different answer.
  let slips = 0
  for (const [i, word] of answerWords.entries()) {
    if (givenWords[i] === word) continue
    if (word.length < 5 || !oneSlip(givenWords[i], word)) return false
    slips++
  }
  return slips <= 2
}

/**
 * @param accepted every right answer, with the one to show first
 * @param others answers to other cards. Matching one of these is never a typo.
 */
export function checkAnswer(given: string, accepted: string[], others: string[] = []): Verdict {
  const typed = normalize(given)
  if (!typed) return { correct: false, note: '', answer: accepted[0] }

  for (const answer of accepted) {
    if (typed === normalize(answer)) return { correct: true, note: '', answer }
  }
  if (others.some((other) => typed === normalize(other))) return { correct: false, note: '', answer: accepted[0] }

  const bare = withoutAccents(typed)
  for (const answer of accepted) {
    if (bare === withoutAccents(normalize(answer))) return { correct: true, note: 'accent', answer }
  }
  if (others.some((other) => bare === withoutAccents(normalize(other))))
    return { correct: false, note: '', answer: accepted[0] }
  for (const answer of accepted) {
    if (isSmallTypo(bare, withoutAccents(normalize(answer)))) return { correct: true, note: 'typo', answer }
  }
  return { correct: false, note: '', answer: accepted[0] }
}
