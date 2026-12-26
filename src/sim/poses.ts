/** Vocabulary shared by the simulation (which picks) and the renderer (which draws). */
export const POSES = [
  'idle', 'walk', 'sit', 'sleep', 'eat', 'fish', 'read', 'sniff', 'cheer', 'wave', 'stargaze', 'shelter',
  'run', 'scurry', 'chat', 'sip', 'dig', 'dance', 'peer', 'toss',
] as const;
export type Pose = (typeof POSES)[number];

export const MOODS = ['content', 'joyful', 'curious', 'hungry', 'sleepy', 'lonely', 'grumpy', 'afraid'] as const;
export type Mood = (typeof MOODS)[number];

/** How much each mood changes his walking speed. */
export const MOOD_PACE: Record<Mood, number> = {
  content: 1, joyful: 1.25, curious: 1.1, hungry: 1.05, sleepy: 0.6, lonely: 0.72, grumpy: 0.9, afraid: 1.15,
};

/** Poses he can hold while covering ground. */
export const GAITS: readonly Pose[] = ['walk', 'run', 'scurry'];
