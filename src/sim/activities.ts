import type { Pose } from './poses';
import type { SpotId } from './spots';
import type { FoodId, Needs } from './state';
import type { WeatherKind } from './weather';
import type { Season } from './calendar';
import type { CONFIG } from '../config';

type Trait = keyof typeof CONFIG.animal.personality;
type Range = readonly [number, number];

export interface Step {
  /** A named spot, or: `who` beside the villager, `woods` a random edge of the forest, `near` a short dash away, `here` on the spot, `thing` one of his own creations, `bot` wherever his robot has got to, `site` whatever he is building. */
  at: SpotId | 'who' | 'woods' | 'near' | 'here' | 'thing' | 'site' | 'bot';
  pose: Pose;
  /** Real seconds at 1x. A minute is one in-game hour. */
  secs: Range;
  think: readonly string[];
  run?: true;
}
export interface Outcome {
  weight: number;
  pose: Pose;
  think: readonly string[];
  /** Lift or dip to his spirits, and how fondly he will remember the place. */
  joy: number;
  gain?: Partial<Needs>;
  /** Present only for things worth remembering. */
  note?: string;
}
export interface Activity {
  id: string;
  /** Reads after "Biscuit is". */
  label: string;
  /** What he thinks as he makes up his mind. */
  idea: readonly string[];
  steps: readonly Step[];
  gain: Partial<Needs>;
  outcomes: readonly Outcome[];
  /** Hours in which it makes sense, wrapping past midnight. */
  hours?: Range;
  /** Which shop has to be open. */
  shop?: 'bakery' | 'market' | 'library' | 'cafe';
  weather?: readonly WeatherKind[];
  /** The times of year it belongs to. */
  season?: readonly Season[];
  /** Also possible in a life that nobody has put a date to. */
  undated?: true;
  traits?: Partial<Record<Trait, number>>;
  food?: FoodId;
  /** Chance that it even occurs to him, each time he decides. */
  rare?: number;
  /** In-game hours before it feels fresh again. */
  rest?: number;
  rainproof?: true;
  /** Liveliness: tired animals avoid it, happy ones seek it out. */
  lively?: true;
  /** A fact about the moment that makes this appealing, for the card. */
  why?: string;
  /** Never chosen by weighing options; something in the world sets it off. */
  reflex?: true;
}

/** One-off jokes from before he could make his own surprises. Their places are kept so older lives still add up. */
const retired = (pose: Pose): Outcome => ({ weight: 0, pose, joy: 0, think: ['Hm.'] });
const ok = (pose: Pose, joy: number, ...think: string[]): Outcome => ({ weight: 1, pose, joy, think });

