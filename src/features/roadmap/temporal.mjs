export const QUARTER_WIDTH = 192;
export const quarterPattern = /^[1-9][0-9]{3}-Q[1-4]$/;
export const quarterIndex = (value) => Number(value.slice(0, 4)) * 4 + Number(value.at(-1)) - 1;
export const quarterText = (value) => Math.floor(value / 4) + '-Q' + (value % 4 + 1);
export const quarterCenter = (quarter, first) => (quarter - first + 0.5) * QUARTER_WIDTH;

const calendar = new Intl.DateTimeFormat('en-US', {
  year: 'numeric', month: 'numeric', timeZone: 'America/Los_Angeles',
});

export function currentQuarter(now = new Date()) {
  const parts = calendar.formatToParts(now);
  const year = Number(parts.find(({ type }) => type === 'year').value);
  const month = Number(parts.find(({ type }) => type === 'month').value);
  return year * 4 + Math.floor((month - 1) / 3);
}

export function resolveTemporalAnchor(at, dates, opposite, present) {
  if (at === 'node') return {};
  if (!dates?.start || !dates.end) {
    return { error: 'Choose an experience with a start quarter and an end quarter or ongoing status.' };
  }
  const start = quarterIndex(dates.start);
  if (at === 'start') return { anchor: { kind: 'start', quarter: start } };
  const end = dates.end === 'ongoing' ? Math.max(start, present) : quarterIndex(dates.end);
  if (at === 'end') return dates.end === 'ongoing'
    ? { error: 'An ongoing experience has no known completion quarter.' }
    : { anchor: { kind: 'end', quarter: end } };

  const relative = at === 'target-quarter' || at === 'source-quarter';
  const value = relative ? opposite?.quarter ?? opposite?.start : at;
  if (!value) return { warning: 'The opposite milestone has no known quarter. The relationship uses the primary tile.' };
  const quarter = quarterIndex(value);
  if (quarter < start || quarter > end) {
    const message = value + ' falls outside this timeline (' + dates.start + ' through ' + quarterText(end) + ').';
    return relative ? { warning: message + ' The relationship uses the primary tile.' } : { error: message };
  }
  return { anchor: { kind: 'quarter', quarter } };
}
