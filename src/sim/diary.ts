import { isLow } from './heart';
import { Rng } from './rng';
import type { DiaryEntry, LifeEvent, SimState } from './state';
import { villager } from './villagers';

/**
 * Biscuit's own account of things. Keys are `activity:outcome`, so a line can only be used when that exact
 * thing happened. {who}, {topic} and {n} (how many times it has now happened) are filled in from the event.
 */
const LINES: Record<string, readonly string[]> = {
  'nap:0': ['I lay down under the oak to think. I did not think.', 'I had a nap so good that I forgot which day it was.', 'I rested my eyes under the oak and they stayed rested for ages.'],
  'nap:1': ['The oak dropped an acorn on my head while I slept. I have decided it was a present.', 'Woke up with an acorn on me. Thank you, oak.'],
  'doze:0': ['I fell asleep standing up, or nearly. I woke up somewhere I did not remember choosing.', 'My legs stopped and then the rest of me did. I am told this is called being tired.'],
  'bun:0': ['I had a bun. It was warm. I have nothing to add.', 'The bakery had a bun with my name on it. Not really, but I ate it before anyone could check.', 'I chose the biggest bun and carried it to the bench like a baby. Then I ate it, which is where the comparison ends.', 'Bun report: flaky, golden, gone.'],
  'bun:1': ['There was SECRET JAM in my bun. I looked round to see if anybody else knew.', 'I bit a perfectly ordinary bun and it had jam inside. Life is full of doors.'],
  'toast:0': ['I had toast at home. The crumbs are living on the floor now.', 'I searched my own pantry like a burglar and got away with toast.', 'I made toast. It was brown on both sides, on purpose.'],
  'toast:1': ['I found the emergency biscuits behind the flour. I hid them there from myself. Well played, me.', 'Emergency biscuits! I declared an emergency.'],
  'cocoa:0': ['I had cocoa at the café and wore the foam for a while afterwards.', 'Cocoa again. That makes {n}. I am not counting, but that makes {n}.', 'I sat in the café and got warm from the middle outwards.'],
  'cheese:0': ['I tried the cheese at the market, for research. More research is needed.', 'I had a sample of cheese and then, in a different voice, another sample of cheese.', 'The cheese was nutty. So was the way I ate it.'],
  'cheese:1': ['I ate soap. It was next to the cheese. I would like that written down as the soap’s fault.', 'Important discovery: not everything pale and square is cheese. I burped a bubble.'],
  'berries:0': ['I ate berries in the park until my paws went purple. They are still purple. They are on this page.', 'I bought berries to be sensible and ate them in a way that was not.', 'I had berries on the bench. One for me, one for me, and so on.'],
  'carrot:0': ['I borrowed a carrot from the garden. I will not be giving it back, because of what I did to it.', 'If anyone asks, I do not know anything about a carrot.', 'I dug up one carrot. The other carrots saw everything.'],
  'carrot:1': ['I took a carrot and then felt bad about it. The feeling was shorter than the carrot.', 'Dear Wren, if you are reading my diary, then we have both done something wrong.'],
  'bins:0': ['I looked in the café bins. People throw away the best bits.', 'I dined at the bins. No table, no waiting.', 'I had half a scone of unknown age. We were strangers and then we were not.'],
  'bins:1': ['There was a WHOLE CROISSANT in the café bins. I cannot write any more about it. My paw is shaking.', 'Whole croissant. In the bin. Whole.'],
  'wash:0': ['I washed my bun in the pond so it would be nice and clean. Now there is no bun. I have questions for the pond.', 'I washed a bun and it left me. I keep doing this. I will keep doing this.'],
  'fish:0': ['I fished all that time and caught nothing. The clever fish waved a fin. It knew what it was doing.', 'No fish. I told everyone I was only holding the rod for a friend.', 'I went fishing. The fish did not.'],
  'fish:1': ['I CAUGHT A FISH. It was silver and I was magnificent.', 'I got a fish off the dock! I meant to show someone, but then I had eaten it.', 'Another fish for me. That is {n}. The pond must be getting nervous.'],
  'fish:2': ['I caught a boot. Left foot. That is {n} so far. Somebody in the pond is hopping.', 'I pulled and pulled and it was a boot. I said good afternoon to it anyway.'],
  'fish:3': ['I caught the clever fish. We looked at each other for a long time. Then I let it go. Nobody will believe me, so I am only telling you.'],
  'stones:0': ['I threw stones at the river. The river kept them.', 'I am nearly good at skipping stones. Plop is a kind of skip.'],
  'stones:1': ['FIVE SKIPS. I turned round and there was nobody there. It still counts. It counts, doesn’t it?', 'My stone went across the river like it had somewhere to be. Five skips!'],
  'sunset:0': ['I went to the bridge and watched the sun go behind things. I said goodnight to it. It is only polite.', 'The sky went the colour of the inside of a peach. I got hungry and also a bit sad, the nice kind.', 'I watched the sun go down. I did not do anything else. It was plenty.'],
  'fireflies:0': ['A firefly sat on my nose. I held my breath so long that I saw some extra ones.', 'I counted the fireflies by the pond and got to nine, and then one of them was on my face.'],
  'read:0': ['I read some more of my detective book. I suspect the duke. I always suspect the duke.', 'I read in the big chair. I skipped a bit with no food in it.', 'I learned a new word at the library and have already lost it.'],
  'read:1': ['It was NOT the duke. I had to go and stand outside.', 'I finished my mystery. I was wrong the whole way through and I loved it.'],
  'atlas:0': ['I found Mossbell in the atlas. It is smaller than my paw. I covered it up and everything went quiet.', 'The atlas says there is a sea. I would like to see it, but not on an empty stomach.'],
  'sniff:0': ['I smelled the flowers one by one so that none of them would feel left out.', 'I went to smell the garden. The yellow ones are winning.', 'One of the flowers smelled of Tuesday. I went back to make sure.'],
  'sniff:1': ['I put my nose in a flower and there was a BEE in there. We both screamed.', 'A bee and I wanted the same flower. The bee can have it.'],
  'oak:0': ['I sat under the oak and did nothing at all, very well.', 'I saw a cloud like a bun, then a cloud like a cloud.', 'I leaned on the oak. The oak leaned back. That’s friendship.'],
  'dig:0': ['I dug for treasure and found a hole. It’s a good one. I left it there for people to enjoy.', 'No treasure under the oak yet. The worms say keep going.'],
  'dig:1': ['I dug up a brass BUTTON. That makes {n}. I am rich and I must be careful who I tell.', 'I found a button under the oak. Somewhere there is a coat that misses me.'],
  'dig:2': ['I dug up a tiny iron key. I tried it in every door I own. I own one door.', 'I found a key today. It doesn’t open anything. YET.'],
  'butterfly:0': ['I chased a butterfly for the exercise. The butterfly got the exercise.', 'I nearly caught a butterfly. I don’t know what I would have done next. Said hello, I think.'],
  'butterfly:1': ['I gave up on the butterfly and sat down, and then it sat on MY EAR. I didn’t move until my foot went to sleep.'],
  'explore:0': ['I went to the edge of the woods to see what was there. Woods.', 'I went exploring. I was very brave up until the rustling, which was me.', 'I looked behind a tree I had never looked behind before. It was the back of the tree.'],
  'explore:1': ['I found a mushroom that looks EXACTLY like Otto. I told it to keep the noise down.', 'There’s a mushroom in the woods with Otto’s face. I didn’t know how to bring it up.'],
  'explore:2': ['An owl nodded at me in the woods. I nodded back. I think I have agreed to something.'],
  'ghosts:0': ['I went ghost hunting in the fog. Something grey and stripy was following me. It was my tail. I’m not ready to laugh about it.', 'It was foggy, so I looked for ghosts. I found one, and it was attached to me.'],
  'browse:0': ['I looked at every stall and bought nothing. I felt about forty years old.', 'I went round the market with my paws behind my back so they wouldn’t do anything.'],
  'watch:0': ['I sat outside the café and watched people have their days. Everyone walks as if they’re late for something nice.', 'I did some people-watching. I think I saw someone watching me. Professional respect.'],
  'wish:0': ['I made a wish at the well. I’m not allowed to say what it was, but it rhymes with “uns”.', 'I shouted hello down the well and it said hello back, in my voice. Clever.', 'I gave the well a coin. That is {n} wishes it owes me.'],
  'dance:0': ['I danced in the plaza all by myself and took a bow. The lampposts were a good audience.', 'My feet did a dance and the rest of me went along with it.'],
  'chat:0': ['I had a talk with {who}. We covered {topic}.', '{who} told me all about {topic}. I said “mm” in the right places.', 'I went to find {who} and we talked about {topic} until we both forgot why.', '{who} laughed at something I said. I’m going to say it again tomorrow.', 'I told {who} about my day so far, and now {who} is in it.'],
  'chat:met': ['I met {who} today, properly, with names. I said mine twice in case.', 'There’s someone called {who} who knows about {topic}. I would like to know someone who knows about {topic}.'],
  'chat:friends': ['I think {who} and I are friends now. Nobody said so. You can just tell, like when toast is done.', '{who} is my friend. I’m writing it down so that it’s official.'],
  'chat:gift': ['{who} had saved something for me to eat. For ME. On purpose. I have thought about it all day.', '{who} gave me a treat and said it was nothing. It was not nothing. It was delicious.'],
  'stars:0': ['I went up the hill and the stars were all out. I think I found a new one shaped like a spoon.', 'I looked at the stars until I felt very small and very comfortable.', 'I lay on the hill. There are so many stars. I hope somebody is looking after them.'],
  'stars:1': ['A SHOOTING STAR! I had a whole list of wishes and in the panic I said “buns”. No regrets.', 'I saw a star fall off. I made a wish, and then I worried about the star.'],
  'telescope:0': ['I looked at the moon up close. It has freckles. I waved, in case.', 'I had a go on the telescope. The moon is much nearer than people let on.'],
  'shelter:0': ['It rained on me. I took it personally.', 'I got caught in the rain and had to wait it out with my tail over my feet.', 'The sky leaked again. I hid until it was fixed.'],
  'rainwatch:0': ['I watched the rain from my window and bet on the drops. I lost to myself.', 'It poured, and I was indoors. That’s the best way round.'],
  'snowwatch:0': ['I sat at my window and watched the snow. Nobody up there is in any hurry.', 'It snowed and I was indoors with a blanket. We both did our jobs.'],
  'flakes:0': ['I ate some of the weather. It was cold, and there wasn’t much to it.', 'I caught snowflakes on my tongue. I lost count, because my tongue can’t count.'],
  'flakes:1': ['A snowflake sat on my nose long enough to be looked at. Six arms. I’ve only got two, and I still drop things.'],
  'bugs:0': ['I went looking for bugs. They went looking for somewhere I wasn’t.', 'I turned over some stones and put them all back the way they were. That’s manners.', 'I spent a good while on my tummy in the grass. It’s busier down there than it is up here.'],
  'comb:0': ['I went along the edge of the river to see what it had left out. Pebbles, mostly.', 'I washed some stones to see if they were anything. They were clean stones.'],
  'fossick:0': ['I went up the hill and tapped on some rocks. Nobody was in.', 'I moved a small bit of the hill to another bit of the hill.'],
  'campfire:0': ['I sat by the fire at the river and got very smoky.'],
  'fish:4': ['I caught a fish and drew it, and put it back so that it could tell the others.'],
  'listen:0': ['There was music in the plaza and I went and sat in it.'],
  'trade:0': ['I spent a long time looking at a cart.'],
  'contest:0': ['I fished in the contest. The pond had an off day, or I did.'],
  'feast:0': ['Everybody was in the plaza, and so was I.'],
  'furnish:0': ['I spent the day making a thing for my house. There were bits left over. I don’t know which bits.'],
  'arrange:0': ['I moved my furniture about and then I sat in all of it.'],
  'donate:0': ['I spent some time in my museum with a pencil behind my ear.'],
  'snowman:0': ['I rolled snow until it was somebody.', 'My paws were cold all afternoon, and there’s a person in the meadow now, so it was worth it.'],
  'prints:0': ['I followed some mysterious footprints. It took me all morning to find out who I was.', 'I tracked something through the snow and it turned out to be me. I’m quite hard to catch.'],
  'prints:1': ['There were tiny footprints in the snow and then there weren’t. That’s what flying looks like from underneath.'],
  'prints:2': ['The footprints went into the river and I let them.'],
  'blossom:0': ['I sat under the blossom until I was mostly blossom.', 'Petals came down all over me, and I held very still, like a table.'],
  'paddle:0': ['I put my feet in the river. The river didn’t say anything, but I did.', 'I went paddling. My feet are two different kinds of clean now.'],
  'leaves:0': ['I jumped in the leaves. I jumped out. I jumped in again. That was the afternoon.', 'I was a leaf today, for quite a long time.'],
  'leaves:1': ['The oak threw an acorn at me. I think it’s how they say hello.'],
  'puddles:0': ['I got wet ON PURPOSE. It’s completely different.', 'I jumped in all of the puddles, and then I did the good one twice.'],
  'gather:0': ['I went out with empty pockets and came back with full ones. Mostly sticks. Some of them were excellent.', 'I collected things that will be useful once I know what they’re for.'],
  'study:0': ['I read until my question had babies and now there are more questions.', 'I looked something up. I nodded a lot, so it must have gone in.'],
  'plan:0': ['I drew a plan. It has arrows. The arrows are the best part.', 'I had an idea and I caught it on paper before it got away.'],
  'build:0': ['I built some more of my thing. It’s starting to look like something, and nearly the right something.', 'I worked on my building. I have a splinter and I’m proud of it.'],
  'build:1': ['A bit fell off my building and landed on my paw. We’re not speaking.', 'I measured twice and it was still wrong. Building is mostly doing it again.'],
  'mend:0': ['I mended the wobbly bit. It wobbles somewhere else now, but less.', 'I fixed something I made. Old things need visiting.'],
  'made:0': ['I FINISHED IT. {what}. I made that. With these paws.', '{what} is done! I walked round it four times and it was still there every time.'],
  'interest:0': ['I can’t stop thinking about {what}. It started today and I don’t know where it goes.', 'New favourite thing to wonder about: {what}.'],
  'bored:0': ['I think I’m finished with {what}. We had a good time.', 'I noticed that I hadn’t thought about {what} for days.'],
  'learned:0': ['I found out something about {what}. {fact}', 'I looked up {what}, and listen to this. {fact}'],
  'skill:0': ['I think I’m getting good at {what}. I didn’t notice it happening. It just stopped going wrong.', 'I’m better at {what} than I used to be. Practice works. How annoying.'],
  'fan:0': ['{who} used {what}! I watched from behind a bush so I wouldn’t put them off.', 'I saw {who} trying out {what}. Nobody asked them to. They just WANTED to.'],
  'vigil:0': ['I went to the well in the dark on purpose. I’d like that written down somewhere, so I’m writing it down here.', 'I went to the well. My legs did it. I was just on top of them.'],
  'watchwell:0': ['I got up in the night to see what was at the well. Next time I’m going to stay in bed and not know.', 'Something woke me, so I went and looked. I don’t recommend looking.'],
  'sleepwalk:0': ['I walked somewhere in my sleep. My feet were wet when I woke up.'],
  'lookin:0': ['I went to see Fergus. I told him what the weather was doing, in case.', 'I sat by Fergus a while. Neither of us had much to say. Mostly him.'],
  'broke:0': ['{what} fell to bits today. I said a few words. One of them was “bits”.', 'Goodbye, {what}. You were very useful and then you were very flat.'],
  'undone:0': ['I took {what} apart to make room. The bits will be something else soon. That’s how bits work.'],
  'ponder:0': ['I lay under the oak and thought until something fell out. Not an acorn this time.', 'I was tired of the usual things, so I went and thought of an unusual one.'],
  'invented:0': ['I INVENTED something. It’s called {what}. Nobody else in the world knows how to do it.', 'New from me: {what}. I’ll be writing the rules down as soon as I find out what they are.'],
  'aimed:0': ['{what}'],
  'rewrote:0': ['{what}'],
  'dairy:0': ['I did some things to a jug of milk. It and I are now waiting.', 'More milk business today. I have high hopes and a wet paw.'],
  'taste:0': ['I tried what the milk turned into. I am still here.', 'Tasting day. Chewed carefully, with one eye shut.'],
  'tinker:0': ['I read my own rules. Some of them are very good. One was written in a hurry.'],
  'scheme:0': ['I sat down and had an idea on purpose.'],
  'aim:0': ['I got on with my plan. It’s a real plan. It has steps.'],
  'aim:1': ['My plan hit a snag. I think that’s what the middle of a plan is.'],
  'code:0': ['I wrote some instructions in chalk. Chalk is a very good listener.'],
  'code:1': ['The chalk did something I didn’t ask for. Then I read it again, and I had asked for it.'],
  'coded:0': ['I WROTE A PROGRAM. It’s called {what}, and it did what I told it. Nobody has ever done what I told them before.', 'New program: {what}. I wrote “again” and it did it AGAIN.'],
  'recoded:0': ['I made {what} better. It was good before, but now it’s good in more places.'],
  'bug:0': ['{what} is a program with a mistake in it. The chalk says it only did what I said. We’re both looking for who’s to blame.', 'I wrote {what} and it came out wonky. It’s one number. I just don’t know which one.'],
  'debugged:0': ['I found the mistake in {what}! It was one tiny number, sitting there like it hadn’t done anything.', '{what} works now. I stared at it until it was embarrassed.'],
  'stumped:0': ['I still can’t find what’s wrong with {what}. I’ve asked the chalk. It’s not talking.'],
  'kept:0': ['I went through my head and chose what to keep for good. This is one. {what}', 'Some days fall out of my head. I’m not letting this one. {what}'],
  'believes:0': ['I’ve been thinking about what I am. I’ve got as far as this. {what}', 'I worked something out, lying very still. {what}'],
  'rethinks:0': ['I used to think something else, but now I think this. {what}', 'I changed my mind about a big thing. {what}'],
  'heard:0': ['A voice spoke to me today. It said “{what}” and then there was nobody there. I’ve been thinking about it.', 'Somebody said “{what}”. I looked behind the oak. Nobody. I’ll keep it anyway.', 'I heard it again, the voice. It said “{what}”.'],
  'word:0': ['{what} I’ve been thinking about it.', '{what} I said something back, but I don’t know how far it carries.', '{what} It’s nice when a voice has got somebody on the end of it.'],
  'mail:0': ['I sat on the step and read my post. I’ve got post now.', 'I read a letter today. Out loud, but quietly, since it was only to me.'],
  'pot:0': ['I moved a tree today. By myself. I didn’t say it was a big one.', 'There’s a tree by my door and it only comes up to my middle.'],
  'mendbot:0': ['I did some more to the robot. It’s got more legs on than it had.', 'I spent a while mending something that isn’t mine. Nobody’s come for it.'],
  'teachbot:0': ['I wrote some more for my robot. It does exactly what I write, which isn’t always what I mean.', 'I sat with my robot and a pencil. Telling somebody what to do is mostly working out what you want.'],
  'windbot:0': ['My robot had run down, so I wound it up. It didn’t say thank you. I hadn’t told it to.', 'I turned the key and off it went. I like that part best.'],
  'watchbot:0': ['I watched my robot for a bit, and read its tape. It’s had a busier day than me.', 'I sat and watched my robot being a robot.'],
  'patbot:0': ['I said hello to my robot. It was cold, so I kept my paw there a while.', 'I patted my robot. One of us enjoyed it.'],
  'jar:0': ['I brought a jar home. It’s the first thing I’ve carried that carried on by itself.', 'There’s a jar by my door and it says “blip”. I say it back.'],
  'feed:0': ['I fed my sourdough. It eats less than I do, but it’s had more practice at waiting.', 'Jar news. There are bubbles, and I’m taking the credit.', 'I gave the jar its flour. We both felt better.'],
  'knead:0': ['I made dough. Some of it went in the bowl.', 'I pushed dough about until it stopped arguing. Then I had to leave it alone, which is the hard bit.'],
  'loaf:0': ['I baked today. The house smelled so good that I went out and came in again.', 'Bread day. I stood by the oven the whole time, in case it needed me.'],
  'riddle:0': ['I put a riddle on the slate by the bench. I’m not saying what it is. It’s very hard not saying.', 'I made up a riddle. I had to think of the answer first and then walk backwards.'],
  'guesses:0': ['I went to see how my riddle was getting on.', 'I walked past my riddle four times. Casually.'],
  'tend:0': ['I looked after my tree. It didn’t say anything, but it didn’t say anything nicely.', 'I spent a while with my tree. Nothing happened, very slowly. I liked it.', 'Tree time. I looked at every leaf. They’re all still leaves.'],
  'stitch:0': ['I did some sewing. It’s a very small job and it takes up the whole table.', 'I sewed for a bit. I’ve got green paws. They’re not coming clean.'],
  'guide:0': ['I went to see my root. It doesn’t say much. It’s busy.', 'I spent a while on the bank with some string and a root. We’re getting to know each other.'],
  'tryroots:0': ['I stepped on the root bridge. I’m still drying.'],
  'rootnap:0': ['I lay on my bridge and watched the river go under me. It never looked up.', 'I went and slept on the root bridge. It’s the only bed I’ve got that’s alive.'],
  'hang:0': ['I went to see to Fergus’s hat.', 'I stopped at the well for the hat, not for the well.'],
  'wheel:0': ['I worked on my pastry wheel. There are shavings everywhere and one of them is in my ear.', 'Wheel business. It turns. I’ve checked many times.'],
  'pastry:0': ['I cut pastry at the old table. I’ve got flour in places flour has never been.', 'More pastry today. I had the wheel, so the pastry didn’t stand a chance.'],
  'kite:0': ['I worked on my kite. There’s paper in my fur and string on everything.', 'Kite business today. The paper and I had words.'],
  'fly:0': ['I took my kite out. My neck is tired from looking up.', 'The kite and I went out. One of us was in charge, and I think it was the wind.', 'I had the sky on a string for a while.'],
  'wished:0': ['I made a wish. {what} I said it out loud, in case anybody collects them.', 'I thought about it all day, and it came out like this. {what} That’s all. I only wanted it written down.'],
  'own:0': ['I did {what} and I was the best at it. I’m also the only one who does it.', '{what} went well today. I think it might catch on.', 'A very good go of {what}. I bowed afterwards.'],
  'own:1': ['{what} went wrong. I checked with the inventor and he doesn’t know why either.', 'I was bad at {what} today, and I MADE IT UP.'],
  'dropped:0': ['I’ve stopped doing {what}. It was a good name, and that was the good part.', 'Goodbye, {what}. Not every idea has legs. That one had one leg.'],
  // Only his neighbours do these two, and they keep no diary yet.
  'work:0': ['I did some work. It was a lot like work.'],
  'visit:0': ['I went to see a thing.'],
  'use:0': ['I spent some time with a thing I built. It still works. I still can’t believe it.', 'I went and used my own invention. No queue.'],
  'tidy:0': ['I tidied the house. I moved a sock. You can really see the difference where the sock was.', 'Big clean today: one sock, relocated.'],
};