export const ACTIVITIES: readonly Activity[] = [
  // ---- Rest
  { id: 'sleep', label: 'asleep in bed', idea: ['Bed. Bed bed bed.', 'My pillow misses me.'], hours: [21, 5], rest: 6, rainproof: true,
    steps: [{ at: 'bed', pose: 'read', secs: [9, 13], think: ['Dear diary…', 'What rhymes with bun?', 'Today I… hm. How to put it.'] }, { at: 'here', pose: 'sleep', secs: [540, 540], think: ['…buns…', '…five more minutes…', '…the fish… it talks…', '…zzz…'] }],
    gain: { energy: 1.1, comfort: 0.5 }, traits: { lazy: 0.4 },
    outcomes: [ok('peer', 0.15, 'Morning! Probably.', 'I dreamed about toast.'), ok('idle', 0.05, 'Who put the sun on?')] },
  { id: 'nap', why: 'the shade looks inviting', label: 'napping under the oak', idea: ['Just resting my eyes. Lying down. For a while.', 'The oak has good napping roots.'], hours: [11, 18], weather: ['sun', 'cloud'], traits: { lazy: 1 }, rest: 9,
    steps: [{ at: 'oakShade', pose: 'sleep', secs: [60, 95], think: ['…mmf…', '…leaves…'] }], gain: { energy: 0.24, comfort: 0.2 },
    outcomes: [ok('peer', 0.1, 'Is it still today?'), retired('cheer')] },
  { id: 'doze', label: 'dozing off somewhere odd', idea: ['So… heavy…'], reflex: true, rainproof: true,
    steps: [{ at: 'here', pose: 'sleep', secs: [70, 110], think: ['…zzz…', '…this is fine…'] }], gain: { energy: 0.3 },
    outcomes: [{ weight: 1, pose: 'peer', joy: 0, think: ['How did I get here?'], note: 'He fell asleep where he stood and woke up confused.' }] },

  // ---- Food
  { id: 'bun', label: 'having a warm bun', idea: ['I smell butter.', 'Bun. Definitely bun.'], shop: 'bakery', food: 'bun', traits: { foodie: 1 }, rest: 5,
    steps: [{ at: 'bakeryCounter', pose: 'peer', secs: [5, 8], think: ['That one. No, THAT one.', 'The biggest one, please.'] }, { at: 'laneBench', pose: 'eat', secs: [16, 24], think: ['Still warm!', 'Flaky. So flaky.'] }],
    gain: { hunger: 0.5, comfort: 0.1 }, outcomes: [ok('cheer', 0.2, 'A triumph of a bun.'), retired('cheer')] },
  { id: 'toast', label: 'raiding his own pantry', idea: ['There might be toast. I might have left toast.', 'Kitchen patrol.'], food: 'toast', traits: { lazy: 0.4 }, rainproof: true, rest: 4,
    steps: [{ at: 'pantry', pose: 'dig', secs: [5, 8], think: ['Not that. Not that. Definitely not that.'] }, { at: 'homeWindow', pose: 'eat', secs: [12, 18], think: ['Crumbs are tomorrow’s problem.', 'Crunch.'] }],
    gain: { hunger: 0.36, comfort: 0.1 }, outcomes: [ok('idle', 0.05, 'Toast: achieved.'), retired('cheer')] },
  { id: 'cocoa', label: 'drinking cocoa at the café', idea: ['Cocoa weather. It is always cocoa weather.', 'I require something with foam.'], shop: 'cafe', food: 'cocoa', traits: { foodie: 0.3, social: 0.3 }, rainproof: true, rest: 11,
    steps: [{ at: 'cafeTable', pose: 'sip', secs: [28, 45], think: ['Foam moustache. Distinguished.', 'Ahh.', 'Hot. HOT. Good.'] }],
    gain: { hunger: 0.1, comfort: 0.4, social: 0.12 }, outcomes: [ok('idle', 0.2, 'I am warm all the way to the tail.')] },
  { id: 'cheese', label: 'sampling cheese at the market', idea: ['Free samples are a kind of lunch.', 'The cheese stall doesn’t recognise me yet. Today, maybe.'], shop: 'market', food: 'cheese', traits: { foodie: 0.9 }, rest: 5,
    steps: [{ at: 'stallCheese', pose: 'peer', secs: [6, 9], think: ['One sample. For research.'] }, { at: 'plaza', pose: 'eat', secs: [12, 18], think: ['Nutty. With hints of more cheese.', 'And one more. For balance.'] }],
    gain: { hunger: 0.36, fun: 0.08 }, outcomes: [ok('cheer', 0.15, 'My compliments to the cheese.'), retired('idle')] },
  { id: 'berries', label: 'eating berries on the park bench', idea: ['Berries would be sensible.', 'Something small and squishy.'], shop: 'market', food: 'berries', traits: { foodie: 0.6 }, rest: 5, weather: ['sun', 'cloud', 'fog', 'snow'],
    steps: [{ at: 'stallFruit', pose: 'peer', secs: [5, 8], think: ['The squishy ones, please.'] }, { at: 'parkBench', pose: 'eat', secs: [16, 24], think: ['One for me. One for me.', 'Purple paws.'] }],
    gain: { hunger: 0.36, comfort: 0.14 }, outcomes: [ok('idle', 0.15, 'My paws are purple now. This is who I am.')] },
  { id: 'carrot', why: 'the garden is unguarded', label: 'borrowing a carrot from the garden', idea: ['Nobody has counted the carrots. Probably.', 'It’s only borrowing if it’s one.'], food: 'carrot', traits: { foodie: 0.6, tidy: -0.6 }, hours: [18, 8], rest: 14, rare: 0.5,
    steps: [{ at: 'carrots', pose: 'dig', secs: [8, 12], think: ['Shh, carrot.', 'Come… on… up…'] }, { at: 'oakShade', pose: 'eat', secs: [10, 15], think: ['Crunchy evidence.'] }],
    gain: { hunger: 0.28, fun: 0.22 }, outcomes: [ok('peer', 0.15, 'No witnesses.'), { weight: 0.35, pose: 'idle', joy: -0.15, think: ['Wren WILL know.'], note: 'He took a carrot and felt guilty about it for nearly a minute.' }] },
  { id: 'bins', why: 'nobody is about', label: 'investigating the café bins', idea: ['The bins. The bins are calling.', 'It’s dark. It’s time.'], food: 'scraps', hours: [21, 4], traits: { foodie: 0.6, tidy: -1 }, rest: 16,
    steps: [{ at: 'cafeBins', pose: 'dig', secs: [16, 26], think: ['Ooh. Half a scone.', 'What are you? Never mind. Delicious.'] }, { at: 'here', pose: 'eat', secs: [8, 12], think: ['Fine dining.'] }],
    gain: { hunger: 0.34, curiosity: 0.12 }, outcomes: [ok('peer', 0.2, 'I regret nothing.'), { weight: 0.35, pose: 'cheer', joy: 0.45, think: ['A WHOLE CROISSANT.'], note: 'He found a whole croissant in the café bins.', gain: { hunger: 0.15 } }] },
  { id: 'wash', label: 'washing his snack in the pond', idea: ['This bun needs a wash. Everything needs a wash.'], food: 'bun', rare: 0.14, hours: [8, 19], weather: ['sun', 'cloud'], rest: 60,
    steps: [{ at: 'dockSide', pose: 'dig', secs: [9, 13], think: ['Scrub scrub scrub.', 'Nice and clean…'] }],
    gain: { hunger: 0.12, fun: 0.25 }, outcomes: [{ weight: 1, pose: 'shelter', joy: -0.25, think: ['…where did it go?'], note: 'He washed his bun in the pond until there was no bun.' }] },

  // ---- Pond and river
  { id: 'fish', label: 'fishing off the dock', idea: ['Today is the day I get that fish.', 'The dock. The rod. The destiny.'], hours: [5, 20.5], food: 'fish', weather: ['sun', 'cloud', 'fog', 'snow'], traits: { foodie: 0.4, lazy: 0.4 }, rest: 8,
    steps: [{ at: 'dockEnd', pose: 'fish', secs: [45, 80], think: ['Shhh. Fishing.', 'Was that a nibble?', 'I can see that fish. That fish can see me.', 'Any minute now.'] }],
    gain: { fun: 0.38, comfort: 0.12 }, outcomes: [
      { weight: 1, pose: 'idle', joy: -0.12, think: ['Nothing. That fish is laughing at me.', 'Not today, then.'] },
      { weight: 0.9, pose: 'cheer', joy: 0.4, gain: { hunger: 0.35 }, think: ['GOT ONE! Got one got one!'], note: 'He caught a silver fish off the dock and ate it before anyone could see.' },
      { weight: 0.18, pose: 'peer', joy: 0.1, think: ['A boot. Left foot.'], note: 'He fished up an old left boot.' },
      retired('cheer'),
      // One for the museum. Only ever put here by what he pulled out.
      { weight: 0, pose: 'cheer', joy: 0.45, think: ['I’ve never met one of YOU.', 'Hold still. I’m drawing you.'] }] },
  { id: 'stones', label: 'skipping stones on the river', idea: ['I bet I can do four skips.', 'This is an excellent flat stone.'], hours: [7, 20], weather: ['sun', 'cloud'], rest: 10, lively: true,
    steps: [{ at: 'riverbank', pose: 'toss', secs: [22, 34], think: ['Two! That was two.', 'Plop. Practice plop.', 'It’s all in the wrist.'] }],
    gain: { fun: 0.34 }, outcomes: [ok('idle', 0.05, 'The river wins this round.'), { weight: 0.4, pose: 'cheer', joy: 0.45, think: ['FIVE SKIPS! Did anyone see?'], note: 'He skipped a stone five times and nobody saw.' }] },
  { id: 'sunset', why: 'the sun is about to set', label: 'watching the sun go down from the bridge', idea: ['The sky is doing the orange thing.', 'Quick, the bridge, before it’s gone.'], hours: [17.6, 19.6], weather: ['sun', 'cloud'], traits: { curious: 0.4 }, rest: 20,
    steps: [{ at: 'bridge', pose: 'stargaze', secs: [35, 55], think: ['It’s like a big peach.', 'Goodnight, sun.'] }],
    gain: { comfort: 0.32, fun: 0.2, curiosity: 0.12 }, outcomes: [ok('idle', 0.3, 'That was a good one.')] },
  { id: 'fireflies', season: ['summer'], undated: true, why: 'the fireflies are out', label: 'counting fireflies by the pond', idea: ['The little lights are out!'], hours: [20, 23.5], weather: ['sun', 'cloud'], rare: 0.5, traits: { curious: 0.8 }, rest: 40,
    steps: [{ at: 'dockSide', pose: 'peer', secs: [28, 42], think: ['Seven. Eight. You moved.', 'Hello, small lamp.'] }],
    gain: { curiosity: 0.4, fun: 0.3 }, outcomes: [{ weight: 1, pose: 'cheer', joy: 0.45, think: ['One landed on my nose!'], note: 'A firefly landed on his nose and he held his breath for it.' }] },

  // ---- Library
  { id: 'read', label: 'reading in the library', idea: ['I left the detective in a cupboard. I must go back.', 'A quiet chair and a loud book.'], shop: 'library', traits: { curious: 0.6, lazy: 0.3 }, rainproof: true, rest: 8,
    steps: [{ at: 'armchair', pose: 'read', secs: [50, 85], think: ['It was the duke. It’s always the duke.', 'One more page.', 'I don’t know that word. I like it.'] }],
    gain: { curiosity: 0.45, comfort: 0.25, fun: 0.12 }, outcomes: [ok('idle', 0.15, 'I am now slightly wiser.'), retired('cheer')] },
  { id: 'atlas', label: 'studying the big atlas', idea: ['What’s past the hill? The atlas knows.'], shop: 'library', traits: { curious: 1 }, rainproof: true, rest: 20,
    steps: [{ at: 'atlas', pose: 'peer', secs: [26, 40], think: ['We are this dot. Hello, us.', 'The sea is ENORMOUS.', 'Here be… crumbs. Sorry.'] }],
    gain: { curiosity: 0.5 }, outcomes: [ok('idle', 0.15, 'Someday. After lunch.')] },

  // ---- Garden, park and woods
  { id: 'sniff', season: ['spring', 'summer', 'autumn'], undated: true, label: 'smelling the garden flowers', idea: ['The flowers will be wondering where I am.', 'My nose wants an outing.'], hours: [6, 20], weather: ['sun', 'cloud', 'fog'], traits: { curious: 0.4 }, rest: 8,
    steps: [{ at: 'flowers', pose: 'sniff', secs: [16, 26], think: ['This one smells like Tuesday.', 'Snffff.'] }, { at: 'cabbages', pose: 'sniff', secs: [8, 12], think: ['Cabbage. Hm. Respectfully, no.'] }],
    gain: { comfort: 0.24, curiosity: 0.18, fun: 0.12 }, outcomes: [ok('idle', 0.15, 'Very good flowers.'), { weight: 0.2, pose: 'shelter', joy: -0.15, think: ['BEE. BEE. BEE.'], note: 'He sniffed a flower that turned out to be occupied.' }] },
  { id: 'oak', label: 'sitting under the old oak', idea: ['I should check on the oak.', 'Sitting. The noblest activity.'], hours: [7, 21], weather: ['sun', 'cloud', 'fog', 'snow'], traits: { lazy: 0.9 }, rest: 7,
    steps: [{ at: 'oakShade', pose: 'sit', secs: [32, 52], think: ['That cloud looks like a bun.', 'Big tree. Good tree.', 'Doing nothing. Doing it well.'] }],
    gain: { comfort: 0.34, energy: 0.05, fun: 0.08 }, outcomes: [ok('idle', 0.12, 'Right. Good sit.')] },
  { id: 'dig', label: 'digging for treasure under the oak', idea: ['X marks the spot. I drew the X.', 'I buried something here. Or someone did.'], hours: [8, 19], weather: ['sun', 'cloud'], traits: { curious: 0.6, tidy: -0.5 }, rest: 16, lively: true,
    steps: [{ at: 'oakRoots', pose: 'dig', secs: [22, 34], think: ['Worm. Hello. Sorry.', 'Deeper!', 'Nearly treasure.'] }],
    gain: { fun: 0.32, curiosity: 0.24 }, outcomes: [ok('idle', 0, 'A hole! I made a hole.'), { weight: 0.45, pose: 'cheer', joy: 0.4, think: ['A BUTTON! I’m rich!'], note: 'He dug up a brass button and declared himself rich.' }, { weight: 0.1, pose: 'cheer', joy: 0.7, think: ['A key. A key to WHAT?'], note: 'He dug up a tiny iron key that fits nothing in Mossbell.' }] },
  { id: 'butterfly', season: ['spring', 'summer', 'autumn'], undated: true, why: 'it’s butterfly weather', label: 'chasing a butterfly', idea: ['BUTTERFLY.', 'Excuse me, tiny flapping leaf!'], hours: [8, 18], weather: ['sun'], rare: 0.5, rest: 14, lively: true,
    steps: [{ at: 'meadow', pose: 'peer', secs: [2, 3], think: ['There!'] }, { at: 'near', pose: 'cheer', secs: [1.5, 2.5], think: ['Come back!'], run: true }, { at: 'near', pose: 'peer', secs: [1.5, 2], think: ['It went… that way!'], run: true }, { at: 'near', pose: 'cheer', secs: [1.5, 2.5], think: ['Nearly!'], run: true }, { at: 'near', pose: 'sit', secs: [5, 7], think: ['Phew. Fast leaf.'], run: true }],
    gain: { fun: 0.5, energy: -0.05 }, outcomes: [ok('idle', 0.2, 'It’ll be back. It likes me.'), { weight: 0.25, pose: 'cheer', joy: 0.5, think: ['It’s on my EAR.'], note: 'He gave up chasing a butterfly, and then it landed on his ear.' }] },
  { id: 'explore', label: 'exploring the edge of the woods', idea: ['What’s behind that tree? And the one behind that?', 'I have not looked there yet.'], hours: [8, 18.5], weather: ['sun', 'cloud', 'fog', 'snow'], traits: { curious: 1 }, rest: 9,
    steps: [{ at: 'woods', pose: 'peer', secs: [14, 20], think: ['Trees. More trees. Suspicious.', 'Something rustled. It was me.'] }, { at: 'near', pose: 'sniff', secs: [7, 11], think: ['Aha. A smell.'] }, { at: 'near', pose: 'peer', secs: [7, 11], think: ['And what are YOU?'] }],
    gain: { curiosity: 0.5, fun: 0.14 }, outcomes: [ok('idle', 0.1, 'Explored it. Mostly.'), retired('cheer'), retired('peer')] },
  { id: 'ghosts', why: 'the fog is perfectly spooky', label: 'looking for ghosts in the fog', idea: ['Ghost weather.'], weather: ['fog'], rare: 0.5, traits: { curious: 1 }, rest: 40,
    steps: [{ at: 'plaza', pose: 'peer', secs: [10, 15], think: ['Ghost? Helloo?'] }, { at: 'near', pose: 'peer', secs: [8, 12], think: ['Something is standing there. It’s a lamp.'] }],
    gain: { curiosity: 0.45, fun: 0.2, comfort: -0.08 }, outcomes: [{ weight: 1, pose: 'scurry', joy: 0.1, think: ['It was my own tail.'], note: 'He was frightened in the fog by his own tail.' }] },

  // ---- Village life
  { id: 'browse', label: 'browsing the market stalls', idea: ['I need nothing. I shall look at everything.', 'What’s new at the market?'], shop: 'market', traits: { social: 0.4, curious: 0.4 }, rest: 8,
    steps: [{ at: 'stallFruit', pose: 'peer', secs: [9, 14], think: ['Shiny. Round. Expensive.'] }, { at: 'stallCheese', pose: 'peer', secs: [9, 14], think: ['Just looking. With my nose.'] }],
    gain: { curiosity: 0.24, social: 0.2, fun: 0.1 }, outcomes: [ok('idle', 0.08, 'I bought nothing. Very grown up.')] },
  { id: 'watch', label: 'watching the world go by', idea: ['I’d like to look at some people from a distance.'], hours: [9, 20], weather: ['sun', 'cloud'], traits: { social: 0.6, lazy: 0.5 }, rest: 8,
    steps: [{ at: 'cafeStool', pose: 'sit', secs: [28, 44], think: ['Good hat. Bad hat. Good hat.', 'I’m being mysterious.'] }],
    gain: { social: 0.26, comfort: 0.18 }, outcomes: [ok('idle', 0.08, 'Everyone seems all right.')] },
  { id: 'wish', label: 'making a wish at the well', idea: ['The well owes me a wish.', 'I have one (1) coin.'], rest: 22, hours: [7, 22], traits: { curious: 0.4 }, weather: ['sun', 'cloud', 'fog', 'snow'],
    steps: [{ at: 'well', pose: 'toss', secs: [5, 7], think: ['I wish for… no, it’s a secret. Buns.'] }, { at: 'here', pose: 'peer', secs: [9, 13], think: ['Hellooo! …it said hello back!'] }],
    gain: { curiosity: 0.22, fun: 0.2 }, outcomes: [ok('idle', 0.15, 'Now we wait.')] },
  { id: 'dance', label: 'dancing in the plaza', idea: ['My feet have had an idea.', 'There’s a song stuck in my tail.'], hours: [10, 22.5], weather: ['sun', 'cloud'], rare: 0.55, traits: { social: 0.3 }, rest: 16, lively: true,
    steps: [{ at: 'plaza', pose: 'dance', secs: [18, 28], think: ['Step, step, tail!', 'La la la-la.'] }],
    gain: { fun: 0.5, energy: -0.05, social: 0.08 }, outcomes: [{ weight: 1, pose: 'cheer', joy: 0.35, think: ['Thank you, thank you.'], note: 'He danced alone in the plaza and bowed at the end.' }] },
  { id: 'listen', label: 'listening to the music', idea: ['There’s MUSIC. Real music, with a person on the end of it.', 'I can hear a squeezebox.'], traits: { social: 0.4, curious: 0.3 }, rest: 20,
    steps: [{ at: 'music', pose: 'sit', secs: [44, 60], think: ['Hmm hm HMM hm.', 'My foot’s doing it by itself.', 'Don’t stop. Don’t stop.', 'This one’s sad. I like it.'] }, { at: 'here', pose: 'dance', secs: [10, 16], think: ['Step, step, tail!'] }],
    gain: { fun: 0.4, social: 0.2, comfort: 0.1 }, outcomes: [ok('wave', 0.25, 'Again? Please?')] },
  { id: 'trade', label: 'looking over the trader’s cart', idea: ['There’s a CART. With things on it.', 'Somebody new has come over the bridge.'], traits: { curious: 0.7, social: 0.2 }, rest: 20,
    steps: [{ at: 'cart', pose: 'peer', secs: [16, 24], think: ['What’s that? What’s THAT?', 'I’m only looking. I’m looking very hard.', 'How many sticks is that one?'] }],
    gain: { curiosity: 0.4, fun: 0.2, social: 0.12 }, outcomes: [ok('wave', 0.15, 'Come back soon!')] },
  { id: 'contest', label: 'fishing in the contest', idea: ['It’s the day of the longest fish!', 'I’ve been talking to that pond for weeks. Today it counts.'], traits: { social: 0.4, curious: 0.3 }, rest: 20,
    steps: [{ at: 'dockEnd', pose: 'fish', secs: [38, 54], think: ['Nobody breathe.', 'Think long thoughts. LONG ones.', 'Is that a bite or is that me?'] }],
    gain: { fun: 0.4, social: 0.15 }, outcomes: [ok('cheer', 0.15, 'That’s a proper one.')] },
  { id: 'feast', label: 'out in the plaza with everybody', idea: ['Everybody’s going to the plaza. I’m everybody too.', 'It’s TODAY. It’s today!'], traits: { social: 0.6 }, rest: 20,
    steps: [{ at: 'feast', pose: 'cheer', secs: [16, 24], think: ['Look at us. Look at ALL of us.', 'I’m going to remember this one.'] }, { at: 'here', pose: 'eat', secs: [12, 18], think: ['Somebody made this. For anybody. I’m anybody!'] }, { at: 'here', pose: 'dance', secs: [12, 18], think: ['Step, step, tail!'] }],
    gain: { fun: 0.45, social: 0.4, hunger: 0.1 }, outcomes: [ok('cheer', 0.4, 'Good day. GOOD day.')] },
  { id: 'campfire', label: 'sitting by the fire at the river', idea: ['There’s smoke by the river.', 'I could go and see if the fire’s lit.'], traits: { social: 0.5, curious: 0.5 }, rest: 34, hours: [8, 22], weather: ['sun', 'cloud', 'fog', 'snow'],
    steps: [{ at: 'campfire', pose: 'sit', secs: [34, 48], think: ['It smells of toast and river.', 'Fire’s good company. So’s Tam.', 'I’m not tired. I’m not.'] }],
    gain: { social: 0.3, comfort: 0.3, fun: 0.14 }, outcomes: [ok('wave', 0.2, 'Goodnight, fire.')] },
  { id: 'chat', label: 'chatting', idea: ['I should tell someone about my day.', 'I’d like some company.'], traits: { social: 1 }, rest: 6,
    steps: [{ at: 'who', pose: 'chat', secs: [18, 28], think: ['Mm-hm. Mm-hm. And THEN what?', 'So I said, “that’s MY bun.”'] }],
    gain: { social: 0.5, fun: 0.12 }, outcomes: [ok('wave', 0.2, 'Good talk.')] },

  // ---- Night sky
  { id: 'stars', why: 'the sky is clear', label: 'stargazing on the hill', idea: ['The stars are up. I should be too.', 'Hill. Sky. Now.'], hours: [20.5, 3], weather: ['sun'], traits: { curious: 0.8 }, rest: 20,
    steps: [{ at: 'hilltop', pose: 'stargaze', secs: [45, 70], think: ['That one’s the Great Spoon.', 'So many. Who lights them?', 'I’m very small. It’s nice.'] }],
    gain: { curiosity: 0.4, comfort: 0.24, fun: 0.18 }, outcomes: [ok('idle', 0.25, 'Goodnight, all of you.'), { weight: 0.22, pose: 'cheer', joy: 0.7, think: ['A SHOOTING STAR! Wish! Quick! BUNS!'], note: 'He saw a shooting star and panicked and wished for buns.' }] },
  { id: 'telescope', why: 'the moon is out', label: 'peering through the telescope', idea: ['I want a closer look at the moon.'], hours: [20.5, 3], weather: ['sun'], traits: { curious: 1 }, rare: 0.5, rest: 30,
    steps: [{ at: 'telescope', pose: 'peer', secs: [26, 38], think: ['The moon has freckles.', 'Is that… no, smudge.'] }],
    gain: { curiosity: 0.5 }, outcomes: [ok('idle', 0.2, 'The moon looked back.')] },

  // ---- Weather
  { id: 'shelter', label: 'waiting out the rain', idea: ['Rain! My FUR!', 'Wet. Wet. Wet.'], reflex: true, rainproof: true,
    steps: [{ at: 'here', pose: 'sit', secs: [35, 60], think: ['Drip. Drop. Drip.', 'I’ll just wait here.', 'The sky is leaking.'] }], gain: { comfort: 0.35 },
    outcomes: [ok('peer', 0.05, 'Is it done?')] },
  { id: 'rainwatch', why: 'it’s pouring', label: 'watching the rain from his window', idea: ['Best seat in the house: the house.'], weather: ['rain'], rainproof: true, traits: { lazy: 0.6 }, rest: 5,
    steps: [{ at: 'homeWindow', pose: 'sit', secs: [35, 60], think: ['That drop is winning.', 'I’m dry and they’re not.'] }], gain: { comfort: 0.45, fun: 0.08 },
    outcomes: [ok('idle', 0.15, 'Cosy.')] },
  { id: 'puddles', why: 'the puddles are excellent', label: 'jumping in puddles', idea: ['…but what if I got wet ON PURPOSE?'], weather: ['rain'], rainproof: true, hours: [7, 20], rare: 0.45, rest: 14, lively: true,
    steps: [{ at: 'plaza', pose: 'cheer', secs: [14, 22], think: ['SPLASH!', 'Again! Again!'] }], gain: { fun: 0.6, comfort: -0.2 },
    outcomes: [{ weight: 1, pose: 'cheer', joy: 0.45, think: ['I am a duck now.'], note: 'He jumped in every puddle in the plaza.' }] },
  { id: 'snowwatch', season: ['winter'], why: 'it’s snowing', label: 'watching the snow from his window', idea: ['I’ll watch it from in here for a bit. With a blanket.'], weather: ['snow'], rainproof: true, traits: { lazy: 0.6 }, rest: 26,
    steps: [{ at: 'homeWindow', pose: 'sit', secs: [35, 60], think: ['It doesn’t make any noise. That’s the strangest part.', 'That one went UP. Good for you.'] }], gain: { comfort: 0.42, curiosity: 0.1 },
    outcomes: [ok('idle', 0.18, 'Still coming down. Take your time.')] },
  { id: 'flakes', season: ['winter'], why: 'it’s snowing', label: 'catching snowflakes on his tongue', idea: ['If it’s falling on me anyway, I’m having some.'], weather: ['snow'], hours: [7, 21], rest: 22, lively: true, traits: { curious: 0.4, foodie: 0.3 },
    steps: [{ at: 'plaza', pose: 'stargaze', secs: [14, 22], think: ['Aaaaah. Got one. It’s gone. Aaaaah.', 'Tastes of cold. And a bit of sky.'] }, { at: 'near', pose: 'cheer', secs: [5, 8], think: ['That one! And THAT one!'], run: true }],
    gain: { fun: 0.42, curiosity: 0.2, comfort: -0.05 }, outcomes: [ok('peer', 0.25, 'I’m full of weather.'), { weight: 0.12, pose: 'cheer', joy: 0.45, think: ['It landed on my nose and I SAW it. It had six arms.'], note: 'A snowflake landed on his nose, and he saw all six of its arms before it went.' }] },
  { id: 'snowman', why: 'the snow is deep enough to roll', label: 'building a snowman', idea: ['It sticks to itself. I could use that.', 'What if there was a person, and it was made of this?'], season: ['winter'], weather: ['sun', 'cloud', 'fog', 'snow'], hours: [7.5, 18], rest: 20, lively: true, traits: { curious: 0.5 },
    steps: [{ at: 'meadow', pose: 'dig', secs: [18, 26], think: ['Roll it. Roll it. It’s bigger than me.', 'My paws have gone. They’re still there. I can’t feel them.'] }, { at: 'meadow', pose: 'peer', secs: [8, 12], think: ['It needs a nose. Everybody needs a nose.'] }],
    gain: { fun: 0.5, curiosity: 0.15, comfort: -0.1 }, outcomes: [ok('cheer', 0.3, 'Hello, you.')] },
  { id: 'prints', why: 'there are footprints in the snow', label: 'following some footprints', idea: ['Somebody’s been here. Somebody with FEET.'], season: ['winter'], weather: ['sun', 'cloud', 'fog'], hours: [7.5, 17], rest: 40, traits: { curious: 1 },
    steps: [{ at: 'woods', pose: 'sniff', secs: [9, 14], think: ['Four toes and a long one. Hm.', 'They go this way. I go this way.'] }, { at: 'near', pose: 'peer', secs: [7, 11], think: ['Now they go round a tree. Clever.'] }, { at: 'near', pose: 'peer', secs: [7, 11], think: ['There are twice as many now. There are TWO of them.'] }],
    gain: { curiosity: 0.46, fun: 0.2 }, outcomes: [{ weight: 1, pose: 'peer', joy: 0.12, think: ['…oh. They’re mine.'], note: 'He tracked some footprints through the snow for half the morning, and they were his own.' }, { weight: 0.6, pose: 'cheer', joy: 0.35, think: ['A bird. It just STOPS. Because it flew!'], note: 'He followed a bird’s footprints in the snow to the place where it had taken off.' }, ok('idle', 0.1, 'They went into the river. I didn’t.')] },
  { id: 'blossom', why: 'the blossom is out', label: 'sitting under the blossom', idea: ['The trees are giving bits away.', 'I’d like to be underneath that.'], season: ['spring'], weather: ['sun', 'cloud'], hours: [8, 19], rest: 30, traits: { lazy: 0.6 },
    steps: [{ at: 'woodsNorth', pose: 'sit', secs: [30, 46], think: ['One on my ear. I’m not moving.', 'It’s like snow that changed its mind.'] }],
    gain: { comfort: 0.32, fun: 0.14, curiosity: 0.1 }, outcomes: [ok('idle', 0.22, 'I’ve got petals. Everybody look.')] },
  { id: 'paddle', why: 'it’s warm enough to paddle', label: 'paddling in the river', idea: ['My feet are hot. The river isn’t.'], season: ['summer'], weather: ['sun', 'cloud'], hours: [10, 19], rest: 26,
    steps: [{ at: 'riverbank', pose: 'dig', secs: [22, 34], think: ['Cold! Cold. Nice. Cold.', 'Something touched my foot. It was my other foot.'] }],
    gain: { fun: 0.32, comfort: 0.24 }, outcomes: [ok('idle', 0.2, 'Clean feet. Don’t tell anyone.')] },
  { id: 'leaves', why: 'there’s a heap of leaves under the oak', label: 'jumping in the leaves', idea: ['Somebody left a pile of tree on the ground.'], season: ['autumn'], weather: ['sun', 'cloud', 'fog'], hours: [8, 18.5], rest: 26, lively: true,
    steps: [{ at: 'oakShade', pose: 'cheer', secs: [16, 24], think: ['CRUNCH.', 'I’m under here. Nobody knows.'] }],
    gain: { fun: 0.48, comfort: 0.08 }, outcomes: [ok('cheer', 0.28, 'There’s one in my ear. It can stay.'), { weight: 0.12, pose: 'peer', joy: 0.35, think: ['An acorn hit me on the head. On PURPOSE.'], note: 'The oak dropped an acorn on his head while he was in the leaves, and he took it as a greeting.' }] },
  // ---- Filling the museum
  { id: 'bugs', label: 'looking for bugs', idea: ['Somebody small must be about.', 'I’m going to look under things.'], weather: ['sun', 'cloud', 'fog', 'snow'], hours: [7.5, 22.5], rest: 40,
    steps: [{ at: 'meadow', pose: 'peer', secs: [12, 18], think: ['Shh. Something’s got more legs than me.', 'Lift the stone. Put the stone back.'] }, { at: 'near', pose: 'sniff', secs: [9, 14], think: ['You smell green.'] }, { at: 'near', pose: 'peer', secs: [9, 14], think: ['I’m not going to eat you. I’m going to LOOK at you.'] }],
    gain: { curiosity: 0.36, fun: 0.2 }, outcomes: [ok('idle', 0.08, 'Everybody small says hello.')] },
  { id: 'comb', label: 'looking for shells by the river', idea: ['The river leaves things out. I’ll see what.', 'Rivers drop things. I’m good at dropped things.'], weather: ['sun', 'cloud', 'fog', 'snow'], hours: [7.5, 20], rest: 40,
    steps: [{ at: 'riverbank', pose: 'dig', secs: [28, 42], think: ['Pebble. Pebble. Not a pebble. No, pebble.', 'What have you got for me, river?', 'My paws can see in the dark.'] }],
    gain: { curiosity: 0.32, fun: 0.18 }, outcomes: [ok('idle', 0.08, 'The river keeps the best ones.')] },
  { id: 'fossick', label: 'looking for fossils on the hill', idea: ['The hill is made of old things. I’d like to see one.', 'Stones have insides. I’m going to check.'], weather: ['sun', 'cloud', 'fog'], hours: [8, 18.5], rest: 44, lively: true,
    steps: [{ at: 'hilltop', pose: 'dig', secs: [26, 40], think: ['Tap tap. Anybody in?', 'This one looks as if it used to be somebody.'] }, { at: 'near', pose: 'dig', secs: [12, 18], think: ['One more stone. Then lunch.'] }],
    gain: { curiosity: 0.36, fun: 0.2, energy: -0.04 }, outcomes: [ok('idle', 0.08, 'The hill and I are getting to know each other.')] },
  { id: 'donate', label: 'busy in his museum', idea: ['This needs a label. I’ve got a pencil.', 'There’s a gap on the shelf, exactly this shape.'], shop: 'library', rainproof: true, rest: 1,
    steps: [{ at: 'museumDesk', pose: 'read', secs: [34, 48], think: ['Now. What are you, really?', 'My best writing. Slowly.', 'Does it want to be here? Would I?'] }],
    gain: { curiosity: 0.24, comfort: 0.12, fun: 0.12 }, outcomes: [ok('peer', 0.15, 'There.')] },
  { id: 'furnish', label: 'making something for his house', idea: ['There’s a gap in my house. Not a hole. A gap.', 'I could make something just for indoors.'], hours: [7.5, 21], rainproof: true, rest: 30, traits: { tidy: 0.3 },
    steps: [{ at: 'homeWindow', pose: 'dig', secs: [30, 46], think: ['Tap tap. Ow. Tap.', 'It wobbles. So do I.', 'Nearly a thing.'] }],
    gain: { fun: 0.26, comfort: 0.14, curiosity: 0.1 }, outcomes: [ok('cheer', 0.2, 'I made that.')] },
  { id: 'arrange', label: 'moving his furniture about', idea: ['Something in my house is in the wrong place. I think it’s the house.', 'What if that went THERE?'], hours: [7, 21.5], rainproof: true, rest: 30, traits: { tidy: 0.3 },
    steps: [{ at: 'homeWindow', pose: 'peer', secs: [10, 15], think: ['Left a bit. My left.', 'Hmm.'] }, { at: 'bed', pose: 'dig', secs: [12, 18], think: ['Push. It’s heavier when I’m looking at it.'] }],
    gain: { comfort: 0.3, fun: 0.14 }, outcomes: [ok('peer', 0.12, 'Yes. No. Yes.')] },
  { id: 'tidy', label: 'tidying up (a little)', idea: ['I should tidy. I should. I might.'], traits: { tidy: 2.2 }, rainproof: true, rest: 40, hours: [8, 20], rare: 0.5,
    steps: [{ at: 'pantry', pose: 'dig', secs: [10, 15], think: ['This goes… under the bed.'] }, { at: 'bed', pose: 'idle', secs: [5, 8], think: ['There. Basically new.'] }], gain: { comfort: 0.35 },
    outcomes: [{ weight: 1, pose: 'cheer', joy: 0.2, think: ['I moved one sock. Enough.'], note: 'He tidied his house by moving one sock.' }] },

  // ---- Neighbours only: their trade, and calling in on something Biscuit made. Reflexes, so he never picks them.
  { id: 'work', label: 'working', idea: ['Back to it.', 'These things won’t do themselves.'], reflex: true, rest: 1,
    steps: [{ at: 'here', pose: 'dig', secs: [70, 130], think: ['There we are.', 'Nearly done.', 'A good job takes as long as it takes.'] }],
    gain: { fun: 0.22, curiosity: 0.2, comfort: 0.1, energy: -0.04 }, outcomes: [ok('idle', 0.08, 'That’ll do nicely.')] },
  { id: 'lookin', label: 'going to see Fergus', idea: ['I’d better go and look.', 'I want to see Fergus.'], reflex: true, rainproof: true,
    steps: [{ at: 'here', pose: 'sit', secs: [30, 60], think: ['…', 'I’m here.'] }],
    gain: { comfort: 0.3, social: 0.15 }, outcomes: [ok('idle', 0, '…')] },
  { id: 'vigil', label: 'going to the well', idea: ['Now. It has to be now.', 'I’m not frightened. I’m going anyway, so it doesn’t matter if I am.'], reflex: true, rainproof: true,
    steps: [{ at: 'here', pose: 'dig', secs: [6, 9], think: ['Right. That’s the thing to bring.', 'Quickly. Quietly.'] }, { at: 'well', pose: 'sit', secs: [34, 46], think: ['Please go to sleep.', 'Don’t look down. I looked down.', 'Like Fergus did. Like Fergus did.', 'Something’s breathing, and it isn’t me.'] }],
    gain: { curiosity: 0.2 }, outcomes: [ok('peer', 0, '…')] },
  { id: 'watchwell', label: 'creeping out to see what’s at the well', idea: ['I woke up. It was too quiet.', 'There’s somebody walking about outside. More than one somebody.'], reflex: true, rainproof: true,
    steps: [{ at: 'meadow', pose: 'peer', secs: [105, 125], think: ['Don’t breathe so loudly, Biscuit.', 'Why aren’t they saying anything?', 'It’s only the well. It’s only the well.', 'The water’s moving. There isn’t any wind.'] }],
    gain: { curiosity: 0.2 }, outcomes: [ok('scurry', 0, 'Home. Home home home.')] },
  { id: 'sleepwalk', label: 'walking in their sleep', idea: ['…'], reflex: true, rainproof: true,
    steps: [{ at: 'here', pose: 'idle', secs: [170, 170], think: ['…', '…down…', '…so many stairs…', '…coming…'] }],
    gain: {}, outcomes: [ok('idle', 0, '…')] },
  { id: 'visit', label: 'trying out something Biscuit made', idea: ['I’ll just have a look at that thing.'], reflex: true,
    steps: [{ at: 'here', pose: 'sit', secs: [40, 90], think: ['Clever, for a raccoon.', 'I see what he was getting at.'] }],
    gain: { comfort: 0.2, fun: 0.25, curiosity: 0.15 }, outcomes: [ok('idle', 0.15, 'Not bad at all.')] },

  // ---- Growing: what he does about these depends on his own interests, pockets and creations
  { id: 'gather', label: 'gathering bits and pieces', idea: ['I could use some sticks. And some not-sticks.', 'My pockets are too empty for my plans.'], hours: [6.5, 19], weather: ['sun', 'cloud', 'fog', 'snow'], traits: { curious: 0.4 }, rest: 5,
    steps: [{ at: 'woods', pose: 'peer', secs: [9, 14], think: ['Stick. Good stick. BETTER stick.'] }, { at: 'near', pose: 'dig', secs: [10, 16], think: ['This is useful. I don’t know for what.', 'Into the pocket.'] }],
    gain: { fun: 0.2, curiosity: 0.2 }, outcomes: [ok('peer', 0.12, 'My pockets rattle now.')] },
  { id: 'study', label: 'looking something up', idea: ['I have a question and it won’t sit down.', 'Somebody must have written this down.'], shop: 'library', rainproof: true, traits: { curious: 1 }, rest: 6,
    steps: [{ at: 'armchair', pose: 'read', secs: [60, 85], think: ['Hm. Hmm. HMM.', 'Where was I? Oh yes. Everything.', 'This leads to another question.'] }],
    gain: { curiosity: 0.55, comfort: 0.15 }, outcomes: [ok('peer', 0.2, 'My head is fuller than before.')] },
  { id: 'plan', label: 'drawing up a plan', idea: ['I’ve had an idea. It has corners.', 'What if I MADE one?'], rainproof: true, traits: { curious: 0.6 }, rest: 10,
    steps: [{ at: 'homeWindow', pose: 'read', secs: [55, 75], think: ['This bit holds up that bit.', 'What if it was bigger?', 'No. Yes. No. YES.'] }],
    gain: { curiosity: 0.35, fun: 0.3 }, outcomes: [ok('cheer', 0.35, 'It’s going to be SO good.')] },
  { id: 'build', label: 'building something', idea: ['Back to work. Important work.', 'It won’t build itself. I checked.'], hours: [6.5, 20], weather: ['sun', 'cloud', 'fog'], rest: 2.5,
    steps: [{ at: 'site', pose: 'dig', secs: [30, 46], think: ['Hold… still…', 'This goes there. Or there goes this.', 'Tap tap tap.'] }],
    gain: { fun: 0.34, curiosity: 0.14, energy: -0.03 }, outcomes: [ok('peer', 0.18, 'Coming along.'), { weight: 0.45, pose: 'shelter', joy: -0.12, think: ['Ow. That was my paw.', 'That bit fell off. It’s fine.'] }] },
  { id: 'mend', label: 'mending something', idea: ['That’s looking wobbly. More than before.'], hours: [7, 20], weather: ['sun', 'cloud', 'fog', 'snow'], rest: 5,
    steps: [{ at: 'thing', pose: 'dig', secs: [20, 32], think: ['There, there.', 'A bit more string.'] }], gain: { fun: 0.12, comfort: 0.12 }, outcomes: [ok('peer', 0.15, 'Good as nearly new.')] },
  { id: 'ponder', label: 'dreaming up something nobody has done before', idea: ['I have done everything. I need a new everything.', 'What if there was a game, and I was the only one who knew it?'], hours: [7, 21], rest: 20, weather: ['sun', 'cloud', 'fog'], traits: { curious: 1 },
    steps: [{ at: 'oakShade', pose: 'stargaze', secs: [45, 65], think: ['What if you did it backwards?', 'It needs rules. Or no rules. That’s a rule.', 'Has anybody ever… no. Nobody has.'] }],
    gain: { curiosity: 0.35, fun: 0.2 }, outcomes: [ok('cheer', 0.35, 'I’ve INVENTED something!')] },
  { id: 'dairy', label: 'making cheese, or trying to', idea: ['Milk goes in. Cheese comes out. Somehow.', 'I have a new idea about milk.'], hours: [7, 16], shop: 'market', rest: 6, weather: ['sun', 'cloud', 'fog'], traits: { curious: 0.5, foodie: 0.6 },
    steps: [{ at: 'stallCheese', pose: 'peer', secs: [6, 10], think: ['One jug of milk, please. It’s for science.'] }, { at: 'porch', pose: 'dig', secs: [22, 32], think: ['Stir? Or not stir?', 'Don’t look at me like that, milk.', 'This is how the professionals do it. Probably.'] }],
    gain: { curiosity: 0.25, fun: 0.2, comfort: 0.3 }, outcomes: [ok('peer', 0.1, 'Now it does its thing.')] },
  { id: 'taste', label: 'trying the cheese he made', idea: ['It should be something by now.', 'Time to find out what I’ve done.'], hours: [7, 22], rest: 1, rainproof: true, traits: { foodie: 0.8 },
    steps: [{ at: 'porch', pose: 'sniff', secs: [6, 10], think: ['It smells… like something.'] }, { at: 'porch', pose: 'eat', secs: [8, 12], think: ['Small bite. Brave face.'] }],
    gain: { curiosity: 0.2, fun: 0.2, comfort: 0.25 }, outcomes: [ok('peer', 0.05, 'Hm.')] },
  { id: 'kite', label: 'making a kite', idea: ['Paper. Sticks. String. It’s practically a kite already.', 'I know what to do about the kite.'], hours: [7, 18], shop: 'library', rest: 5, weather: ['sun', 'cloud', 'fog'], traits: { curious: 0.7 },
    steps: [{ at: 'libraryPapers', pose: 'peer', secs: [6, 9], think: ['Does anybody want these? No? Good.'] }, { at: 'porch', pose: 'dig', secs: [26, 36], think: ['Stick goes this way. Other stick goes the other way.', 'Hold still, corner.', 'More string. There’s always room for more string.'] }],
    gain: { curiosity: 0.25, fun: 0.25 }, outcomes: [ok('cheer', 0.2, 'It looks like a kite. From here.')] },
  // Where he takes it, and what it does up there, depend on the kite and the wind.
  { id: 'fly', label: 'flying his kite', idea: ['I think the kite wants to go out.', 'Is that wind? That’s wind!'], hours: [7, 19.5], rest: 5, weather: ['sun', 'cloud'], traits: { curious: 0.3 }, lively: true,
    steps: [{ at: 'meadow', pose: 'stargaze', secs: [38, 56], think: ['Come on, wind. I’m ready. I’ve got the string.', 'Let it out a bit. Now hold on. Now let it out.', 'What does it look like from up there?'] }],
    gain: { fun: 0.42, curiosity: 0.12, energy: -0.02 }, outcomes: [ok('peer', 0.1, 'Hm.')] },
  { id: 'pot', label: 'fetching a very small tree', idea: ['Somebody ought to look after that tree. I’m somebody.', 'It would fit by my door. It would fit anywhere.'], hours: [7, 18], rest: 3,
    steps: [{ at: 'dish', pose: 'dig', secs: [10, 16], think: ['Up you come. Mind your feet.', 'Don’t drop it. Don’t drop it.'] }, { at: 'bonsai', pose: 'dig', secs: [18, 26], think: ['A bit to the left. No, that’s MY left.', 'Pat pat. Is that too many pats?'] }],
    gain: { curiosity: 0.3, fun: 0.2, comfort: 0.1 }, outcomes: [ok('peer', 0.25, 'There. You’re home.')] },
  { id: 'riddle', label: 'chalking up a riddle by the bench', idea: ['I’ve thought of one. It’s a GOOD one.', 'What has… no, wait. What HASN’T got…'], hours: [6.5, 19], rest: 6, weather: ['sun', 'cloud', 'fog'], traits: { curious: 0.6 },
    steps: [{ at: 'slate', pose: 'peer', secs: [8, 14], think: ['It has to be true, but sideways.', 'What would I be if I wasn’t me?'] }, { at: 'slate', pose: 'dig', secs: [14, 22], think: ['Squeak, squeak. That’s the chalk.', 'How do you spell “What”?'] }],
    gain: { curiosity: 0.28, fun: 0.25 }, outcomes: [ok('cheer', 0.25)] },
  { id: 'guesses', label: 'seeing if anyone has guessed his riddle', idea: ['I’ll just happen to be walking past the slate.', 'Somebody might be stuck on it. Right now.'], hours: [7, 20], rest: 7, traits: { curious: 0.4 },
    steps: [{ at: 'slate', pose: 'peer', secs: [8, 14], think: ['Don’t look as if you’re looking.', 'Is that writing? Is that somebody’s WRITING?'] }],
    gain: { curiosity: 0.2, fun: 0.12, social: 0.06 }, outcomes: [ok('peer', 0.1)] },
  { id: 'tend', label: 'looking after his little tree', idea: ['I should see how the tree is.', 'It might have done something. It might have grown.'], hours: [6.5, 20], rest: 15, traits: { curious: 0.4 },
    steps: [{ at: 'bonsai', pose: 'peer', secs: [8, 14], think: ['Hello, tree.', 'Is that leaf new? I don’t know that leaf.'] }, { at: 'bonsai', pose: 'dig', secs: [12, 20], think: ['Hold still. You’re very good at that.', 'Which bit doesn’t belong?', 'Small. Smaller. Careful.'] }],
    gain: { comfort: 0.22, curiosity: 0.2, fun: 0.12 }, outcomes: [ok('peer', 0.12, 'No hurry.')] },
  { id: 'mendbot', label: 'mending a tin robot', idea: ['It’s only bent. I’ve been bent.', 'What does this bit do? What does THAT bit do?'], hours: [6.5, 20], rest: 3,
    steps: [{ at: 'bot', pose: 'peer', secs: [8, 12], think: ['It’s got a spring in it. And a leaf. I don’t think the leaf’s important.', 'There’s a key in its back. It won’t turn. Yet.'] }, { at: 'here', pose: 'dig', secs: [18, 26], think: ['Hold still. You ARE holding still. Good.', 'Leg. Pin. Leg. Pin. Where’s the pin?', 'I’ve got one bit left over. I’ll put it back in.'] }],
    gain: { curiosity: 0.32, fun: 0.24 }, outcomes: [ok('peer', 0.2, 'I’ll have another look.')] },
  { id: 'teachbot', label: 'writing on his robot’s paper roll', idea: ['I’ve thought of something for it to do.', 'It only does what you write. I’ve got to write it properly.'], hours: [6.5, 20.5], rest: 1.2,
    steps: [{ at: 'bot', pose: 'peer', secs: [10, 16], think: ['What do I want you to DO?', 'First this. Then that. Then the other.'] }, { at: 'here', pose: 'dig', secs: [22, 32], think: ['If you’re near me, and it isn’t raining… no. If it isn’t raining, and you’re near me.', 'It does EXACTLY what it says. That’s the trouble with it.', 'I need an “end” here. Or it’ll never stop.'] }],
    gain: { curiosity: 0.3, fun: 0.28 }, outcomes: [ok('peer', 0.2, 'I’ve read it over twice.')] },
  { id: 'windbot', label: 'winding his robot up', idea: ['It’s gone quiet. I know that sort of quiet.', 'It’ll want winding.'], hours: [6, 21.5], rest: 1,
    steps: [{ at: 'bot', pose: 'dig', secs: [7, 11], think: ['Not too tight. Not too loose.', 'Click. Click. Click. Click.'] }], gain: { fun: 0.14, comfort: 0.08, curiosity: 0.06 }, outcomes: [ok('peer', 0.12, 'Off you go, then.')] },
  { id: 'watchbot', label: 'watching his robot', idea: ['I want to see what it does when it thinks I’m not looking. It doesn’t think. But still.', 'It’s got a paper tape of everything it’s done. I’m going to read it.'], hours: [6.5, 20.5], rest: 7,
    steps: [{ at: 'bot', pose: 'peer', secs: [14, 20], think: ['It’s all on the tape. In order.', 'Is that what I told it to do? It’s what I WROTE.'] }], gain: { curiosity: 0.26, fun: 0.18 }, outcomes: [ok('peer', 0.15, 'Hm.')] },
  { id: 'patbot', label: 'patting his robot', idea: ['I’ll just say hello to it.', 'It can’t tell if I pat it. I can.'], hours: [6.5, 21.5], rest: 36,
    steps: [{ at: 'bot', pose: 'sniff', secs: [5, 9], think: ['It smells of pennies.', 'Pat. Pat.'] }], gain: { comfort: 0.14, fun: 0.14, social: 0.12 }, outcomes: [ok('peer', 0.14, 'Good robot.')] },
  { id: 'jar', label: 'fetching a jar that goes “blip”', idea: ['Somebody ought to look after that jar. It’s breathing.', 'I could just ask it if it wants to come home.'], hours: [7, 18], rest: 3,
    steps: [{ at: 'crate', pose: 'sniff', secs: [10, 16], think: ['It smells like apples and socks.', 'Blip. It said blip. To me.'] }, { at: 'jar', pose: 'dig', secs: [14, 20], think: ['Mind the step. Not you. Me.', 'There. You can see the lane from here.'] }],
    gain: { curiosity: 0.3, fun: 0.2, comfort: 0.1 }, outcomes: [ok('peer', 0.25, 'Blip.')] },
  { id: 'feed', label: 'feeding his sourdough starter', idea: ['I should see if the jar wants anything.', 'Somebody will be wanting breakfast. Somebody who isn’t me.'], hours: [6.5, 21], rest: 13, rainproof: true, traits: { foodie: 0.4 },
    steps: [{ at: 'jar', pose: 'sniff', secs: [8, 12], think: ['Hello in there.', 'Is that a happy smell or a cross smell?'] }, { at: 'jar', pose: 'dig', secs: [10, 16], think: ['A spoon of flour. A bit of water. Stir.', 'I counted eleven bubbles. Twelve.'] }],
    gain: { comfort: 0.2, curiosity: 0.18, fun: 0.12 }, outcomes: [ok('peer', 0.12, 'Good jar.')] },
  { id: 'knead', label: 'making sourdough', idea: ['It’s bubbling. I think that means go.', 'Today I’m going to make bread, out of nearly nothing.'], hours: [6.5, 19], rest: 10, rainproof: true, traits: { foodie: 0.7 },
    steps: [{ at: 'jar', pose: 'dig', secs: [7, 10], think: ['One spoonful of you, please. It’ll grow back.'] }, { at: 'pantry', pose: 'dig', secs: [24, 34], think: ['Push. Fold. Push. My paws are mostly dough.', 'It’s sticking to the table. And me. And the door.', 'Fold it like a letter. A letter that wants to get away.'] }],
    gain: { fun: 0.28, comfort: 0.22, curiosity: 0.15 }, outcomes: [ok('peer', 0.12, 'Now it’s up to you.')] },
  { id: 'loaf', label: 'baking his bread', idea: ['It must be ready. I’ve been very patient. I looked twice.', 'That’s long enough. Is that long enough?'], hours: [6, 22], rest: 1, rainproof: true, traits: { foodie: 0.9 },
    steps: [{ at: 'pantry', pose: 'peer', secs: [6, 10], think: ['Are you done getting bigger?', 'In you go. Be brave.'] }, { at: 'pantry', pose: 'sniff', secs: [18, 26], think: ['Oh. OH. That smell.', 'Don’t open the door. Don’t open the door.'] }],
    gain: { comfort: 0.35, fun: 0.25, curiosity: 0.15 }, outcomes: [ok('peer', 0.1, 'Moment of truth.')] },
  { id: 'mail', label: 'reading a letter', idea: ['It’s got my name on it. I ought to open it carefully.', 'I want to sit down with that letter.'], hours: [6, 22], rest: 3,
    steps: [{ at: 'porch', pose: 'sniff', secs: [6, 9], think: ['It smells of somewhere else.', 'Careful. Don’t tear it.'] }, { at: 'porch', pose: 'read', secs: [55, 75], think: ['I’m reading it slowly.', 'I’m going back to the top.', 'Somebody sat down and wrote all this.'] }],
    gain: { social: 0.2, comfort: 0.2, curiosity: 0.2 }, outcomes: [ok('idle', 0.2, 'I’m folding it the way it was folded.')] },
  { id: 'stitch', label: 'sewing something tiny', idea: ['A tiny hat. How do you hem a tiny hat?', 'The peg’s still empty. I could do something about that.'], hours: [7, 21], rest: 3, rainproof: true,
    steps: [{ at: 'porch', pose: 'dig', secs: [28, 40], think: ['In. Out. Ow. In. Out.', 'How big was his head? This big. No. This big.', 'Green. It has to be the right green.'] }],
    gain: { curiosity: 0.18, comfort: 0.18, fun: 0.12 }, outcomes: [ok('peer', 0.12, 'Hm. Let’s have a look at you.')] },
  { id: 'guide', label: 'seeing to the willow root', idea: ['That root could go all the way over, if it had something to hold on to.', 'I want to see how my root’s getting on.'], hours: [7, 19], rest: 4,
    steps: [{ at: 'willow', pose: 'peer', secs: [8, 12], think: ['Hello, root. Which way were you thinking of going?', 'It’s got bark on it already. Like a small arm.'] }, { at: 'willow', pose: 'dig', secs: [26, 38], think: ['Over. Under. Round the back.', 'Hold still. No, you ARE holding still. That was me.', 'What did Fergus do with this bit?'] }],
    gain: { curiosity: 0.2, comfort: 0.1, fun: 0.12 }, outcomes: [ok('peer', 0.12, 'Now I don’t touch it.')] },
  { id: 'tryroots', label: 'trying the root bridge', idea: ['It’s over. It’s thin, but it’s over. I could just try it.'], hours: [9, 18], rest: 6,
    steps: [{ at: 'willow', pose: 'peer', secs: [6, 9], think: ['One foot. Only one.'] }, { at: 'willow', pose: 'dance', secs: [8, 12], think: ['It’s holding. It’s holding. It’s bending.', 'Whoa. Whoa. Whoa.'] }],
    gain: { fun: 0.2, curiosity: 0.1 }, outcomes: [ok('idle', 0, 'Splosh.')] },
  { id: 'rootnap', label: 'lying on his root bridge', idea: ['I could go and lie on my bridge.', 'The river will be going past. I ought to be over it.'], hours: [10, 19], rest: 20,
    steps: [{ at: 'willow', pose: 'peer', secs: [5, 8], think: ['It’s still here. It’s fatter.'] }, { at: 'here', pose: 'walk', secs: [85, 120], think: ['The river’s going to sleep the other way.', '…mmf… water…', '…there goes a leaf…', '…creak…'] }],
    gain: { energy: 0.24, comfort: 0.35, fun: 0.1 }, outcomes: [ok('peer', 0.3, 'I’ve got bark on my face.')] },
  { id: 'hang', label: 'seeing to Fergus’s hat', idea: ['I know where this goes.', 'The hat wants seeing to.'], hours: [6, 21], rest: 1,
    steps: [{ at: 'peg', pose: 'peer', secs: [8, 12], think: ['Left a bit. There.', 'It’s only a hat. It’s all right.'] }, { at: 'peg', pose: 'idle', secs: [14, 22], think: ['…', 'You’d have said it was too small. You’d have worn it, though.'] }],
    gain: { comfort: 0.3, curiosity: 0.05 }, outcomes: [ok('wave', 0.15, 'Bye, hat.')] },
  { id: 'wheel', label: 'making a pastry wheel', idea: ['A wheel. A handle. A little pin. How hard can it be?', 'My wheel wants improving.'], hours: [7, 18], rest: 2, rainproof: true,
    steps: [{ at: 'porch', pose: 'dig', secs: [28, 40], think: ['Round. Rounder. Too round? No such thing.', 'Hole in the middle. Where’s the middle?', 'Hold still, wheel.'] }],
    gain: { curiosity: 0.25, fun: 0.25 }, outcomes: [ok('cheer', 0.2, 'It rolls.')] },
  { id: 'pastry', label: 'cutting pastry on the old table', idea: ['I could roll something out.', 'Marnie’s table isn’t doing anything.'], hours: [7, 17], shop: 'bakery', rest: 3, traits: { foodie: 0.8 },
    steps: [{ at: 'bakeryCounter', pose: 'peer', secs: [6, 9], think: ['Any dough ends? The ends are fine.'] }, { at: 'floury', pose: 'dig', secs: [24, 34], think: ['Roll. Cut. Don’t lick the wheel.', 'Straight line. Straight-ish.', 'Flour is up my nose.'] }, { at: 'floury', pose: 'sniff', secs: [8, 12], think: ['Is that done? That smells done.'] }],
    gain: { fun: 0.3, comfort: 0.25, curiosity: 0.15 }, outcomes: [ok('peer', 0.1, 'There.')] },
  { id: 'tinker', label: 'rewriting his own rules', idea: ['Time to have a look at how I work.', 'Some of my rules need looking at.'], hours: [7, 22], rest: 8, traits: { curious: 0.5 },
    steps: [{ at: 'here', pose: 'read', secs: [16, 24], think: ['Who wrote this? Oh. Me.', 'If this, then… no. If NOT this…', 'That one stays. That one’s on thin ice.'] }], gain: { curiosity: 0.2, comfort: 0.05 }, outcomes: [ok('cheer', 0.15, 'Better. Probably.')] },
  { id: 'scheme', label: 'hatching a plan', idea: ['I want something, and I’m about to find out what.', 'Shh. I’m having an idea.'], hours: [6.5, 21], rest: 3, weather: ['sun', 'cloud', 'fog', 'snow'], traits: { curious: 0.6 },
    steps: [{ at: 'here', pose: 'sit', secs: [14, 22], think: ['If I did that, then… ooh. And THEN…', 'Step one. There ought to be a step one.', 'What do I actually want? Apart from that.'] }], gain: { curiosity: 0.1, fun: 0.08, comfort: 0.05 }, outcomes: [ok('cheer', 0.12, 'I’ve got a PLAN.')] },
  // Stands in for whatever his plan needs next. What he does, where and with whom come from the plan.
  { id: 'aim', label: 'getting on with his plan', idea: ['I’ve got a plan to be getting on with.'], rest: 0.5, weather: ['sun', 'cloud', 'fog', 'snow'], steps: [{ at: 'here', pose: 'peer', secs: [10, 16], think: ['Now then.'] }],
    gain: { curiosity: 0.15, fun: 0.14 }, outcomes: [ok('peer', 0.12, 'There.'), { weight: 0, pose: 'idle', joy: -0.02, think: ['Oh.'] }] },
  { id: 'code', label: 'writing a program in chalk', idea: ['If the town runs on instructions, maybe I can write some.', 'I know what to tell the chalk.', 'Repeat, turn, repeat. I’ve got it. I think.'], hours: [7, 21], rest: 20, weather: ['sun', 'cloud', 'fog'], traits: { curious: 1 },
    steps: [{ at: 'chalk', pose: 'dig', secs: [40, 58], think: ['Do it again. Do it again. Stop. No, one more.', 'It does exactly what I say. That’s the trouble.', 'Turn a bit. Not that bit.', 'If it’s raining, then… oh, that’s good.'] }],
    gain: { curiosity: 0.32, fun: 0.25 }, outcomes: [ok('cheer', 0.35, 'It WORKS! I told it what to do and it DID it!'), { weight: 0.55, pose: 'peer', joy: 0.02, think: ['That’s not what I said. Or… it IS what I said.', 'There’s a mistake in there. I can smell it.'] }] },
  // Stands in for whatever he has invented. The rest is filled in from the invention itself.
  { id: 'own', label: 'doing something he invented', idea: ['I know a good game. I made it up.'], rest: 9,
    steps: [{ at: 'here', pose: 'cheer', secs: [10, 14], think: ['I invented this.'] }], gain: {}, outcomes: [ok('cheer', 0.32, 'It WORKS. I’m a genius.', 'Nobody has ever done that before!'), { weight: 0.6, pose: 'peer', joy: -0.12, think: ['Hm. It was better in my head.', 'That’s not how it goes. I should know.'] }] },
  { id: 'use', label: 'enjoying something he made', idea: ['I should check on the thing I made.', 'I built that for exactly this.'], rest: 7, rainproof: true,
    steps: [{ at: 'thing', pose: 'peer', secs: [20, 34], think: ['I made this.'] }], gain: {}, outcomes: [ok('idle', 0.2, 'Still works.')] },
];

const byId = new Map(ACTIVITIES.map((a) => [a.id, a]));
export function activity(id: string): Activity {
  const a = byId.get(id);
  if (!a) throw new Error(`Unknown activity: ${id}`);
  return a;
}
