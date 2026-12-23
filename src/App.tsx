import { useEffect, useRef, useState } from 'react'
import { checkAnswer, getChallenge, type AnswerResult } from './game'

type Screen = 'home' | 'dive' | 'play' | 'intro' | 'prompt' | 'out' | 'settle' | 'results'
const challenge = getChallenge()
export default function App() {
  useEffect(() => {
    // Mobile keyboards can shrink the visual viewport without changing CSS vh.
    const viewport = window.visualViewport
    const root = document.getElementById('root')!
    function resize() {
      if (viewport && viewport.scale !== 1) return
      root.style.height = (viewport?.height ?? window.innerHeight) + 'px'
      root.style.top = (viewport?.offsetTop ?? 0) + 'px'
    }
    resize()
    viewport?.addEventListener('resize',resize)
    viewport?.addEventListener('scroll',resize)
    window.addEventListener('resize',resize)
    return () => {
      viewport?.removeEventListener('resize',resize)
      viewport?.removeEventListener('scroll',resize)
      window.removeEventListener('resize',resize)
    }
  },[])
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
  const [depth, setDepth] = useState(0)
  const [wrong, setWrong] = useState(false)
  const gain = (last?.points ?? 0) * 10
  const duration = 1250 + gain * .6
  const showingPrompt = screen === 'prompt' || screen === 'play' || screen === 'out'
  const atSurface = depth === 0
  const moving = screen === 'dive' && gain > 0
  const start = () => {
    setDepth(0); setResults([]); setFeedback(''); setIndex(0)
    setAnswer(''); setRemaining(challenge.secondsPerQuestion); setScreen('intro')
  }
  const submit = (value: string) => {
    if (locked.current || screen !== 'play') return
    const expired = Date.now() >= deadline.current
    const result = checkAnswer(question.id, expired ? '' : value)
    const field = input.current
    if (!expired && !result.valid) {
      setWrong(true)
      field?.focus({preventScroll:true})
      field?.select()
      if (field && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        field.getAnimations().forEach(animation => animation.cancel())
        field.animate([0,-7,7,-5,5,-2,0].map(x => ({ transform: 'translateX(' + x + 'px)' })), 320)
      }
      return
    }
    locked.current = true
    setWrong(false)
    field?.blur()
    setResults(old => [...old, result])
    setScreen('out')
  }
  // Keep the same camera and pilot mounted for the entire dive.
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let timer = 0, frame = 0
    function after(ms: number, next: Screen) {
      timer = window.setTimeout(()=>setScreen(next), reduced ? 0 : ms)
    }
    if (screen === 'intro') after(850,'prompt')
    if (screen === 'prompt') after(330,'play')
    if (screen === 'out') after(430,'dive')
    if (screen === 'dive') {
      if (!gain || reduced) {
        setDepth(total*10)
        timer = window.setTimeout(()=>setScreen('settle'),1100)
      } else {
        const then = performance.now()
        function tick(now: number) {
          const t = Math.min(1,Math.max(0,(now-then)/duration))
          setDepth(total*10 - Math.round(gain*(1-t*t*(3-2*t))))
          if (t === 1) setScreen('settle')
          else frame = requestAnimationFrame(tick)
        }
        frame=requestAnimationFrame(tick)
      }
    }
    if (screen === 'settle') {
      timer=window.setTimeout(()=>{
        if(index+1 === challenge.questions.length) {setScreen('results');return}
        setIndex(index+1); setAnswer(''); setRemaining(challenge.secondsPerQuestion)
        setScreen('prompt')
      },reduced ? 0 : 600)
    }
    return ()=>{cancelAnimationFrame(frame);window.clearTimeout(timer)}
  },[screen,index,gain,duration,total])
  useEffect(() => {
    if (screen !== 'play') return
    locked.current=false
    deadline.current = Date.now() + challenge.secondsPerQuestion*1000
    input.current?.focus({preventScroll:true})
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000))
      setRemaining(seconds)
      if (!seconds) submit('')
    },100)
    return () => window.clearInterval(timer)
  },[screen, question.id])
  const share = async () => {
    const message = 'MacKrillion • Practice dive\\n' +
      results.map(r => r.valid ? '🟩' : '⬜').join('') + ' ' + total*10 + ' m\\n' +
      'How deep can you dive?'
    try {
      await navigator.clipboard.writeText(message.replaceAll('\\n', '\n'))
      setFeedback('Results copied!')
    } catch { setFeedback('Copy failed') }
  }
  return <main className={'page mode-'+screen+(atSurface?' surface':'')+(moving?' moving':'')} style={{'--dive': depth/7000, '--time': duration+'ms', '--travel': (21+gain*.014)+'svh'} as React.CSSProperties}>
    <div className="scene"><div className="shore"><Campus/></div>
      <div className="rays"/>
      <div className="shoal">{Array.from({length:35},(_,i)=><b key={i} style={{left:(i*37%98)+'%',top:(i*17%100)+'%'}}/>)}</div>
      {Array.from({length:12},(_,i)=><i key={i} style={{left:(i*17%100)+'%',animationDelay:-i*1.7+'s'}}/>)}</div>
    <section className="content">
      <div className="vessel"><Submarine/>{screen !== 'home' && <div className="gauge">{depth.toLocaleString("en-CA")} m</div>}</div>
       {screen === 'dive' && <div className="descent" role="status">
        <span>{last?.valid ? last.canonical : 'Time’s up'}</span>
        {gain ? '+'+gain.toLocaleString('en-CA')+' m' : 'Depth unchanged'}
        {last?.valid && <span>{last.points>=80?'Rare':last.points>=45?'Uncommon':'Common'} · {last.points} pts</span>}
      </div>}
      {(screen === 'home' || screen === 'intro') && <div className="home">
        <header><h1>Mac<span>Krillion</span></h1>
        <div className="edition">✦ &nbsp; McMaster University &nbsp; ✦</div></header>
        <div className="menu">
        <button className="primary" onClick={start} disabled={screen!=='home'}><span aria-hidden="true">▶</span> Start dive</button>
        <details><summary>How to play</summary>
          <p>Answer seven questions about Mac. Each question starts with 25 seconds.</p>
          <p>Rarer answers take you deeper. Each point adds 10 metres, up to 1,000 per answer. Try again after a wrong answer. The clock keeps running until you get it right or time runs out.</p>
          <p>Practice mode uses sample scores and a limited answer list.</p>
          <button className="primary" onClick={e=>{const d=e.currentTarget.closest('details')!;d.open=false;d.querySelector('summary')?.focus()}}>Got it</button>
        </details></div>
      </div>}
      {showingPrompt && <div className="game">
        <div className="game-meta"><span>PROMPT {index + 1} / {challenge.questions.length}</span><strong>{depth>=6000?'Trench':depth>=4000?'Abyss':depth>=1000?'Midnight zone':depth>=200?'Twilight zone':'Sunlit zone'}</strong></div>
        <div className="segments" aria-hidden="true">{challenge.questions.map((q, i) => <div key={q.id} className={i < results.length ? results[i]?.valid ? 'correct' : 'missed' : i === index ? 'active' : ''}/>)}</div>
        <div className="question-top"><span className="category">{question.category}</span>{<span className={'timer ' + (remaining <= 5 ? 'urgent' : '')}>{remaining}s</span>}</div>
        {<progress aria-label="Time remaining" value={remaining} max={challenge.secondsPerQuestion}/>}
        <h2>{question.prompt}</h2>
        <form onSubmit={e => { e.preventDefault(); if (answer.trim()) submit(answer) }}>
          <label htmlFor="answer">Your answer</label><input disabled={screen!=='play'} ref={input} id="answer" placeholder="Type your answer…" value={answer} aria-invalid={wrong} onChange={e => {setWrong(false); setAnswer(e.target.value)}} maxLength={120} autoComplete="off"/>
          <button className="primary" disabled={screen!=='play'||!answer.trim()} type="submit">{wrong ? 'Try again' : 'Lock in answer'} <span>→</span></button>
        </form>
      </div>}
      {screen === 'results' && <div className="results">
        <div className="recap"><Submarine/><h2 className="eyebrow">DIVE COMPLETE</h2>
        <div className="score">{depth.toLocaleString("en-CA")}<span> m</span></div>
        <p>{total} / 700 pts · {results.filter(r => r.valid).length} of {challenge.questions.length} accepted</p></div>
        <div className="result-list">{results.map((r, i) => <div key={r.questionId}><span className={'result-icon ' + (r.valid ? 'good' : '')}>{r.valid ? '✓' : '×'}</span><div><strong>{challenge.questions[i].category}</strong><small title={r.canonical || r.answer}>{r.canonical || r.answer || 'Timed out'}</small></div><b>+{r.points*10} m</b></div>)}</div>
        <div className="actions"><button className="primary" onClick={share}>{feedback || 'Copy results'}</button>

        <button className="secondary" onClick={start}>Dive again</button></div>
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
      const water=c.createLinearGradient(0,172,0,240)
      water.addColorStop(0,'#51cdc9')
      water.addColorStop(1,'#0c627e')
      c.fillStyle=water
      c.fillRect(0,172,w,68)
      for(let x=0;x<w;x+=3){
        const y=172+Math.round(1.2*Math.sin(x/6))
        box(x,y,3,2,'#baffea')
        box(x,y+2,3,1,'#428a9b')
      }
      for(let i=0;i<w/2;i++)box(rand(w),176+rand(63),rand(14)+1,1,'#d4fff945')
    }
    const observer=new ResizeObserver(paint)
    observer.observe(canvas)
    return ()=>observer.disconnect()
  },[])
  return <canvas ref={ref} aria-hidden="true"/>
}

