import { addDays, formatLocal, parseLocal, todayLocal, isSameLocal } from '../../domain/date';
import type { Event } from '../../types';

const WINDOW_HALF = 2; // 2 дня влево + selected + 2 вправо = 5 ячеек
const SHIFT_MS = 220;
const GAP_PX = 4; // matches .calendar { gap: 4px }

export interface CalendarView {
  root: HTMLElement;
  setSelected(date: string): void;
  getSelected(): string;
  setEvents(events: ReadonlyArray<Event>): void;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseDateStr(s: string): Date {
  return parseLocal(s);
}

function buildRangeText(center: Date): string {
  const start = addDays(center, -WINDOW_HALF);
  const end = addDays(center, WINDOW_HALF);
  const fmt = (d: Date): string =>
    d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  return `${fmt(start)} – ${fmt(end)} ${end.getFullYear()}`;
}

export function renderCalendar(
  initialSelected: string,
  events: ReadonlyArray<Event>,
  onSelect: (date: string) => void,
): CalendarView {
  let selected = initialSelected;
  let animating = false;
  const today = todayLocal();

  const root = document.createElement('div');
  root.className = 'calendar-block';

  const range = document.createElement('div');
  range.className = 'week-nav';
  range.innerHTML = `
    <span class="range" data-role="cal-range"></span>
  `;

  const grid = document.createElement('div');
  grid.className = 'calendar';

  const leftArrow = document.createElement('button');
  leftArrow.type = 'button';
  leftArrow.className = 'arrow';
  leftArrow.setAttribute('aria-label', 'Предыдущий день');
  leftArrow.textContent = '‹';
  leftArrow.addEventListener('click', () => shiftBy(-1));

  const rightArrow = document.createElement('button');
  rightArrow.type = 'button';
  rightArrow.className = 'arrow';
  rightArrow.setAttribute('aria-label', 'Следующий день');
  rightArrow.textContent = '›';
  rightArrow.addEventListener('click', () => shiftBy(1));

  grid.append(leftArrow);
  const cells: HTMLButtonElement[] = [];
  for (let i = -WINDOW_HALF; i <= WINDOW_HALF; i++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'day';
    // ponytail: data-slot is stable; date/num recomputed in paint() from `selected`
    cell.dataset.slot = String(i);
    cell.innerHTML = `<span class="dow"></span><span class="num"></span>`;
    cell.addEventListener('click', () => {
      const iso = cell.dataset.date;
      if (!iso) return;
      selected = iso;
      onSelect(iso);
      paint();
    });
    cells.push(cell);
    grid.append(cell);
  }
  grid.append(rightArrow);

  root.append(range, grid);

  function measureShift(): void {
    const cell = cells[0];
    if (!cell) return;
    const w = cell.offsetWidth + GAP_PX;
    grid.style.setProperty('--cal-shift', `${w}px`);
  }

  function shiftBy(delta: number): void {
    if (animating) return;
    const next = formatLocal(addDays(parseDateStr(selected), delta));
    selected = next;
    onSelect(next);
    animating = true;
    // ponytail: add shift class → cells jump to ±cal-shift with transition:none;
    // paint() updates content while cells are shifted; next RAF removes class so
    // cells animate to 0. User sees the new row slide in from the opposite side.
    grid.classList.add(delta < 0 ? 'shift-prev' : 'shift-next');
    paint();
    requestAnimationFrame(() => {
      grid.classList.remove('shift-prev', 'shift-next');
      window.setTimeout(() => { animating = false; }, SHIFT_MS + 30);
    });
  }

  function hasDataOn(date: string): boolean {
    return events.some((e) => e.date === date);
  }

  function paint(): void {
    const center = parseDateStr(selected);
    const rangeEl = root.querySelector<HTMLElement>('[data-role="cal-range"]');
    if (rangeEl) rangeEl.textContent = buildRangeText(center);

    for (const cell of cells) {
      const slot = Number(cell.dataset.slot ?? 0);
      const cellDate = addDays(startOfDay(center), slot);
      const iso = formatLocal(cellDate);
      cell.dataset.date = iso;
      const numEl = cell.querySelector<HTMLElement>('.num');
      const dowEl = cell.querySelector<HTMLElement>('.dow');
      if (numEl) numEl.textContent = String(cellDate.getDate());
      if (dowEl) dowEl.textContent = cellDate.toLocaleDateString('ru-RU', { weekday: 'short' });
      cell.setAttribute('aria-label', cellDate.toLocaleDateString('ru-RU', {
        weekday: 'long', day: 'numeric', month: 'long',
      }));
      cell.classList.toggle('is-selected', iso === selected);
      cell.classList.toggle('is-today', iso === today);
      cell.classList.toggle('has-data', hasDataOn(iso));
    }
  }

  paint();
  // ponytail: cell width needs a real layout pass; measure on next frame
  requestAnimationFrame(measureShift);
  isSameLocal; // keep import alive for future use
  return {
    root,
    setSelected(date: string): void {
      selected = date;
      paint();
    },
    getSelected(): string {
      return selected;
    },
    setEvents(next: ReadonlyArray<Event>): void {
      events = next;
      paint();
    },
  };
}

export function renderDayTitle(selected: string): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'day-title';

  const date = parseLocal(selected);
  const today = todayLocal();
  const isToday = selected === today;

  const h = document.createElement('div');
  h.className = 'h';
  h.textContent = date.toLocaleDateString('ru-RU', {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  wrap.append(h);

  if (isToday) {
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = 'сегодня';
    wrap.append(tag);
  }

  return wrap;
}