import { describe, expect, it } from 'vitest';
import {
  applyAnswers, buildAnswers, emptyAnswers, parseDraft, setCorrection, setDayOk, setStatus, uncheckedCount,
  type Draft,
} from '../../src/core/golden';
import text from '../fixtures/synthetic/golden-draft-mini.json?raw';

const SHA = 'a'.repeat(64);
const load = (): Draft => {
  const r = parseDraft(text);
  if (!('draft' in r)) throw new Error(r.errors.join('; '));
  return r.draft;
};

describe('parseDraft (SEG-01)', () => {
  it('accepts the mini draft', () => {
    const rows = load().days[0]!.rows;
    expect(rows.map((r) => r.id)).toEqual(['s1', 't1', 's2', 't2', 's3', 't3']);
    expect(rows.map((r) => r.kind)).toEqual(['home', 'drive', 'venue', 'drive', 'customer', 'drive']);
    expect(rows[3]).toMatchObject({ category: 'delivery' });
    const t1 = rows[1]!;
    expect(t1.type === 'trip' && t1.miles_source).toBe('dashcam+timeline');
    expect(t1.type === 'trip' && t1.track.map((s) => [s.source, s.points.length])).toEqual([['timeline', 3], ['dashcam', 3]]);
  });

  it('rejects a track segment with an unknown source', () => {
    const r = parseDraft(text.replace('{ "source": "timeline", "points"', '{ "source": "phone", "points"'));
    expect('draft' in r).toBe(false);
    expect('errors' in r && r.errors).toEqual(['day 2031-05-12, row t1: track is invalid']);
  });

  it('rejects a gap between rows and returns no draft', () => {
    const bad = text.replace('"start": "2031-05-12T10:31:00-05:00"', '"start": "2031-05-12T10:32:00-05:00"');
    const r = parseDraft(bad);
    expect('draft' in r).toBe(false);
    expect('errors' in r && r.errors.join('\n')).toContain('day 2031-05-12, row t2');
  });
});

describe('applyAnswers', () => {
  it('restores saved answers and counts unchecked rows', () => {
    const draft = load();
    const day = draft.days[0]!;
    let st = setCorrection(emptyAnswers(), day, day.rows[1]!, { category: 'commute_to_dash' });
    st = setCorrection(setStatus(st, day, day.rows[2]!, 'unsure'), day, day.rows[2]!, { note: 'two stores?' });
    st = setDayOk({ ...st, checkedBy: 'K.' }, day);
    expect(uncheckedCount(st, day)).toBe(0);
    expect(st.rows[`2031-05-12|s2|${day.rows[2]!.start}|${day.rows[2]!.end}`]).toMatchObject({ status: 'unsure' });

    const restored = applyAnswers(draft, SHA, buildAnswers(draft, st, SHA, '2031-05-20'));
    expect(restored.conflicts).toEqual([]);
    expect(uncheckedCount(restored.answers, day)).toBe(0);
    expect(restored.answers.dayOk['2031-05-12']).toBe(true);
  });

  it('reports a row with a shifted end time and applies the others', () => {
    const draft = load();
    const day = draft.days[0]!;
    const file = buildAnswers(draft, setDayOk(emptyAnswers(), day), SHA, '2031-05-20');
    file.days[0]!.rows[1]!.end = '2031-05-12T10:20:00-05:00';
    const r = applyAnswers(draft, SHA, file);
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0]).toContain('2031-05-12');
    expect(uncheckedCount(r.answers, day)).toBe(1);
  });
});

describe('setStatus Clear', () => {
  it('drops corrections and keeps the note', () => {
    const draft = load();
    const day = draft.days[0]!;
    let st = setCorrection(emptyAnswers(), day, day.rows[1]!, { category: 'personal' });
    st = setCorrection(st, day, day.rows[1]!, { note: 'x' });
    st = setStatus(st, day, day.rows[1]!, 'unchecked');
    const row = buildAnswers(draft, st, SHA, '2031-05-20').days[0]!.rows[0]!;
    expect(row).toEqual({ id: 't1', start: day.rows[1]!.start, end: day.rows[1]!.end, status: 'unchecked', note: 'x' });
  });
});
