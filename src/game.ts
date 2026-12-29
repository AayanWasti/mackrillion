// Practice only. Ranked answers never enter this module.
import { questions } from './questions.ts'

const depths = [100, 250, 450, 650, 850, 1000]
const tiers = [
  'Common',
  'Uncommon',
  'Rare',
  'Very Rare',
  'Deep Cut',
  'One in a MacKrillion',
]
export const normalize = (value: string) =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('&', ' and ')
    .trim()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]/g, '')
// The guess with its last word in the other form: grade and grades, berry and berries.
// Ranked games follow the same rule in the database (private.other_forms), with a longer word list.
const irregular = [
  ['man', 'men'],
  ['woman', 'women'],
  ['child', 'children'],
  ['person', 'people'],
  ['goose', 'geese'],
  ['mouse', 'mice'],
  ['shelf', 'shelves'],
  ['bookshelf', 'bookshelves'],
  ['quiz', 'quizzes'],
  ['gas', 'gases'],
  ['thesis', 'theses'],
]
const notPlural = ['mars', 'texas', 'christmas', 'news', 'series']
export function otherForms(value: string) {
  const key = normalize(value)
  const plain = value.normalize('NFKD').toLowerCase()
  const word =
    plain
      .replace(/[\u0300-\u036f'’]/g, '')
      .match(/([\p{L}\p{N}]+)[^\p{L}\p{N}]*$/u)?.[1] ?? ''
  if (!/^[a-z]{3,}$/.test(word) || !key.endsWith(word)) return []
  if (notPlural.includes(word)) return []
  let forms: string[] = []
  if (/(ss|us|is|x|z|ch|sh)$/.test(word)) {
    forms = [word + 'es']
    if (/[iu]s$/.test(word)) forms.push(word.slice(0, -1))
  } else if (word.endsWith('s')) {
    forms = [word.slice(0, -1)]
    if (word.endsWith('ies')) forms.push(word.slice(0, -3) + 'y')
    if (/(s|x|z|ch|sh|o)es$/.test(word)) forms.push(word.slice(0, -2))
  } else if (/[^aeiou]y$/.test(word)) forms = [word.slice(0, -1) + 'ies']
  else if (word.endsWith('o')) forms = [word + 's', word + 'es']
  else if (!/[iu]$/.test(word)) forms = [word + 's']
  for (const [one, many] of irregular) {
    if (word === one) forms.push(many)
    if (word === many) forms.push(one)
  }
  return forms
    .filter((form) => !notPlural.includes(form))
    .map((form) => key.slice(0, -word.length) + form)
}
export const bank = questions.map((group) =>
  group.map(({ category, prompt, groups }, index) => ({
    id: category + '-' + (index + 1),
    category,
    prompt,
    answers: groups.flatMap((names, t) =>
      names.split(';').map((text) => {
        const [answer, ...aliases] = text.split('/')
        return {
          answer,
          depth: depths[t],
          tier: tiers[t],
          aliases: [answer, ...aliases].map(normalize),
        }
      }),
    ),
  })),
)
export function matchPractice(
  item: (typeof bank)[number][number],
  value: string,
) {
  const key = normalize(value)
  if (!key) return null
  const find = (keys: string[]) =>
    item.answers.filter((v) => v.aliases.some((alias) => keys.includes(alias)))
  // A listed spelling wins. A form that fits two answers counts for neither.
  const forms = find([
    ...otherForms(value),
    ...(key.endsWith('s') ? [key.slice(0, -1)] : []), // MP3s
  ])
  const hit = find([key])[0] ?? (forms.length === 1 ? forms[0] : undefined)
  if (!hit) return null
  const { answer, tier, depth } = hit
  return { answer, tier, depth }
}
// One typo is a missing, extra or wrong letter, or two neighbouring letters swapped.
function typos(a: string, b: string) {
  if (a.length === b.length)
    for (let i = 0; i < a.length - 1; i++)
      if (a.slice(0, i) + a[i + 1] + a[i] + a.slice(i + 2) === b) return 1
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
    row = next
  }
  return row[b.length]
}
// The answer to offer when a wrong guess is a likely typo. Ranked games follow the
// same rule in the database (private.suggest_answer).
export function suggestPractice(
  item: (typeof bank)[number][number],
  value: string,
) {
  const key = normalize(value)
  if (key.length < 5 || /\d/.test(key)) return null
  const most = key.length < 10 ? 1 : 2
  const guesses = [key, ...otherForms(value)]
  let best = most
  let found: string[] = []
  for (const { answer, aliases } of item.answers) {
    const count = Math.min(
      ...aliases
        .filter((alias) => alias.length >= 5 && !/\d/.test(alias))
        .flatMap((alias) => guesses.map((guess) => typos(guess, alias))),
    )
    if (count < best) found = []
    if (count <= best) {
      best = count
      found.push(answer)
    }
  }
  // Equally close to two answers: offer neither.
  return found.length === 1 ? found[0] : null
}
// Development mock only. Rotate by Toronto calendar day, not by refresh.
export function getChallenge(day: string) {
  const ordinal = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000)
  return {
    questions: bank.map((group, i) => {
      const { id, category, prompt } = group[(ordinal + i) % group.length]
      return { id, category, prompt }
    }),
  }
}
export function checkAnswer(id: string, value: string) {
  const q = bank.flat().find((item) => item.id === id)
  return q ? matchPractice(q, value) : null
}
export function suggestAnswer(id: string, value: string) {
  const q = bank.flat().find((item) => item.id === id)
  return q ? suggestPractice(q, value) : null
}
