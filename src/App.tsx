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
      <span className="edition">M c M A S T E R  /  B E T A</span>
    </header>
    <section className="content">
      {screen === 'home' && <div className="home">
        <div className="eyebrow"><span className="live-dot"/> THE CAMPUS CHALLENGE</div>
        <h1>How well do<br/>you know <em>Mac?</em></h1>
        <p className="lede">Think beyond the obvious. Find correct campus trivia answers that no one else thinks of.</p>
        <div className="stats"><div><strong>5</strong><span>Questions</span></div><div><strong>25s</strong><span>Per question</span></div><div><strong>500</strong><span>Possible points</span></div></div>
        <button className="primary" onClick={start}>Play practice round <span aria-hidden="true">→</span></button>
        <p className="footnote">Prototype • Sample questions and illustrative points</p>
      </div>}
      {(screen === 'play' || screen === 'review') && <div className="game">
        <div className="game-meta"><span>QUESTION {index + 1} / {challenge.questions.length}</span><strong>{total} pts</strong></div>
        <div className="segments" aria-hidden="true">{challenge.questions.map((q, i) => <div key={q.id} className={i < results.length ? results[i]?.valid ? 'correct' : 'missed' : i === index ? 'active' : ''}/>)}</div>
        <div className="question-top"><span className="category">{question.category}</span>{screen === 'play' && <span className={'timer ' + (remaining <= 5 ? 'urgent' : '')}>{remaining}s</span>}</div>
        <h2>{question.prompt}</h2>
        {screen === 'play' ? <form onSubmit={e => { e.preventDefault(); if (answer.trim()) submit(answer) }}>
          <label htmlFor="answer">Your answer</label><input ref={input} id="answer" placeholder="Type your answer…" value={answer} onChange={e => setAnswer(e.target.value)} maxLength={120} autoComplete="off"/>
          <button className="primary" disabled={!answer.trim()} type="submit">Lock in answer <span>→</span></button>
          <button className="secondary" type="button" onClick={() => submit('')}>Skip question</button>
        </form> : <div className="answer-feedback" aria-live="polite">
          <div className={'feedback ' + (last?.valid ? 'good' : 'bad')}>
            <strong>{last?.valid ? 'Nice find! +' + last.points + ' pts' : last?.answer ? 'Not in our sample answer list' : 'Question skipped or timed out'}</strong>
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
