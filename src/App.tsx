import { useEffect, useRef, useState } from 'react'
import { checkAnswer, getChallenge, type AnswerResult } from './game'

type Screen = 'home' | 'play' | 'review' | 'results'
const challenge = getChallenge()
export default function App() {
  const [screen, setScreen] = useState<Screen>('home')
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [results, setResults] = useState<AnswerResult[]>([])
  const [remaining, setRemaining] = useState(challenge.secondsPerQuestion)
  const [feedback, setFeedback] = useState('')
  const deadline = useRef(0)
  const locked = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const question = challenge.questions[index]
  const total = results.reduce((sum, item) => sum + item.points, 0)
  const last = results.at(-1)
  const startQuestion = (next: number) => {
    locked.current = false
    deadline.current = Date.now() + challenge.secondsPerQuestion * 1000
    setIndex(next); setAnswer(''); setRemaining(challenge.secondsPerQuestion); setScreen('play')
  }
  const start = () => { setResults([]); setFeedback(''); startQuestion(0) }
  const submit = (value: string) => {
    if (locked.current) return
    locked.current = true
    setResults(old => [...old, checkAnswer(question.id, Date.now() >= deadline.current ? '' : value)])
    setScreen('review')
  }
  useEffect(() => {
    if (screen !== 'play') return
    input.current?.focus()
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000))
      setRemaining(seconds)
      if (seconds === 0 && !locked.current) {
        locked.current = true
        setResults(old => [...old, checkAnswer(question.id, '')])
        setScreen('review')
      }
    }, 200)
    return () => window.clearInterval(timer)
  }, [screen, question.id])
  const share = async () => {
    const message = 'MacKrillion • Practice round\\n' +
      results.map(r => r.valid ? '🟩' : '⬜').join('') + ' ' + total + ' pts\\n' +
      'How well do you know Mac?'
    try {
      await navigator.clipboard.writeText(message.replaceAll('\\n', '\n'))
      setFeedback('Results copied!')
    } catch { setFeedback('Clipboard unavailable. Your score is ' + total + ' points.') }
  }
  return <main className="page">
    <header className="topbar">
      <button className="wordmark" onClick={() => { if (screen !== 'play' && screen !== 'review') setScreen('home') }} aria-label="MacKrillion home" disabled={screen === 'play' || screen === 'review'}><span className="mark">M</span>Mac<span className="word-accent">Krillion</span></button>
      <span className="edition">McMASTER EDITION</span>
    </header>
    <section className="content">
      {screen === 'home' && <div className="home">
        <Campus/>
        <h1>Mac<em>Krillion</em></h1>
        <p className="lede">Five questions about McMaster. The rarer your correct answer, the more points you earn.</p>
        <button className="primary" onClick={start}>Play practice round <span aria-hidden="true">→</span></button>
        <details><summary>How to play</summary>
          <p>You get 25 seconds per question. Enter one answer or skip. Each accepted answer earns up to 100 points.</p>
          <p>For example, if asked for a campus building, Hamilton Hall earns 80 points and MUSC earns 15. This practice round uses a limited answer list and sample scores.</p>
        </details>
      </div>}
      {(screen === 'play' || screen === 'review') && <div className="game">
        <div className="game-meta"><span>QUESTION {index + 1} / {challenge.questions.length}</span><strong>{total} pts</strong></div>
        <div className="segments" aria-hidden="true">{challenge.questions.map((q, i) => <div key={q.id} className={i < results.length ? results[i]?.valid ? 'correct' : 'missed' : i === index ? 'active' : ''}/>)}</div>
        <div className="question-top"><span className="category">{question.category}</span>{screen === 'play' && <span className={'timer ' + (remaining <= 5 ? 'urgent' : '')}>{remaining}s</span>}</div>
        {screen === 'play' && <progress aria-label="Time remaining" value={remaining} max={challenge.secondsPerQuestion}/>}
        <h2>{question.prompt}</h2>
        {screen === 'play' ? <form onSubmit={e => { e.preventDefault(); if (answer.trim()) submit(answer) }}>
          <label htmlFor="answer">Your answer</label><input ref={input} id="answer" placeholder="Type your answer…" value={answer} onChange={e => setAnswer(e.target.value)} maxLength={120} autoComplete="off"/>
          <button className="primary" disabled={!answer.trim()} type="submit">Lock in answer <span>→</span></button>
          <button className="secondary" type="button" onClick={() => submit('')}>Skip question</button>
        </form> : <div className="answer-feedback" aria-live="polite">
          <div className={'feedback ' + (last?.valid ? 'good' : 'bad')}>
            <strong>{last?.valid ? (last.points >= 80 ? 'Rare find! +' : last.points >= 45 ? 'Uncommon! +' : 'Common answer • +') + last.points + ' pts' : last?.answer ? 'Not in our sample answer list' : 'Question skipped or timed out'}</strong>
            <p>{last?.canonical ?? (last?.answer || 'No answer submitted.')}</p>
          </div>
          <button className="primary" onClick={() => index < challenge.questions.length - 1 ? startQuestion(index + 1) : setScreen('results')}>{index < challenge.questions.length - 1 ? 'Next question' : 'See results'} <span>→</span></button>
        </div>}
      </div>}
      {screen === 'results' && <div className="results">
        <div className="eyebrow">ROUND COMPLETE</div><h2>Your Mac score</h2>
        <div className="score">{total}<span> / 500</span></div>
        <p>{results.filter(r => r.valid).length} of {challenge.questions.length} accepted answers</p>
        <div className="result-list">{results.map((r, i) => <div key={r.questionId}><span className={'result-icon ' + (r.valid ? 'good' : '')}>{r.valid ? '✓' : '×'}</span><div><strong>{challenge.questions[i].category}</strong><small>{r.canonical || r.answer || 'Skipped'}</small></div><b>+{r.points}</b></div>)}</div>
        <button className="primary" onClick={share}>Copy results <span>↗</span></button>
        {feedback && <p className="footnote" role="status">{feedback}</p>}
        <button className="secondary" onClick={start}>Play again</button>
      </div>}
    </section>
    <footer>Made for the Mac community. <span>Unofficial student project.</span></footer>
  </main>
}

