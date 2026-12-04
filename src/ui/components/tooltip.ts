// Тултип: native interestfor + popover="hint", JS-fallback без полифилов.
// Синглтон на модуль: экран статистики пересоздаётся роутером, а слушатели
// document и сам узел tip должны жить дольше одного mount.

const tip = document.createElement('div');
tip.id = 'stats-tip';
tip.setAttribute('popover', 'hint');
tip.setAttribute('role', 'tooltip');

const nativeInterest = 'interestForElement' in HTMLButtonElement.prototype;
const nativeAnchor = CSS.supports('position-area: block-start');
const hasPopover = 'showPopover' in HTMLElement.prototype;
if (!hasPopover) tip.hidden = true;

let tipFor: HTMLElement | null = null;
let hideTimer = 0;

function fillTip(trigger: HTMLElement): void {
  tipFor = trigger;
  tip.innerHTML = '<div class="t"></div><div class="b"></div>';
  const t = tip.querySelector('.t');
  const b = tip.querySelector('.b');
  if (t) t.textContent = trigger.dataset.tipT ?? '';
  if (b) b.textContent = trigger.dataset.tipB ?? '';
}

function placeTip(): void {
  if (!tipFor || nativeAnchor) return;
  const r = tipFor.getBoundingClientRect();
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  let top = r.top - h - 6;
  if (top < 4) top = r.bottom + 6;
  const left = Math.min(Math.max(4, r.left + r.width / 2 - w / 2), window.innerWidth - w - 4);
  tip.style.position = 'fixed';
  tip.style.top = `${top}px`;
  tip.style.left = `${left}px`;
  tip.style.margin = '0';
}

function showTip(trigger: HTMLElement): void {
  fillTip(trigger);
  if (hasPopover) {
    try {
      tip.showPopover();
    } catch {
      /* уже открыт */
    }
  } else {
    tip.hidden = false;
  }
  placeTip();
}

function hideTip(): void {
  if (hasPopover) {
    try {
      tip.hidePopover();
    } catch {
      /* уже закрыт */
    }
  } else {
    tip.hidden = true;
  }
  tipFor = null;
}

export function tooltipElement(): HTMLElement {
  return tip;
}

export function markTrigger(el: HTMLElement, title: string, body: string): void {
  el.setAttribute('interestfor', tip.id);
  el.setAttribute('aria-describedby', tip.id);
  el.dataset.tipT = title;
  el.dataset.tipB = body;
}

export function wireTooltips(root: ParentNode): void {
  if (nativeInterest) return; // UA сам открывает hint по hover/focus
  for (const t of Array.from(root.querySelectorAll<HTMLElement>('[interestfor]'))) {
    t.addEventListener('pointerover', () => {
      clearTimeout(hideTimer);
      showTip(t);
    });
    t.addEventListener('focus', () => {
      clearTimeout(hideTimer);
      showTip(t);
    });
    t.addEventListener('pointerout', () => {
      hideTimer = window.setTimeout(hideTip, 120);
    });
    t.addEventListener('blur', () => {
      hideTimer = window.setTimeout(hideTip, 120);
    });
  }
}

if (!nativeInterest) {
  tip.addEventListener('pointerover', () => clearTimeout(hideTimer));
  tip.addEventListener('pointerout', () => {
    hideTimer = window.setTimeout(hideTip, 120);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideTip();
  });
  document.addEventListener('scroll', () => {
    if (tipFor) placeTip();
  }, true);
} else if (!nativeAnchor) {
  document.addEventListener('toggle', (e) => {
    if (e.target === tip && (e as ToggleEvent).newState === 'open') placeTip();
  }, true);
  document.addEventListener('scroll', () => {
    if (tipFor) placeTip();
  }, true);
}

// контент общий для всех триггеров: обновляем до открытия hint
document.addEventListener('pointerover', (e) => {
  const target = e.target;
  const t = target instanceof Element ? target.closest<HTMLElement>('[interestfor]') : null;
  if (t) fillTip(t);
}, true);
document.addEventListener('focusin', (e) => {
  const target = e.target;
  const t = target instanceof Element ? target.closest<HTMLElement>('[interestfor]') : null;
  if (t) fillTip(t);
});
