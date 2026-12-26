/** The expressions of olivaw-eyes in the order of its table: the index is what the code wants. */
export const MOODS = ['happy', 'curious', 'affirmative', 'negative', 'alarmed', 'thinking', 'greeting', 'boot', 'shutdown', 'low-battery', 'dizzy', 'focus', 'chatter', 'neutral', 'sleepy', 'sleep', 'surprised', 'angry', 'love', 'off'] as const;
export type Mood = (typeof MOODS)[number];

/** Moods that olivaw-voice has a sound for, and its file. */
export const VOICES: Partial<Record<Mood, string>> = {
  happy: '01-happy', curious: '02-curious', affirmative: '03-affirmative', negative: '04-negative', alarmed: '05-alarmed', thinking: '06-thinking', greeting: '07-greeting',
  boot: '08-boot', shutdown: '09-shutdown', 'low-battery': '10-low-battery', dizzy: '11-fall', focus: '12-obstacle', chatter: '13-chatter',
};