function Campus() {
  return <svg className="campus" viewBox="0 0 440 188" aria-hidden="true">
    <g stroke="#431d32" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <circle cx="220" cy="117" r="105" fill="#ffcf61" stroke="none"/>
      {[64,320].map(x=><path key={x} transform={'translate('+x+' 48)'} d="M0 18q1-12 14-10q12-21 26 0q16-3 17 10Z" fill="#fffbeb"/>)}
      <path fill="#94516a" d="M77 131l21-39h245l20 39z"/>
      <path fill="#e9ac82" d="M83 174v-54h274v54"/>
      {[97,128,159,260,291,322].map(x=><path key={x} transform={'translate('+x+' 131)'} d="M0 30V9Q8-6 16 9v21Z M8 5v25" fill="#794057"/>)}
      <path fill="#f1bc8e" d="M178 175V66h-5V48h12v8h11v-8h12v8h24v-8h12v8h11v-8h12v18h-5v109Z"/>
      <path d="M177 69h86M181 115h78M220 48V9l31 9-31 10" fill="#941e47"/>
      {[190,213,236].map(x=><path key={x} transform={'translate('+x+' 78)'} fill="#65314b" d="M0 28V8L7 0l7 8v20Z"/>)}
      <path fill="#74344a" d="M199 175v-26q0-15 21-24q21 9 21 24v26Zm21-42v42"/>
      {[59,376].map(x=><g key={x} transform={'translate('+x+' 126)'}><path fill="#668a67" d="M-14 47Q-45 20-19 9Q-6-23 9-3Q32-4 28 19Q48 30 26 47Z"/><path d="M0 45V15m0 18l12-10" fill="none"/></g>)}
      <path d="M16 175h408" strokeWidth="4"/>
      <g transform="translate(126 145) rotate(-7)" fill="#ca6939">
        <path d="M-4 28C-68 42-67-31-40-32C-13-34-15-2-35-6Q-32 12-7 5Z"/>
        <ellipse cy="13" rx="20" ry="21"/>
        <path d="M-17-16Q-25-46-7-30Q1-33 9-29Q26-44 18-15Q32 11 1 11Q-28 10-17-16Z"/>
        <path fill="#ffdfb6" stroke="none" d="M-13 0Q-14-11 0-8Q15-12 16 0Q2 14-13 0"/>
        <path d="M-8-12v3m17-3v3M0-4h3" strokeWidth="5"/>
        <path fill="#811941" d="M-18 6Q1 12 18 6l5 20q-20 12-46 0Z"/>
        <text x="0" y="24" textAnchor="middle" stroke="none" fill="#ffd76a" fontSize="16" fontWeight="900">M</text>
      </g>
    </g>
  </svg>
}
