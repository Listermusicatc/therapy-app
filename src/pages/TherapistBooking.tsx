import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { auth, db } from '../firebase';
import {
  collection,
  addDoc,
  serverTimestamp,
  doc,
  getDoc,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import styles from '../styles/TherapistBooking.module.scss';

type AvailabilityRange = { start: string; end: string };
type AvailabilityMap = Record<string, Array<string> | AvailabilityRange[]>;

type Therapist = {
  id: string;
  name: string;
  avatar?: string;
  specialization?: string;
  bio?: string;
  availability?: AvailabilityMap;
  sessionDuration?: number;
  sessionType?: string;
  sessionPrice?: number;
};

type Review = {
  rating?: number;
  review?: string;
  createdAt?: any;
};

type DaySlots = {
  date: Date;
  dayName: string;
  slots: string[];
};

const DAY_NAMES: Record<number, string> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

const toISODate = (d: Date) => d.toISOString().split('T')[0];

const timeToMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const expandRangesToSlots = (ranges: AvailabilityRange[]) => {
  const result: string[] = [];
  for (const r of ranges) {
    if (!r?.start || !r?.end) continue;

    const start = timeToMinutes(r.start);
    const end = timeToMinutes(r.end);
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) continue;

    for (let mins = start; mins < end; mins += 30) {
      const hh = String(Math.floor(mins / 60)).padStart(2, '0');
      const mm = String(mins % 60).padStart(2, '0');
      result.push(`${hh}:${mm}`);
    }
  }
  return result;
};

const normalizeDaySlotsToTimes = (daySlots: Array<string> | AvailabilityRange[]) => {
  if (!Array.isArray(daySlots) || daySlots.length === 0) return [];
  const first: any = daySlots[0];

  // Already string slots ["09:00","09:30"]
  if (typeof first === 'string') return (daySlots as string[]).slice().sort();

  // Ranges [{start,end}]
  if (typeof first === 'object' && first?.start && first?.end) {
    return expandRangesToSlots(daySlots as AvailabilityRange[]).slice().sort();
  }

  return [];
};

