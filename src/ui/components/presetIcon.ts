import type { Preset } from '../../types';

// ponytail: inline SVGs instead of system emoji so the icon looks the same on
// every OS. Built-in IDs get a specific glass + liquid; custom presets get a
// neutral cocktail glass. SVG is set to currentColor for stroke so it picks
// up surrounding text color when needed.

const NS = 'http://www.w3.org/2000/svg';

function el(tag: string, attrs: Record<string, string | number>, children: SVGElement[] = []): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  for (const c of children) node.append(c);
  return node;
}

function vodkaIcon(): SVGElement {
  // Shot glass (trapezoidal) with pale-blue/white liquid.
  return el('svg', {
    viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', 'aria-hidden': 'true',
  }, [
    // liquid inside the glass
    el('path', {
      d: 'M8.7 8.5 L15.3 8.5 L14.5 21 L9.5 21 Z',
      fill: '#e8f3fa',
    }),
    // glass outline
    el('path', {
      d: 'M7.5 5 L16.5 5 L14.7 22 L9.3 22 Z',
      stroke: '#6b6b6b', 'stroke-width': '1.3', 'stroke-linejoin': 'round',
    }),
    // small highlight on left edge for a glassy feel
    el('path', {
      d: 'M9.2 7.5 L9.5 13',
      stroke: '#ffffff', 'stroke-width': '1', 'stroke-linecap': 'round', opacity: '0.8',
    }),
  ]);
}

function wineIcon(): SVGElement {
  // Round bowl on a stem with a base, dark red liquid.
  return el('svg', {
    viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', 'aria-hidden': 'true',
  }, [
    // bowl (filled with red)
    el('path', {
      d: 'M6.5 4 L17.5 4 Q17.5 14 12 14 Q6.5 14 6.5 4 Z',
      fill: '#7a1f2b', stroke: '#6b6b6b', 'stroke-width': '1.3', 'stroke-linejoin': 'round',
    }),
    // stem
    el('path', { d: 'M12 14 L12 20', stroke: '#6b6b6b', 'stroke-width': '1.3' }),
    // base
    el('path', {
      d: 'M9 20.5 L15 20.5',
      stroke: '#6b6b6b', 'stroke-width': '1.3', 'stroke-linecap': 'round',
    }),
  ]);
}

function beerIcon(): SVGElement {
  // Tall mug with a handle, golden liquid, foam on top.
  return el('svg', {
    viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', 'aria-hidden': 'true',
  }, [
    // mug body (golden)
    el('rect', {
      x: '5.5', y: '6', width: '11', height: '16', rx: '1',
      fill: '#e6a817', stroke: '#6b6b6b', 'stroke-width': '1.3',
    }),
    // handle
    el('path', {
      d: 'M16.5 9 Q21 9 21 13 Q21 17 16.5 17',
      stroke: '#6b6b6b', 'stroke-width': '1.3', fill: 'none',
    }),
    // foam on top (white bumps)
    el('path', {
      d: 'M5.5 6 Q7 3.5 9 5 Q11 3 13 5 Q15 3 16.5 6 Z',
      fill: '#ffffff', stroke: '#6b6b6b', 'stroke-width': '1.3', 'stroke-linejoin': 'round',
    }),
  ]);
}

function cocktailIcon(): SVGElement {
  // Neutral V-bowl on a stem (martini-style) for custom presets.
  return el('svg', {
    viewBox: '0 0 24 24', width: '20', height: '20', fill: 'none', 'aria-hidden': 'true',
  }, [
    // bowl (V)
    el('path', {
      d: 'M5 4 L19 4 L12 14 Z',
      fill: '#e7eaee', stroke: '#6b6b6b', 'stroke-width': '1.3', 'stroke-linejoin': 'round',
    }),
    // stem
    el('path', { d: 'M12 14 L12 20', stroke: '#6b6b6b', 'stroke-width': '1.3' }),
    // base
    el('path', {
      d: 'M9 20.5 L15 20.5',
      stroke: '#6b6b6b', 'stroke-width': '1.3', 'stroke-linecap': 'round',
    }),
  ]);
}

export function renderPresetIcon(preset: Pick<Preset, 'id'>): SVGElement {
  switch (preset.id) {
    case 'vodka': return vodkaIcon();
    case 'wine':  return wineIcon();
    case 'beer':  return beerIcon();
    default:      return cocktailIcon();
  }
}