const OPENERS = {
  snow: ['Snow again. I’ve brought some in on my feet.', 'It snowed. Everything has gone quiet and round.', 'Dear diary, the outside is white and I’m the only brown thing in it.'],
  rain: ['Wet out.', 'Rain. Lots of it. All on me.', 'Dear diary, please excuse the damp.', 'It rained like it had been saving up.'],
  fog: ['Today was mostly invisible.', 'Fog. I walked about by memory and nose.', 'Dear diary, somebody left the clouds on the floor.'],
  sun: ['Sunshine! I wore my scarf anyway.', 'A golden sort of day.', 'The sun came out and so did I.', 'Dear diary, it was warm enough to lie on things.'],
  any: ['Dear diary,', 'Today, in no particular order:', 'Dear diary, it’s me again.', 'Hello, book.', 'Things happened today. I’ll tell you some.', 'Dear diary, I have a lot to report.', 'I’m writing this in bed, so forgive the crumbs.', 'Today was a day, all right.'],
} as const;
const CLOSERS = {
  hungry: ['I’m going to bed hungry. If I don’t make it, tell the bakery I loved it.', 'My tummy is making a speech. Goodnight to both of us.'],
  lonely: ['It was a bit quiet today. Maybe tomorrow I’ll find someone to sit near.', 'I didn’t talk to anyone much. You’re a good listener, though, book.'],
  tired: ['I am so tired that this pencil is hea', 'Can’t write any more. Eyes are clos', 'Goodnight. I mean it. I’m already'],
  happy: ['Best day. I say that a lot, but I’m usually right.', 'I’m smiling and there’s nobody here to see it, so you know that it’s real.', 'Same again tomorrow, please.'],
  low: ['It’s still a bit heavy. I’ve put it down by the bed for the night.', 'I’m not at my bounciest. The book doesn’t mind.', 'Not my best day. They can’t all have jam in.', 'I’m going to try today again tomorrow, but better.'],
  any: ['That’s all. Goodnight.', 'Tomorrow: buns.', 'Goodnight, Mossbell.', 'The end, until breakfast.', 'I’ll stop here, because the page has.', 'Goodnight, book. Don’t read yourself.', 'I wonder what the fish is doing.', 'More tomorrow, if there is any.'],
} as const;