const TherapistBooking = () => {
  const { therapistId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<any | null>(null);

  const [therapist, setTherapist] = useState<Therapist | null>(null);
  const [ratings, setRatings] = useState<Review[]>([]);
  const [nextAvailableSlots, setNextAvailableSlots] = useState<DaySlots[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(true);

  // Selected slot (this replaces the date/time picker)
  const [selectedDate, setSelectedDate] = useState<string>(''); // YYYY-MM-DD
  const [selectedTime, setSelectedTime] = useState<string>(''); // HH:mm

  // Auth guard
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u) setUser(u);
      else navigate('/login');
    });
    return () => unsub();
  }, [navigate]);

  // Prefill from query params: /booking/:id?date=YYYY-MM-DD&time=HH:mm
  useEffect(() => {
    const qpDate = searchParams.get('date');
    const qpTime = searchParams.get('time');
    if (qpDate) setSelectedDate(qpDate);
    if (qpTime) setSelectedTime(qpTime);
  }, [searchParams]);

  // Fetch therapist
  useEffect(() => {
    if (!therapistId) return;

    const fetchTherapist = async () => {
      const therapistRef = doc(db, 'therapists', therapistId);
      const snap = await getDoc(therapistRef);
      if (snap.exists()) {
        const data = snap.data() as any;
        setTherapist({ id: snap.id, ...data });
      }
    };

    fetchTherapist().catch(console.error);
  }, [therapistId]);

  // Fetch ratings
  useEffect(() => {
    if (!therapist?.id) return;

    const fetchRatings = async () => {
      const reviewsQuery = query(
        collection(db, 'reviews'),
        where('therapistId', '==', therapist.id)
      );
      const snapshot = await getDocs(reviewsQuery);
      const docs = snapshot.docs.map((d) => d.data() as Review);
      setRatings(docs);
    };

    fetchRatings().catch(console.error);
  }, [therapist?.id]);

  // Safe rating stats
  const ratingStats = useMemo(() => {
    const count = ratings.length;
    if (!count) return { avg: 0, label: 'No ratings yet', count: 0 };
    const avg = ratings.reduce((sum, r) => sum + (r.rating || 0), 0) / count;
    return { avg, label: avg.toFixed(1), count };
  }, [ratings]);

  // Fetch next available slots (ONE query for booked appts across next 7 days)
  useEffect(() => {
    const fetchNextAvailableSlots = async () => {
      if (!therapist?.id) return;

      setSlotsLoading(true);

      const a = therapist.availability as AvailabilityMap | undefined;

      if (!a || Object.keys(a).length === 0) {
        setNextAvailableSlots([]);
        setSlotsLoading(false);
        return;
      }

      const hasAnyConfigured = Object.keys(a).some((day) => {
        const v = a[day];
        return Array.isArray(v) && v.length > 0;
      });

      if (!hasAnyConfigured) {
        setNextAvailableSlots([]);
        setSlotsLoading(false);
        return;
      }

      try {
        const today = new Date();
        const startDate = toISODate(today);
        const end = new Date(today);
        end.setDate(end.getDate() + 6);
        const endDate = toISODate(end);

        // Log availability for debugging
        console.log('Therapist availability:', a);
        console.log('Today is:', DAY_NAMES[today.getDay()]);

        // Simplified query: only filter by therapistId and status
        // Then filter date range in memory to avoid needing composite index
        const apptQ = query(
          collection(db, 'appointments'),
          where('therapistId', '==', therapist.id),
          where('status', 'in', ['confirmed', 'pending'])
        );

        const apptSnap = await getDocs(apptQ);

        // bookedByDate: date -> Set(time)
        const bookedByDate = new Map<string, Set<string>>();
        apptSnap.docs.forEach((d) => {
          const appt = d.data() as any;
          if (!appt.date || !appt.time) return;
          
          // Only include appointments within the 7-day window
          if (appt.date >= startDate && appt.date <= endDate) {
            if (!bookedByDate.has(appt.date)) bookedByDate.set(appt.date, new Set());
            bookedByDate.get(appt.date)!.add(appt.time);
          }
        });

        const results: DaySlots[] = [];

        for (let i = 0; i < 7; i++) {
          const checkDate = new Date(today);
          checkDate.setDate(today.getDate() + i);

          const dateStr = toISODate(checkDate);
          const dayName = DAY_NAMES[checkDate.getDay()];

          // Check if therapist has availability configured for this day
          const daySlotsRaw = a[dayName];
          
          console.log(`Checking ${dayName} (${dateStr}):`, daySlotsRaw);

          if (!daySlotsRaw || !Array.isArray(daySlotsRaw) || daySlotsRaw.length === 0) {
            console.log(`No availability for ${dayName}`);
            continue;
          }

          const allTimes = normalizeDaySlotsToTimes(daySlotsRaw as any);
          const booked = bookedByDate.get(dateStr) || new Set<string>();
          const free = allTimes.filter((t) => !booked.has(t));

          console.log(`${dayName}: ${allTimes.length} total slots, ${booked.size} booked, ${free.length} free`);

          if (free.length > 0) {
            results.push({
              date: checkDate,
              dayName: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : dayName,
              slots: free.slice(0, 14),
            });
          }

          // show full week of availability
          if (results.length >= 7) break;
        }

        console.log('Final results:', results);
        setNextAvailableSlots(results);

        // If user hasn't picked anything yet, auto-preselect first available
        if (!selectedDate && !selectedTime && results.length > 0 && results[0].slots.length > 0) {
          setSelectedDate(toISODate(results[0].date));
          setSelectedTime(results[0].slots[0]);
        }
      } catch (error) {
        console.error('Error fetching available slots:', error);
        setNextAvailableSlots([]);
      } finally {
        setSlotsLoading(false);
      }
    };

    fetchNextAvailableSlots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [therapist?.id, therapist?.availability]);

  const handlePickSlot = (d: Date, t: string) => {
    setSelectedDate(toISODate(d));
    setSelectedTime(t);
  };

  const handleBooking = async () => {
    if (!user) {
      alert('You must be logged in to book.');
      return;
    }

    if (!therapistId) {
      alert('Therapist not found.');
      return;
    }

    if (!selectedDate || !selectedTime) {
      alert('Please select an available slot.');
      return;
    }

    setLoading(true);

    try {
      await addDoc(collection(db, 'appointments'), {
        therapistId,
        userId: user.uid,
        date: selectedDate,
        time: selectedTime,
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      alert('Session booked successfully!');
      navigate('/dashboard');
    } catch (err) {
      console.error(err);
      alert('Booking failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!therapist) {
    return <div className={styles.loading}>Loading therapist information...</div>;
  }

  const selectedLabel = selectedDate && selectedTime
    ? `${selectedDate} • ${selectedTime}`
    : 'Pick a slot';

  return (
    <div className={styles.bookingPage}>
      <div className={styles.header}>
        <button className={styles.backBtn} onClick={() => navigate('/dashboard/find-therapists')}>
          ← Back to Therapists
        </button>
        <h1>Book a Session</h1>
      </div>

      <div className={styles.content}>
        {/* Therapist Profile */}
        <div className={styles.therapistProfile}>
          <div className={styles.profileHeader}>
            <img
              src={therapist.avatar || 'https://via.placeholder.com/150'}
              alt={therapist.name}
              className={styles.avatar}
              loading="lazy"
            />
            <div className={styles.headerInfo}>
              <h2>{therapist.name}</h2>
              <p className={styles.specialization}>{therapist.specialization}</p>

              <div className={styles.rating}>
                <span className={styles.stars}>{'⭐'.repeat(Math.round(ratingStats.avg))}</span>
                <span>
                  {ratingStats.label} ({ratingStats.count} reviews)
                </span>
              </div>
            </div>
          </div>

          <div className={styles.profileContent}>
            <div className={styles.bioSection}>
              <h3>About</h3>
              <p>{therapist.bio}</p>
            </div>

            <div className={styles.sessionInfo}>
              <h3>💼 Session Details</h3>

              {therapist.sessionDuration && (
                <div className={styles.detail}>
                  <span className={styles.label}>Duration:</span>
                  <span className={styles.value}>{therapist.sessionDuration} minutes</span>
                </div>
              )}

              {therapist.sessionType && (
                <div className={styles.detail}>
                  <span className={styles.label}>Format:</span>
                  <span className={styles.value}>{therapist.sessionType}</span>
                </div>
              )}

              {therapist.sessionPrice && (
                <div className={styles.detail}>
                  <span className={styles.label}>Price:</span>
                  <span className={styles.value}>${therapist.sessionPrice} per session</span>
                </div>
              )}

              {!therapist.sessionDuration && !therapist.sessionType && !therapist.sessionPrice && (
                <p className={styles.noDetails}>Session details not yet configured by therapist.</p>
              )}
            </div>

            {/* Slots-only booking */}
            <div className={styles.availabilitySection}>
              <h3>⚡ Pick Your Time</h3>

              {slotsLoading ? (
                <div className={styles.slotsLoading}>
                  <div className={styles.skeleton}></div>
                  <div className={styles.skeleton}></div>
                  <p>Loading available times...</p>
                </div>
              ) : nextAvailableSlots.length > 0 ? (
                <>
                  {/* Day picker */}
                  <div className={styles.dayPickerRow}>
                    {nextAvailableSlots.map((day, index) => {
                      const dayDateStr = toISODate(day.date);
                      const isSelectedDay = selectedDate === dayDateStr;
                      const dayMonthStr = new Date(dayDateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                      
                      return (
                        <button
                          key={index}
                          type="button"
                          className={`${styles.dayPicker} ${isSelectedDay ? styles.selectedDay : ''}`}
                          onClick={() => {
                            setSelectedDate(dayDateStr);
                            // Auto-select first available time for this day
                            setSelectedTime(day.slots[0]);
                          }}
                          title={day.dayName}
                        >
                          <div className={styles.dayPickerName}>{day.dayName}</div>
                          <div className={styles.dayPickerDate}>{dayMonthStr}</div>
                          <div className={styles.dayPickerCount}>{day.slots.length} times</div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Times for selected day */}
                  {nextAvailableSlots.length > 0 && (
                    <div className={styles.selectedDayTimes}>
                      {(() => {
                        const selectedDaySlots = nextAvailableSlots.find(d => toISODate(d.date) === selectedDate);
                        if (!selectedDaySlots) return null;

                        return (
                          <>
                            <h4 className={styles.timesHeading}>
                              Available times for <strong>{selectedDaySlots.dayName}</strong>
                            </h4>
                            <div className={styles.timesGrid}>
                              {selectedDaySlots.slots.map((slot) => {
                                const isSelected = selectedTime === slot;
                                return (
                                  <button
                                    key={slot}
                                    type="button"
                                    className={`${styles.timeSlot} ${isSelected ? styles.selectedSlot : ''}`}
                                    onClick={() => setSelectedTime(slot)}
                                    title={`Book ${selectedDaySlots.dayName} at ${slot}`}
                                  >
                                    {slot}
                                  </button>
                                );
                              })}
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}
                </>
              ) : !therapist.availability || Object.keys(therapist.availability).length === 0 ? (
                <p className={styles.noAvailability}>
                  ⚠️ This therapist hasn't set up their availability yet. Please check back later.
                </p>
              ) : (
                <p className={styles.noAvailability}>
                  📅 No available slots in the next 7 days. All times are currently booked.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Sticky confirm panel */}
        <div className={styles.bookingSection}>
          <h3>Confirm</h3>

          <div className={styles.confirmBox}>
            <div className={styles.confirmRow}>
              <span className={styles.confirmLabel}>Selected</span>
              <span className={styles.confirmValue}>{selectedLabel}</span>
            </div>

            <div className={styles.confirmRow}>
              <span className={styles.confirmLabel}>Therapist</span>
              <span className={styles.confirmValue}>{therapist.name}</span>
            </div>

            {therapist.sessionType && (
              <div className={styles.confirmRow}>
                <span className={styles.confirmLabel}>Type</span>
                <span className={styles.confirmValue}>{therapist.sessionType}</span>
              </div>
            )}

            {therapist.sessionDuration && (
              <div className={styles.confirmRow}>
                <span className={styles.confirmLabel}>Duration</span>
                <span className={styles.confirmValue}>{therapist.sessionDuration} min</span>
              </div>
            )}

            {therapist.sessionPrice && (
              <div className={styles.confirmRow}>
                <span className={styles.confirmLabel}>Price</span>
                <span className={styles.confirmValue}>${therapist.sessionPrice}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={loading || !selectedDate || !selectedTime}
            className={styles.bookBtn}
            onClick={handleBooking}
          >
            {loading ? 'Booking...' : 'Confirm Booking'}
          </button>

          <p className={styles.disclaimer}>
            Your booking will be created as <strong>pending</strong> until the therapist confirms.
          </p>
        </div>
      </div>
    </div>
  );
};

export default TherapistBooking;
