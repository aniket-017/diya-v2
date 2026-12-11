/**
 * Offline "speak your plan" parser.
 * Turns "gym at 7, client call at 11 for an hour and call mom in the evening"
 * into timed tasks. Used when AI is off / offline; the AI version is smarter.
 */
export interface ParsedTask {
  title: string;
  startMinute: number;
  durationMin: number;
}

const PARTS_OF_DAY: [RegExp, number][] = [
  [/\b(early morning)\b/i, 6 * 60],
  [/\b(morning|subah)\b/i, 9 * 60],
  [/\b(noon|lunch|dopahar)\b/i, 13 * 60],
  [/\b(afternoon)\b/i, 15 * 60],
  [/\b(evening|shaam|sham)\b/i, 18 * 60],
  [/\b(night|tonight|raat)\b/i, 21 * 60],
];

/** Part-of-day words removed from titles ("lunch" stays: "Lunch with Riya" is the task). */
const PART_WORDS = /\b(early morning|morning|subah|noon|dopahar|afternoon|evening|shaam|sham|tonight|night|raat)\b/gi;

const FILLER =
  /\b(tomorrow|today|kal|i will|i'll|i need to|i have to|i want to|i wanna|i would like to|i'd like to|i should|i must|need to|have to|has to|gotta|first|also|after that|next|please|plan to|going to|gonna|there is an?|there's an?|there will be an?|i have got an?|i have an?|i've got an?|we have an?|i got an?|my plan is to|let me|let's)\b/gi;

const TIME_RE = /\b(?:at|@|by|from|around|before|till|until)?\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|baje|o'?clock)?(?=\b|\s|$)/i;
const DUR_RE =
  /\b(?:for\s+)?(?:(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|ghante?|ghanta)|(\d+)\s*(minutes?|mins?|m)|(an?|one)\s+hour|(half)\s+(?:an\s+)?hour|(\d+)\s+and\s+a\s+half\s+hours?|(two|three|four|five)\s+hours?)\b/i;
const WORD_NUM: Record<string, number> = { two: 2, three: 3, four: 4, five: 5 };

function toMinutes(h: number, m: number, ampm?: string, period?: number): number | null {
  if (h > 23 || m > 59) return null;
  const ap = ampm?.toLowerCase().replace(/\./g, '');
  if (ap === 'pm' && h < 12) h += 12;
  else if (ap === 'am' && h === 12) h = 0;
  else if (ap !== 'am' && ap !== 'pm' && h <= 12) {
    // no am/pm: follow "in the evening" etc. if said, else 1–6 → afternoon/evening, 7–11 → morning
    if (period !== undefined && period >= 12 * 60 && h < 12) h += 12;
    else if (period === undefined && h >= 1 && h <= 6) h += 12;
  }
  return h * 60 + m;
}

function durationOf(seg: string): { min: number | null; match?: string } {
  const d = seg.match(DUR_RE);
  if (!d) return { min: null };
  if (d[1]) return { min: Math.round(parseFloat(d[1]) * 60), match: d[0] };
  if (d[3]) return { min: parseInt(d[3], 10), match: d[0] };
  if (d[5]) return { min: 60, match: d[0] };
  if (d[6]) return { min: 30, match: d[0] };
  if (d[7]) return { min: parseInt(d[7], 10) * 60 + 30, match: d[0] };
  if (d[8]) return { min: WORD_NUM[d[8].toLowerCase()] * 60, match: d[0] };
  return { min: null };
}

const tidy = (s: string) => {
  let t = s.replace(FILLER, ' ').replace(/\s{2,}/g, ' ').trim();
  // strip leftover glue words at either end ("the go to the gym" → "go to the gym")
  for (let i = 0; i < 4; i++) {
    t = t
      .replace(/^[\s,.-]*(and|to|the|a|an|so|then|also|is|are|for|at|with|of|in|on|um|uh|okay|ok)\b\s*/i, '')
      .replace(/\s*\b(in the|at|for|from|by|around|and|the|a|an|to|with|on|of)\s*$/i, '')
      .replace(/^[\s,.-]+|[\s,.-]+$/g, '');
  }
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Clean what speech recognition typically produces. */
function normalise(text: string) {
  return (
    ` ${text} `
      // a.m. / p.m. / A M → am / pm (so the dots don't split sentences)
      .replace(/(\d)\s*a\.?\s?m\b\.?/gi, '$1am')
      .replace(/(\d)\s*p\.?\s?m\b\.?/gi, '$1pm')
      .replace(/\b(\d{1,2})\s*o'?\s?clock\b/gi, '$1')
      // "at, 2:00" / "for, 2 hours" → no comma after a little word
      .replace(/\b(at|for|by|from|around|till|until|in the|with|to)\s*[,.]+\s*/gi, '$1 ')
      // repeated words: "shopping shopping", "the the"
      .replace(/\b(\w+)(?:[\s,]+\1\b)+/gi, '$1')
      // garbled "to the go to" → "go to"
      .replace(/\bto the go\b/gi, 'to go')
      .replace(/,{2,}/g, ',')
      .replace(/\s{2,}/g, ' ')
      .trim()
  );
}

/** Words that alone say nothing to do (a pure "in the evening" or "for 2 hours" piece). */
const hasContent = (s: string) => {
  let t = ` ${s} `.replace(DUR_RE, ' ').replace(new RegExp(TIME_RE.source, 'gi'), ' ');
  t = t.replace(PART_WORDS, ' ');
  return tidy(t).replace(/[^a-zऀ-ॿ]/gi, '').length >= 2;
};

export function parsePlanText(text: string, defaultStart = 9 * 60): ParsedTask[] {
  const pieces = normalise(text)
    .replace(/\b(and then|after that|afterwards|later on|later)\b/gi, ',')
    .split(/[\n,;]+|\.\s+|\bthen\b|\band\b(?=\s+(?:at|in the|by|\d|call|go|do|send|finish|meet|read|write|gym|walk|study|work|cook|clean|shop))/i)
    .map((x) => x.trim())
    .filter((x) => x.length > 1)
    // "gym at 7 and emails at 10": one piece with two times → split at "and"
    .flatMap((x) => {
      const times = [...x.matchAll(new RegExp(TIME_RE.source, 'gi'))].filter((m) => m[2] || m[3] || /\b(at|@|by|from|around|before)\b/i.test(m[0]));
      return times.length > 1 ? x.split(/\s+and\s+/i) : [x];
    })
    .map((x) => x.trim())
    .filter((x) => x.length > 1);

  // Glue pieces without a task to their neighbours:
  //  "for 2 hour" → the task before it;  "in the evening" → the tasks after it
  const segs: { text: string; period?: number }[] = [];
  let period: number | undefined;
  for (const piece of pieces) {
    if (!hasContent(piece)) {
      const pd = PARTS_OF_DAY.find(([re]) => re.test(piece));
      const dur = durationOf(piece);
      if (pd && !dur.match) period = pd[1];
      else if (segs.length && (dur.match || /\d/.test(piece))) segs[segs.length - 1].text += ` ${piece}`;
      else if (pd) period = pd[1];
      continue;
    }
    const pd = PARTS_OF_DAY.find(([re]) => re.test(piece));
    if (pd) period = pd[1];
    segs.push({ text: piece, period });
  }

  const out: ParsedTask[] = [];
  let cursor = defaultStart;
  for (const { text: raw, period: per } of segs) {
    let seg = ` ${raw} `;
    const dur = durationOf(seg);
    if (dur.match) seg = seg.replace(dur.match, ' ');

    let start: number | null = null;
    // first number that really looks like a time ("at 9", "9pm", "10:30"), not "20 pages"
    const tm = [...seg.matchAll(new RegExp(TIME_RE.source, 'gi'))].find(
      (m) => m[2] || m[3] || /\b(at|@|by|from|around|before)\b/i.test(m[0]),
    );
    if (tm) {
      start = toMinutes(parseInt(tm[1], 10), tm[2] ? parseInt(tm[2], 10) : 0, tm[3], per);
      if (start !== null) seg = seg.replace(tm[0], ' ');
    }
    seg = seg.replace(PART_WORDS, ' ');
    // a part of the day without a clock time: start then, or right after what came before it in that part
    if (start === null && per !== undefined) start = Math.max(per, cursor >= per && cursor < per + 4 * 60 ? cursor : per);

    const title = tidy(seg.replace(/\bin the\b/gi, ' '));
    if (!title) continue;
    const durationMin = Math.min(12 * 60, dur.min ?? (/\b(call|phone|ring)\b/i.test(title) ? 30 : 60));
    const startMinute = Math.min(23 * 60 + 30, Math.max(0, start ?? cursor));
    out.push({ title: title.slice(0, 60), startMinute, durationMin });
    cursor = startMinute + durationMin;
  }
  return out.sort((a, b) => a.startMinute - b.startMinute).slice(0, 12);
}
