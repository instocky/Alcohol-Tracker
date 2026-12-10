import { getEvents } from '../../storage/repo';
import type { Event } from '../../types';
import {
  aggregate,
  dayPoints,
  daysTotalFor,
  monthPoints,
  rangeFor,
  type DayPoint,
  type Period,
} from '../../domain/stats';
import { formatLocal, parseLocal, todayLocal } from '../../domain/date';
import { markTrigger, tooltipElement, wireTooltips } from '../components/tooltip';

const PERIODS: ReadonlyArray<{ key: Period; label: string }> = [
  { key: 'week', label: 'Неделя' },
  { key: 'month', label: 'Месяц' },
  { key: 'year', label: 'Год' },
];

const DOW = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const MON = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MON_FULL = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь',
];
const PLOT_H = 136; // высота области столбцов без подписей значений

function pluralRu(n: number, forms: readonly [string, string, string]): string {
  const cat = new Intl.PluralRules('ru').select(n);
  if (cat === 'one') return forms[0];
  if (cat === 'few') return forms[1];
  return forms[2];
}
const drinksWord = (n: number): string => pluralRu(n, ['дринк', 'дринка', 'дринков']);

/** Дробные дринки периода: «7.7 дринка»; целые — по правилам: «10 дринков». */
function fmtDrinks(drinks: number): string {
  if (!Number.isInteger(drinks)) return `${drinks.toFixed(1)} дринка`;
  return `${drinks} ${drinksWord(drinks)}`;
}
const daysWord = (n: number): string => pluralRu(n, ['день', 'дня', 'дней']);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}

function span(cls: string, text: string): HTMLElement {
  const e = el('span', cls);
  e.textContent = text;
  return e;
}

function bold(text: string): HTMLElement {
  const e = document.createElement('b');
  e.textContent = text;
  return e;
}

// месяц как целое число (год*12+мес) — листание и границы в месяцах без дат
function monthKeyOf(year: number, monthIdx: number): number {
  return year * 12 + monthIdx;
}

function monthKeyOfDate(date: string): number {
  const d = parseLocal(date);
  return monthKeyOf(d.getFullYear(), d.getMonth());
}

function anchorOfMonthKey(key: number): Date {
  return new Date(Math.floor(key / 12), key % 12, 1);
}

interface MonthNav {
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
}

