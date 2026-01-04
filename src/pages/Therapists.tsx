import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import TherapistCard from '../components/TherapistCard';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/Therapists.module.scss';

type AvailabilityRange = { start: string; end: string };
type AvailabilityMap = Record<string, Array<string> | AvailabilityRange[]>;

type Therapist = {
  id: string;
  name?: string;
  specialization?: string;
  availability?: AvailabilityMap;
  rating?: number;
  reviewCount?: number;
  availabilityStatus?: 'available' | 'limited' | 'busy' | 'unavailable';
};

type Review = { therapistId: string; rating?: number };
type Appointment = { therapistId: string; date?: string; status?: string };

const DAY_NAMES: Record<number, string> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: 'Friday',
  6: 'Saturday',
};

function getTodayKey() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function timeToMinutes(t: string) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function countSlotsFromRanges(ranges: AvailabilityRange[], slotMinutes = 30) {
  let total = 0;
  for (const r of ranges) {
    const start = timeToMinutes(r.start);
    const end = timeToMinutes(r.end);
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) continue;
    total += Math.floor((end - start) / slotMinutes);
  }
  return total;
}

function getSlotsCountForDay(availability: AvailabilityMap | undefined, dayName: string) {
  if (!availability) return 0;
  const v = availability[dayName];
  if (!v) return 0;

  // Either ["09:00","09:30"...] or [{start,end}...]
  if (Array.isArray(v) && v.length > 0) {
    const first = v[0] as any;
    if (typeof first === 'string') return (v as string[]).length;
    if (typeof first === 'object' && first?.start && first?.end) {
      return countSlotsFromRanges(v as AvailabilityRange[]);
    }
  }
  return 0;
}

function hasAnyAvailability(availability: AvailabilityMap | undefined) {
  if (!availability) return false;
  return Object.keys(availability).some(day => getSlotsCountForDay(availability, day) > 0);
}

function calcAvailabilityStatus(opts: {
  availability?: AvailabilityMap;
  todayDayName: string;
  todayAppointmentsCount: number;
}) {
  const { availability, todayDayName, todayAppointmentsCount } = opts;

  if (!availability || !hasAnyAvailability(availability)) return 'unavailable' as const;

  const todaySlots = getSlotsCountForDay(availability, todayDayName);

  // No slots today? but maybe upcoming exists
  if (todaySlots === 0) {
    // check next 7 days
    const now = new Date();
    for (let i = 1; i <= 7; i++) {
      const d = new Date(now);
      d.setDate(d.getDate() + i);
      const name = DAY_NAMES[d.getDay()];
      if (getSlotsCountForDay(availability, name) > 0) return 'available' as const;
    }
    return 'unavailable' as const;
  }

  // Busy if appointments >= slots
  if (todayAppointmentsCount >= todaySlots) return 'busy' as const;

  // Limited if <30% slots remaining
  const remaining = todaySlots - todayAppointmentsCount;
  if (remaining / todaySlots < 0.3) return 'limited' as const;

  // check next 3 days for more availability
  let upcomingDays = 0;
  const now = new Date();
  for (let i = 1; i <= 3; i++) {
    const d = new Date(now);
    d.setDate(d.getDate() + i);
    const name = DAY_NAMES[d.getDay()];
    if (getSlotsCountForDay(availability, name) > 0) upcomingDays++;
  }

  return upcomingDays >= 2 ? ('available' as const) : ('limited' as const);
}