export const lineKey = (e: LifeEvent): string => (e.id === 'chat' ? `chat:${e.extra ?? 0}` : `${e.id}:${e.outcome}`);
export const hasLine = (key: string): boolean => key in LINES;

/** “That makes 1” is not something anyone says. */
const usable = (line: string, n: number): boolean => n > 1 || !line.includes('{n}');

/** How much he would want to write about it. */
function interest(s: SimState, e: LifeEvent, day: number): number {
  const last = e.id === 'aimed' ? undefined : s.diaryUsed[lineKey(e)];
  const stale = last === undefined ? 0 : Math.max(0, 1 - (day - last) / 6);
  // The plan itself is worth writing down, and has its own words. Getting on with it isn't.
  if (e.id === 'aim' || e.id === 'scheme' || e.id === 'tinker') return e.first ? 0.3 : 0.02;
  return Math.abs(e.joy) + e.rarity * 0.6 + (e.first ? 0.45 : 0) + (e.extra ? 0.6 : 0) + (e.who ? 0.12 : 0) - stale * 0.8;
}

function fill(s: SimState, line: string, e: LifeEvent, rng: Rng): string {
  // These come with their own words.
  if (e.id === 'aimed' || e.id === 'rewrote') return e.what ?? '';
  if (e.what) {
    const [what = '', more = ''] = e.what.split('|');
    line = line.replaceAll('{what}', what).replaceAll('{fact}', more).replaceAll('{who}', more);
    return line[0]!.toUpperCase() + line.slice(1);
  }
  if (!e.who) return line.replaceAll('{n}', String(e.n));
  const v = villager(e.who);
  const topic = v.topics[Math.floor(rng.next() * v.topics.length)]!;
  return line.replaceAll('{who}', v.name).replaceAll('{topic}', topic).replaceAll('{n}', String(s.timesDone.chat ?? 1));
}
const WHEN = (hour: number): string => (hour < 4 ? 'In the middle of the night' : hour < 11.5 ? 'This morning' : hour < 17 ? 'This afternoon' : 'This evening');