function navButton(label: string, glyph: string, disabled: boolean, onClick: () => void): HTMLButtonElement {
  const b = el('button', 'month-nav');
  b.type = 'button';
  b.textContent = glyph;
  b.setAttribute('aria-label', label);
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

function fmtDayTitle(date: string): string {
  const d = parseLocal(date);
  return `${DOW[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}`;
}

function fmtRange(from: string, to: string): string {
  const a = parseLocal(from);
  const b = parseLocal(to);
  const left = `${a.getDate()} ${MON[a.getMonth()]}`;
  const right = `${a.getMonth() === b.getMonth() ? '' : MON[b.getMonth()] + ' '}${b.getDate()}`;
  return `${left} – ${right}`;
}

function dayTipBody(p: DayPoint, today: string): string {
  if (p.date > today) return 'впереди';
  return p.drinks > 0 ? `${p.drinks} ${drinksWord(p.drinks)} · ${p.g.toFixed(1)} г` : 'сухо';
}

function dots(n: number, cap: number): HTMLElement {
  const wrap = el('span', 'dots');
  for (let i = 0; i < Math.min(n, cap); i++) wrap.append(el('i', ''));
  return wrap;
}

interface Col {
  label: string;
  value: number;
  tipT: string;
  tipB: string;
  dry: boolean;
  future: boolean;
  today: boolean;
  monthKey?: number; // только у столбцов года: абсолютный ключ месяца
}

interface ChartNav {
  minMonthKey: number;
  maxMonthKey: number;
  onSelectMonth: (monthKey: number) => void;
}

function renderChart(events: ReadonlyArray<Event>, period: 'week' | 'year', nav?: ChartNav): HTMLElement {
  const s = aggregate(events, period);
  const today = todayLocal();
  const year = parseLocal(today).getFullYear();
  const viz = el('div', 'viz');

  let cols: Col[];
  let range: string;
  if (period === 'week') {
    const points = dayPoints(events, 'week');
    const r = rangeFor('week');
    range = fmtRange(r.from, r.to);
    cols = points.map((p) => ({
      label: `${DOW[parseLocal(p.date).getDay()]} ${parseLocal(p.date).getDate()}`,
      value: p.g,
      tipT: fmtDayTitle(p.date),
      tipB: dayTipBody(p, today),
      dry: p.drinks === 0 && p.date <= today,
      future: p.date > today,
      today: p.date === today,
    }));
  } else {
    range = String(year);
    cols = monthPoints(events, year).map((m) => ({
      label: MON[m.monthIdx] ?? '',
      value: m.g,
      tipT: `${MON_FULL[m.monthIdx] ?? ''} ${year}`,
      tipB: `${m.daysWith} ${daysWord(m.daysWith)} с записями · ${fmtDrinks(m.drinks)} · ${m.g.toFixed(1)} г`,
      dry: m.g === 0,
      future: m.monthIdx > parseLocal(today).getMonth(),
      today: m.monthIdx === parseLocal(today).getMonth(),
      monthKey: monthKeyOf(year, m.monthIdx),
    }));
  }

  const head = el('div', 'viz-head');
  head.append(span('viz-range', range), span('viz-sum', `${s.totalG.toFixed(1)} г спирта`));
  viz.append(head);

  const maxG = Math.max(...cols.map((c) => c.value));
  const scaleMax = Math.max(10, Math.ceil(maxG / 10) * 10);
  const avg = period === 'year' ? s.totalG / (parseLocal(today).getMonth() + 1) : s.totalG / 7;
  const avgUnit = period === 'year' ? ' г/мес' : ' г/день';

  const plot = el('div', 'plot');
  plot.style.gap = period === 'week' ? '8px' : '6px';
  for (const c of cols) {
    // кликабелен только месяц в границах доступности (как стрелки в «Месяце»):
    // будущие и месяцы до первой записи — обычный курсор, без перехода
    const monthKey = c.monthKey;
    const selectable = nav !== undefined && monthKey !== undefined &&
      monthKey >= nav.minMonthKey && monthKey <= nav.maxMonthKey;
    const b = el('button', 'col' + (c.dry ? ' is-dry' : '') + (c.future ? ' is-future' : '') + (c.today ? ' is-today' : '') + (selectable ? ' is-clickable' : ''));
    b.type = 'button';
    if (selectable && nav && monthKey !== undefined) {
      b.setAttribute('aria-label', `Открыть месяц: ${c.tipT}`);
      b.addEventListener('click', () => nav.onSelectMonth(monthKey));
    }
    const valTxt = c.value > 0 ? (period === 'year' ? String(Math.round(c.value)) : c.value.toFixed(1)) : '0';
    b.append(span('val' + (c.value === 0 ? ' zero' : ''), valTxt));
    const bar = el('i', 'bar');
    bar.style.height = `${c.value > 0 ? Math.max(2, (c.value / scaleMax) * PLOT_H) : 2}px`;
    b.append(bar);
    markTrigger(b, c.tipT, c.tipB);
    plot.append(b);
  }
  const avgLine = el('div', 'avg');
  avgLine.style.bottom = `${Math.min(PLOT_H, (avg / scaleMax) * PLOT_H)}px`;
  plot.append(avgLine);
  viz.append(plot);

  const xl = el('div', 'xlabels');
  xl.style.gap = plot.style.gap;
  for (const c of cols) xl.append(span(c.today ? 'is-today' : '', c.label));
  viz.append(xl);

  let peak: Col | undefined;
  for (const c of cols) if (!peak || c.value > peak.value) peak = c;
  const anno = el('div', 'anno');
  if (peak && peak.value > 0) {
    anno.append('Пик: ');
    anno.append(bold(peak.tipT));
    anno.append(' — ');
    anno.append(bold(`${peak.value.toFixed(1)} г`));
    anno.append(' · среднее ');
    anno.append(bold(`${avg.toFixed(1)}${avgUnit}`));
  } else {
    anno.textContent = 'За период записей нет';
  }
  viz.append(anno);
  const note = el('div', 'viz-note');
  note.textContent = period === 'year'
    ? 'среднее — по прошедшим месяцам года'
    : 'высота столбца = граммы спирта · пунктир = среднее · сухой день = серая риска';
  viz.append(note);
  return viz;
}

function renderMonth(events: ReadonlyArray<Event>, anchor: Date, nav: MonthNav): HTMLElement {
  const today = todayLocal();
  const anchorStr = formatLocal(anchor);
  const points = dayPoints(events, 'month', anchorStr);
  // дринки периода — от суммарных граммов, а не сумма округлённых по дням:
  // иначе каждый день с g>0 даёт минимум 1 и итог раздувается (107.9г → 10 вместо 7.7)
  const drinks = aggregate(events, 'month', anchorStr).drinks;
  const viz = el('div', 'viz');

  // заголовок строго по центру (колонки 1fr/auto/1fr): ‹ в левой ячейке вплотную
  // к title, › — в правой; сумма уезжает к правому краю
  const head = el('div', 'month-head');
  const headL = el('div', 'month-head-l');
  headL.append(navButton('Предыдущий месяц', '‹', !nav.canPrev, nav.onPrev));
  const headR = el('div', 'month-head-r');
  headR.append(
    navButton('Следующий месяц', '›', !nav.canNext, nav.onNext),
    span('viz-sum', fmtDrinks(drinks)),
  );
  const title = span('viz-range', `${MON_FULL[anchor.getMonth()]} ${anchor.getFullYear()}`);
  head.append(headL, title, headR);
  viz.append(head);

  const dow = el('div', 'cal-dow');
  for (const d of ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']) dow.append(span('', d));
  viz.append(dow);

  const grid = el('div', 'cal-grid');
  const offset = (new Date(anchor.getFullYear(), anchor.getMonth(), 1).getDay() + 6) % 7;
  for (let i = 0; i < offset; i++) grid.append(el('span', ''));
  for (const p of points) {
    const future = p.date > today;
    const bucket = p.drinks >= 3 ? 3 : p.drinks;
    const b = el(
      'button',
      'mcell' + (p.drinks > 0 && !future ? ` b${bucket}` : '') +
      (future ? ' is-future' : '') + (p.date === today ? ' is-today' : ''),
    );
    b.type = 'button';
    b.append(span('num', String(parseLocal(p.date).getDate())));
    if (p.drinks > 0 && !future) b.append(dots(p.drinks, 3));
    markTrigger(b, fmtDayTitle(p.date), dayTipBody(p, today));
    grid.append(b);
  }
  viz.append(grid);

  const legend = el('div', 'cal-legend');
  const items: ReadonlyArray<[string, string]> = [['', 'сухо'], ['h1', '1'], ['h2', '2'], ['h3', `3+ ${drinksWord(3)}`]];
  for (const [cls, text] of items) {
    const li = el('span', 'li');
    li.append(el('i', cls));
    li.append(text);
    legend.append(li);
  }
  viz.append(legend);
  return viz;
}

function renderStrip(events: ReadonlyArray<Event>, period: Period, anchor?: string): HTMLElement {
  const s = aggregate(events, period, anchor);
  const total = daysTotalFor(period, anchor);
  const dry = Math.max(0, total - s.daysWith);
  const strip = el('div', 'stat-strip');
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', 'Сводка за период');
  const data: ReadonlyArray<[string, string, string]> = [
    ['Спирт, г', s.totalG.toFixed(1), `Спирта всего: ${s.totalG.toFixed(1)} г`],
    ['Порций', String(s.count), `Порций: ${s.count}`],
    ['С записями', `${s.daysWith}/${total}`, `Дней с записями: ${s.daysWith} из ${total}`],
    ['Без записей', `${dry}/${total}`, `Дней без записей: ${dry} из ${total}`],
  ];
  for (const [lbl, val, full] of data) {
    const mini = el('div', 'mini');
    mini.setAttribute('aria-label', full);
    const k = el('div', 'k');
    k.textContent = lbl;
    const v = el('div', 'v');
    v.textContent = val;
    mini.append(k, v);
    strip.append(mini);
  }
  return strip;
}

export function renderStatsScreen(): HTMLElement {
  const screen = document.createElement('section');
  screen.className = 'screen';
  screen.dataset.screen = 'stats';

  let eventsCache: Event[] = [];
  let period: Period = 'week';
  const now = parseLocal(todayLocal());
  const maxMonthKey = monthKeyOf(now.getFullYear(), now.getMonth());
  let monthKey = maxMonthKey;

  const heading = document.createElement('div');
  heading.className = 'screen-heading';
  heading.textContent = 'Статистика';

  const periodRow = document.createElement('div');
  periodRow.className = 'stats-period';

  const body = document.createElement('div');
  body.className = 'body stats-body';

  screen.append(heading, periodRow, body, tooltipElement());

  for (const p of PERIODS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.period = p.key;
    btn.className = p.key === period ? 'is-on' : '';
    btn.textContent = p.label;
    btn.addEventListener('click', () => {
      if (period === p.key) return;
      period = p.key;
      paint();
    });
    periodRow.append(btn);
  }

  function paint(): void {
    for (const b of Array.from(periodRow.querySelectorAll<HTMLButtonElement>('button[data-period]'))) {
      b.classList.toggle('is-on', b.dataset.period === period);
    }
    // границы листания месяца: вперёд — не позже текущего, назад — не раньше
    // месяца первой записи (пустые месяцы между доступны, иначе до старых
    // данных не дойти); без записей доступен только текущий месяц
    let minMonthKey = maxMonthKey;
    for (const e of eventsCache) {
      const k = monthKeyOfDate(e.date);
      if (k < minMonthKey) minMonthKey = k;
    }
    monthKey = Math.min(maxMonthKey, Math.max(minMonthKey, monthKey));
    const monthAnchor = anchorOfMonthKey(monthKey);

    let main: HTMLElement;
    let stripAnchor: string | undefined;
    if (period === 'month') {
      stripAnchor = formatLocal(monthAnchor);
      main = renderMonth(eventsCache, monthAnchor, {
        canPrev: monthKey > minMonthKey,
        canNext: monthKey < maxMonthKey,
        onPrev: () => { monthKey -= 1; paint(); },
        onNext: () => { monthKey += 1; paint(); },
      });
    } else if (period === 'year') {
      main = renderChart(eventsCache, period, {
        minMonthKey,
        maxMonthKey,
        onSelectMonth: (key) => { monthKey = key; period = 'month'; paint(); },
      });
    } else {
      main = renderChart(eventsCache, period);
    }
    body.replaceChildren(main, renderStrip(eventsCache, period, stripAnchor));
    body.scrollTop = 0;
    wireTooltips(body);
  }

  void (async () => {
    eventsCache = await getEvents();
    paint();
  })();

  return screen;
}
