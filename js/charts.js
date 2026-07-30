/**
 * Chart helpers.
 *
 * Wraps the vendored Chart.js in three rules:
 *
 *   1. One instance per canvas id, tracked here. `paint()` destroys any previous instance
 *      on that canvas before constructing a new one, so re-rendering on every filter
 *      change cannot leak instances or leave a stale chart attached to a detached canvas.
 *   2. Animation is off. This is a printed-report aesthetic with no decorative motion, and
 *      it also removes any need to special-case prefers-reduced-motion inside the library.
 *   3. Colours come from the CSS tokens at runtime, so the chart cannot drift from the
 *      report's palette and no hex is duplicated in JavaScript.
 *
 * Every chart in this report is paired with a data table built from the same array. The
 * canvas is a visual convenience; the table is the accessible representation.
 */

const instances = new Map();

/** Read a design token. Falls back to an empty string if the sheet has not applied yet. */
export function token(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function palette() {
  return {
    ink: token('--ink'),
    ink2: token('--ink-2'),
    ink3: token('--ink-3'),
    rule: token('--rule'),
    ruleStrong: token('--rule-strong'),
    accent: token('--client-accent'),
    negative: token('--value-negative'),
    negativeSoft: token('--value-negative-soft'),
    positive: token('--value-positive'),
    positiveSoft: token('--value-positive-soft'),
    neutral: token('--value-neutral'),
    neutralSoft: token('--value-neutral-soft'),
    caution: token('--value-caution'),
    cautionSoft: token('--value-caution-soft'),
    surface: token('--surface'),
  };
}

/** Shared defaults: no animation, no decorative grid, tabular-feeling type. */
function baseOptions(colors) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    font: { family: token('--font-text') },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: colors.ink,
        titleColor: colors.surface,
        bodyColor: colors.surface,
        cornerRadius: 2,
        displayColors: false,
        padding: 8,
      },
    },
    scales: {},
  };
}

/**
 * Create or replace the chart on `canvas`.
 * Returns the instance, or null when Chart.js is unavailable — the caller still has its
 * data table, so a missing library degrades to a table rather than a broken section.
 */
export function paint(canvas, config) {
  if (!canvas) return null;
  const Chart = globalThis.Chart;
  if (!Chart) return null;

  destroy(canvas.id);

  const colors = palette();
  const merged = {
    ...config,
    options: mergeOptions(baseOptions(colors), config.options ?? {}),
  };

  const chart = new Chart(canvas, merged);
  instances.set(canvas.id, chart);
  return chart;
}

/** Destroy one chart by canvas id. Safe to call when nothing is registered. */
export function destroy(id) {
  const existing = instances.get(id);
  if (existing) {
    existing.destroy();
    instances.delete(id);
  }
}

/** Destroy every tracked chart. Used before a full re-render of the report body. */
export function destroyAll() {
  for (const id of [...instances.keys()]) destroy(id);
}

export const activeCount = () => instances.size;

/** Shallow-merge two levels deep, which is all the option shapes here need. */
function mergeOptions(base, extra) {
  const out = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    out[key] =
      value && typeof value === 'object' && !Array.isArray(value)
        ? { ...(base[key] ?? {}), ...value }
        : value;
  }
  return out;
}