function chunk<T>(arr: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

const Therapists = () => {
  const [therapists, setTherapists] = useState<Therapist[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<'all' | 'available' | 'busy'>('all');
  const [loading, setLoading] = useState(true);

  const navigate = useNavigate();

  useEffect(() => {
    const fetchTherapists = async () => {
      setLoading(true);

      // 1) fetch therapists
      const snap = await getDocs(collection(db, 'therapists'));
      const base: Therapist[] = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));

      // 2) fetch TODAY appointments once, count per therapist
      const today = getTodayKey();
      const apptQuery = query(
        collection(db, 'appointments'),
        where('date', '==', today),
        where('status', 'in', ['confirmed', 'pending'])
      );
      const apptSnap = await getDocs(apptQuery);
      const apptCounts = new Map<string, number>();
      apptSnap.docs.forEach(d => {
        const a = d.data() as Appointment;
        if (!a.therapistId) return;
        apptCounts.set(a.therapistId, (apptCounts.get(a.therapistId) || 0) + 1);
      });

      // 3) fetch reviews in chunks of 10 therapistIds
      const ids = base.map(t => t.id);
      const ratings = new Map<string, { sum: number; count: number }>();

      for (const group of chunk(ids, 10)) {
        const reviewsQuery = query(collection(db, 'reviews'), where('therapistId', 'in', group));
        const reviewsSnap = await getDocs(reviewsQuery);
        reviewsSnap.docs.forEach(rdoc => {
          const r = rdoc.data() as Review;
          if (!r.therapistId) return;
          const val = ratings.get(r.therapistId) || { sum: 0, count: 0 };
          val.sum += r.rating || 0;
          val.count += 1;
          ratings.set(r.therapistId, val);
        });
      }

      // 4) decorate therapists
      const todayDayName = DAY_NAMES[new Date().getDay()];

      const enriched = base.map(t => {
        const rr = ratings.get(t.id);
        const rating = rr && rr.count > 0 ? rr.sum / rr.count : 0;
        const reviewCount = rr?.count || 0;

        const todayAppointmentsCount = apptCounts.get(t.id) || 0;
        const availabilityStatus = calcAvailabilityStatus({
          availability: t.availability,
          todayDayName,
          todayAppointmentsCount,
        });

        return { ...t, rating, reviewCount, availabilityStatus };
      });

      setTherapists(enriched);
      setLoading(false);
    };

    fetchTherapists().catch(err => {
      console.error(err);
      setLoading(false);
    });
  }, []);

  const filteredTherapists = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return therapists.filter(t => {
      const matchesSearch =
        (t.name || '').toLowerCase().includes(term) ||
        (t.specialization || '').toLowerCase().includes(term);

      const matchesAvailability =
        availabilityFilter === 'all' ||
        (availabilityFilter === 'available' &&
          (t.availabilityStatus === 'available' || t.availabilityStatus === 'limited')) ||
        (availabilityFilter === 'busy' && t.availabilityStatus === 'busy');

      return matchesSearch && matchesAvailability;
    });
  }, [therapists, searchTerm, availabilityFilter]);

  return (
    <div className={styles.therapistsPage}>
      <div className={styles.header}>
        <h1>Find a Therapist</h1>
        <p>Browse and book a session with professional therapists.</p>
      </div>

      <div className={styles.filters}>
        <input
          className={styles.searchInput}
          type="text"
          placeholder="Search by name or specialization..."
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
        />

        <div className={styles.availabilityFilter}>
          <label>Availability:</label>
          <select
            value={availabilityFilter}
            onChange={e => setAvailabilityFilter(e.target.value as any)}
            className={styles.filterSelect}
          >
            <option value="all">All Therapists</option>
            <option value="available">Available Now</option>
            <option value="busy">Currently Busy</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className={styles.loading}>
          <div className={styles.spinner}></div>
          <p>Finding available therapists...</p>
        </div>
      ) : filteredTherapists.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyIcon}>🔍</div>
          <h3>No therapists found</h3>
          <p>Try adjusting your search or availability filter.</p>
        </div>
      ) : (
        <div className={styles.grid}>
          {filteredTherapists.map(t => (
            <TherapistCard
              key={t.id}
              therapist={{
                id: t.id,
                name: t.name || 'Unknown Therapist',
                specialization: t.specialization,
                rating: t.rating,
                reviewCount: t.reviewCount,
              }}
              availabilityStatus={t.availabilityStatus}
              onClick={() => navigate(`/therapist/${t.id}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default Therapists;
