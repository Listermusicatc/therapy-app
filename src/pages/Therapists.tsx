import React, { useEffect, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import TherapistCard from '../components/TherapistCard';
import { useNavigate } from 'react-router-dom';
import styles from '../styles/Therapists.module.scss';

const Therapists = () => {
  const [therapists, setTherapists] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('all'); // 'all', 'available', 'busy'
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const fetchTherapists = async () => {
      const snapshot = await getDocs(collection(db, 'therapists'));
      const therapistsData = await Promise.all(
        snapshot.docs.map(async (docSnap) => {
          const therapist: any = { id: docSnap.id, ...docSnap.data() };

          // Fetch reviews for this therapist
          const reviewsQuery = query(
            collection(db, 'reviews'),
            where('therapistId', '==', docSnap.id)
          );
          const reviewsSnap = await getDocs(reviewsQuery);
          const reviews = reviewsSnap.docs.map(reviewDoc => reviewDoc.data());

          // Calculate average rating
          if (reviews.length > 0) {
            const totalRating = reviews.reduce((sum: number, review: any) => sum + (review.rating || 0), 0);
            therapist.rating = totalRating / reviews.length;
            therapist.reviewCount = reviews.length;
          } else {
            therapist.rating = 0;
            therapist.reviewCount = 0;
          }

          // Check availability for today and next few days
          therapist.availabilityStatus = await checkTherapistAvailability(therapist.id, therapist.availability);

          return therapist;
        })
      );

      setTherapists(therapistsData);
      setLoading(false);
    };
    fetchTherapists();
  }, []);

  const checkTherapistAvailability = async (therapistId: string, availability: any) => {
    // First check if therapist has any availability configured at all
    if (!availability || Object.keys(availability).length === 0) {
      return 'unavailable';
    }

    // Check if therapist has any time slots configured for any day
    const hasAnySlots = Object.values(availability).some((slots: any) =>
      Array.isArray(slots) && slots.length > 0
    );

    if (!hasAnySlots) {
      return 'unavailable';
    }

    const today = new Date();
    const todayString = today.toISOString().split('T')[0];
    const todayName = today.toLocaleDateString('en-US', { weekday: 'long' });

    // Check appointments for today
    const appointmentsQuery = query(
      collection(db, 'appointments'),
      where('therapistId', '==', therapistId),
      where('date', '==', todayString),
      where('status', 'in', ['confirmed', 'pending'])
    );

    const appointmentsSnap = await getDocs(appointmentsQuery);
    const todayAppointments = appointmentsSnap.docs.length;

    // Get today's available slots
    const todaySlots = availability[todayName] || [];

    // If no slots configured for today, check if they have slots for any upcoming days
    if (todaySlots.length === 0) {
      // Check next 7 days for any availability
      let hasUpcomingAvailability = false;
      for (let i = 1; i <= 7; i++) {
        const futureDate = new Date();
        futureDate.setDate(futureDate.getDate() + i);
        const dayName = futureDate.toLocaleDateString('en-US', { weekday: 'long' });
        const daySlots = availability[dayName] || [];
        if (daySlots.length > 0) {
          hasUpcomingAvailability = true;
          break;
        }
      }

      return hasUpcomingAvailability ? 'available' : 'unavailable';
    }

    // Therapist has slots for today - check current availability
    const totalSlotsToday = todaySlots.length;

    // If they have appointments equal to or exceeding their slots, they're busy
    if (todayAppointments >= totalSlotsToday) {
      return 'busy';
    }

    // If they have very few slots left (less than 30% available), mark as limited
    const availableSlotsToday = totalSlotsToday - todayAppointments;
    if (availableSlotsToday / totalSlotsToday < 0.3) {
      return 'limited';
    }

    // Check if they have availability in the next few days as well
    let upcomingDaysWithAvailability = 0;
    for (let i = 1; i <= 3; i++) {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + i);
      const dayName = futureDate.toLocaleDateString('en-US', { weekday: 'long' });
      const daySlots = availability[dayName] || [];
      if (daySlots.length > 0) {
        upcomingDaysWithAvailability++;
      }
    }

    // If they have good availability today and upcoming, they're available
    // If they only have today available, mark as limited
    return upcomingDaysWithAvailability >= 2 ? 'available' : 'limited';
  };

  const filteredTherapists = therapists.filter(t => {
    const matchesSearch = t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.specialization || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesAvailability = availabilityFilter === 'all' ||
      (availabilityFilter === 'available' && (t.availabilityStatus === 'available' || t.availabilityStatus === 'limited')) ||
      (availabilityFilter === 'busy' && t.availabilityStatus === 'busy');

    return matchesSearch && matchesAvailability;
  });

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
            onChange={e => setAvailabilityFilter(e.target.value)}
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
              therapist={t}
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
