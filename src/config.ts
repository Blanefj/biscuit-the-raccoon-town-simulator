/** Everything you might want to tune lives here. */
export const CONFIG = {
  seed: 20417,

  animal: {
    name: 'Biscuit',
    species: 'raccoon',
    personality: { curious: 0.8, lazy: 0.4, social: 0.6, foodie: 0.9, tidy: 0.2 },
    /** World pixels per real second at 1x, before mood is applied. */
    walkSpeed: 62,
  },

  town: { name: 'Mossbell', blurb: 'a small riverside village' },

  time: {
    /** Real minutes per in-game day at 1x speed. */
    realMinutesPerDay: 24,
    startHour: 9,
    /** Simulation ticks per real second at 1x. The step never varies. */
    ticksPerSecond: 20,
    /** Real days of absence that are lived through on return; anything longer is dropped. */
    maxAwayDays: 7,
    /** Real minutes away before you get a recap. */
    recapAfterMinutes: 5,
  },

  growth: {
    /** All in in-game hours; an in-game day is 24 real minutes, so 60 of his days pass in one of ours. */
    hoursBetweenInterests: 60, hoursBetweenStudies: 40, hoursBetweenPlans: 150,
    /** How long an unanswered question hangs in the air before he manages by himself. */
    patience: 3,
    maxInterests: 3, maxCreations: 14,
    /** Games and habits of his own invention that he can keep up at once. */
    hoursBetweenPastimes: 110, maxPastimes: 6,
    /** Most of any one material he can carry. */
    pocket: 14,
    /** Roughly how many of his days a middling thing lasts without mending. */
    lifeInDays: 260,
  },
  camera: { followZoom: 1.55, minZoom: 0.5, maxZoom: 5 },
} as const;
