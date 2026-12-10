// Period aggregates. Pure, testable.

import { addDays, formatLocal, parseLocal, todayLocal } from './date';
import type { Event } from '../types';

export type Period = 'week' | 'month' | 'year';

export interface PeriodStats {
  totalG: number;
  drinks: number; // стандартные дринки периода: totalG / 14, 1 знак
  count: number;
  daysWith: number;
  daysTotal: number;
}

const STD_DRINK_G = 14;

/** Стандартные дринки от граммов (derived, не снапшот). */
export function standardDrinks(totalG: number): number {
  return Math.round((totalG / STD_DRINK_G) * 10) / 10;
}

export interface PeriodRange {
  from: string; // YYYY-MM-DD inclusive
  to: string;   // YYYY-MM-DD inclusive
}

function startOfToday(): Date {
  const today = parseLocal(todayLocal());
  return new Date(today.getFullYear(), today.getMonth(), today.getDate());
}

/** Anchor date (YYYY-MM-DD) the period window is built around; defaults to today. */
function periodAnchor(anchor?: string): Date {
  const d = anchor ? parseLocal(anchor) : startOfToday();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function daysInMonth(year: number, monthIdx: number): number {
  return new Date(year, monthIdx + 1, 0).getDate();
}

export function rangeFor(period: Period, anchor?: string): PeriodRange {
  const today = periodAnchor(anchor);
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

export function daysTotalFor(period: Period, anchor?: string): number {
  if (period === 'week') return 7;
  const today = periodAnchor(anchor);
  if (period === 'month') return daysInMonth(today.getFullYear(), today.getMonth());
  const y = today.getFullYear();
  return ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 366 : 365;
}

export function aggregate(events: ReadonlyArray<Event>, period: Period, anchor?: string): PeriodStats {
  const { from, to } = rangeFor(period, anchor);
  let totalG = 0;
  let count = 0;
  const uniqueDates = new Set<string>();

  for (const e of events) {
    if (e.date < from || e.date > to) continue;
    totalG += e.pure_alcohol_g;
    count += 1;
    uniqueDates.add(e.date);
  }

  const roundedG = Math.round(totalG * 100) / 100;
  return {
    totalG: roundedG,
    drinks: standardDrinks(roundedG),
    count,
    daysWith: uniqueDates.size,
    daysTotal: daysTotalFor(period, anchor),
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
  drinks: number; // стандартные дринки месяца: g / 14, 1 знак (НЕ сумма по дням)
}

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

export function dayPoints(events: ReadonlyArray<Event>, period: 'week' | 'month', anchor?: string): DayPoint[] {
  const { from, to } = rangeFor(period, anchor);
  const map = dayMap(events, from, to);
  const out: DayPoint[] = [];
  let d = parseLocal(from);
  for (let i = 0; i < daysTotalFor(period, anchor); i++) {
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
    for (const cur of map.values()) {
      g += round2(cur.g);
      count += cur.count;
    }
    const monthG = round2(g);
    out.push({ monthIdx: m, g: monthG, count, daysWith: map.size, drinks: standardDrinks(monthG) });
  }
  return out;
}