const PROMPTS = [
  'What made you smile today?',
  'One thing you learned today?',
  'Who are you grateful for tonight?',
  'What was the hardest part of today?',
  'A small win you are proud of?',
  'What do you want to let go of?',
  'Describe today in one honest line.',
  'What surprised you today?',
  'One idea worth keeping?',
  'What would make tomorrow better?',
];

/** Same prompt all day, a new one each day. */
export function promptOfDay(d = new Date()) {
  const n = Math.floor(d.getTime() / 86400000);
  return PROMPTS[n % PROMPTS.length];
}
