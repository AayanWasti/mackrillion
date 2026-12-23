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
    <div className="scene"><Campus/>{Array.from({length:12},(_,i)=><i key={i} style={{left:(i*17%100)+'%',animationDelay:-i*1.7+'s'}}/>)}</div>
    <section className="content">
      {screen === 'home' && <div className="home">
        <header><h1>Mac<span>Krillion</span></h1>
        <div className="edition">✦ &nbsp; McMaster University &nbsp; ✦</div></header>
        <div className="menu">
        <button className="primary" onClick={start}><span aria-hidden="true">▶</span> Start practice round</button>
        <details><summary>How to play</summary>
          <p>Find the rarest correct answer to five questions about Mac. You get 25 seconds per question. Enter one answer or skip. Each accepted answer earns up to 100 points.</p>
          <p>For example, if asked for a campus building, Hamilton Hall earns 80 points and MUSC earns 15. This practice round uses a limited answer list and sample scores.</p>
        </details></div>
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
    <footer>An unofficial McMaster student game</footer>
  </main>
}

function Campus() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const c = canvas.getContext('2d')!
    function paint() {
      const w = canvas.width = Math.round(240 * canvas.clientWidth / canvas.clientHeight)
      canvas.height = 240
      const mid = Math.floor(w/2)
      let seed = 47
      const rand = (n:number) => Math.floor(((seed = seed*16807%2147483647)/2147483647)*n)
      function box(x:number,y:number,a:number,b:number,color:string){
        c.fillStyle=color
        c.fillRect(Math.floor(x),Math.floor(y),Math.ceil(a),Math.ceil(b))
      }
      function disc(x:number,y:number,r:number,color:string){
        for(let k=-r;k<=r;k++){
          const d=Math.round(Math.sqrt(r*r-k*k))
          box(x-d,y+k,2*d+1,1,color)
        }
      }
      const sky=c.createLinearGradient(0,0,0,157)
      ;['#573567','#b85a81','#fd936c','#ffe79b'].forEach((v,i)=>sky.addColorStop(i/3,v))
      c.fillStyle=sky
      c.fillRect(0,0,w,180)
      for(let i=0;i<w/5;i++){
        const x=rand(w),y=rand(75)
        box(x,y,1,1,'#ffdda2')
        if(i%10===0){box(x-1,y,3,1,'#fff2bd');box(x,y-2,1,5,'#fff2bd')}
      }
      disc(mid-Math.min(83,Math.floor(w*.41)),103,24,'#ffcf86')
      disc(mid-Math.min(83,Math.floor(w*.41)),103,21,'#fff3b1')
      for(let x=-40;x<w+50;x+=35+rand(64)){
        const y=47+rand(74)
        for(let j=0;j<14;j++)box(x+rand(40),y-rand(3)*2,rand(29)+3,2,'#ffbf9277')
      }
      for(let x=0;x<w;x+=3){
        const h=15+Math.sin(x/23)*6+rand(5)
        box(x,146-h,3,h+26,'#aa5263')
        box(x,154-h+rand(6),3,h+24,'#693b59')
      }
      const ink='#301f39'
      function tree(x:number,y:number,r:number,colors:string[]){
        box(x-2,y,5,180-y,ink)
        for(let i=0;i<62;i++){
          const a=rand(628)/100,d=rand(r)
          const u=x+Math.cos(a)*d,v=y+Math.sin(a)*d
          disc(u,v,3+rand(5),colors[Math.min(3,Math.max(0,Math.floor((y-v)/r*2+1.5+rand(2))))])
        }
        for(let i=0;i<120;i++)box(x+rand(r*2)-r,y+rand(r*2)-r,2,1,colors[rand(4)])
      }
      const red=['#54203c','#962844','#d64b38','#ff9450']
      const gold=['#803247','#c95531','#ee862a','#ffcd51']
      for(let x=-6;x<w+20;x+=18)tree(x,148+rand(11),13,rand(2)?red:gold)
      function stone(x:number,y:number,a:number,h:number){
        box(x-1,y-1,a+2,h+2,ink)
        box(x,y,a,h,'#b76d59')
        for(let j=0;j<h-2;j+=3)for(let i=0;i<a-5;i+=6)
          box(x+i,y+j,5,2,['#cf8361','#e09a6b','#be775f','#af6558'][rand(4)])
        box(x,y,2,h,'#ffd38c')
        box(x+a-5,y,5,h,'#744052')
        box(x-1,y,a+2,2,'#efb776')
      }
      function windowAt(x:number,y:number,h:number){
        box(x,y,6,h,ink);box(x+1,y-2,4,2,ink)
        box(x+1,y+1,4,h-2,rand(3)?'#ffbd5e':'#754659')
        box(x+3,y,1,h,ink);box(x,y+4,6,1,ink);box(x-1,y+h,8,1,'#ffcc8f')
      }
      // Collegiate stone wings and a central crenellated tower.
      for(let i=0;i<21;i++)box(mid-102-i,109+i,204+2*i,1,i%4?'#55304b':'#703b54')
      stone(mid-118,130,236,44)
      for(let i=-9;i<=9;i++)for(const y of [136,154])windowAt(mid+i*12,y,11)
      for(const x of [mid-92,mid+68]){
        stone(x,112,24,62)
        for(let i=0;i<16;i++)box(x+11-i,96+i,2+i*2,1,'#462940')
        for(const y of [118,136,154])windowAt(x+9,y,11)
      }
      stone(mid-24,85,48,89)
      for(const x of [mid-26,mid+19]){
        stone(x,79,8,95)
        box(x-1,77,10,3,'#ffc182')
        box(x+3,70,2,7,ink)
      }
      for(let x=-16;x<18;x+=9)stone(mid+x,81,5,6)
      for(const y of [91,114,137])box(mid-19,y,38,2,'#ffbf7c')
      for(const x of [-13,-3,7])for(const y of [97,120])windowAt(mid+x,y,14)
      disc(mid,156,12,ink);box(mid-12,156,25,18,ink)
      box(mid,62,1,20,ink);box(mid+1,62,15,8,'#8d113c');box(mid+2,63,12,1,'#ff8b69')
      box(mid+5,65,6,3,'#ffcf60')
      for(const side of [-1,1]){
        for(let d=118;d<w/2+60;d+=39)tree(mid+side*d,122+rand(20),28+rand(15),rand(2)?gold:red)
        for(let d=87;d<w/2+40;d+=21)tree(mid+side*d,163,13,red)
      }
      box(0,172,w,68,'#48213b')
      for(let i=0;i<w*2;i++)box(rand(w),169+rand(12),rand(5)+1,2,red[rand(4)])
      box(0,182,w,5,'#faac65');box(0,187,w,3,'#ae5051')
      for(let y=190;y<240;y+=7)for(let x=-rand(18);x<w;x+=19)
        box(x,y,18,6,['#74304b','#84374c','#6f3048'][rand(3)])
      const shade=c.createLinearGradient(0,187,0,240)
      shade.addColorStop(0,'#311a3500');shade.addColorStop(1,'#24162e')
      c.fillStyle=shade;c.fillRect(0,187,w,53)
      // Original scarf-wearing campus squirrel sprite.
      const sprite=[
        '     ######        ##       ##',
        '   ##oooooo##     #oo#     #oo#',
        '  #oyyyyyoooo#    #opoh####hop#',
        ' #oyooooooooh#    #hoooooooooh#',
        ' #yoo#####ooh#   #oyyoooooooooh#',
        '#yooh#   #ohh#  #oyooooooooooooh#',
        '#yooh#  #ohh#   #ooo##oooooo##oh#',
        '#oooh#   ###    #ooow#oooooow#oh#',
        '#ooohh#         #ooo##occcco##oh#',
        ' #ooohh##       #oocccc##cccccoh#',
        ' #oooohhh###     #occccccccccoh#',
        '  #ooooohhhh######hccccccccchh#',
        '  #oooooohhhhh#rrr###########r#',
        '   #ooooohhh##rrryyrrrrryyrrr#',
        '    #oooohh#rrr##############',
        '     #oooh#yy#hoohccccccchooh#',
        '      #hhh#rr#hoohccccccchooh#',
        '       ###rrr#hhhcccccccccchh#',
        '         ####hoohcccccccccchoh#',
        '            #hhhhcccccccccchhh#',
        '            #hoohhccccccchhooh#',
        '            ###################']
      const palette:Record<string,string>={'#':'#21152c',o:'#cf6033',y:'#ffbf4c',h:'#8c392e',p:'#ffad86',c:'#ffdda1',r:'#a5093d',w:'#fff'}
      sprite.forEach((row,j)=>[...row].forEach((s,i)=>{
        if(palette[s])box(mid-44+i*2,140+j*2,2,2,palette[s])
      }))
    }
    const observer=new ResizeObserver(paint)
    observer.observe(canvas)
    return ()=>observer.disconnect()
  },[])
  return <canvas ref={ref} aria-hidden="true"/>
}
