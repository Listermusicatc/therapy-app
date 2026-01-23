import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import styles from '../styles/TherapistAvailability.module.scss';

type Day =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

const daysOfWeek: Day[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const timeSlots = [
  '06:00', '06:30', '07:00', '07:30', '08:00', '08:30', '09:00', '09:30',
  '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00', '13:30',
  '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30',
  '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30',
  '22:00',
] as const;

type TimeSlot = (typeof timeSlots)[number];

type TimeRange = { start: string; end: string };
type AvailabilityRanges = Partial<Record<Day, TimeRange[]>>;
type AvailabilitySlots = Partial<Record<Day, TimeSlot[]>>;

const SLOT_MINUTES = 30;

const isTimeSlot = (t: string): t is TimeSlot =>
  (timeSlots as readonly string[]).includes(t);

function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(mins: number) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function normalizeSlots(slots: string[]): TimeSlot[] {
  const set = new Set(slots);
  return Array.from(set)
    .filter(isTimeSlot)
    .sort((a, b) => timeToMinutes(a) - timeToMinutes(b));
}

function rangesToSlots(ranges: TimeRange[]): TimeSlot[] {
  const out: string[] = [];
  for (const r of ranges) {
    const start = timeToMinutes(r.start);
    const end = timeToMinutes(r.end);
    for (let t = start; t < end; t += SLOT_MINUTES) out.push(minutesToTime(t));
  }
  return normalizeSlots(out);
}

function slotsToRanges(slots: TimeSlot[]): TimeRange[] {
  const sorted = [...slots].sort((a, b) => timeToMinutes(a) - timeToMinutes(b));
  if (!sorted.length) return [];

  const ranges: TimeRange[] = [];
  let start = timeToMinutes(sorted[0]);
  let prev = start;

  for (let i = 1; i < sorted.length; i++) {
    const cur = timeToMinutes(sorted[i]);
    if (cur - prev > SLOT_MINUTES) {
      ranges.push({ start: minutesToTime(start), end: minutesToTime(prev + SLOT_MINUTES) });
      start = cur;
    }
    prev = cur;
  }

  ranges.push({ start: minutesToTime(start), end: minutesToTime(prev + SLOT_MINUTES) });
  return ranges;
}

function clampNumber(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function safeInt(v: string, fallback: number) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

function cloneAvailability(a: AvailabilitySlots): AvailabilitySlots {
  // deep enough for our structure
  const out: AvailabilitySlots = {};
  for (const [k, v] of Object.entries(a)) out[k as Day] = v ? [...v] as TimeSlot[] : undefined;
  return out;
}

const TherapistAvailability = () => {
  const [availability, setAvailability] = useState<AvailabilitySlots>({});
  const [sessionType, setSessionType] = useState('Video Call');
  const [sessionDuration, setSessionDuration] = useState(60);
  const [maxSessions, setMaxSessions] = useState(5);
  const [bufferTime, setBufferTime] = useState(15);
  const [timezone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone);

  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);

  // History (undo/redo)
  const [history, setHistory] = useState<AvailabilitySlots[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Drag selection
  const isPointerDownRef = useRef(false);
  const dragModeRef = useRef<'add' | 'remove' | null>(null);
  const touchedRef = useRef<Set<string>>(new Set());
  const lastClickedRef = useRef<{ day: Day; time: TimeSlot } | null>(null);

  // batch commit for drag
  const dragStartedRef = useRef(false);
  const changedDuringDragRef = useRef(false);

  // status timeout
  const statusTimerRef = useRef<number | null>(null);

  // toolbar copy
  const [copyFrom, setCopyFrom] = useState<Day>('Monday');
  const [copyTo, setCopyTo] = useState<'All Days' | 'Weekdays' | 'Weekends' | Day>('Weekdays');

  const showStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMsg(null), 2200);
  }, []);

  const pushHistory = useCallback((next: AvailabilitySlots) => {
    setHistory(prev => {
      const trimmed = prev.slice(0, historyIndex + 1);
      return [...trimmed, cloneAvailability(next)];
    });
    setHistoryIndex(i => i + 1);
  }, [historyIndex]);

  const applyAvailability = useCallback((next: AvailabilitySlots, opts?: { push?: boolean; msg?: string }) => {
    setAvailability(next);
    if (opts?.push) pushHistory(next);
    if (opts?.msg) showStatus(opts.msg);
  }, [pushHistory, showStatus]);

  // Derived metrics
  const totalSelected = useMemo(() => {
    return Object.values(availability).reduce((acc, slots) => acc + (slots?.length ?? 0), 0);
  }, [availability]);

  const estimatedWeeklyHours = useMemo(() => (totalSelected * SLOT_MINUTES) / 60, [totalSelected]);

  const peakHours = useMemo(() => {
    const hourCounts: Record<string, number> = {};
    Object.values(availability).forEach(slots => {
      slots?.forEach(slot => {
        const hour = slot.split(':')[0];
        hourCounts[hour] = (hourCounts[hour] || 0) + 1;
      });
    });

    return Object.entries(hourCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 3)
      .map(([h]) => h);
  }, [availability]);

  // Load from Firestore
  useEffect(() => {
    const loadAvailability = async () => {
      const user = auth.currentUser;
      if (!user) {
        setLoading(false);
        return;
      }

      try {
        const profileRef = doc(db, 'therapists', user.uid);
        const snap = await getDoc(profileRef);

        if (snap.exists()) {
          const data = snap.data() as any;

          const slotAvailability: AvailabilitySlots = {};
          const stored: AvailabilityRanges | undefined = data.availability;

          if (stored) {
            for (const [dayKey, ranges] of Object.entries(stored)) {
              const day = dayKey as Day;
              if (!ranges || !Array.isArray(ranges)) continue;
              slotAvailability[day] = rangesToSlots(ranges as TimeRange[]);
            }
          }

          setAvailability(slotAvailability);
          setSessionType(data.sessionType || 'Video Call');
          setSessionDuration(data.sessionDuration || 60);
          setMaxSessions(data.maxSessionsPerDay || 5);
          setBufferTime(data.bufferTime ?? 15);

          setHistory([cloneAvailability(slotAvailability)]);
          setHistoryIndex(0);
        } else {
          setAvailability({});
          setHistory([{}]);
          setHistoryIndex(0);
        }
      } catch (e) {
        console.error(e);
        showStatus('Failed to load availability.');
        setAvailability({});
        setHistory([{}]);
        setHistoryIndex(0);
      } finally {
        setLoading(false);
      }
    };

    loadAvailability();
  }, [showStatus]);

  // Utility operations
  const setSlotIn = useCallback((base: AvailabilitySlots, day: Day, time: TimeSlot, makeAvailable: boolean) => {
    const next = cloneAvailability(base);
    const current = next[day] ? [...next[day]!] : [];
    const has = current.includes(time);

    if (makeAvailable && !has) current.push(time);
    if (!makeAvailable && has) current.splice(current.indexOf(time), 1);

    const normalized = normalizeSlots(current);
    if (normalized.length) next[day] = normalized;
    else delete next[day];

    return next;
  }, []);

  const toggleSlot = useCallback((day: Day, time: TimeSlot) => {
    const isAvailable = availability[day]?.includes(time) ?? false;
    const next = setSlotIn(availability, day, time, !isAvailable);
    applyAvailability(next, { push: true });
  }, [availability, applyAvailability, setSlotIn]);

  const selectRange = useCallback((day: Day, from: TimeSlot, to: TimeSlot, makeAvailable: boolean) => {
    const a = timeToMinutes(from);
    const b = timeToMinutes(to);
    const start = Math.min(a, b);
    const end = Math.max(a, b);

    let next = cloneAvailability(availability);
    for (const t of timeSlots) {
      const mins = timeToMinutes(t);
      if (mins >= start && mins <= end) next = setSlotIn(next, day, t, makeAvailable);
    }

    applyAvailability(next, { push: true, msg: 'Range selected' });
  }, [availability, applyAvailability, setSlotIn]);

  // Drag handlers (paint)
  const onCellPointerDown = useCallback((day: Day, time: TimeSlot, e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);

    // shift = range select
    if (e.shiftKey && lastClickedRef.current?.day === day) {
      const last = lastClickedRef.current.time;
      const isAvail = availability[day]?.includes(time) ?? false;
      selectRange(day, last, time, !isAvail);
      lastClickedRef.current = { day, time };
      return;
    }

    isPointerDownRef.current = true;
    dragStartedRef.current = true;
    changedDuringDragRef.current = false;
    touchedRef.current = new Set();

    const isAvailable = availability[day]?.includes(time) ?? false;
    dragModeRef.current = isAvailable ? 'remove' : 'add';

    const key = `${day}|${time}`;
    touchedRef.current.add(key);

    const next = setSlotIn(availability, day, time, dragModeRef.current === 'add');
    setAvailability(next);
    changedDuringDragRef.current = true;

    lastClickedRef.current = { day, time };
  }, [availability, selectRange, setSlotIn]);

  const onCellPointerEnter = useCallback((day: Day, time: TimeSlot) => {
    if (!isPointerDownRef.current || !dragModeRef.current) return;

    const key = `${day}|${time}`;
    if (touchedRef.current.has(key)) return;
    touchedRef.current.add(key);

    setAvailability(prev => {
      const next = setSlotIn(prev, day, time, dragModeRef.current === 'add');
      return next;
    });

    changedDuringDragRef.current = true;
  }, [setSlotIn]);

  const endDrag = useCallback(() => {
    if (!dragStartedRef.current) return;

    isPointerDownRef.current = false;
    dragModeRef.current = null;
    touchedRef.current = new Set();

    if (changedDuringDragRef.current) {
      pushHistory(availability);
    }

    dragStartedRef.current = false;
    changedDuringDragRef.current = false;
  }, [availability, pushHistory]);

  useEffect(() => {
    const up = () => endDrag();
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [endDrag]);

  // Presets
  const applyPreset = useCallback((preset: 'weekdays' | 'weekends' | 'evenings' | 'mornings' | 'afternoons' | 'allDay' | 'clear') => {
    const next: AvailabilitySlots = {};

    const setMany = (day: Day, slots: TimeSlot[]) => {
      next[day] = normalizeSlots(slots);
    };

    if (preset === 'weekdays') {
      (['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as Day[]).forEach(day => {
        setMany(day, [
          '09:00','09:30','10:00','10:30','11:00','11:30',
          '14:00','14:30','15:00','15:30','16:00','16:30',
        ]);
      });
    }

    if (preset === 'weekends') {
      (['Saturday', 'Sunday'] as Day[]).forEach(day => {
        setMany(day, ['10:00','10:30','11:00','11:30','12:00','12:30','13:00','13:30','14:00','14:30']);
      });
    }

    if (preset === 'evenings') {
      daysOfWeek.forEach(day => setMany(day, ['18:00','18:30','19:00','19:30','20:00','20:30']));
    }

    if (preset === 'mornings') {
      daysOfWeek.forEach(day => setMany(day, ['06:00','06:30','07:00','07:30','08:00','08:30','09:00','09:30']));
    }

    if (preset === 'afternoons') {
      daysOfWeek.forEach(day => setMany(day, ['12:00','12:30','13:00','13:30','14:00','14:30','15:00','15:30','16:00','16:30']));
    }

    if (preset === 'allDay') {
      daysOfWeek.forEach(day => setMany(day, [...timeSlots] as TimeSlot[]));
    }

    applyAvailability(next, {
      push: true,
      msg: preset === 'clear' ? 'Cleared availability' : `Applied: ${preset}`,
    });
  }, [applyAvailability]);

  const selectBusinessHours = useCallback(() => {
    const businessSlots = [
      '09:00','09:30','10:00','10:30','11:00','11:30',
      '12:00','12:30','13:00','13:30','14:00','14:30',
      '15:00','15:30','16:00','16:30','17:00'
    ] as TimeSlot[];

    const next: AvailabilitySlots = {};
    (['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as Day[]).forEach(day => {
      next[day] = businessSlots;
    });

    applyAvailability(next, { push: true, msg: 'Applied business hours' });
  }, [applyAvailability]);

  // Copy toolbar
  const handleCopy = useCallback(() => {
    const fromSlots = availability[copyFrom] ? [...availability[copyFrom]!] : [];

    const next = cloneAvailability(availability);
    const applyTo = (d: Day) => {
      if (fromSlots.length) next[d] = normalizeSlots(fromSlots);
      else delete next[d];
    };

    if (copyTo === 'All Days') {
      daysOfWeek.forEach(applyTo);
    } else if (copyTo === 'Weekdays') {
      (['Monday','Tuesday','Wednesday','Thursday','Friday'] as Day[]).forEach(applyTo);
    } else if (copyTo === 'Weekends') {
      (['Saturday','Sunday'] as Day[]).forEach(applyTo);
    } else {
      applyTo(copyTo);
    }

    applyAvailability(next, { push: true, msg: `Copied ${copyFrom} → ${copyTo}` });
  }, [availability, copyFrom, copyTo, applyAvailability]);

  const handleClearDay = useCallback((day: Day) => {
    const next = cloneAvailability(availability);
    delete next[day];
    applyAvailability(next, { push: true, msg: `Cleared ${day}` });
  }, [availability, applyAvailability]);

  // Undo/redo
  const undo = useCallback(() => {
    if (historyIndex <= 0) return;
    const nextIndex = historyIndex - 1;
    setHistoryIndex(nextIndex);
    setAvailability(cloneAvailability(history[nextIndex]));
    showStatus('Undo');
  }, [history, historyIndex, showStatus]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const nextIndex = historyIndex + 1;
    setHistoryIndex(nextIndex);
    setAvailability(cloneAvailability(history[nextIndex]));
    showStatus('Redo');
  }, [history, historyIndex, showStatus]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;

      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  const handleSave = async () => {
    const user = auth.currentUser;
    if (!user) return;

    setSaving(true);
    setStatusMsg(null);

    try {
      const timeRanges: AvailabilityRanges = {};
      for (const day of daysOfWeek) {
        const slots = availability[day];
        if (!slots?.length) continue;
        timeRanges[day] = slotsToRanges(slots);
      }

      const profileRef = doc(db, 'therapists', user.uid);
      await updateDoc(profileRef, {
        availability: timeRanges,
        sessionType,
        sessionDuration,
        maxSessionsPerDay: clampNumber(maxSessions, 1, 20),
        bufferTime,
      });

      showStatus('Saved ✅');
    } catch (e) {
      console.error(e);
      showStatus('Save failed. Try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className={styles.loadingSkeleton}>
            <div className={styles.skeletonCard} />
            <div className={styles.skeletonCard} />
            <div className={styles.skeletonCard} />
          </div>
        </div>
      </div>
    );
  }

  const sessionsPossible = Math.floor((totalSelected * SLOT_MINUTES) / sessionDuration);

  return (
    <div className={styles.page} onPointerLeave={endDrag}>
      <div className={styles.container}>
        {/* Sticky top bar */}
        <div className={styles.topBar}>
          <div className={styles.topLeft}>
            <div className={styles.titleBlock}>
              <h1>Availability</h1>
              <p>Click to toggle, drag to paint. Shift selects a range.</p>
            </div>

            <div className={styles.pills}>
              <span className={styles.pillStrong}>{totalSelected} selected</span>
              <span className={styles.pill}>TZ: {timezone}</span>
              {statusMsg && <span className={styles.pillStatus}>{statusMsg}</span>}
            </div>
          </div>

          <div className={styles.topActions}>
            <button type="button" className={styles.softBtn} onClick={undo} disabled={historyIndex <= 0}>
              ↩ Undo
            </button>
            <button type="button" className={styles.softBtn} onClick={redo} disabled={historyIndex >= history.length - 1}>
              ↪ Redo
            </button>
            <button type="button" className={styles.primaryBtn} onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>

        {/* Presets row */}
        <div className={styles.presets}>
          <div className={styles.presetRow}>
            <div className={styles.chips}>
              <button type="button" onClick={() => applyPreset('weekdays')}>Weekdays</button>
              <button type="button" onClick={() => applyPreset('weekends')}>Weekends</button>
              <button type="button" onClick={() => applyPreset('mornings')}>Mornings</button>
              <button type="button" onClick={() => applyPreset('afternoons')}>Afternoons</button>
              <button type="button" onClick={() => applyPreset('evenings')}>Evenings</button>
              <button type="button" onClick={selectBusinessHours}>Business</button>
              <button type="button" onClick={() => applyPreset('allDay')}>All day</button>
              <button type="button" className={styles.dangerBtn} onClick={() => applyPreset('clear')}>Clear</button>
            </div>

            <button
              type="button"
              className={styles.linkBtn}
              onClick={() => setShowSummary(v => !v)}
            >
              {showSummary ? 'Hide summary' : 'View summary'}
            </button>
          </div>
        </div>

        {/* Optional summary */}
        {showSummary && totalSelected > 0 && (
          <div className={styles.summarySection}>
            <div className={styles.summaryGrid}>
              <div className={styles.summaryCard}>
                <div className={styles.summaryLabel}>Weekly</div>
                <div className={styles.summaryValue}>{estimatedWeeklyHours.toFixed(1)}h</div>
              </div>
              <div className={styles.summaryCard}>
                <div className={styles.summaryLabel}>Sessions</div>
                <div className={styles.summaryValue}>{sessionsPossible}</div>
              </div>
              <div className={styles.summaryCard}>
                <div className={styles.summaryLabel}>Days active</div>
                <div className={styles.summaryValue}>{Object.keys(availability).length}</div>
              </div>
              <div className={styles.summaryCard}>
                <div className={styles.summaryLabel}>Peak</div>
                <div className={styles.summaryValue}>
                  {peakHours.length ? peakHours.map(h => `${h}:00`).join(', ') : '—'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Calendar tools */}
        <div className={styles.calendarTools}>
          <div className={styles.toolGroup}>
            <span className={styles.toolLabel}>Copy</span>
            <select value={copyFrom} onChange={(e) => setCopyFrom(e.target.value as Day)}>
              {daysOfWeek.map(d => <option key={d} value={d}>{d}</option>)}
            </select>

            <span className={styles.toolLabel}>to</span>
            <select value={copyTo} onChange={(e) => setCopyTo(e.target.value as any)}>
              <option value="Weekdays">Weekdays</option>
              <option value="Weekends">Weekends</option>
              <option value="All Days">All Days</option>
              <optgroup label="Specific day">
                {daysOfWeek.map(d => <option key={d} value={d}>{d}</option>)}
              </optgroup>
            </select>

            <button type="button" className={styles.softBtn} onClick={handleCopy}>
              Apply
            </button>
          </div>

          <div className={styles.toolGroup}>
            <span className={styles.toolLabel}>Clear</span>
            <select defaultValue="Monday" onChange={(e) => handleClearDay(e.target.value as Day)}>
              {daysOfWeek.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        </div>

        {/* Calendar */}
        <div className={styles.calendarWrap}>
          <div className={styles.calendar} role="grid" aria-label="Weekly availability grid">
            <div className={styles.timeColumn}>
              <div className={styles.timeHeader}>Time</div>
              {timeSlots.map(time => (
                <div key={time} className={styles.timeSlot}>{time}</div>
              ))}
            </div>

            {daysOfWeek.map(day => (
              <div key={day} className={styles.dayColumn} role="rowgroup" aria-label={day}>
                <div className={styles.dayHeader}>
                  <span>{day}</span>
                </div>

                {timeSlots.map(time => {
                  const isAvailable = availability[day]?.includes(time) ?? false;

                  return (
                    <div
                      key={time}
                      role="gridcell"
                      aria-selected={isAvailable}
                      aria-label={`${day} ${time}`}
                      className={`${styles.timeCell} ${isAvailable ? styles.available : ''}`}
                      onClick={() => toggleSlot(day, time)}
                      onPointerDown={(e) => onCellPointerDown(day, time, e)}
                      onPointerEnter={() => onCellPointerEnter(day, time)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSlot(day, time);
                        }
                      }}
                    >
                      <span className={styles.check}>{isAvailable ? '✓' : ''}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Settings (collapsed by default = simpler UX) */}
        <details className={styles.settings}>
          <summary className={styles.settingsSummary}>Session settings</summary>

          <div className={styles.settingsGrid}>
            <label>
              Session Type
              <select value={sessionType} onChange={(e) => setSessionType(e.target.value)}>
                <option>Video Call</option>
                <option>Audio Call</option>
                <option>Text Chat</option>
                <option>In-Person</option>
              </select>
            </label>

            <label>
              Duration
              <select value={sessionDuration} onChange={(e) => setSessionDuration(safeInt(e.target.value, 60))}>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>1 hour</option>
                <option value={90}>1.5 hours</option>
                <option value={120}>2 hours</option>
              </select>
            </label>

            <label>
              Max Sessions / Day
              <input
                type="number"
                min={1}
                max={20}
                value={maxSessions}
                onChange={(e) => setMaxSessions(safeInt(e.target.value, 5))}
              />
            </label>

            <label>
              Buffer Time
              <select value={bufferTime} onChange={(e) => setBufferTime(safeInt(e.target.value, 15))}>
                <option value={0}>No buffer</option>
                <option value={10}>10 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
              </select>
              <small>Break time between sessions</small>
            </label>
          </div>
        </details>
      </div>
    </div>
  );
};

export default TherapistAvailability;
