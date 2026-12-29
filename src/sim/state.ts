import type { Camp } from './newcomer';
import type { Growth } from './growth';
import type { Mood, Pose } from './poses';
import type { Building, SpotId } from './spots';
import type { PlaceId, Pt } from './town';
import type { VillagerId } from './villagers';
import type { Weather, WeatherKind } from './weather';

/** Every need runs from 0 (desperate) to 1 (completely satisfied). */
export const NEEDS = ['hunger', 'energy', 'fun', 'social', 'comfort', 'curiosity'] as const;
export type Need = (typeof NEEDS)[number];
export type Needs = Record<Need, number>;
export type FoodId = 'bun' | 'cheese' | 'berries' | 'fish' | 'cocoa' | 'carrot' | 'toast' | 'scraps';

/** A stop on a route. `inside` changes which building he is in when he reaches it. */
export interface Waypoint extends Pt { inside?: Building | null }

export interface Doing {
  id: string;
  /** The villager involved, if any. */
  who: VillagerId | null;
  stage: 'decide' | 'walk' | 'arrive' | 'perform' | 'react';
  step: number;
  /** Real seconds left in this stage at 1x. */
  left: number;
  total: number;
  spot: SpotId | null;
  reason: string;
  /** Labels of what he nearly did instead. */
  tempted: string[];
  outcome: number;
  /** How things stood when he chose it, for judging his own rules by. */
  was?: number; so?: number;
  /** Which of his own creations is involved, if any. */
  thing?: number | null;
  /** How many times he has had to chase a villager who moved on. */
  chased: number;
}
/** A brief spontaneous moment that pauses whatever he was doing. */
export interface Aside { pose: Pose; left: number }

export interface Memory { hours: number; act: string; text: string; value: number }

/** Something he finished doing, with enough detail to write about later. */
export interface LifeEvent {
  hours: number; id: string; outcome: number; who: VillagerId | null;
  extra: 'met' | 'friends' | 'gift' | null;
  joy: number;
  /** Third-person sentence, when it was worth remembering. */
  note: string | null;
  first: boolean;
  /** How many times this exact outcome has now happened. */
  n: number;
  /** 0 for the everyday, toward 1 for things you may never see. */
  rarity: number;
  /** The name of the thing, interest or fact involved. */
  what?: string;
}
export interface DiaryEntry { day: number; mood: Mood; text: string[]; about: string[]; sketch: string; /** Written with help from a language model rather than from his own phrases. */ helped?: true; /** The same day, written up at more length. `text` stays as he first jotted it, and nothing in the town depends on this. */ told?: string[]; /** Which way of telling it was. A better one may replace it. */ telling?: number }

export interface Body {
  x: number; y: number;
  /** Radians: 0 faces right, PI/2 faces the viewer. */
  heading: number;
  pose: Pose; mood: Mood;
  /** Total distance walked; the walk cycle is driven by this so feet never skate. */
  travelled: number;
  inside: Building | null;
}
export interface Neighbour { id: VillagerId; x: number; y: number; heading: number; travelled: number; walking: boolean; home: boolean; slot: number; talking: number; route: Pt[]; /** Died, and where that leaves the body. */ down?: 'lying' | 'buried' | 'taken' | 'gone'; /** Trying out something Biscuit made. */ visit?: { thing: number; until: number } | null }

/** What makes one creature itself. Biscuit keeps these at the top of the state, and each neighbour has a set in `folk`. */
export type Mind = Pick<SimState, 'body' | 'needs' | 'spirits' | 'doing' | 'aside' | 'route' | 'thought' | 'butterfly' | 'nextWhim' | 'lastDone' | 'timesDone' | 'placeLove' | 'foodLove' | 'friends' | 'lastGreeted' | 'memories' | 'today' | 'tally' | 'growth'> & { rng: number };

/** The whole simulation as plain data, so saving is just JSON. */
export interface SimState {
  version: 1;
  hours: number;
  rng: number;
  weather: Weather;
  /** How deep the snow is lying, 0 to 1. */
  snow?: number;
  /** What the clock on the wall said at hour 0, in milliseconds, which is how the town knows what time of year it is. */
  epoch?: number;
  /** The day the town stops for the first proper snow of a winter. */
  snowDay?: number;
  /** Somebody new by the river. */
  camp?: Camp;
  body: Body;
  needs: Needs;
  /** Lift or dip left by recent events, -1 to 1, fading back to 0. */
  spirits: number;
  doing: Doing | null;
  aside: Aside | null;
  route: Waypoint[];
  thought: { text: string; n: number };
  butterfly: Pt | null;
  nextWhim: number;
  lastDone: Record<string, number>;
  timesDone: Record<string, number>;
  placeLove: Partial<Record<PlaceId, number>>;
  foodLove: Partial<Record<FoodId, number>>;
  friends: Record<VillagerId, number>;
  lastGreeted: Partial<Record<VillagerId, number>>;
  memories: Memory[];
  neighbours: Neighbour[];
  /** A neighbour who has died, and how far each of the others has got with that. */
  lost?: import('./loss').Loss | null;
  /** The water under the well, if there is anything to it. */
  below?: import('./well').Below | null;
  /** What Fergus kept asleep, once there is nobody to keep it so. */
  calling?: import('./calling').Calling | null;
  /** Whose mind this is, when it is not Biscuit’s. */
  me?: VillagerId;
  /** The neighbours' own minds. `neighbours` is how they look from outside. */
  folk?: Partial<Record<VillagerId, Mind>>;
  /** Everything he has become, as opposed to everything he was given. */
  growth: Growth;
  /** Events and hours of weather since the last diary entry. */
  today: LifeEvent[];
  sky: Record<WeatherKind, number>;
  tally: Record<string, number>;
  diary: DiaryEntry[];
  /** The day each diary phrasing was last used, so he doesn't repeat himself. */
  diaryUsed: Record<string, number>;
}