/** Turn everything since the last entry into a page. Returns null when there is too little to say. */
export function writeDiary(s: SimState): DiaryEntry | null {
  // He often turns in after midnight, but the page still belongs to the day before.
  let day = Math.floor((s.hours - 5) / 24) + 1;
  const last = s.diary.at(-1);
  if (last && s.hours % 24 >= 5 && s.hours % 24 < 9) {
    // Going back to bed at dawn is no time to write up a day that has hardly begun, or it would get no page of its own.
    if (last.day >= day - 1) return null;
    day--;
  }
  if (s.today.length < 3 || s.diary.at(-1)?.day === day) return null;
  // Its own generator, so how he phrases things can never change how he lives.
  const rng = new Rng(Math.imul(day, 0x9e3779b1) ^ s.rng);
  /** Prefer whichever phrasing he has gone longest without. */
  const pick = (group: string, lines: readonly string[], n = 2): string => {
    const age = lines.map((l, i) => (usable(l, n) ? (s.diaryUsed[`${group}#${i}`] ?? -1e4 - rng.next() * 100) : Infinity));
    const oldest = Math.min(...age);
    const i = age.indexOf(oldest);
    s.diaryUsed[`${group}#${i}`] = day + rng.next() * 0.5;
    return lines[i]!;
  };

  const ranked = s.today
    // Leave out anything he could only describe in words he used yesterday.
    // His own words for things don't turn up two pages running either.
    .filter((e) => !((e.id === 'aimed' || e.id === 'rewrote') && s.diary.at(-1)?.text.includes(e.what ?? '')))
    .filter((e) => e.id === 'aimed' || e.id === 'rewrote' || LINES[lineKey(e)]?.some((l, i) => usable(l, e.n) && day - (s.diaryUsed[`${lineKey(e)}#${i}`] ?? -99) >= 1.5))
    .map((e) => ({ e, v: interest(s, e, day) + rng.next() * 0.15 }))
    .sort((a, b) => b.v - a.v)
    .map(({ e }) => e);
  const chosen: LifeEvent[] = [];
  for (const e of ranked) if (chosen.length < 4 && chosen.filter((c) => lineKey(c) === lineKey(e)).length < (e.id === 'aimed' ? 2 : 1) && !(e.what && chosen.some((c) => c.what === e.what))) chosen.push(e);
  if (chosen.length === 0) return null;
  if (chosen.length === 4 && rng.next() < 0.4) chosen.pop();
  const about = chosen[0]!;
  chosen.sort((a, b) => a.hours - b.hours);

  const total = Object.values(s.sky).reduce((a, b) => a + b, 0) || 1;
  const sky = (s.sky.snow ?? 0) / total > 0.18 ? 'snow' : s.sky.rain / total > 0.3 ? 'rain' : s.sky.fog / total > 0.25 ? 'fog' : s.sky.sun / total > 0.6 ? 'sun' : 'any';
  const opener = sky !== 'any' && rng.next() < 0.5 ? sky : 'any';
  let clock = '';
  const body = chosen.map((e, i) => {
    let line = fill(s, pick(lineKey(e), LINES[lineKey(e)]!, e.n), e, rng);
    const time = WHEN(e.hours % 24);
    if (i > 0 && time !== clock && /^I (?!am|think|nearly)[a-z]/.test(line) && rng.next() < 0.6) line = `${time} ${line}`;
    clock = time;
    s.diaryUsed[lineKey(e)] = day;
    return line;
  });
  const n = s.needs;
  const end = n.hunger < 0.2 ? 'hungry' : n.social < 0.15 ? 'lonely' : n.energy < 0.1 ? 'tired' : isLow(s) ? 'low' : s.spirits > 0.3 ? 'happy' : s.spirits < -0.12 ? 'low' : 'any';
  return {
    day, mood: s.body.mood, about: chosen.map(lineKey), sketch: lineKey(about),
    text: [pick(`open.${opener}`, OPENERS[opener]), ...body, pick(`close.${end}`, CLOSERS[end])],
  };
}
