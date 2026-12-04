// Period aggregates. Pure, testable.

import { addDays, formatLocal, parseLocal, todayLocal } from './date';
import type { Event } from '../types';

export type Period = 'week' | 'month' | 'year';

export interface PeriodStats {
  totalG: number;
  count: number;
  daysWith: number;
  daysTotal: number;
}

export interface PeriodRange {
  from: string; // YYYY-MM-DD inclusive
  to: string;   // YYYY-MM-DD inclusive
}

function startOfToday(): Date {
  const today = parseLocal(todayLocal());
  return new Date(today.getFullYear(), today.getMonth(), today.getDate());
}

function daysInMonth(year: number, monthIdx: number): number {
  return new Date(year, monthIdx + 1, 0).getDate();
}

export function rangeFor(period: Period): PeriodRange {
  const today = startOfToday();
  if (period === 'week') {
    const from = addDays(today, -6);
    return { from: formatLocal(from), to: formatLocal(today) };
  }
  if (period === 'month') {
    const from = new Date(today.getFullYear(), today.getMonth(), 1);
    const to = new Date(today.getFullYear(), today.getMonth(), daysInMonth(today.getFullYear(), today.getMonth()));
    return { from: formatLocal(from), to: formatLocal(to) };
  }
  // year
  const from = new Date(today.getFullYear(), 0, 1);
  const to = new Date(today.getFullYear(), 11, 31);
  return { from: formatLocal(from), to: formatLocal(to) };
}

export function daysTotalFor(period: Period): number {
  if (period === 'week') return 7;
  const today = startOfToday();
  if (period === 'month') return daysInMonth(today.getFullYear(), today.getMonth());
  const y = today.getFullYear();
  return ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 366 : 365;
}

export function aggregate(events: ReadonlyArray<Event>, period: Period): PeriodStats {
  const { from, to } = rangeFor(period);
  let totalG = 0;
  let count = 0;
  const uniqueDates = new Set<string>();

  for (const e of events) {
    if (e.date < from || e.date > to) continue;
    totalG += e.pure_alcohol_g;
    count += 1;
    uniqueDates.add(e.date);
  }

  return {
    totalG: Math.round(totalG * 100) / 100,
    count,
    daysWith: uniqueDates.size,
    daysTotal: daysTotalFor(period),
  };
}

export interface DayPoint {
  date: string; // YYYY-MM-DD
  g: number;
  count: number;
  drinks: number; // стандартные дринки за день, минимум 1 при g > 0
}

export interface MonthPoint {
  monthIdx: number; // 0..11
  g: number;
  count: number;
  daysWith: number;
  drinks: number;
}

const STD_DRINK_G = 14;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function dayMap(
  events: ReadonlyArray<Event>,
  from: string,
  to: string,
): Map<string, { g: number; count: number }> {
  const map = new Map<string, { g: number; count: number }>();
  for (const e of events) {
    if (e.date < from || e.date > to) continue;
    const cur = map.get(e.date) ?? { g: 0, count: 0 };
    cur.g += e.pure_alcohol_g;
    cur.count += 1;
    map.set(e.date, cur);
  }
  return map;
}

function drinksForDay(g: number): number {
  return g > 0 ? Math.max(1, Math.round(g / STD_DRINK_G)) : 0;
}

export function dayPoints(events: ReadonlyArray<Event>, period: 'week' | 'month'): DayPoint[] {
  const { from, to } = rangeFor(period);
  const map = dayMap(events, from, to);
  const out: DayPoint[] = [];
  let d = parseLocal(from);
  for (let i = 0; i < daysTotalFor(period); i++) {
    const date = formatLocal(d);
    const cur = map.get(date);
    const g = cur ? round2(cur.g) : 0;
    out.push({ date, g, count: cur?.count ?? 0, drinks: drinksForDay(g) });
    d = addDays(d, 1);
  }
  return out;
}

export function monthPoints(events: ReadonlyArray<Event>, year: number): MonthPoint[] {
  const out: MonthPoint[] = [];
  for (let m = 0; m < 12; m++) {
    const from = formatLocal(new Date(year, m, 1));
    const to = formatLocal(new Date(year, m + 1, 0));
    const map = dayMap(events, from, to);
    let g = 0;
    let count = 0;
    let drinks = 0;
    for (const cur of map.values()) {
      const dayG = round2(cur.g);
      g += dayG;
      count += cur.count;
      drinks += drinksForDay(dayG);
    }
    out.push({ monthIdx: m, g: round2(g), count, daysWith: map.size, drinks });
  }
  return out;
}