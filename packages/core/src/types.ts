/** Shared domain types: used by the mobile app and the server. */

/** 1 = awful … 5 = amazing */
export type Mood = 1 | 2 | 3 | 4 | 5;

/** Local calendar day, `YYYY-MM-DD`, always in the writer's own timezone. */
export type DayKey = string;

/** A diary entry. Lives ONLY on the device (encrypted). Never sent to the server in plain text. */
export interface Entry {
  id: string;
  day: DayKey;
  text: string;
  mood: Mood;
  tags: EntryTag[];
  /** photo of the day: a file on this device only (never uploaded) */
  photo?: string;
  createdAt: number;
  updatedAt: number;
}

/** Life Book categories (phase 2): a line can be filed into these automatically. */
export type EntryTag = 'gratitude' | 'happy' | 'learning' | 'idea' | 'goal';

/** What the server knows about a day: only that it was lit, never what was written. */
export interface LitDay {
  userId: string;
  day: DayKey;
  mood?: Mood; // optional, shared only if the user allows it
}

export interface Friend {
  id: string;
  name: string;
  /** days the friend lit their diya */
  litDays: DayKey[];
}

export interface Pair {
  id: string;
  friend: Friend;
  /** days rescued with an "oil refill" */
  refills: DayKey[];
  createdAt: number;
}

export type DiyaState = 'unlit' | 'lit' | 'dim';
export type FlameLevel = 0 | 1 | 2 | 3;
