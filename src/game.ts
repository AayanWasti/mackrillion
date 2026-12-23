export type Question = { id: string; category: string; prompt: string }
export type Challenge = { id: string; questions: Question[]; secondsPerQuestion: number }
export type AnswerResult = { questionId: string; answer: string; valid: boolean; canonical: string | null; points: number }
type Entry = { name: string; aliases: string[]; points: number }
const entry = (name: string, points: number, ...aliases: string[]): Entry => ({ name, aliases, points })

// Prototype data only; do not ship this answer key to browsers in the live game.
const fixtures: { question: Question; answers: Entry[] }[] = [
  { question: { id: 'buildings', category: 'Around campus', prompt: 'Name a building on McMaster’s campus.' }, answers: [
    entry('McMaster University Student Centre', 15, 'MUSC', 'Student Centre','Student Center','McMaster University Student Center'),
    entry('Mills Memorial Library', 20, 'Mills', 'Mills Library'),
    entry('Burke Science Building', 60, 'BSB'), entry('University Hall', 45, 'UH'),
    entry('Hamilton Hall', 80, 'HH'), entry('McMaster Museum of Art', 85, 'MMA'),
    entry('L.R. Wilson Hall', 45, 'LRW','Wilson Hall','LR Wilson'), entry('Togo Salmon Hall',65,'TSH','Togo Salmon'),
    entry('Kenneth Taylor Hall',65,'KTH','Kenneth Taylor'), entry('Chester New Hall',65,'CNH','Chester New'),
    entry('DeGroote School of Business', 50,'DSB','DeGroote'), 
    entry('Information Technology Building',70,'ITB'), entry('Engineering Technology Building',65,'ETB'),
    entry('McMaster Children’s Hospital',45,'MCH','hospital'), entry('Health Sciences Centre',45,'HSC','Health Sciences Center'),
    entry('Ron Joyce Stadium',65,'RJS'),entry('Ivor Wynne Centre',70,'IWC'),
    entry('Gilmour Hall',45,'GH','Gilmour'),entry('Edwards Hall',80,'Edwards'),
    entry('Psychology Building',70,'PC','Psych Building'),
    entry('Arthur Bourns Building',65,'ABB'),entry('Nuclear Research Building',90,'NRB'),
    entry('Institute for Applied Health Sciences',75,'IAHS'),
    entry('Alumni Memorial Hall', 100, 'Alumni Hall'), entry('John Hodgins Engineering Building', 55, 'JHE'),
    entry('David Braley Athletic Centre', 50, 'DBAC'), entry('Thode Library', 40, 'Thode','H G Thode Library','Thode Library of Science and Engineering')
  ] },
  { question: { id: 'libraries', category: 'Study spots', prompt: 'Name a McMaster library.' }, answers: [
    entry('Mills Memorial Library', 15, 'Mills', 'Mills Library'),
    entry('Thode Library', 35, 'Thode','H G Thode Library','Thode Library of Science and Engineering'), entry('Innis Library', 100, 'Innis'),
    entry('Health Sciences Library', 70, 'HSL', 'Health Sci Library','Health Science Library','Health Sciences','Health Sci')
  ] },
  { question: { id: 'food', category: 'Lunch break', prompt: 'Name a food spot or café on Mac’s main campus.' }, answers: [
    entry('Tim Hortons',15,'Tims','Timmy’s','Tim Hortons Coffee','Tim Horton','Timmies'),
    entry('Starbucks',20,'Starbs'),entry('Centro',25,'Centro at Commons','Commons'),
    entry('La Piazza',35,'Piazza','MUSC food court'),entry('Bistro',35,'Bistro at Keyes','Bistro at Mary Keyes'),
    entry('Bistro 2 Go',65,'Bistro to Go'),entry('The Phoenix',45,'Phoenix','Phoenix Bar and Grill','The Phoenix Bar and Grill'),
    entry('1280',55,'Twelve Eighty','1280 bar and grill','TwelvEighty'),entry('Second Cup',55,'Second Cup Cafe'),
    entry('The Reactor Café',100,'Reactor','Reactor Cafe','The Reactor'),entry('IAHS Café',85,'IAHS'),
    entry('Caffeine the Elements',85,'Caffeine','Caffeine the Element'),entry('Pizza Pizza',60),
    entry('Willy Dog',45,'Willy Dogs','Willy’s Dog','Willie Dog'),entry('The Grind',55,'Grind'),
    entry('Chopped Leaf',65,'The Chopped Leaf'),entry('Booster Juice',45),entry('Subway',40),
    entry('Union Market',55),entry('The Arch',80,'Arch'),entry('Bridges',75,'Bridges Cafe'),
    entry('East Meets West',70),entry('Teriyaki Experience',75)
  ] },
  { question: { id: 'residences', category: 'Campus life', prompt: 'Name a McMaster student residence.' }, answers: [
    entry('Edwards Hall',70,'Edwards'),entry('Moulton Hall',65,'Moulton'),entry('Wallingford Hall',80,'Wallingford'),entry('Brandon Hall', 30, 'Brandon'), entry('Bates Residence', 65, 'Bates'),
    entry('Hedden Hall', 55, 'Hedden'), entry('McKay Hall', 45, 'McKay'),
    entry('Matthews Hall', 70, 'Matthews'), entry('Whidden Hall', 80, 'Whidden'),
    entry('Woodstock Hall', 100, 'Woodstock'), entry('Les Prince Hall', 60, 'Les Prince'),
    entry('Mary E. Keyes Residence', 70, 'Mary Keyes', 'Keyes', 'Mary E Keyes'),
    entry('Peter George Centre for Living and Learning', 25, 'PGCLL', 'Peter George','PG','PG CLL')
  ] },
  { question: { id: 'sports', category: 'Game day', prompt: 'Name a sport played by a McMaster team or competitive club.' }, answers: [
    entry('Football',15,'Canadian football'),entry('Basketball',20,'bball'),entry('Soccer',25),entry('Volleyball',30),
    entry('Rugby',35,'Rugby sevens','Rugby 7s'),entry('Swimming',40,'Swim'),entry('Baseball',45),entry('Hockey',45,'ice hockey'),
    entry('Track and field',50,'Track','Track & field'),entry('Cross country',60,'XC','cross country running'),
    entry('Badminton',50),entry('Wrestling',55),entry('Tennis',55),entry('Golf',65),entry('Rowing',65),
    entry('Lacrosse',60),entry('Field hockey',70),entry('Squash',75),entry('Curling',80),entry('Fencing',85),
    entry('Water polo',85),entry('Fast pitch',80,'softball','fastpitch softball'),entry('Nordic skiing',100,'cross country skiing'),
    entry('Figure skating',85),entry('Ultimate frisbee',70,'ultimate','frisbee'),entry('Equestrian',90,'horseback riding'),
    entry('Cheerleading',65,'cheer'),entry('Synchronized swimming',95,'artistic swimming','synchro'),
    entry('Competitive dance',80,'dance'),entry('Lifesaving',95,'lifesaving sport'),entry('Shooting',95)
  ] },
  {question:{id:'lakes',category:'Beyond Cootes Paradise',prompt:'Name one of the five Great Lakes.'},answers:[
    entry('Lake Ontario',15,'Ontario'),entry('Lake Erie',35,'Erie'),entry('Lake Superior',50,'Superior'),
    entry('Lake Michigan',75,'Michigan'),entry('Lake Huron',100,'Huron')
  ]},
  {question:{id:'faculties',category:'Across campus',prompt:'Name one of McMaster’s six faculties.'},answers:[
    entry('Engineering',20,'Eng'),entry('Health Sciences',15,'health sci','health science','healthsci','FHS'),
    entry('Science',35,'sci','sciences'),entry('Social Sciences',65,'soc sci','social science','socsci'),
    entry('Business',55,'DeGroote','DeGroote School of Business','Commerce'),entry('Humanities',100,'Hum')
  ]}
]
const bank = (id:string) => fixtures.find(f=>f.question.id===id)!.answers
bank('buildings').push(...bank('residences'))
export const normalize = (value: string) => value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '')
export function getChallenge(): Challenge {
  return { id: 'practice-001', secondsPerQuestion: 25, questions: fixtures.map(({ question }) => question) }
}
export function checkAnswer(questionId: string, answer: string): AnswerResult {
  let key = normalize(answer)
  if(questionId === 'faculties') key = key.replace(/^facultyof/,'')
  if(questionId === 'sports') key = key.replace(/^(mens|womens|men|women)/,'')
  if(questionId === 'residences') key = key.replace(/(residence|res)$/,'')
  const match = key ? fixtures.find(({ question }) => question.id === questionId)?.answers.find(item =>
    [item.name, ...item.aliases].some(alias => normalize(alias) === key || (questionId === 'residences' && normalize(alias).replace(/residence$/,'') === key))) : undefined
  return { questionId, answer: answer.trim(), valid: Boolean(match), canonical: match?.name ?? null, points: match?.points ?? 0 }
}
