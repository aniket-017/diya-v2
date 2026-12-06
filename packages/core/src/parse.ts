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

const FILLER =
  /\b(tomorrow|today|kal|i will|i'll|i need to|i have to|i want to|i should|need to|have to|gotta|then|first|also|after that|next|please|plan to|going to|gonna)\b/gi;

const TIME_RE = /\b(?:at|@|by|from|around|before)?\s*(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?|baje)?(?=\b|\s|$)/i;
const DUR_RE =
  /\b(?:for\s+)?(?:(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|ghante?)|(\d+)\s*(minutes?|mins?|m)|(an?|one)\s+hour|(half)\s+(?:an\s+)?hour|(\d+)\s+and\s+a\s+half\s+hours?)\b/i;

function toMinutes(h: number, m: number, ampm?: string): number | null {
  if (h > 23 || m > 59) return null;
  const ap = ampm?.toLowerCase().replace(/\./g, '');
  if (ap === 'pm' && h < 12) h += 12;
  else if (ap === 'am' && h === 12) h = 0;
  else if (!ap || ap === 'baje') {
    // no am/pm: 1–6 → afternoon/evening, 7–11 → morning, 12 → noon
    if (h >= 1 && h <= 6) h += 12;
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
  return { min: null };
}

const tidy = (s: string) => {
  const t = s
    .replace(FILLER, ' ')
    .replace(/\b(in the|at|for|from|by|around|and|the|a)\s*$/i, '')
    .replace(/^\s*(and|to|the)\b/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,.-]+|[\s,.-]+$/g, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export function parsePlanText(text: string, defaultStart = 9 * 60): ParsedTask[] {
  const segments = text
    .replace(/\band then\b/gi, ',')
    .split(/[\n,;]+|\.\s+|\bthen\b|\band\b(?=\s+(?:at|in the|by|\d|call|go|do|send|finish|meet|read|write|gym|walk))/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1)
    // "gym at 7 and emails at 10": one segment with two times → split at "and"
    .flatMap((s) => {
      const times = [...s.matchAll(new RegExp(TIME_RE.source, 'gi'))].filter((m) => m[2] || m[3] || /\b(at|@|by|from|around|before)\b/i.test(m[0]));
      return times.length > 1 ? s.split(/\s+and\s+/i) : [s];
    })
    .map((s) => s.trim())
    .filter((s) => s.length > 1);

  const out: ParsedTask[] = [];
  let cursor = defaultStart;
  for (const raw of segments) {
    let seg = ` ${raw} `;
    const dur = durationOf(seg);
    if (dur.match) seg = seg.replace(dur.match, ' ');

    let start: number | null = null;
    // first number that really looks like a time ("at 9", "9pm", "10:30"), not "20 pages"
    const tm = [...seg.matchAll(new RegExp(TIME_RE.source, 'gi'))].find(
      (m) => m[2] || m[3] || /\b(at|@|by|from|around|before)\b/i.test(m[0]),
    );
    if (tm) {
      start = toMinutes(parseInt(tm[1], 10), tm[2] ? parseInt(tm[2], 10) : 0, tm[3]);
      if (start !== null) seg = seg.replace(tm[0], ' ');
    }
    if (start === null) {
      for (const [re, m] of PARTS_OF_DAY) {
        if (re.test(seg)) {
          start = m;
          seg = seg.replace(re, ' ').replace(/\bin the\s*$/i, '');
          break;
        }
      }
    } else {
      for (const [re] of PARTS_OF_DAY) seg = seg.replace(re, ' ');
    }

    const title = tidy(seg);
    if (!title) continue;
    const durationMin = dur.min ?? (/\b(call|phone|ring)\b/i.test(title) ? 30 : 60);
    const startMinute = Math.min(23 * 60 + 30, Math.max(0, start ?? cursor));
    out.push({ title: title.slice(0, 60), startMinute, durationMin });
    cursor = startMinute + durationMin;
  }
  return out.sort((a, b) => a.startMinute - b.startMinute).slice(0, 12);
}
