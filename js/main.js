/**
 * Entry point.
 *
 * The only module that fetches. Everything else receives plain data as arguments.
 *
 * State is three locals in this file — `dashboard`, `records`, `filters`. No other module
 * reads them; they are passed in. There is no store, no event bus and no framework:
 * a change runs `applyFilters` then `derive` then re-renders the affected regions.
 *
 * Rendered so far: masthead, coverage, filter controls, current selection, summary,
 * ratings, trend, experience drivers, segments, response management, complaint patterns,
 * recommended actions, the review explorer and method. Every section is live.
 */

import { count, percent, date, dateRange, sourceList, escapeHtml } from './format.js';
import { derive } from './derive.js';
import { applyFilters, createFilters, fromHash, toHash } from './filters.js';
import { renderFilters, readControls, syncControls, setEnabled } from './sections/filters.js';
import { renderSelection } from './sections/selection.js';
import { renderExec } from './sections/exec.js';
import { renderCoverage } from './sections/coverage.js';
import { renderSummary } from './sections/summary.js';
import { renderRatings } from './sections/ratings.js';
import { renderTrend } from './sections/trend.js';
import { renderDrivers } from './sections/drivers.js';
import { renderSegments } from './sections/segments.js';
import { renderResponses } from './sections/responses.js';
import { renderPatterns } from './sections/patterns.js';
import { renderActions } from './sections/actions.js';
import { buildWindowIndex } from './sections/patterns.js';
import {
  mountExplorer,
  renderExplorer,
  readExplorerControls,
  syncExplorerControls,
  setExplorerEnabled,
} from './sections/explorer.js';
import { renderMethod } from './sections/method.js';

const DASHBOARD_URL = 'public/data/dashboard.json';
const RECORDS_URL = 'public/data/reviews.public.json';

const statusEl = document.getElementById('status');
const region = (name) => document.querySelector(`[data-region="${name}"]`);

/** Known values, so nothing outside the dataset can enter filter state from a URL. */
function validValues() {
  const segmentValues = (key) => (dashboard.segments?.[key] ?? []).map((s) => s.segment);
  return {
    sources: Object.keys(dashboard.dataset.sources ?? {}),
    themes: Object.keys(dashboard.themes ?? {}),
    travelGroups: segmentValues('travelGroup'),
    experienceTypes: segmentValues('experienceType'),
  };
}
const fields = (name) => document.querySelectorAll(`[data-field="${name}"]`);

let dashboard = null;
let records = [];
let filters = createFilters();
/** Unfiltered derivation, computed once so Summary can show it beside any selection. */
let baseline = null;
let themeLabels = {};
/** reviewId -> public complaint-pattern window. Built once from the authored patterns. */
let windowIndex = new Map();
/** Set while writing the hash ourselves, so our own change does not re-enter as input. */
let writingHash = false;

function setField(name, value) {
  for (const el of fields(name)) el.textContent = value;
}

// ---------------------------------------------------------------------------
// Load states
// ---------------------------------------------------------------------------

function showError(summary, detail) {
  statusEl.hidden = false;
  statusEl.classList.add('status--error');
  statusEl.innerHTML = `
    <p class="status__title">Report data could not be loaded</p>
    <p>${escapeHtml(summary)}</p>
    <p class="status__detail">${escapeHtml(detail)}</p>
    <p class="note note--quiet">
      The report is served as static files. If you are opening index.html directly from
      disk, the browser will block the data request — serve the folder over HTTP instead.
    </p>
  `;
}

function showLoading(message) {
  statusEl.hidden = false;
  statusEl.classList.remove('status--error');
  statusEl.innerHTML = `
    <p class="status__title">${escapeHtml(message)}</p>
    <span class="skeleton"></span>
    <span class="skeleton"></span>
    <span class="skeleton"></span>
  `;
}

function clearStatus() {
  statusEl.hidden = true;
  statusEl.textContent = '';
}

