# Mossbell

A tiny riverside village with one raccoon, Biscuit, living in it. Everyone who opens the page is watching the same
moment of the same life, day and night. Visitors can look around and
ask him things but can't affect him. Only the owner of this repository can tell him something that he really hears.

It all runs on GitHub: there is no server. A few times an hour, or whenever GitHub gets round to it, a workflow works out the next stretch of his life and
puts it on the `life` branch. Every page reads that file and lives it forward to the exact moment by the same rules.

## Setting it up

1. Merge to `main`. "Keep Biscuit going" starts him, then "Publish to GitHub Pages" puts the page up
   (Settings → Pages → Source must be "GitHub Actions").
2. For ideas from an AI model, add a repository secret (Settings → Secrets and variables → Actions → Secrets):
   `GEMINI_API_KEY` or `GROQ_API_KEY`, which have free plans, or `ANTHROPIC_API_KEY`, which is paid. With Gemini and Groq
   together, Groq is asked when Gemini has no answer. With a Claude key, only Claude is used. Without
   either he runs on his own ideas. Never put a key in a file here.
   Before using Gemini, read [Google's terms](https://aistudio.google.com/docs/terms): among other things they rule out
   sites likely to be visited by under-18s, and its free tier for anything offered to users in the EEA, Switzerland or the UK.

Optional repository variables: `DAILY_LIMIT`, dollars a day (at most 1. With a Claude key it is 1 unless you set it lower. With
Gemini and Groq there is no limit unless you set one);
`GEMINI_MODEL`, if Google retires the usual one; and `SEARCH_DOMAINS`, a comma-separated list of the only sites his
searches with Claude may look at.

### Moving a saved life in

A life from the old version is stored in one browser on one device. On that device, in the same place he was kept
(Safari and the Home Screen app each have their own): About Biscuit → scroll to the end → Move my Biscuit here, and
follow the steps. He keeps his age, friends, tastes, habits, memories and diary, and lives through the time since. It
works once. The stand-in from before is kept as `life-before-move.json`, and the copy in the browser is not touched.
The `life` branch is as public as this repository.

### Telling him something

In the page's Ask panel, type "I'm your owner" once on each device. That shows a Tell button. It opens a GitHub issue
called "To Biscuit" with your words in it, and pressing Create there sends it. About five minutes later he hears it, at
the same moment on every page, and his answer shows in the panel. It becomes a thought and a memory, can start an interest, and leans on what he feels like
doing for a day and a half of his time. He still decides for himself. The page shows it on its way, and the issue closes
itself. The words are public. Anyone can find the Tell button, but letters from any other account are ignored.

For a longer letter, up to a page, press Tell with nothing typed. It turns up as an envelope on his doorstep, and he
opens it when he finds it. What you say about yourself in it ("I live…", "I like…", "My name is…") he keeps for good, in
your words. He makes up his own mind what you are like, and leaves you notes on the hill. If any of it can't be read, or
it is longer than about 1,600 letters, he gets none of it, and the issue says so.

### If he stops

Pages carry on by themselves for two days without news, then he waits. GitHub can run scheduled workflows late, and
turns them off in public repositories after 60 days without activity. To start him again: Actions → Keep Biscuit
going → Enable workflow, or Run workflow. Don't delete the `life` branch. It is him, and the record of the money.

## Working on it

`npm run keep` makes or continues a life in `data/`, `npm run dev` shows it, `npm test` runs the tests.

### The test bench

`bench/` finds out whether a change to his mind is any good before he gets it. It takes 12 real saves from the `life` branch, lets the keeper live the next few hours of each, and keeps 43 moments when his mind would be asked something: choices, talks, diary pages, dreams and the rest. It never touches the town.

- `npm run bench -- run NAME --url http://127.0.0.1:8081` asks a mind on this computer about all of them, and gives marks: whether he said something usable, got it right the first time, kept to his way of talking, made up a name or number, copied what he was given, or said the same thing twice. It takes up to an hour. If it is stopped, the same command carries on. `--only talk,page` asks about some of them, `--goes 2` asks more than once, and `--luck 2` throws the dice again, which shows how much two runs differ when nothing has changed
- `npm run bench -- compare NAME NAME` sets two runs side by side, moment by moment, and says when the difference could just be luck. It also writes a blind sheet, so that somebody can say which sounds more like him without knowing which is which
- Everything goes in `data/bench/`. When the town's rules change, the moments are found again, and earlier runs can't be compared with new ones

On the laptop at home his own mind is on port 8080, and a run there would hold him up. Use another computer, or a second mind on another port while there is time to spare.

## How he works

- `src/sim/` is the simulation: seeded, fixed timestep, no drawing (a test enforces this). The keeper and every page run the same code
- `exact.ts` replaces the few sums that browsers round differently, so that every page gets the same answer
- `activities.ts` lists what he can do, `mind.ts` scores it and explains the choice, `simulation.ts` carries it out
- `growth.ts` is how he changes: practice shifts his odds, experience changes what he likes, friends and events pull him toward interests, anything he overdoes loses its shine for a few days, and interests and usefulness shape what he builds
- `friend.ts` is whoever writes to him: their letters, what they have said about themselves, how he pictures them and what he wants to ask
- `crafts.ts` is what can be made. A design is a list of simple shapes. Whether it is a seat, a swing, shelter, a light or a place to grow food is worked out from where the shapes are, so nothing about how it gets used is written in advance. Neighbours decide for themselves whether to use it
- `pastimes.ts` is what he can invent to do. When he gets tired of the usual things he makes up a new one: a list of places to go and ways to move, with a name. What it does for him is worked out from the steps, he weighs it up like anything else, and he gives up the ones that go badly
- `self.ts` is what he believes about himself and his world, at most one belief about each of five things. They come from what the owner tells him, his nightly reflection and his own life. A belief settles in over time, and new ideas can shake or replace it. They show up in his thoughts, diary, answers, choices and inventions
- `aims.ts` is what he wants, beyond the next hour. A plan is a few small acts (get, give, leave, bury, look, ask, try) spread over hours or days, one plan at a time. What he puts down really lies there: a neighbour, the fish or the wind may take it, and seeds grow. Neighbours have tastes he can only learn by giving, and kindness and stolen carrots both come back to him later. He isn't told what happened, so he has to notice, and what he notices is usually where his next plan comes from
- `rules.ts` is code of his own that changes how he behaves: up to seven rules in a tiny fixed language, such as “when lonely, go and see Otto”. He writes them from what has gone well or badly, tests each by tossing a coin over whether to obey it and comparing how he fares, and rewrites or crosses out the ones that don’t help. A rule only tips the scales, and no AI writes them
- `code.ts` is his programming language. Once he wonders how his world works, he may start writing small programs that draw in chalk on the plaza and can react to the hour, the weather and his friends. He makes mistakes, comes back to fix them, and improves old ones
- `heart.ts` is what stays with him. A day that goes worse than he is used to leaves him low for two or three, and telling a friend helps. Friendships cool if he stays away and can be hurt, by missing carrots, a sharp word or a remark that stung. Then it is awkward for a while, and he has to go round and put it right. It never goes so low that he stops looking after himself
- `story.ts` is what his life is about just now: one or two things that really happened and still matter, such as a neighbour he nearly lost or a job that has fallen to him. His own mind says how it is with him and what he feels like doing about it, and says it again differently every couple of days or when something happens. It leans on his choices, his diary and what he tells Fergus. It ends when it stops being so, or fades
- `talks.ts` is his proper talks. Most chats are only company, but once or twice a day he and a neighbour have something to say: a falling out, something he has been wondering about them, whatever matters to him, or something left over from last time. The code works out what it is and what each of them really knows, his mind finds the words for both, and it changes something: a worry lifts, a new one starts, they make it up, or it comes out wrong
- `books.ts` is the real books Otto lends him, ten of them so far, from Aesop to Camus. He reads one in three sittings: the main idea, the hard part, and what people have argued about ever since. `keeper/shelf.ts` tells them in plain words with a few of the writer’s own lines, and never says whether the writer is right or what to make of it. His own mind says that (`keeper/reading.ts`). It can turn into a talk, go in his diary or shake something he believes. At the end he says what he makes of the whole book, which he keeps, and picks the next. He can give up on one. The quoted lines are from old translations on Project Gutenberg, which belong to everybody. Camus isn’t old enough, so he is only described
- `folk.ts` is the neighbours. Each has needs, choices, memories, tastes and friendships of their own, run by the same code as Biscuit, with their trade as a strong habit. Plans, inventing, building, programming and diaries are still only his
- `diary.ts` writes a page each night from things that really happened
- `src/sound/` is the music and the town's sounds, made in the browser with no recordings. `score.ts` writes the tune from the time, so everyone hears the same one, and `cues.ts` listens to the simulation without touching it
- `src/sim/notes.ts` is the notes he leaves about the town. Tap one to read it. He always has words of his own, and the AI may find better ones
- `src/sim/keeps.ts` is long-term memory: every five days or so he puts away one to three things for good, each tied to a real day, and they feed back into his thoughts, plans and answers
- `src/sim/dairy.ts` is cheesemaking: what really happens to milk, which he has to find out by changing one thing at a time
- `src/sim/calendar.ts` and `src/sim/seasons.ts` are the time of year. The town has the owner's real date, so it snows in winter, blossoms in spring, has fireflies in summer and drops its leaves in autumn. The date comes from the life file, never from the reader's clock, so everybody sees the same day. Some things he can only do for part of the year, and a snowman lasts as long as the snow does
- `src/sim/things.ts` and `src/sim/museum.ts` are his museum. There are 47 things to find, each in its own months, hours and weather, some of them rare. He goes out looking, sits over what he found, and decides whether it goes on a shelf, home with him, or to a friend. `keeper/labels.ts` asks a local model for the label in his words. Living things are drawn and let go. The page shows what he has and the gaps that are left
- `src/sim/home.ts` is the inside of his house: what he has made for it, been given, or brought home, and where he has put it, which goes by what he likes at the time. `src/render/furnish.ts` draws it. Tapping his house, the library or the café on the page opens the front to see in, and makes no difference to him
- `src/sim/fair.ts` is the days that are different: Pim the trader every ten days, Juniper playing in the plaza on every other seventh night, a contest for the longest fish, the first proper snow, and the birthdays and big days of the real year. What is on is worked out from the calendar. Nobody is sent: it only makes going more tempting, and the diary says who came. `src/render/fair.ts` hangs the lanterns
- `src/sim/newcomer.ts` is Tam, an otter who turns up with a tent by the river. They have the same brain as the other neighbours and start out knowing nobody. After a few weeks of town days they stay, and live on a boat, if Biscuit and the others have come to like them. If not, they go, and may try again much later.
- `src/sim/kite.ts` is kites: how one flies depends on its shape, its tail, how well he made it and the wind, and he has to find that out by flying them. Nobody tells him he can. He has to notice the old newspapers outside the library
- `src/sim/sourdough.ts` is sourdough, the fourth wish that came true: a jar with something alive in it on a crate by the bakery, that nobody mentions. It lives by his door and wants feeding. How long dough takes goes by the jar and the weather, and he only knows how long he waited last time. A good loaf is for taking to somebody. If they have fallen out it gets him to the door, and the rest is up to them
- `src/sim/roots.ts` is the root bridge, his sixth wish. An old willow has a root out over the river where Fergus’s ferry used to cross. He ties it on with a knot he finds on Fergus’s mooring post, waits about three weeks for it to grow, and sleeps on it.
- `src/sim/hat.ts` is the tiny green hat, his fifth wish. There’s an empty peg by the well. He sews a hat for it until one holds together, and the neighbours remember Fergus because of it, each in their own time.
- `src/sim/pastry.ts` is pastry wheels, the first wish that came true: he makes a wheel out of what is in his pockets, cuts pastry with it at an old table by the bakery, and learns from the tray which wheel is any good. He is never told it was built for him
- `src/sim/bonsai.ts` is his bonsai, the second wish that came true: a tiny tree in a cracked dish that nobody mentions. It dries out, drinks the rain and grows shaggy whether he is there or not, and he learns what it needs from its leaves. It can lose every one of them, but it always comes back if he keeps looking after it
- `src/sim/riddles.ts` is his riddles, the third wish that came true: an old slate by the bench on the lane, with chalk on a string, that nobody mentions. He picks something and two true lines about it. Whoever goes past may stop and think, get it straight away or give up, and the rain washes it off. He learns from what they do how much a line should give away
- `src/sim/wishes.ts` is what he wishes for: something he has been keen on for days that the town has no way of letting him do. The keeper pins each wish up as a GitHub issue called “Biscuit wishes”, one at a time. A wish is an idea and never an instruction: nothing is built from it unless the owner says so, and closing the issue settles it. He is never told which way it went
- `src/sim/deep.ts` is the water under the well: short lists of habits that are copied with mistakes, and nothing that says what they should become. `src/sim/well.ts` is where it meets the town. It holds only what can be seen or heard from above, never what Biscuit should make of it
- When he visits Fergus's grave, what he says there comes from his own small mind: real news, and something he'd like to ask (`newsFor` in `keeper/local.ts`). It is only words, so nothing he does afterwards depends on it
- `src/sim/calling.ts` is what Fergus kept to himself. Every night he did a small thing at the well, and it slept. Now nobody does. It wakes over about a hundred days: the fish go, the garden turns to look at it, neighbours walk to it in their sleep, and in the end it takes them. What he used to do has three parts, picked once for the whole life. Biscuit works it out from pages of the logbook, from what the neighbours half remember, and by trying things at night, and he is never told. If he manages it, whoever was taken comes home, and it is his job every night from then on. If he doesn't, the market is under water for good
- `src/sim/murk.ts` also has his dreams about the voice: whoever writes him letters. One comes in the night or two after a letter, and every six days or so after that. It is made of something the voice really said, muddled up with something of his own. He never sees a face, and it never tells him who it is
- `src/sim/murk.ts` is his dreams about the well. At most every other night, if he has noticed something new there, he dreams about it: only what he really noticed, muddled up with something of his own. His small mind finds the words, and nothing tells him what is really down there. A dream nudges how he already felt about the well, and no more
- `keeper/recall.ts` picks what comes back to him as he makes a choice: strong memories to do with the moment, how it went last time, what he has read, and who he hasn't seen. It is all his own already
- `src/sim/will.ts` is where his choices are made. Ordinary code works out what he could do next and how strongly each thing pulls at him. While he stands and thinks, his own small mind picks from that list, and says what he is thinking and what he is still turning over, which it is told again next time
- `keeper/local.ts` talks to that mind: Qwen4 35B, a free open model that runs on the same machine as the keeper, at home or on GitHub (`server/wake.sh`, which falls back to Qwen3.5 4B). It makes his choices hours ahead. Where it hasn't got to yet, he follows the strongest pull, as he always did
- `src/timeline.ts` is the file format and the replay. `src/live.ts` is the page's side of it
- `keeper/plan.ts` is the regular run. It lives him three hours ahead, or as far as his small mind has got, which writes his diary pages along the way, and when he wants an idea, asks for it and writes the answer down with the exact tick it reaches him. Its own ideas never change the next 20 minutes, which somebody may already be watching. Your words take a fast lane: published first and by themselves, three minutes ahead

## What the AI may do

Ordinary code runs his body, his needs and the town, and says what is possible. His small mind (`keeper/local.ts`) chooses between those things. It answers with a number from a list and two short lines of text, has no web access or tools, is started before any key is present, and its program and model are pinned by checksum. `keeper/brain.ts` asks Claude, Gemini or Groq for help at seven kinds of moment: making a plan, writing a program, being told something by the owner, taking up an interest, looking
something up, designing something to build and inventing something new to do. He writes his diary with his own small mind, a page at a time, from what really happened that day, and nobody else is asked. If there is no answer in time, he uses his own idea.

- **Money.** Gemini and Groq are meant to be used on their free plans, so they have no dollar limit, only the providers' own allowances and the hours `PACE` leaves between ideas. If you ever turn billing on for either, set `DAILY_LIMIT` first. With a Claude key, or with `DAILY_LIMIT` set, `keeper/ledger.ts` sets aside the most a call could cost, and pushes that to the `life` branch, before it is made. If the push fails there is no call. It refuses a call that could pass the day's limit (days are UTC). A lost answer stays charged in full. When Gemini is busy it is asked again a few times, on two models, and the money goes back if every try was turned away, since Google doesn't charge for those. Where a lost answer may have cost something, the same service isn't tried again. A model refusal is not retried on another model, since that would cost more
- **Web, with Gemini or Groq.** `keeper/wikipedia.ts` searches English Wikipedia and reads one page. The model only picks facts from that text, and each must come with a passage that is really on the page. Google's own search isn't used: its terms don't allow the results to be shown to the public. Free calls are counted at the paid price, so a `DAILY_LIMIT` holds even if billing is turned on
- **Web, with Claude.** One separate call can use Anthropic's web search tool and nothing else. It isn't told about the town and can only return up to three short sentences with their sources
- **Text from the web is never an instruction.** It is filtered, passed on only as marked data, and shown only as text
- **No generated code runs, anywhere.** His own programs are lists of eight fixed words that can only draw. `run` in `src/sim/code.ts` works through them with a limit on time and size, and nothing is ever passed to the JavaScript engine. Designs, plans, invented activities and pages are checked piece by piece against fixed lists and limits. The older search tool is used because the newer ones let the model run code to filter results
- **Visitors.** They can ask him questions, and `src/talk.ts` answers on the page from what is really in his head, with no AI. A question isn't sent or kept, and he never knows he was asked. The page sends nothing anywhere. Only people who can write to this repository can run the workflow
- **The owner's words.** `keeper/inbox.ts` reads issues called "To Biscuit" and checks the account number GitHub puts on them. The words are filtered, given to the model only as marked data, and `src/sim/heard.ts` limits what they can do to him

Adding `?film` to the page's address shows a trial look: long shadows, glowing lamps and a soft blur, drawn by `src/render/film.ts`. It only changes how the town is drawn. It does less by itself on a device that can't keep up.

`keeper/claude.ts` and `keeper/gemini.ts` hold the models and their prices. If prices change, change them there.
