// These are practice prompts only. Ranked answers never enter this module.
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
function entry(
  category: string,
  index: number,
  prompt: string,
  groups: string[],
) {
  const answers = groups.flatMap((group, t) =>
    group.split(',').map((text) => {
      const [answer, ...aliases] = text.split('/')
      return {
        answer,
        depth: depths[t],
        tier: tiers[t],
        aliases: [answer, ...aliases].map(normalize),
      }
    }),
  )
  return { id: category + '-' + index, category, prompt, answers }
}
export const bank = [
  [
    entry(
      'Food break',
      1,
      'Making a wrap before the bus to Mac. What goes inside?',
      [
        'Chicken,Cheese,Lettuce',
        'Tomato,Beef,Rice,Mayo',
        'Peppers,Onions,Spinach,Hummus,Egg',
        'Falafel,Avocado,Beans,Pickles',
        'Tofu,Chickpeas,Feta',
        'Pickled turnips/turnips',
      ],
    ),
    entry(
      'Food break',
      2,
      'You just got fries at Centro. What would you dip them in?',
      [
        'Ketchup,Mayo/mayonnaise,Gravy',
        'BBQ sauce/bbq,Ranch,Hot sauce,Cheese sauce/cheese',
        'Garlic sauce/garlic,Mustard,Aioli,Honey mustard,Sriracha',
        'Vinegar,Malt vinegar,Sweet and sour,Milkshake',
        'Ice cream,Chipotle mayo,Plum sauce',
        'Curry sauce/curry',
      ],
    ),
    entry(
      'Food break',
      3,
      'You’re stocking a vending machine in res. Name a chocolate bar.',
      [
        'Kit Kat,Snickers,Coffee Crisp',
        'Twix,Mars,Aero,Reese’s/reeses cups',
        'Caramilk,Oh Henry,Dairy Milk,Crispy Crunch,Hershey’s',
        'Bounty,Crunch,Smarties,Toblerone',
        'Mirage,Wunderbar,Mr Big',
        'Big Turk',
      ],
    ),
    entry(
      'Food break',
      4,
      'Design a smoothie for after the gym. Name an ingredient.',
      [
        'Banana,Strawberry/strawberries,Milk',
        'Mango,Blueberries/blueberry,Protein powder/protein,Ice',
        'Yogurt/yoghurt,Water,Peanut butter,Honey,Spinach',
        'Oats,Pineapple,Raspberries,Orange juice',
        'Chia seeds,Kale,Avocado',
        'Silken tofu/tofu',
      ],
    ),
  ],
  [
    entry('Campus corners', 1, 'What might you see on a Mac bulletin board?', [
      'Posters/poster,Flyers/flyer,Ads/advertisements',
      'Club events/clubs,Job postings/jobs,Tutoring/tutors,Room rentals/housing',
      'Lost and found,QR code,Notices,Study recruitment/research study,Concerts',
      'Elections,Volunteer opportunities/volunteering,Textbooks for sale/textbooks,Map',
      'Pushpins/pins,Staples,Tape',
      'Torn phone numbers/tear off tabs',
    ]),
    entry(
      'Campus corners',
      2,
      'You’re at a campus crosswalk. What can you spot?',
      [
        'Cars/car,People/students,Traffic lights/lights',
        'Bus/buses,Bikes/bicycles,Crosswalk button/button,Stop sign',
        'Lines/stripes,Sidewalk,Curb,Pedestrian signal/walk sign,Truck',
        'Scooter,Skateboard,Dog,Bench',
        'Drain,Manhole,Bollard',
        'Tactile paving/yellow bumps',
      ],
    ),
    entry(
      'Campus corners',
      3,
      'Walking down a Whidden Hall corridor. What might you see?',
      [
        'Doors/door,People/students,Posters',
        'Name tags/names,Room numbers/numbers,Carpet,Lights',
        'Exit sign,Elevator,Stairs,Shoes,Windows',
        'Fire extinguisher,Fire alarm,Whiteboard,Trash can/garbage',
        'Smoke detector,Doorstop,Security camera',
        'Evacuation plan/fire map',
      ],
    ),
    entry(
      'Campus corners',
      4,
      'A Mac classroom is getting a tech upgrade. What should it have?',
      [
        'Projector,Screen,Computer/laptop',
        'Microphone/mic,Speakers,Outlets/plugs,Wifi',
        'Smartboard,Camera/webcam,HDMI cable/hdmi,Monitor,Tablet',
        'Document camera,Charging station,Clicker,USB ports',
        'Lecture capture/recording system,Touch panel,Digital clock',
        'Hearing loop/induction loop',
      ],
    ),
  ],
  [
    entry(
      'Student life',
      1,
      'You’re selling something after moving out of res. What is it?',
      [
        'Mini fridge/fridge,Textbooks/books,Desk',
        'Chair,Lamp,Mattress,Fan',
        'Mirror,Rug,Microwave,Monitor,Clothes',
        'Kettle,Storage bins/bins,Headboard,Bookshelf',
        'Drying rack,Shower caddy,Mattress topper',
        'Bed risers',
      ],
    ),
    entry(
      'Student life',
      2,
      'What would you put in a care package for a homesick Marauder?',
      [
        'Snacks/food,Candy,Chocolate',
        'Letter/note,Photos/pictures,Cookies,Chips',
        'Blanket,Tea,Socks,Hoodie,Gift card',
        'Stuffed animal/plushie,Coffee,Flowers,Money/cash',
        'Soup,Hand cream,Book',
        'Handwritten recipe/recipe card',
      ],
    ),
    entry(
      'Student life',
      3,
      'Your Mac club needs money. How are you raising it?',
      [
        'Bake sale,Donations,Fundraiser/fundraising',
        'Raffle,Merch/merchandise,Sponsorship/sponsors,Ticket sales/tickets',
        'Car wash,Food sale,Crowdfunding/gofundme,Membership fees/dues,Grants',
        'Auction,Bottle drive,Concert,Pizza sale',
        'Trivia night,Photo booth,Game tournament',
        'Plant sale/sell plants',
      ],
    ),
    entry(
      'Student life',
      4,
      'It’s your first week at Mac. Name an icebreaker topic.',
      [
        'Name,Program/major,Year',
        'Hometown/where you’re from,Hobbies,Faculty,Fun fact',
        'Music,Sports,Food,Classes/courses,Residence/res',
        'Pets,Movies,Travel,Clubs',
        'Dream job,Siblings,Languages',
        'Biggest irrational fear/irrational fear',
      ],
    ),
  ],
  [
    entry(
      'Study mode',
      1,
      'What would you put on the front of a Mac assignment?',
      [
        'Name,Student number/student id,Title',
        'Course code/course,Date,Professor/prof,Section',
        'TA,Due date,Assignment number,Group members,Page number',
        'Email,MacID,Tutorial number,Word count',
        'Department,Faculty,University name/McMaster',
        'Academic integrity statement',
      ],
    ),
    entry(
      'Study mode',
      2,
      'What file type might your TA ask you to upload to Avenue?',
      [
        'PDF,Word/docx/doc,PowerPoint/ppt/pptx',
        'Excel/xlsx/xls,PNG,JPG/jpeg,ZIP',
        'TXT,CSV,MP4,Python/py,MP3',
        'HTML,WAV,Java,Pages',
        'SVG,R script/r,Notebook/ipynb',
        'LaTeX/tex',
      ],
    ),
    entry('Study mode', 3, 'What might you colour code in your Mac calendar?', [
      'Classes/lectures,Exams/finals,Assignments',
      'Midterms,Deadlines/due dates,Tutorials,Labs',
      'Work/shifts,Study time/studying,Clubs,Meetings,Quizzes',
      'Gym,Meals/lunch,Commute,Office hours',
      'Sleep,Reading week,Laundry',
      'Course enrolment appointment/enrolment',
    ]),
    entry(
      'Study mode',
      4,
      'You’re citing a source in an essay. What kind of source?',
      [
        'Book,Article/journal article,Website',
        'Paper/research paper,Journal,Textbook,Newspaper',
        'Video/youtube,Report,Interview,Lecture/slides,Podcast',
        'Thesis,Film/movie,Magazine,Dataset/data',
        'Photograph/photo,Letter,Speech',
        'Museum label/exhibit label',
      ],
    ),
  ],
  [
    entry(
      'Around Hamilton',
      1,
      'Your HSR bus is packed. What are you holding onto?',
      [
        'Pole/rail,Phone,Bag/backpack',
        'Seat/seat back,Strap/handle,Friend,Water bottle',
        'Coffee,PRESTO card/presto,Wallet,Books/book,Headphones',
        'Umbrella,Keys,Lunch,Jacket',
        'Groceries,Gloves,Overhead bar',
        'Last shred of dignity/dignity',
      ],
    ),
    entry(
      'Around Hamilton',
      2,
      'Name something on a Hamilton bus stop sign or shelter.',
      [
        'Route number/number,Bus stop number/stop id,HSR/logo',
        'Schedule/timetable,Map,Ads/ad,Bus route/route name',
        'Bench,Glass,Roof,Street name,Directions',
        'QR code,Phone number,Website,Sticker',
        'Graffiti,Trash can,Accessibility symbol',
        'Service change notice/detour notice',
      ],
    ),
    entry(
      'Around Hamilton',
      3,
      'You’re leaving Westdale for a road trip. What’s your first stop for?',
      [
        'Gas/fuel,Coffee,Food',
        'Snacks,Washroom/bathroom,Water,Breakfast',
        'Lunch,Friends/pick up friends,Directions,Groceries,Photos',
        'Charger,Ice,Drinks,Cash/atm',
        'Air for tires/tire pressure,Windshield fluid,Parking',
        'Motion sickness pills/gravol',
      ],
    ),
    entry(
      'Around Hamilton',
      4,
      'What might you see from Pier 8 on a day off?',
      [
        'Water/lake,Boats/boat,Geese/goose',
        'Ducks,People,Sailboats,Bikes',
        'Pier,Dogs,Seagulls/gulls,Benches,Ships',
        'Sunset,Kayaks,Trails,Swans',
        'Fishing rods,Buoy,Lighthouse',
        'Cormorant',
      ],
    ),
  ],
  [
    entry('Mac moments', 1, 'Your phone goes off in lecture. Who’s calling?', [
      'Mom/mum,Dad,Friend',
      'Spam/scam,Parents,Partner/boyfriend/girlfriend,Roommate',
      'Sibling/brother/sister,Boss/work,Delivery driver,Grandma,Doctor',
      'Bank,Landlord,Dentist,Group partner',
      'Recruiter,Grandpa,Pharmacy',
      'Wrong number',
    ]),
    entry(
      'Mac moments',
      2,
      'Your laptop is at 1% in Mills. What do you do first?',
      [
        'Charge it/charge,Find an outlet/outlet,Get charger/charger',
        'Save file/save,Close laptop,Ask a friend/ask for charger,Panic',
        'Lower brightness/brightness,Battery saver,Close tabs,Go home,Cry',
        'Switch to phone/phone,Borrow charger,Email file,Turn off wifi',
        'Screenshot,Print,Send to group',
        'Take a photo of screen/photo of screen',
      ],
    ),
    entry(
      'Mac moments',
      3,
      'You just unzipped your pencil case midterm. What’s in there?',
      [
        'Pen,Pencil,Eraser',
        'Highlighter,Sharpener,Ruler,Calculator',
        'Lead/pencil lead,Marker,Sticky notes,Correction tape/whiteout,Mechanical pencil',
        'Paper clips,Scissors,Glue stick,USB stick/usb',
        'Protractor,Compass,Binder clips',
        'Eraser crumbs/eraser dust',
      ],
    ),
    entry(
      'Mac moments',
      4,
      'What’s the first thing you check when Mosaic finally loads?',
      [
        'Grades/marks,Schedule/timetable,Classes/courses',
        'Balance/fees,Exam schedule/exams,Enrolment/enrollment,Tuition',
        'Transcript,Financial aid,Account,Waitlist,Holds',
        'Personal information,Tax forms,Academic requirements,Shopping cart',
        'Direct deposit,Addresses,Emergency contacts',
        'Preferred name',
      ],
    ),
  ],
  [
    entry(
      'Wildcard',
      1,
      'Name a colour you’d pick for a Mac intramural jersey.',
      [
        'Maroon,Red,Black',
        'White,Gold,Blue,Green',
        'Pink,Purple,Yellow,Orange,Grey/gray',
        'Teal,Navy,Silver,Burgundy',
        'Turquoise,Lavender,Beige',
        'Chartreuse',
      ],
    ),
    entry(
      'Wildcard',
      2,
      'You’re starting a band for a Mac show. Name an instrument you need.',
      [
        'Guitar,Drums,Keyboard',
        'Bass/bass guitar,Piano,Electric guitar,Acoustic guitar',
        'Violin,Trumpet,Saxophone/sax,Flute,Ukulele',
        'Clarinet,Cello,Trombone,Synthesizer/synth',
        'Harmonica,Banjo,Tambourine',
        'Theremin',
      ],
    ),
    entry(
      'Wildcard',
      3,
      'You’re editing a Mac campus vlog. Name a shot you’d include.',
      [
        'Campus/buildings,Friends,Food',
        'Library,Class/lecture,Residence/res,Gym',
        'Bus,Walk to class,Outfit,Coffee,Study session/studying',
        'Sunrise,Sunset,Geese,Club meeting',
        'Time lapse,Campus tour,Outtakes',
        'Squirrel close up/squirrel',
      ],
    ),
    entry(
      'Wildcard',
      4,
      'Movie night on Alumni Field. What are you bringing?',
      [
        'Blanket,Popcorn,Snacks',
        'Chair,Friends,Drinks/water,Pillow',
        'Jacket,Chips,Candy,Hoodie,Phone',
        'Bug spray,Flashlight,Picnic mat/mat,Chocolate',
        'Thermos,Hand warmers,Portable charger',
        'Inflatable couch/air sofa',
      ],
    ),
  ],
]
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
