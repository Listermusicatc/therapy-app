import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, updateDoc, getDoc } from 'firebase/firestore';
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
  // keep only valid slots + sorted
  return Array.from(set)
    .filter((t): t is TimeSlot => (timeSlots as readonly string[]).includes(t))
    .sort((a, b) => timeToMinutes(a) - timeToMinutes(b));
}

function rangesToSlots(ranges: TimeRange[]): TimeSlot[] {
  const out: string[] = [];

  for (const r of ranges) {
    const start = timeToMinutes(r.start);
    const end = timeToMinutes(r.end);

    for (let t = start; t < end; t += SLOT_MINUTES) {
      out.push(minutesToTime(t));
    }
  }

  return normalizeSlots(out);
}

function slotsToRanges(slots: TimeSlot[]): TimeRange[] {
  const sorted = [...slots].sort((a, b) => timeToMinutes(a) - timeToMinutes(b));
  if (sorted.length === 0) return [];

  const ranges: TimeRange[] = [];
  let start = timeToMinutes(sorted[0]);
  let prev = start;

  for (let i = 1; i < sorted.length; i++) {
    const cur = timeToMinutes(sorted[i]);
    if (cur - prev > SLOT_MINUTES) {
      // close range at prev + 30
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
  const [showScrollTop, setShowScrollTop] = useState(false);

  // Undo/Redo functionality
  const [history, setHistory] = useState<AvailabilitySlots[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // Drag selection state
  const isPointerDownRef = useRef(false);
  const dragModeRef = useRef<'add' | 'remove' | null>(null);
  const touchedRef = useRef<Set<string>>(new Set()); // avoid toggling same cell repeatedly
  const lastClickedRef = useRef<{ day: Day; time: TimeSlot } | null>(null);

  const totalSelected = useMemo(() => {
    return Object.values(availability).reduce((acc, slots) => acc + (slots?.length ?? 0), 0);
  }, [availability]);

  const estimatedWeeklyHours = useMemo(() => {
    return (totalSelected * SLOT_MINUTES) / 60;
  }, [totalSelected]);

  const dayCounts = useMemo(() => {
    const counts: Record<Day, number> = {} as any;
    daysOfWeek.forEach(day => {
      counts[day] = availability[day]?.length ?? 0;
    });
    return counts;
  }, [availability]);

  const mostAvailableDay = useMemo(() => {
    let maxDay: Day | null = null;
    let maxCount = 0;
    daysOfWeek.forEach(day => {
      const count = dayCounts[day];
      if (count > maxCount) {
        maxCount = count;
        maxDay = day;
      }
    });
    return maxDay;
  }, [dayCounts]);

  const peakHours = useMemo(() => {
    const hourCounts: Record<string, number> = {};
    
    Object.values(availability).forEach(slots => {
      slots?.forEach(slot => {
        const hour = slot.split(':')[0];
        hourCounts[hour] = (hourCounts[hour] || 0) + 1;
      });
    });

    const sortedHours = Object.entries(hourCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 3)
      .map(([hour]) => hour);

    return sortedHours;
  }, [availability]);

  const showStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    window.clearTimeout((showStatus as any)._t);
    (showStatus as any)._t = window.setTimeout(() => setStatusMsg(null), 2200);
  }, []);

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
        }
      } catch (e) {
        console.error(e);
        showStatus('Failed to load availability.');
      } finally {
        setLoading(false);
      }
    };

    loadAvailability();
  }, [showStatus]);

  const setSlot = useCallback((day: Day, time: TimeSlot, makeAvailable: boolean) => {
    setAvailability(prev => {
      const current = prev[day] ? [...prev[day]!] : [];
      const has = current.includes(time);

      if (makeAvailable && !has) current.push(time);
      if (!makeAvailable && has) {
        const idx = current.indexOf(time);
        current.splice(idx, 1);
      }

      const normalized = normalizeSlots(current);
      const next: AvailabilitySlots = { ...prev };
      if (normalized.length) next[day] = normalized;
      else delete next[day];

      // Save to history for undo/redo
      setHistory(h => [...h.slice(0, historyIndex + 1), next]);
      setHistoryIndex(i => i + 1);

      return next;
    });
  }, [historyIndex]);

  const toggleSlot = useCallback((day: Day, time: TimeSlot) => {
    setAvailability(prev => {
      const current = prev[day] ? [...prev[day]!] : [];
      const has = current.includes(time);

      const nextSlots = has ? current.filter(t => t !== time) : [...current, time];
      const normalized = normalizeSlots(nextSlots);

      const next: AvailabilitySlots = { ...prev };
      if (normalized.length) next[day] = normalized;
      else delete next[day];

      return next;
    });
  }, []);

  const selectRange = useCallback((day: Day, from: TimeSlot, to: TimeSlot, makeAvailable: boolean) => {
    const a = timeToMinutes(from);
    const b = timeToMinutes(to);
    const start = Math.min(a, b);
    const end = Math.max(a, b);

    for (const t of timeSlots) {
      const mins = timeToMinutes(t);
      if (mins >= start && mins <= end) {
        setSlot(day, t, makeAvailable);
      }
    }
  }, [setSlot]);

  const onCellPointerDown = useCallback((day: Day, time: TimeSlot, e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);

    // SHIFT = range select from last click (same day)
    if (e.shiftKey && lastClickedRef.current?.day === day) {
      const last = lastClickedRef.current.time;
      // Decide mode based on the current cell: if it's already selected, remove range, else add
      const isAvailable = availability[day]?.includes(time) ?? false;
      selectRange(day, last, time, !isAvailable);
      lastClickedRef.current = { day, time };
      return;
    }

    isPointerDownRef.current = true;
    touchedRef.current = new Set();

    const isAvailable = availability[day]?.includes(time) ?? false;
    dragModeRef.current = isAvailable ? 'remove' : 'add';

    const key = `${day}|${time}`;
    touchedRef.current.add(key);

    setSlot(day, time, dragModeRef.current === 'add');
    lastClickedRef.current = { day, time };
  }, [availability, selectRange, setSlot]);

  const onCellPointerEnter = useCallback((day: Day, time: TimeSlot) => {
    if (!isPointerDownRef.current || !dragModeRef.current) return;

    const key = `${day}|${time}`;
    if (touchedRef.current.has(key)) return;
    touchedRef.current.add(key);

    setSlot(day, time, dragModeRef.current === 'add');
  }, [setSlot]);

  const endDrag = useCallback(() => {
    isPointerDownRef.current = false;
    dragModeRef.current = null;
    touchedRef.current = new Set();
  }, []);

  useEffect(() => {
    const up = () => endDrag();
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [endDrag]);

  const copyDay = useCallback((fromDay: Day, toDay: Day) => {
    setAvailability(prev => {
      const next: AvailabilitySlots = { ...prev };
      const from = prev[fromDay] ? [...prev[fromDay]!] : [];
      if (from.length) next[toDay] = normalizeSlots(from);
      else delete next[toDay];
      return next;
    });
    showStatus(`Copied ${fromDay} → ${toDay}`);
  }, [showStatus]);

  const clearDay = useCallback((day: Day) => {
    setAvailability(prev => {
      const next: AvailabilitySlots = { ...prev };
      delete next[day];
      return next;
    });
  }, []);

  const applyPreset = useCallback((preset: 'weekdays' | 'weekends' | 'evenings' | 'mornings' | 'afternoons' | 'allDay' | 'clear') => {
    const newAvailability: AvailabilitySlots = {};

    const setMany = (day: Day, slots: TimeSlot[]) => {
      newAvailability[day] = normalizeSlots(slots);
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
      daysOfWeek.forEach(day => {
        setMany(day, ['18:00','18:30','19:00','19:30','20:00','20:30']);
      });
    }

    if (preset === 'mornings') {
      daysOfWeek.forEach(day => {
        setMany(day, ['06:00','06:30','07:00','07:30','08:00','08:30','09:00','09:30']);
      });
    }

    if (preset === 'afternoons') {
      daysOfWeek.forEach(day => {
        setMany(day, ['12:00','12:30','13:00','13:30','14:00','14:30','15:00','15:30','16:00','16:30']);
      });
    }

    if (preset === 'allDay') {
      daysOfWeek.forEach(day => {
        setMany(day, timeSlots as unknown as TimeSlot[]);
      });
    }

    if (preset === 'clear') {
      // leave empty
    }

    setAvailability(newAvailability);
    showStatus(
      preset === 'clear' ? 'Cleared all availability' : `Applied preset: ${preset}`
    );
  }, [showStatus]);

  const selectAll = useCallback(() => {
    const newAvailability: AvailabilitySlots = {};
    daysOfWeek.forEach(day => {
      newAvailability[day] = [...timeSlots] as TimeSlot[];
    });
    setAvailability(newAvailability);
    showStatus('Selected all time slots');
  }, [showStatus]);

  const selectBusinessHours = useCallback(() => {
    const newAvailability: AvailabilitySlots = {};
    const businessSlots = [
      '09:00','09:30','10:00','10:30','11:00','11:30',
      '12:00','12:30','13:00','13:30','14:00','14:30',
      '15:00','15:30','16:00','16:30','17:00'
    ] as TimeSlot[];
    
    (['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] as Day[]).forEach(day => {
      newAvailability[day] = businessSlots;
    });
    setAvailability(newAvailability);
    showStatus('Applied business hours (9 AM - 5 PM, Mon-Fri)');
  }, [showStatus]);

  const undo = useCallback(() => {
    if (historyIndex > 0) {
      setHistoryIndex(historyIndex - 1);
      setAvailability(history[historyIndex - 1]);
      showStatus('Undo');
    }
  }, [historyIndex, history, showStatus]);

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex(historyIndex + 1);
      setAvailability(history[historyIndex + 1]);
      showStatus('Redo');
    }
  }, [historyIndex, history, showStatus]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  // Scroll to top button
  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 400);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSave = async () => {
    const user = auth.currentUser;
    if (!user) return;

    setSaving(true);
    setStatusMsg(null);

    try {
      const timeRanges: AvailabilityRanges = {};

      for (const day of daysOfWeek) {
        const slots = availability[day];
        if (!slots || slots.length === 0) continue;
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

      showStatus('Availability saved ✅');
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
        <div className={styles.header}>
          <div className={styles.headerContent}>
            <h1>🕒 Set Your Availability</h1>
            <p>Loading your availability settings...</p>
          </div>
        </div>
        <div className={styles.container}>
          <div className={styles.loadingSkeleton}>
            <div className={styles.skeletonCard}></div>
            <div className={styles.skeletonCard}></div>
            <div className={styles.skeletonCard}></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page} onPointerLeave={endDrag}>
      <div className={styles.header}>
        <div className={styles.headerContent}>
          <h1>🕒 Set Your Availability</h1>
          <p>Manage your schedule and let clients book sessions with you</p>
        </div>
      </div>

      <div className={styles.container}>
        <div className={styles.infoCard}>
          <div className={styles.infoTop}>
            <span className={styles.infoTitle}>How to use</span>
            <span className={styles.infoPill}>{totalSelected} slots selected</span>
          </div>
          <p className={styles.infoText}>
            Click any cell to toggle availability. Drag across multiple cells for quick selection. Use <strong>Ctrl/Cmd+Z</strong> to undo.
          </p>
          <div className={styles.infoMeta}>
            <span>📍 Timezone: <strong>{timezone}</strong></span>
            {statusMsg && <span className={styles.statusMsg}>{statusMsg}</span>}
          </div>
        </div>

      <div className={styles.presets}>
        <h3>Quick Presets</h3>
        <div className={styles.presetButtons}>
          <button type="button" onClick={() => applyPreset('weekdays')}>📅 Weekdays</button>
          <button type="button" onClick={() => applyPreset('weekends')}>🌴 Weekends</button>
          <button type="button" onClick={() => applyPreset('mornings')}>☀️ Mornings</button>
          <button type="button" onClick={() => applyPreset('afternoons')}>🌤️ Afternoons</button>
          <button type="button" onClick={() => applyPreset('evenings')}>🌙 Evenings</button>
          <button type="button" onClick={selectBusinessHours}>💼 Business Hours</button>
          <button type="button" onClick={selectAll}>✅ Select All</button>
          <button type="button" onClick={undo} disabled={historyIndex <= 0} title="Undo (Ctrl+Z)">↩️ Undo</button>
          <button type="button" onClick={redo} disabled={historyIndex >= history.length - 1} title="Redo (Ctrl+Y)">↪️ Redo</button>
          <button type="button" className={styles.dangerBtn} onClick={() => applyPreset('clear')}>🗑️ Clear</button>
        </div>
      </div>

      {totalSelected > 0 && (
        <div className={styles.summarySection}>
          <h3>📊 Availability Summary</h3>
          <div className={styles.summaryGrid}>
            <div className={styles.summaryCard}>
              <div className={styles.summaryLabel}>Total Slots</div>
              <div className={styles.summaryValue}>{totalSelected}</div>
            </div>
            <div className={styles.summaryCard}>
              <div className={styles.summaryLabel}>Weekly Hours</div>
              <div className={styles.summaryValue}>{estimatedWeeklyHours.toFixed(1)}h</div>
            </div>
            <div className={styles.summaryCard}>
              <div className={styles.summaryLabel}>Potential Sessions</div>
              <div className={styles.summaryValue}>
                {Math.floor((totalSelected * SLOT_MINUTES) / sessionDuration)}
              </div>
            </div>
            <div className={styles.summaryCard}>
              <div className={styles.summaryLabel}>Days Available</div>
              <div className={styles.summaryValue}>{Object.keys(availability).length}</div>
            </div>
          </div>
          {peakHours.length > 0 && (
            <div className={styles.peakInfo}>
              <strong>⏰ Peak hours:</strong> {peakHours.map(h => `${h}:00`).join(', ')}
            </div>
          )}
        </div>
      )}

      <div className={styles.calendar} role="grid" aria-label="Weekly availability grid">
        <div className={styles.timeColumn}>
          <div className={styles.timeHeader}>Time</div>
          {timeSlots.map(time => (
            <div key={time} className={styles.timeSlot}>
              {time}
            </div>
          ))}
        </div>

        {daysOfWeek.map(day => (
          <div key={day} className={styles.dayColumn} role="rowgroup" aria-label={day}>
            <div className={`${styles.dayHeader} ${day === mostAvailableDay ? styles.mostAvailable : ''}`}>
              <span>{day} {day === mostAvailableDay && dayCounts[day] > 0 ? '⭐' : ''}</span>

              <div className={styles.dayActions}>
                <label className={styles.copyWrap}>
                  <span className={styles.srOnly}>Copy {day} to</span>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const v = e.target.value as Day | '';
                      if (!v) return;
                      copyDay(day, v);
                      e.currentTarget.value = '';
                    }}
                  >
                    <option value="" disabled>Copy to…</option>
                    {daysOfWeek.filter(d => d !== day).map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </label>

                <button type="button" onClick={() => clearDay(day)} className={styles.iconBtn} aria-label={`Clear ${day}`}>
                  ✕
                </button>
              </div>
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
                  {isAvailable && '✓'}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className={styles.settings}>
        <h3>Session Settings</h3>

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
            Session Duration
            <select
              value={sessionDuration}
              onChange={(e) => setSessionDuration(parseInt(e.target.value, 10))}
            >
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
              onChange={(e) => setMaxSessions(parseInt(e.target.value || '1', 10))}
            />
          </label>

          <label>
            Buffer Time
            <select value={bufferTime} onChange={(e) => setBufferTime(parseInt(e.target.value, 10))}>
              <option value={0}>No buffer</option>
              <option value={10}>10 minutes</option>
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
            </select>
            <small>Time between appointments for breaks</small>
          </label>
        </div>
      </div>

      <div className={styles.saveSection}>
        <button className={styles.saveBtn} onClick={handleSave} disabled={saving}>
          {saving ? '💾 Saving...' : '💾 Save Availability'}
        </button>
      </div>
      </div>

      {showScrollTop && (
        <button className={styles.scrollTopBtn} onClick={scrollToTop} aria-label="Scroll to top">
          ⬆️
        </button>
      )}
    </div>
  );
};

export default TherapistAvailability;