async function loadJson(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText} for ${url}`);
  }
  return response.json();
}

// ---------------------------------------------------------------------------
// Masthead — full-dataset context, unaffected by filters
// ---------------------------------------------------------------------------

function renderMasthead() {
  const { client, dataset } = dashboard;
  const categories = (client.categories ?? []).join(' · ');
  const place = client.location?.address ?? '';

  setField('client-name', [client.name, categories, place].filter(Boolean).join(' — '));
  setField('total-reviews', count(dataset.totalReviews));
  setField('date-range', dateRange(dataset.dateStart, dataset.dateEnd));
  setField('sources', sourceList(dataset.sources));
  setField('written-coverage', `${count(dataset.writtenReviews)} (${percent(dataset.semanticCoverage)})`);
  setField('build-version', dashboard.buildVersion ?? '—');
  setField('schema-version', dashboard.schemaVersion ?? '—');

  for (const el of fields('data-as-of')) {
    el.textContent = date(dataset.dateEnd);
    el.setAttribute('datetime', dataset.dateEnd ?? '');
  }

  document.title = `Review Intelligence — ${client.name}`;
}

// ---------------------------------------------------------------------------
// The one update path
// ---------------------------------------------------------------------------

function update() {
  const started = performance.now();
  const selected = applyFilters(records, filters);
  const metrics = derive(selected);
  const elapsedMs = performance.now() - started;

  renderSelection(region('selection'), { metrics, filters, dashboard, themeLabels, elapsedMs });

  // `baseline` is the unfiltered derivation, computed once at boot. Summary shows it
  // beside the selection so the authored narrative always has its own figures next to it.
  renderSummary(region('summary'), { dashboard, metrics, baseline, filters });
  renderRatings(region('ratings'), { dashboard, metrics, filters });
  renderTrend(region('trend'), { metrics, filters });
  renderDrivers(region('drivers'), {
    dashboard,
    metrics,
    records: selected,
    writtenTotal: metrics.totals.writtenReviews,
  });
  renderSegments(region('segments'), { metrics });
  renderResponses(region('responses'), {
    dashboard,
    metrics,
    baseline,
    records: selected,
    filters,
  });
  renderPatterns(region('patterns'), { dashboard, records: selected, filters });
  renderActions(region('actions'), { dashboard, metrics, records: selected, filters });
  renderExplorer(region('explorer'), {
    records: selected,
    filters,
    dashboard,
    windowIndex,
    themeLabels,
  });

  return { metrics, elapsedMs };
}

/** A control change: adopt the new filters, sync the URL, recompute. */
function onFiltersChanged(next) {
  // Both control surfaces write partial updates into the one filter object: the band owns
  // the report dimensions, the explorer owns the evidence dimensions. Merging rather than
  // replacing is what keeps them a single system instead of two competing ones.
  filters = { ...filters, ...next };
  const form = document.getElementById('filters');
  const explorerForm = document.getElementById('explorer-filters');
  syncControls(form, filters);
  syncExplorerControls(explorerForm, filters);

  const hash = toHash(filters);
  writingHash = true;
  // replaceState keeps the back button meaningful: filter fiddling should not build up
  // dozens of history entries to escape from.
  history.replaceState(null, '', hash || window.location.pathname);
  writingHash = false;

  update();
}

/** The URL changed from outside (paste, bookmark, manual edit). */
function onHashChanged() {
  if (writingHash) return;
  filters = fromHash(window.location.hash, validValues());
  syncControls(document.getElementById('filters'), filters);
  syncExplorerControls(document.getElementById('explorer-filters'), filters);
  update();
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

async function main() {
  // 1. Aggregates and narrative: small, and everything before the filters depends on it.
  try {
    dashboard = await loadJson(DASHBOARD_URL);
  } catch (error) {
    showError('The dashboard data could not be fetched or is not valid JSON.', String(error.message ?? error));
    return;
  }

  if (!dashboard?.dataset || !dashboard?.method) {
    showError(
      'The data file loaded but is missing the dataset or method block.',
      `Keys present: ${Object.keys(dashboard ?? {}).join(', ') || 'none'}`,
    );
    return;
  }

  themeLabels = Object.fromEntries(
    Object.entries(dashboard.themes ?? {}).map(([id, theme]) => [id, theme.label]),
  );
  windowIndex = buildWindowIndex(dashboard);

  try {
    renderMasthead();
    // The executive opening, coverage and method are full-dataset and authored. They are
    // rendered here, once, and are deliberately absent from update(): a block that never
    // re-renders cannot fall out of step with the scope it claims.
    renderExec(region('exec'), dashboard);
    renderCoverage(region('coverage'), dashboard);
    renderMethod(region('method'), dashboard);
  } catch (error) {
    showError('The data loaded but could not be rendered.', `${error.name}: ${error.message}`);
    return;
  }

  // 2. Records: larger, and only the filters and selection figures need them. Controls
  //    render immediately but stay disabled so they can never be used against no data.
  const form = document.getElementById('filters');
  renderFilters(form, {
    sources: Object.keys(dashboard.dataset.sources ?? {}),
    themes: themeLabels,
    bounds: { from: dashboard.dataset.dateStart, to: dashboard.dataset.dateEnd },
    onChange: onFiltersChanged,
  });
  setEnabled(form, false);

  const explorerForm = document.getElementById('explorer-filters');
  mountExplorer(explorerForm, {
    travelGroups: validValues().travelGroups,
    experienceTypes: validValues().experienceTypes,
    onChange: onFiltersChanged,
  });
  setExplorerEnabled(explorerForm, false);

  showLoading('Loading review records…');

  try {
    records = await loadJson(RECORDS_URL);
  } catch (error) {
    showError('The review records could not be fetched or are not valid JSON.', String(error.message ?? error));
    setEnabled(form, false);
    setExplorerEnabled(explorerForm, false);
    return;
  }

  if (!Array.isArray(records) || records.length === 0) {
    showError('The review records file loaded but contains no records.', `Type: ${typeof records}`);
    return;
  }

  try {
    baseline = derive(records);
    filters = fromHash(window.location.hash, validValues());
    syncControls(form, filters);
    syncExplorerControls(explorerForm, filters);
    setEnabled(form, true);
    setExplorerEnabled(explorerForm, true);
    clearStatus();
    update();
    window.addEventListener('hashchange', onHashChanged);
  } catch (error) {
    showError('The records loaded but could not be aggregated.', `${error.name}: ${error.message}`);
  }
}

main();
