import { Caveat_500Medium, Caveat_700Bold } from '@expo-google-fonts/caveat';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { byTime, entryPhotos, minuteLabel, moodMeta, sumAmount, parseDay, type DayKey, type Entry, type Mood, type Task } from '@diya/core';

import { img, moodImg } from './assets';
import { formatMoney } from './money';
import { useStore } from './store';

/**
 * Print or save the diary as a PDF, made entirely on the phone (nothing is uploaded).
 * One page per day: the date, mood, your words in handwriting, the photo as a taped polaroid,
 * and that day's plan. A cover page opens the book.
 */
export interface PrintOptions {
  from: DayKey;
  to: DayKey;
  photos: boolean;
  plans: boolean;
}

/** Days in the range that have something to print (a diary line), newest last. */
export function printableDays(from: DayKey, to: DayKey): DayKey[] {
  const { entries } = useStore.getState();
  return [...new Set(entries.filter((e) => e.day >= from && e.day <= to).map((e) => e.day))].sort();
}

export function diaryBounds(): { first: DayKey | null; last: DayKey | null } {
  const days = useStore.getState().entries.map((e) => e.day).sort();
  return { first: days[0] ?? null, last: days.at(-1) ?? null };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Turn a local image (file:// or bundled asset) into a data: URI so the PDF carries it. */
async function dataUri(uri: string, mime = 'image/jpeg'): Promise<string | null> {
  try {
    if (uri.startsWith('data:') || uri.startsWith('http') || uri.startsWith('blob:')) return uri;
    if (Platform.OS === 'web') return new URL(uri, window.location.href).href;
    const b64 = await new File(uri).base64();
    const ext = uri.split('.').pop()?.toLowerCase();
    const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'ttf' ? 'font/ttf' : mime;
    return `data:${type};base64,${b64}`;
  } catch {
    return null;
  }
}

/* fonts travel inside the PDF so it looks right offline */
const FONTS = { hand: Caveat_500Medium as number, handBold: Caveat_700Bold as number, display: Fraunces_600SemiBold as number };

async function fontFaces(): Promise<string> {
  const [hand, handBold, display] = await Promise.all([assetUri(FONTS.hand), assetUri(FONTS.handBold), assetUri(FONTS.display)]);
  return [
    hand && `@font-face{font-family:'Caveat';font-weight:500;src:url('${hand}') format('truetype')}`,
    handBold && `@font-face{font-family:'Caveat';font-weight:700;src:url('${handBold}') format('truetype')}`,
    display && `@font-face{font-family:'Fraunces';font-weight:600;src:url('${display}') format('truetype')}`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function assetUri(mod: number): Promise<string | null> {
  try {
    const a = Asset.fromModule(mod);
    if (!a.localUri) await a.downloadAsync();
    return dataUri(a.localUri ?? a.uri, 'image/webp');
  } catch {
    return null;
  }
}

export async function buildDiaryHtml(o: PrintOptions): Promise<{ html: string; pages: number }> {
  const s = useStore.getState();
  const days = printableDays(o.from, o.to);
  const byDay = new Map<DayKey, Entry[]>();
  s.entries.filter((e) => days.includes(e.day)).forEach((e) => byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]));
  const tasksByDay = new Map<DayKey, Task[]>();
  s.tasks.filter((t) => days.includes(t.day)).forEach((t) => tasksByDay.set(t.day, [...(tasksByDay.get(t.day) ?? []), t]));

  const lamp = await assetUri(img.lit);
  const faces = await fontFaces();
  const moodPics: Partial<Record<Mood, string | null>> = {};
  for (const m of [1, 2, 3, 4, 5] as Mood[]) moodPics[m] = await assetUri(moodImg[m]);

  const fmt = (d: DayKey, opts: Intl.DateTimeFormatOptions) => parseDay(d).toLocaleDateString(undefined, opts);
  const pages: string[] = [];

  for (const day of days) {
    const es = (byDay.get(day) ?? []).sort((a, b) => a.createdAt - b.createdAt);
    const mood = es[0]?.mood;
    // all the day's photos (up to 4 fit an A5 page): one big polaroid, or a small pile
    const srcs: string[] = [];
    if (o.photos) for (const u of es.flatMap(entryPhotos).slice(0, 4)) {
      const d = await dataUri(u);
      if (d) srcs.push(d);
    }
    const cap = esc(fmt(day, { day: 'numeric', month: 'short' }));
    const plan = o.plans ? [...(tasksByDay.get(day) ?? [])].sort(byTime) : [];
    const jots = s.notes.filter((n) => n.day === day).sort((a, b) => a.createdAt - b.createdAt);
    const spent = sumAmount(s.expenses.filter((x) => x.day === day));
    pages.push(`
<section class="page">
  <div class="holes"><i></i><i></i><i></i></div>
  <header>
    <div class="date">${esc(fmt(day, { weekday: 'long', day: 'numeric', month: 'long' }))}<small>${esc(fmt(day, { year: 'numeric' }))}</small></div>
    ${mood ? `<div class="stamp">${moodPics[mood] ? `<img src="${moodPics[mood]}"/>` : ''}<span style="color:${moodMeta[mood].color}">${esc(moodMeta[mood].label)}</span></div>` : ''}
  </header>
  <div class="ink">${es.map((e) => `<p>${esc(e.text).replace(/\n/g, '<br/>')}</p>`).join('')}</div>
  ${
    srcs.length === 1
      ? `<figure class="polaroid"><span class="tape"></span><img src="${srcs[0]}"/><figcaption>${cap}</figcaption></figure>`
      : srcs.length
        ? `<div class="pile">${srcs
            .map((src, i) => `<figure class="polaroid small" style="transform:rotate(${[-5, 4, -2, 6][i]}deg)"><span class="tape"></span><img src="${src}"/><figcaption>${cap}</figcaption></figure>`)
            .join('')}</div>`
        : ''
  }
  ${
    jots.length
      ? `<div class="plan"><h4>Through the day</h4>${jots
          .map((n) => `<div class="task ${n.done ? 'done' : ''}"><b>${n.kind === 'reminder' ? (n.done ? '✓' : '⏰') : '•'}</b>${esc(n.text)}</div>`)
          .join('')}</div>`
      : ''
  }
  ${spent ? `<div class="spent">Spent ${esc(formatMoney(spent))}</div>` : ''}
  ${
    plan.length
      ? `<div class="plan"><h4>The plan</h4>${plan
          .map((t) => `<div class="task ${t.done ? 'done' : ''}"><b>${t.done ? '✓' : '○'}</b><span class="t">${esc(minuteLabel(t.startMinute))}</span>${esc(t.title)}</div>`)
          .join('')}</div>`
      : ''
  }
  <footer>${pages.length + 1}</footer>
</section>`);
  }

  const range = days.length ? `${fmt(days[0], { day: 'numeric', month: 'long', year: 'numeric' })} – ${fmt(days.at(-1)!, { day: 'numeric', month: 'long', year: 'numeric' })}` : '';
  const cover = `
<section class="cover">
  ${lamp ? `<img class="lamp" src="${lamp}"/>` : ''}
  <h1>${esc(s.name ? `${s.name}’s diary` : 'My diary')}</h1>
  <p class="range">${esc(range)}</p>
  <p class="count">${days.length} ${days.length === 1 ? 'night' : 'nights'} lit</p>
  <p class="brand">Diya · light your diya, unlock your day</p>
</section>`;

  const html = `<!doctype html><html><head><meta charset="utf-8"/>
<style>
  ${faces}
  @page { size: A5; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Caveat', 'Segoe Print', 'Bradley Hand', cursive; color: #2E2350; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  section { width: 148mm; height: 210mm; page-break-after: always; break-after: page; position: relative; overflow: hidden; }
  .cover { background: radial-gradient(ellipse at 50% 30%, #3a2c7a 0%, #1a1438 55%, #110e24 100%); color: #f7f2ff; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
  .cover .lamp { width: 52mm; filter: drop-shadow(0 0 14mm rgba(255,178,44,.55)); }
  .cover h1 { font-family: 'Fraunces', Georgia, serif; font-weight: 600; font-size: 30pt; margin-top: 8mm; }
  .cover .range { font-size: 17pt; margin-top: 3mm; color: #ffd27a; }
  .cover .count { font-size: 15pt; margin-top: 2mm; color: #c9c0ef; }
  .cover .brand { position: absolute; bottom: 12mm; font-size: 12pt; color: #8f86b8; }
  .page { background-color: #FBF4E6; background-image: repeating-linear-gradient(to bottom, transparent 0, transparent 9.2mm, rgba(120,96,160,.17) 9.2mm, rgba(120,96,160,.17) 9.45mm); background-position: 0 32.4mm; padding: 12mm 12mm 14mm 22mm; }
  .page::before { content: ''; position: absolute; top: 0; bottom: 0; left: 17mm; width: .5mm; background: rgba(214,107,77,.38); }
  .holes { position: absolute; left: 5mm; top: 30mm; bottom: 30mm; display: flex; flex-direction: column; justify-content: space-between; }
  .holes i { width: 4mm; height: 4mm; border-radius: 50%; background: rgba(17,14,36,.12); display: block; }
  header { display: flex; justify-content: space-between; align-items: flex-start; height: 20mm; }
  .date { font-weight: 700; font-size: 27pt; line-height: 1; }
  .date small { display: block; font-size: 13pt; font-weight: 500; color: #6B5F8E; margin-top: 1.5mm; }
  .stamp { text-align: center; transform: rotate(-8deg); }
  .stamp img { width: 17mm; height: 17mm; object-fit: contain; display: block; margin: 0 auto -1mm; }
  .stamp span { font-weight: 700; font-size: 14pt; }
  .ink { font-size: 21pt; line-height: 9.45mm; margin-top: 0.4mm; }
  .ink p + p { margin-top: 9.45mm; }
  .polaroid { float: right; width: 56mm; background: #fff; padding: 3mm 3mm 1mm; margin: 6mm 0 2mm 6mm; transform: rotate(3deg); box-shadow: 0 2mm 5mm rgba(42,31,92,.28); position: relative; }
  .polaroid img { width: 100%; height: 56mm; object-fit: cover; display: block; }
  .polaroid figcaption { font-size: 14pt; color: #6B5F8E; text-align: center; padding-top: 1mm; }
  .pile { clear: both; display: flex; flex-wrap: wrap; justify-content: center; gap: 4mm; margin: 6mm 0 2mm; }
  .polaroid.small { float: none; width: 40mm; margin: 0; }
  .polaroid.small img { height: 40mm; }
  .polaroid.small figcaption { font-size: 11pt; }
  .tape { position: absolute; top: -4mm; left: 50%; width: 24mm; height: 7mm; margin-left: -12mm; background: rgba(255,214,140,.75); transform: rotate(-6deg); }
  .plan { clear: both; margin-top: 6mm; padding-top: 3mm; border-top: .4mm dashed rgba(120,96,160,.35); font-size: 16pt; }
  .spent { clear: both; margin-top: 3mm; font-size: 14pt; color: #6B5F8E; }
  .plan h4 { font-size: 15pt; font-weight: 700; margin-bottom: 1mm; color: #6B5F8E; }
  .task { line-height: 7.5mm; }
  .task b { display: inline-block; width: 6mm; color: #C8643B; }
  .task .t { display: inline-block; width: 22mm; color: #6B5F8E; }
  .task.done { color: #6B5F8E; }
  footer { position: absolute; bottom: 7mm; right: 12mm; font-size: 12pt; color: #8f86b8; }
</style></head><body>${cover}${pages.join('')}</body></html>`;
  return { html, pages: days.length };
}

/**
 * Builds the PDF and opens the system share sheet (save to Files/Drive, send, or print).
 * On the web it opens the browser's print dialog (choose "Save as PDF").
 */
export async function printDiary(o: PrintOptions): Promise<'shared' | 'printed' | 'empty' | 'failed'> {
  const { html, pages } = await buildDiaryHtml(o);
  if (!pages) return 'empty';
  try {
    if (Platform.OS === 'web') {
      await printWeb(html);
      return 'printed';
    }
    const { uri } = await Print.printToFileAsync({ html, width: 420, height: 595 }); // A5 in points
    const name = useStore.getState().name || 'My';
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `${name} diary (Diya)` });
      return 'shared';
    }
    await Print.printAsync({ uri });
    return 'printed';
  } catch {
    return 'failed';
  }
}

/** Straight to the printer (Android/iOS print dialog). */
export async function printDirect(o: PrintOptions): Promise<'printed' | 'empty' | 'failed'> {
  const { html, pages } = await buildDiaryHtml(o);
  if (!pages) return 'empty';
  try {
    if (Platform.OS === 'web') await printWeb(html);
    else await Print.printAsync({ html });
    return 'printed';
  } catch {
    return 'failed';
  }
}

/** Web: print just the diary (expo-print's web version would print the whole app screen). */
async function printWeb(html: string) {
  document.querySelectorAll('iframe[data-diya-print]').forEach((f) => f.remove());
  const frame = document.createElement('iframe');
  frame.setAttribute('data-diya-print', '1');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  frame.srcdoc = html;
  document.body.appendChild(frame);
  await new Promise<void>((res) => (frame.onload = () => res()));
  const w = frame.contentWindow!;
  try {
    await w.document.fonts?.ready;
    await Promise.all([...w.document.images].map((im) => (im.complete ? null : new Promise((r) => (im.onload = im.onerror = r)))));
  } catch {}
  w.focus();
  w.print();
}
