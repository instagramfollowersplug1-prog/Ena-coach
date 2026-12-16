import React, {useEffect, useMemo, useState} from 'react';
import './style.css';
import {supabase} from './supabase';
import {Bus, CalendarDays, ShieldCheck, Plus, LogOut, MessageCircle, Ticket, RefreshCw, BarChart3, Armchair} from 'lucide-react';

const money = n => `KSh ${Number(n || 0).toLocaleString('en-KE')}`;
const today = new Date().toISOString().slice(0, 10);
const seatLabel = n => String(n).padStart(2, '0');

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
    mpesa_phone: '+254'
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
    travel_days: 'Daily'
  });
  const [bookings, setBookings] = useState([]);
  const [tracking, setTracking] = useState({ref: '', phone: ''});
  const [tracked, setTracked] = useState(null);
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [reportBookings, setReportBookings] = useState([]);

  const whatsapp = 'https://wa.me/254735304858';

  async function loadTrips() {
    if (!supabase) {
      setLoading(false);
      return;
    }
    const {data, error} = await supabase
      .from('trips')
      .select('*')
      .eq('is_active', true)
      .order('origin');

    if (error) setNotice(error.message);
    else setTrips(data || []);
    setLoading(false);
  }

  async function checkAdmin(currentSession) {
    if (!currentSession || !supabase) {
      setAdmin(false);
      return;
    }
    const {data} = await supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', currentSession.user.id)
      .maybeSingle();
    setAdmin(!!data);
  }

  useEffect(() => {
    loadTrips();

    if (supabase) {
      supabase.auth.getSession().then(({data}) => {
        setSession(data.session);
        checkAdmin(data.session);
      });

      const {data: {subscription}} = supabase.auth.onAuthStateChange((_event, currentSession) => {
        setSession(currentSession);
        checkAdmin(currentSession);
      });

      return () => subscription.unsubscribe();
    }
  }, []);

  useEffect(() => {
    if (trips.length && !booking.trip_id) {
      setBooking(current => ({
        ...current,
        trip_id: trips[0].id,
        departure_time: trips[0].departure_time
      }));
    }
  }, [trips, booking.trip_id]);

  useEffect(() => {
    if (!mpesaErrorPopup) return undefined;
    const timer = setTimeout(() => setMpesaErrorPopup(false), 3500);
    return () => clearTimeout(timer);
  }, [mpesaErrorPopup]);

  function tryMpesaPrompt() {
    if (!/^\+254[17]\d{8}$/.test(booking.mpesa_phone.trim())) {
      setNotice('Enter a valid Kenyan mobile number in +254 format first.');
      return;
    }

    const nextAttempt = mpesaAttempts + 1;
    setMpesaAttempts(nextAttempt);
    setNotice(`M-Pesa prompt attempt ${nextAttempt} of 2. No payment request has been sent.`);

    if (nextAttempt >= 2) {
      setNotice('');
      setMpesaErrorPopup(true);
      setMpesaAttempts(0);
    }
  }

  const selected = trips.find(trip => trip.id === booking.trip_id);
  const total = Number(selected?.price || 0) * selectedSeats.length;

  async function loadOccupiedSeats() {
    if (!supabase || !selected || !booking.travel_date) {
      setOccupiedSeats([]);
      return;
    }

    const {data, error} = await supabase.rpc('get_ena_booked_seats', {
      p_trip_id: selected.id,
      p_travel_date: booking.travel_date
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

  async function submitBooking(event) {
    event.preventDefault();

    if (!supabase) {
      setNotice('Website database is not connected yet. Add the Supabase environment variables in Vercel.');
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

    const {data, error} = await supabase.rpc('create_ena_booking', {
      p_trip_id: selected.id,
      p_travel_date: booking.travel_date,
      p_departure_time: selected.departure_time,
      p_passenger_name: booking.passenger_name.trim(),
      p_phone: booking.phone.trim(),
      p_email: booking.email.trim() || null,
      p_mpesa_phone: booking.mpesa_phone.trim(),
      p_seat_numbers: selectedSeats,
      p_total_amount: total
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
    setNotice(`Booking received! Reference: ${ref}. Keep this reference to check your booking. No payment was initiated through this demo.`);

    setBooking(current => ({
      ...current,
      passenger_name: '',
      phone: '+254',
      email: '',
      mpesa_phone: '+254'
    }));
    setSelectedSeats([]);
    loadOccupiedSeats();

    if (booking.phone && supabase.functions?.invoke) {
      supabase.functions.invoke('send-booking-sms', {
        body: {
          phone: booking.phone,
          booking_ref: ref,
          passenger_name: booking.passenger_name,
          origin: selected.origin,
          destination: selected.destination,
          travel_date: booking.travel_date
        }
      }).catch(() => {});
    }
  }

  async function trackBooking(event) {
    event.preventDefault();

    if (!supabase) {
      setNotice('Connect Supabase before tracking bookings.');
      return;
    }

    setTrackingBusy(true);
    setTracked(null);

    const {data, error} = await supabase.rpc('track_ena_booking', {
      p_booking_ref: tracking.ref.trim().toUpperCase(),
      p_phone: tracking.phone.trim()
    });

    setTrackingBusy(false);

    if (error || !data?.length) {
      setNotice('No booking matched that reference and phone number.');
      return;
    }
    setTracked(data[0]);
  }

  async function login(event) {
    event.preventDefault();
    const {error} = await supabase.auth.signInWithPassword({email, password});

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
    const {data, error} = await supabase
      .from('bookings')
      .select('*, trips(origin,destination,bus_name)')
      .order('created_at', {ascending: false})
      .limit(1000);

    if (error) setNotice(error.message);
    else {
      setBookings(data || []);
      setReportBookings(data || []);
    }
  }

  useEffect(() => {
    if (admin && (tab === 'bookings' || tab === 'reports')) loadBookings();
  }, [admin, tab]);

  async function addTrip(event) {
    event.preventDefault();

    const row = {
      ...newTrip,
      price: Number(newTrip.price),
      total_seats: Number(newTrip.total_seats),
      is_active: true
    };

    const {error} = await supabase.from('trips').insert(row);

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
        travel_days: 'Daily'
      });
      loadTrips();
    }
  }

  async function changePrice(id, price) {
    const {error} = await supabase
      .from('trips')
      .update({price: Number(price)})
      .eq('id', id);

    if (error) setNotice(error.message);
    else {
      setNotice('Price updated.');
      loadTrips();
    }
  }

  async function setBookingStatus(id, status) {
    const {error} = await supabase.from('bookings').update({status}).eq('id', id);
    if (error) setNotice(error.message);
    else loadBookings();
  }

  const report = useMemo(() => {
    const day = reportBookings.filter(item => item.created_at?.slice(0, 10) === today);
    const month = reportBookings.filter(item => item.created_at?.slice(0, 7) === today.slice(0, 7));
    const sum = items => items
      .filter(item => item.status !== 'cancelled')
      .reduce((amount, item) => amount + Number(item.total_amount || 0), 0);

    return {
      day,
      month,
      dayTotal: sum(day),
      monthTotal: sum(month),
      confirmed: reportBookings.filter(item => item.status === 'confirmed').length,
      pending: reportBookings.filter(item => item.status === 'pending').length
    };
  }, [reportBookings]);

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#">
          <span className="logo"><Bus size={25}/></span>
          <span>ENA <b>COACH</b><small>Travel with confidence</small></span>
        </a>
        <nav>
          <a href="#routes">Routes</a>
          <a href="#book">Book a seat</a>
          <a href="#track">My booking</a>
          <button className="admin-link" onClick={() => setShowLogin(true)}>
            <ShieldCheck size={16}/> Admin
          </button>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-inner">
          <span className="eyebrow">YOUR JOURNEY STARTS HERE</span>
          <h1>Go further.<br/><em>Travel better.</em></h1>
          <p>Book your seat with Ena Coach and enjoy a comfortable, reliable journey.</p>
          {/* Plain text CTA: avoids the corrupted arrow character. */}
          <a className="cta" href="#book">Book your ticket</a>
        </div>
        <div className="hero-art">
          <div className="sun"></div>
          <div className="road"></div>
          <div className="hero-bus"><Bus size={110}/></div>
          <span className="art-label">SAFE • COMFORTABLE • RELIABLE</span>
        </div>
      </section>

      {!supabase && (
        <div className="alert warning">
          Supabase connection is not configured yet. Add your Vercel environment variables after uploading the project.
        </div>
      )}

      {notice && (
        <div className="alert" role="status">
          {notice}
          <button onClick={() => setNotice('')}>×</button>
        </div>
      )}

      <main>
        <section className="section" id="routes">
          <div className="section-head">
            <div>
              <span className="eyebrow dark">WHERE WOULD YOU LIKE TO GO?</span>
              <h2>Popular departures</h2>
            </div>
            <button className="refresh" onClick={loadTrips}><RefreshCw size={16}/> Refresh</button>
          </div>

          {loading ? (
            <p>Loading routes…</p>
          ) : trips.length === 0 ? (
            <div className="empty">
              <Bus size={30}/>
              <b>Routes coming soon</b>
              <span>Our available trips will appear here.</span>
            </div>
          ) : (
            <div className="route-grid">
              {trips.map(trip => (
                <article className="route-card" key={trip.id}>
                  <div className="route-icon"><Bus/></div>
                  {/* Use the word "to", never an arrow glyph, between route names. */}
                  <div className="route-line">
                    <b>{trip.origin}</b>
                    <span>to</span>
                    <b>{trip.destination}</b>
                  </div>
                  <div className="route-meta">
                    <span><CalendarDays size={14}/>{trip.travel_days || 'Daily'}</span>
                    <span>{trip.departure_time}</span>
                  </div>
                  <div className="route-bottom">
                    <strong>{money(trip.price)}</strong>
                    <button onClick={() => {
                      setBooking(current => ({
                        ...current,
                        trip_id: trip.id,
                        departure_time: trip.departure_time
                      }));
                      document.getElementById('book')?.scrollIntoView({behavior: 'smooth'});
                    }}>
                      Book now
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="booking-section" id="book">
          <div className="booking-copy">
            <span className="eyebrow">QUICK & EASY BOOKING</span>
            <h2>Reserve your<br/>seat today.</h2>
            <p>Choose your route, select your seats, enter passenger details and submit. No account is required.</p>
            <div className="trust">
              <span><ShieldCheck/> Secure booking</span>
              <span><Ticket/> E-ticket details</span>
            </div>
          </div>

          <form className="booking-form" onSubmit={submitBooking}>
            <h3>Book your journey</h3>

            <label>
              Route
              <select
                required
                value={booking.trip_id}
                onChange={event => {
                  const trip = trips.find(item => item.id === event.target.value);
                  setBooking(current => ({
                    ...current,
                    trip_id: event.target.value,
                    departure_time: trip?.departure_time || ''
                  }));
                }}
              >
                <option value="">Choose a route</option>
                {trips.map(trip => (
                  <option value={trip.id} key={trip.id}>
                    {trip.origin} to {trip.destination} · {trip.departure_time} · {money(trip.price)}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Travel date
              <input
                type="date"
                min={today}
                required
                value={booking.travel_date}
                onChange={event => setBooking(current => ({...current, travel_date: event.target.value}))}
              />
            </label>

            <div className="seat-picker">
              <div className="seat-heading">
                <b><Armchair size={17}/> Choose your seats</b>
                <small>{selectedSeats.length} selected · {occupiedSeats.length} booked</small>
              </div>
              <div className="seat-legend">
                <span><i className="seat available"/> Available</span>
                <span><i className="seat chosen"/> Selected</span>
                <span><i className="seat taken"/> Booked</span>
              </div>
              <div className="seat-grid">
                {Array.from({length: Number(selected?.total_seats || 45)}, (_, index) => String(index + 1)).map(number => {
                  const taken = occupiedSeats.includes(number);
                  const chosen = selectedSeats.includes(number);

                  return (
                    <button
                      type="button"
                      key={number}
                      disabled={taken}
                      aria-pressed={chosen}
                      className={`seat ${taken ? 'taken' : chosen ? 'chosen' : 'available'}`}
                      onClick={() => setSelectedSeats(current => (
                        chosen
                          ? current.filter(item => item !== number)
                          : current.length < 10 ? [...current, number] : current
                      ))}
                    >
                      {seatLabel(number)}
                    </button>
                  );
                })}
              </div>
              <small className="fine">Select up to 10 seats. Availability is checked again when you submit.</small>
            </div>

            <div className="two">
              <label>
                Passenger full name
                <input
                  required
                  value={booking.passenger_name}
                  onChange={event => setBooking(current => ({...current, passenger_name: event.target.value}))}
                  placeholder="Full name"
                />
              </label>
              <label>
                Phone number
                <input
                  required
                  value={booking.phone}
                  onChange={event => setBooking(current => ({...current, phone: event.target.value}))}
                  placeholder="+2547..."
                />
              </label>
            </div>

            <label>
              Email for ticket (optional)
              <input
                type="email"
                value={booking.email}
                onChange={event => setBooking(current => ({...current, email: event.target.value}))}
                placeholder="you@example.com"
              />
            </label>

            <label>
              M-Pesa phone number
              <input
                required
                value={booking.mpesa_phone}
                onChange={event => setBooking(current => ({...current, mpesa_phone: event.target.value}))}
                placeholder="+2547..."
              />
              <small className="fine">Tap Pay with M-Pesa to try twice. No real payment request or charge will be made.</small>
            </label>

            <div className="total">
              <span>Estimated total ({selectedSeats.length} seat(s))</span>
              <b>{money(total)}</b>
            </div>

            <button type="button" className="prompt-button" onClick={tryMpesaPrompt}>
              Pay with M-Pesa
            </button>

            {/* Manual payment opens the same WhatsApp contact supplied by the owner. */}
            <a
              className="prompt-button manual-pay-button"
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={17}/> Pay Manually
            </a>

            <button className="submit" disabled={saving || !trips.length}>
              {saving ? 'Submitting…' : 'Continue with booking'}
            </button>
            <p className="fine">Your booking is recorded as pending. Keep your booking reference for tracking.</p>
          </form>
        </section>

        <section className="section tracking-section" id="track">
          <div className="section-head">
            <div>
              <span className="eyebrow dark">BOOKING INFORMATION</span>
              <h2>Track your booking</h2>
            </div>
            <Ticket/>
          </div>

          <form className="track-form" onSubmit={trackBooking}>
            <label>
              Booking reference
              <input
                required
                value={tracking.ref}
                onChange={event => setTracking(current => ({...current, ref: event.target.value}))}
                placeholder="ENA-XXXXXXXX"
              />
            </label>
            <label>
              Phone number used for booking
              <input
                required
                value={tracking.phone}
                onChange={event => setTracking(current => ({...current, phone: event.target.value}))}
                placeholder="+2547..."
              />
            </label>
            <button className="submit" disabled={trackingBusy}>
              {trackingBusy ? 'Checking…' : 'Check booking'}
            </button>
          </form>

          {tracked && (
            <div className="tracking-result">
              <b>{tracked.booking_ref}</b>
              <span>{tracked.origin} to {tracked.destination}</span>
              <span>Travel date: {tracked.travel_date} · Seats: {(tracked.seat_numbers || []).join(', ')}</span>
              <strong className={`status ${tracked.status}`}>{tracked.status}</strong>
            </div>
          )}
        </section>

        {admin && (
          <section className="admin-panel">
            <div className="admin-head">
              <div>
                <span className="eyebrow dark">MANAGEMENT</span>
                <h2>Admin dashboard</h2>
              </div>
              <button className="outline" onClick={logout}><LogOut size={15}/> Sign out</button>
            </div>

            <div className="tabs">
              <button className={tab === 'trips' ? 'active' : ''} onClick={() => setTab('trips')}>Manage trips & prices</button>
              <button className={tab === 'bookings' ? 'active' : ''} onClick={() => setTab('bookings')}>Bookings</button>
              <button className={tab === 'reports' ? 'active' : ''} onClick={() => setTab('reports')}><BarChart3 size={14}/> Reports</button>
            </div>

            {tab === 'trips' ? (
              <>
                <form className="trip-form" onSubmit={addTrip}>
                  <h3><Plus size={18}/> Add departure</h3>
                  <div className="two">
                    <label>From<input required value={newTrip.origin} onChange={event => setNewTrip(current => ({...current, origin: event.target.value}))}/></label>
                    <label>To<input required value={newTrip.destination} onChange={event => setNewTrip(current => ({...current, destination: event.target.value}))}/></label>
                  </div>
                  <div className="two">
                    <label>Departure time<input required type="time" value={newTrip.departure_time} onChange={event => setNewTrip(current => ({...current, departure_time: event.target.value}))}/></label>
                    <label>Price (KSh)<input required type="number" min="0" value={newTrip.price} onChange={event => setNewTrip(current => ({...current, price: event.target.value}))}/></label>
                  </div>
                  <div className="two">
                    <label>Bus name / number<input value={newTrip.bus_name} onChange={event => setNewTrip(current => ({...current, bus_name: event.target.value}))}/></label>
                    <label>Total seats<input type="number" min="1" value={newTrip.total_seats} onChange={event => setNewTrip(current => ({...current, total_seats: event.target.value}))}/></label>
                  </div>
                  <label>Travel days<input value={newTrip.travel_days} onChange={event => setNewTrip(current => ({...current, travel_days: event.target.value}))} placeholder="Daily or Mon, Wed, Fri"/></label>
                  <button className="submit">Add trip</button>
                </form>

                <h3>Existing departures</h3>
                {trips.map(trip => (
                  <div className="manage-row" key={trip.id}>
                    <span>
                      <b>{trip.origin} to {trip.destination}</b>
                      <small>{trip.departure_time} · {trip.bus_name || 'Bus not set'}</small>
                    </span>
                    <label>
                      Price
                      <input
                        type="number"
                        defaultValue={trip.price}
                        onBlur={event => {
                          if (Number(event.target.value) !== Number(trip.price)) {
                            changePrice(trip.id, event.target.value);
                          }
                        }}
                      />
                    </label>
                  </div>
                ))}
              </>
            ) : tab === 'bookings' ? (
              <>
              <p className="fine">For manual payments, verify that the money has reached Ena Coach before selecting Confirm Payment. Confirmed bookings reserve their seats; cancelled bookings release them.</p>
              <div className="booking-list">
                {bookings.length === 0 ? <p>No bookings found.</p> : bookings.map(item => (
                  <article key={item.id}>
                    <div>
                      <b>{item.passenger_name}</b>
                      <small>{item.trips?.origin} to {item.trips?.destination} · {item.travel_date} · Seats: {(item.seat_numbers || []).join(', ')}</small>
                      <small>{item.phone} · {item.booking_ref}</small>
                    </div>
                    <div className="booking-admin-actions">
                      <b>{money(item.total_amount)}</b>
                      <strong className={`status ${item.status}`}>{item.status}</strong>
                      {item.status === 'pending' && (
                        <button
                          type="button"
                          className="submit"
                          onClick={() => setBookingStatus(item.id, 'confirmed')}
                        >
                          Confirm Payment
                        </button>
                      )}
                      {item.status !== 'cancelled' && (
                        <button
                          type="button"
                          className="outline"
                          onClick={() => setBookingStatus(item.id, 'cancelled')}
                        >
                          Cancel Booking
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              </>
            ) : (
              <div className="reports">
                <div className="report-grid">
                  <article><small>Today's bookings</small><b>{report.day.length}</b><strong>{money(report.dayTotal)}</strong></article>
                  <article><small>This month's bookings</small><b>{report.month.length}</b><strong>{money(report.monthTotal)}</strong></article>
                  <article><small>Confirmed</small><b>{report.confirmed}</b></article>
                  <article><small>Pending</small><b>{report.pending}</b></article>
                </div>
                <p className="fine">Reports use the latest 1,000 bookings loaded from the database. Cancelled bookings are excluded from revenue totals.</p>
              </div>
            )}
          </section>
        )}
      </main>

      <footer>
        <div className="footer-brand"><Bus/> ENA COACH</div>
        <span>Reliable journeys. Better experiences.</span>
        <a href={whatsapp} target="_blank" rel="noreferrer"><MessageCircle size={17}/> Chat with us on WhatsApp</a>
        <small>© {new Date().getFullYear()} Ena Coach. All rights reserved.</small>
      </footer>

      {mpesaErrorPopup && (
        <div className="mpesa-error-toast" role="alert" aria-live="assertive">
          <span className="mpesa-error-icon">!</span>
          <span>
            <b>Error, try manual payment.</b>
            <small>M-Pesa prompt could not be completed.</small>
          </span>
          <button type="button" aria-label="Close" onClick={() => setMpesaErrorPopup(false)}>×</button>
        </div>
      )}

      {showLogin && (
        <div className="modal-backdrop" onClick={() => setShowLogin(false)}>
          <form className="login-modal" onSubmit={login} onClick={event => event.stopPropagation()}>
            <button type="button" className="close" onClick={() => setShowLogin(false)}>×</button>
            <ShieldCheck size={28}/>
            <h3>Admin sign in</h3>
            <p>Authorized Ena Coach administrators only.</p>
            <label>Email<input type="email" required value={email} onChange={event => setEmail(event.target.value)}/></label>
            <label>Password<input type="password" required value={password} onChange={event => setPassword(event.target.value)}/></label>
            <button className="submit">Sign in</button>
          </form>
        </div>
      )}
    </div>
  );
}
