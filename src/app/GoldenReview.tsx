// Day review screen (design 0003): open a draft, check it day by day, export answers.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  CHECKED_BY_MAX, applyAnswers, buildAnswers, emptyAnswers, parseDraft, setCorrection, setDayOk, setStatus, uncheckedCount,
  type AnswerState, type Draft,
} from '../core/golden';
import { loadGoldenAnswers, saveGoldenAnswers } from '../storage/goldenAnswers';
import { DayList } from './DayList';
import './golden.css';

const DayMap = lazy(() => import('./DayMap'));
const MAX_BYTES = 20 * 1024 * 1024;

const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(h, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function GoldenReview() {
  const [loaded, setLoaded] = useState<{ draft: Draft; sha: string } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [answers, setAnswers] = useState<AnswerState>(emptyAnswers());
  const [conflicts, setConflicts] = useState<string[]>([]);
  const [storageOk, setStorageOk] = useState(true);
  const [dayIdx, setDayIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  async function open(file: File | undefined) {
    if (!file) return;
    setErrors([]); setLoaded(null);
    try {
      if (file.size > MAX_BYTES) { setErrors(['the file is larger than 20 MB']); return; }
      const buf = await file.arrayBuffer();
      const parsed = parseDraft(new TextDecoder().decode(buf));
      if ('errors' in parsed) { setErrors(parsed.errors); return; }
      const sha = await sha256Hex(buf);
      const { saved, storageOk: ok } = loadGoldenAnswers(sha);
      const restored = saved === null ? null : applyAnswers(parsed.draft, sha, saved);
      setAnswers(restored?.answers ?? emptyAnswers());
      setConflicts(restored?.conflicts ?? []);
      setStorageOk(ok);
      setDayIdx(0); setSelectedId(null); setDirty(false);
      setLoaded({ draft: parsed.draft, sha });
    } catch {
      setErrors(['The file could not be read.']);
    }
  }

  // Written on every change. Skipped until the user touched something, so opening a file never overwrites saved answers.
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (loaded && dirty) setStorageOk(saveGoldenAnswers(loaded.sha, buildAnswers(loaded.draft, answers, loaded.sha, localDate())));
  }, [answers, dirty, loaded]);
  const change = (f: (a: AnswerState) => AnswerState) => { setDirty(true); setAnswers(f); };

  const day = loaded?.draft.days[dayIdx];
  const exportDisabled = !loaded || answers.checkedBy.trim() === '';
  const unchecked = useMemo(() => loaded?.draft.days.map((d) => uncheckedCount(answers, d)) ?? [], [loaded, answers]);

  function download() {
    if (!loaded) return;
    const file = buildAnswers(loaded.draft, answers, loaded.sha, localDate());
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `answers-${file.period}-${file.checked_on}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000); // iOS Safari needs the URL alive a moment
  }

  return (
    <div className="golden">
      <p><a href="#">Home</a></p>
      <h1>Day review</h1>
      <div className="bar">
        <input type="file" accept=".json,application/json" aria-label="Draft file" onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {errors.length > 0 ? <ul className="err">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul> : null}
      {loaded && day ? (
        <>
          <div className="bar">
            <select aria-label="Work day" value={dayIdx} onChange={(e) => { setDayIdx(Number(e.target.value)); setSelectedId(null); }}>
              {loaded.draft.days.map((d, i) => <option key={d.day} value={i}>{d.day} ({unchecked[i]} unchecked)</option>)}
            </select>
            <input type="text" aria-label="Checked by" maxLength={CHECKED_BY_MAX} placeholder="Checked by" value={answers.checkedBy}
              onChange={(e) => change((a) => ({ ...a, checkedBy: e.target.value }))} />
            <button type="button" disabled={exportDisabled} onClick={download}>Export answers</button>
          </div>
          {!storageOk ? <p className="warn">Answers cannot be saved in this browser and will not survive a reload. Export still works.</p> : null}
          {conflicts.length > 0 ? <p className="warn">{conflicts.length} saved answers did not match this draft.</p> : null}
          <div className="layout">
            <div className="listcol">
              <div className="bar">
                <button type="button" onClick={() => change((a) => setDayOk(a, day))}>Day ok</button>
                <span>{unchecked[dayIdx]} unchecked</span>
              </div>
              <DayList day={day} answers={answers} selectedId={selectedId} onSelect={setSelectedId}
                onStatus={(row, s) => change((a) => setStatus(a, day, row, s))}
                onCorrect={(row, c) => change((a) => setCorrection(a, day, row, c))} />
            </div>
            <div className="map">
              <Suspense fallback={<p>Loading map...</p>}>
                <DayMap day={day} selectedId={selectedId} onSelect={setSelectedId} />
              </Suspense>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
