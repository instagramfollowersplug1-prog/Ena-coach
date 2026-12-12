import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import {
  Bus,
  CalendarDays,
  ShieldCheck,
  Plus,
  LogOut,
  MessageCircle,
  Ticket,
  RefreshCw,
  BarChart3,
  Armchair,
} from 'lucide-react';

const money = (n) => `KSh ${Number(n || 0).toLocaleString('en-KE')}`;
const today = new Date().toISOString().slice(0, 10);
const seatLabel = (n) => String(n).padStart(2, '0');

export default function App() {
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [mpesaAttempts, setMpesaAttempts] = useState(0);
  const [mpesaErrorPopup, setMpesaErrorPopup] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [session, setSession] = useState(null);
  const [showLogin, setShowLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [booking, setBooking] = useState({
    trip_id: '',
    travel_date: today,
    departure_time: '',
    passenger_name: '',
    phone: '+254',
    email: '',
    mpesa_phone: '+254',
  });
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [occupiedSeats, setOccupiedSeats] = useState([]);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState('trips');
  const [newTrip, setNewTrip] = useState({
    origin: '',
    destination: '',
    departure_time: '',
    price: '',
    bus_name: '',
    total_seats: 45,
    travel_days: 'Daily',
  });
  const [bookings, setBookings] = useState([]);
  const [tracking, setTracking] = useState({ ref: '', phone: '' });
  const [tracked, setTracked] = useState(null);
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [reportBookings, setReportBookings] = useState([]);

  async function loadTrips() {
    if (!supabase) {
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from('trips')
      .select('*')
      .eq('is_active', true)
      .order('origin');
    if (error) setNotice(error.message);
    else setTrips(data || []);
    setLoading(false);
  }

  async function checkAdmin(s) {
    if (!s || !supabase) {
      setAdmin(false);
      return;
    }
    const { data } = await supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', s.user.id)
      .maybeSingle();
    setAdmin(!!data);
  }

  useEffect(() => {
    loadTrips();
    if (supabase) {
      supabase.auth.getSession().then(({ data }) => {
        setSession(data.session);
        checkAdmin(data.session);
      });
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_e, s) => {
        setSession(s);
        checkAdmin(s);
      });
      return () => subscription.unsubscribe();
    }
  }, []);

  useEffect(() => {
    if (trips.length && !booking.trip_id) {
      setBooking((b) => ({
        ...b,
        trip_id: trips[0].id,
        departure_time: trips[0].departure_time,
      }));
    }
  }, [trips]);

  useEffect(() => {
    if (!mpesaErrorPopup) return;
    const timer = setTimeout(() => setMpesaErrorPopup(false), 3500);
    return () => clearTimeout(timer);
  }, [mpesaErrorPopup]);

  function tryMpesaPrompt() {
    if (!/^\+254[17]\d{8}$/.test(booking.mpesa_phone.trim())) {
      setNotice('Enter a valid Safaricom number in +254 format first.');
      return;
    }
    const next = mpesaAttempts + 1;
    setMpesaAttempts(next);
    setNotice(
      'M-Pesa prompt attempt ' + next + ' of 2. No STK Push has been sent.'
    );
    if (next >= 2) {
      setNotice('');
      setMpesaErrorPopup(true);
      setMpesaAttempts(0);
    }
  }

  const selected = trips.find((t) => t.id === booking.trip_id);
  const total = Number(selected?.price || 0) * selectedSeats.length;

  async function loadOccupiedSeats() {
    if (!supabase || !selected || !booking.travel_date) {
      setOccupiedSeats([]);
      return;
    }
    const { data, error } = await supabase.rpc('get_ena_booked_seats', {
      p_trip_id: selected.id,
      p_travel_date: booking.travel_date,
    });
    if (error) {
      setNotice(error.message);
      return;
    }
    setOccupiedSeats(data || []);
    setSelectedSeats([]);
  }

  useEffect(() => {
    loadOccupiedSeats();
  }, [booking.trip_id, booking.travel_date]);

  async function submitBooking(e) {
    e.preventDefault();
    if (!supabase) {
      setNotice(
        'Website database is not connected yet. Add the Supabase environment variables in Vercel.'
      );
      return;
    }
    if (!selected) {
      setNotice('Please choose a trip.');
      return;
    }
    if (!selectedSeats.length) {
      setNotice('Please select at least one available seat.');
      return;
    }
    if (
      !/^\+254[17]\d{8}$/.test(booking.phone.trim()) ||
      !/^\+254[17]\d{8}$/.test(booking.mpesa_phone.trim())
    ) {
      setNotice('Enter valid Kenyan phone numbers in +254 format.');
      return;
    }
    setSaving(true);
    setNotice('');
    const { data, error } = await supabase.rpc('create_ena_booking', {
      p_trip_id: selected.id,
      p_travel_date: booking.travel_date,
      p_departure_time: selected.departure_time,
      p_passenger_name: booking.passenger_name.trim(),
      p_phone: booking.phone.trim(),
      p_email: booking.email.trim() || null,
      p_mpesa_phone: booking.mpesa_phone.trim(),
      p_seat_numbers: selectedSeats,
      p_total_amount: total,
    });
    setSaving(false);
    if (error) {
      setNotice(
        error.message.includes('SEAT_TAKEN')
          ? 'One or more selected seats were just booked. Please choose again.'
          : error.message
      );
      loadOccupiedSeats();
      return;
    }
    const ref = typeof data === 'string' ? data : data?.booking_ref;
    setNotice(
      `Booking received! Reference: ${ref}. Keep this reference to check your booking. M-Pesa prompt is for formality only; no payment was initiated.`
    );
    setBooking((b) => ({
      ...b,
      passenger_name: '',
      phone: '+254',
      email: '',
      mpesa_phone: '+254',
    }));
    setSelectedSeats([]);
    loadOccupiedSeats();
    if (booking.phone && supabase.functions?.invoke) {
      supabase.functions
        .invoke('send-booking-sms', {
          body: {
            phone: booking.phone,
            booking_ref: ref,
            passenger_name: booking.passenger_name,
            origin: selected.origin,
            destination: selected.destination,
            travel_date: booking.travel_date,
          },
        })
        .catch(() => {});
    }
  }

  async function trackBooking(e) {
    e.preventDefault();
    if (!supabase) return setNotice('Connect Supabase before tracking bookings.');
    setTrackingBusy(true);
    setTracked(null);
    const { data, error } = await supabase.rpc('track_ena_booking', {
      p_booking_ref: tracking.ref.trim().toUpperCase(),
      p_phone: tracking.phone.trim(),
    });
    setTrackingBusy(false);
    if (error || !data?.length) {
      setNotice('No booking matched that reference and phone number.');
      return;
    }
    setTracked(data[0]);
  }

  async function login(e) {
    e.preventDefault();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) setNotice(error.message);
    else {
      setShowLogin(false);
      setPassword('');
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    setAdmin(false);
    setSession(null);
  }

  async function loadBookings() {
    const { data, error } = await supabase
      .from('bookings')
      .select('*, trips(origin,destination,bus_name)')
      .order('created_at', { ascending: false })
      .limit(1000);
    if (error) setNotice(error.message);
    else setBookings(data || []);
  }

  useEffect(() => {
    if (admin && (tab === 'bookings' || tab === 'reports')) loadBookings();
  }, [admin, tab]);

  async function addTrip(e) {
    e.preventDefault();
    const row = {
      ...newTrip,
      price: Number(newTrip.price),
      total_seats: Number(newTrip.total_seats),
      is_active: true,
    };
    const { error } = await supabase.from('trips').insert(row);
    if (error) setNotice(error.message);
    else {
      setNotice('Trip added successfully.');
      setNewTrip({
        origin: '',
        destination: '',
        departure_time: '',
        price: '',
        bus_name: '',
        total_seats: 45,
        travel_days: 'Daily',
      });
      loadTrips();
    }
  }

  async function changePrice(id, price) {
    const { error } = await supabase
      .from('trips')
      .update({ price: Number(price) })
      .eq('id', id);
    if (error) setNotice(error.message);
    else {
      setNotice('Price updated.');
      loadTrips();
    }
  }

  async function setBookingStatus(id, status) {
    const { error } = await supabase
      .from('bookings')
      .update({ status })
      .eq('id', id);
    if (error) setNotice(error.message);
    else loadBookings();
  }

  const report = useMemo(() => {
    const day = reportBookings.filter(
      (b) => b.created_at?.slice(0, 10) === today
    );
    const month = reportBookings.filter(
      (b) => b.created_at?.slice(0, 7) === today.slice(0, 7)
    );
    const sum = (a) =>
      a
        .filter((b) => b.status !== 'cancelled')
        .reduce((n, b) => n + Number(b.total_amount || 0), 0);
    return {
      day,
      month,
      dayTotal: sum(day),
      monthTotal: sum(month),
      confirmed: reportBookings.filter((b) => b.status === 'confirmed').length,
      pending: reportBookings.filter((b) => b.status === 'pending').length,
    };
  }, [reportBookings]);

  const whatsapp = 'https://wa.me';

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#">
          <span className="logo">
            <Bus size={25} />
          </span>