function Submarine() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const c=ref.current!.getContext('2d')!
    const ink='#201930', wine='#892044', gold='#ffba39'
    function rect(x:number,y:number,w:number,h:number,color:string){
      c.fillStyle=color
      c.fillRect(x,y,w,h)
    }
    function oval(x:number,y:number,a:number,b:number,color:string){
      for(let j=-b;j<=b;j++){
        const r=Math.round(a*Math.sqrt(1-j*j/(b*b)))
        rect(x-r,y+j,r*2+1,1,color)
      }
    }
    rect(34,5,6,15,ink);rect(34,3,13,6,ink);rect(36,5,9,2,gold)
    rect(36,7,2,10,'#cc8847')
    rect(2,31,15,7,ink)
    for(const y of [26,42]){oval(4,y,3,7,ink);oval(4,y,1,5,gold)}
    oval(40,33,31,18,ink);oval(40,33,29,16,wine)
    oval(39,30,27,12,'#c33c51')
    rect(13,32,55,4,ink);rect(13,33,55,2,gold)
    rect(22,19,19,2,'#ff9273')
    for(const x of [21,33]){
      oval(x,28,5,5,ink);oval(x,28,3,3,'#4796aa');rect(x-2,26,3,2,'#b4fff9')
    }
    oval(58,31,17,17,ink);oval(58,31,15,15,gold);oval(58,31,13,13,ink)
    oval(58,31,11,11,'#175777');oval(58,29,10,9,'#28849b')
    rect(51,24,3,2,'#d4ffff');rect(54,22,5,2,'#d4ffff')
    // Original pilot with burgundy flight goggles and a hooked gold beak.
    const pilot = [
      '      kkkkkk',
      '    kkwwwwwwkk',
      '   kwwwwwwwwwwk',
      '  kwwwwwwwwwwwwk',
      ' kkkkkkkkkkkkkkkk',
      ' krrrkkkkkkkkkrrk',
      'krrrkdlllddllldkrk',
      'krrkdlwwddldwwddkk',
      'krrkddddddddddddkk',
      ' krrkkkkkkkyyyyyykk',
      ' kwwwwwwwkyyyyyyyyyk',
      '  kswwwwwkggggkkkyyk',
      '  ksswwwwwkkkkwkkgk',
      ' kwwsswwwwwwwwsk k',
      '  kwwwsswwwwwsk',
      '   krrwwsswwwk',
      '    krrrrrrrk',
      '     kkyyykk'
    ]
    const colors:Record<string,string>={k:ink,r:'#b32147',w:'#fffae1',s:'#c1bdcb',d:'#244464',l:'#70e3f5',y:'#ffcd42',g:'#ed8327'}
    pilot.forEach((line,j)=>[...line].forEach((v,i)=>{
      if(colors[v])rect(49+i,23+j,1,1,colors[v])
    }))
    rect(73,30,5,7,ink);rect(75,31,3,5,'#fff7b9')
    rect(20,49,40,3,ink);rect(22,49,36,1,gold)
  },[])
  return <div className="sub"><div className="wake"/><canvas width="80" height="56" ref={ref} aria-hidden="true"/></div>
}
