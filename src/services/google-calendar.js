// src/services/google-calendar.js
// Google Calendar integration for Sakki Computers & Security appointment booking

const { google } = require('googleapis');

const TIMEZONE = 'America/New_York';

// Day index (0=Sun) -> business hours
const BUSINESS_HOURS = {
  0: null,                       // Sunday - closed
  1: { open: 10, close: 18 },   // Monday
  2: { open: 10, close: 18 },   // Tuesday
  3: { open: 10, close: 18 },   // Wednesday
  4: { open: 10, close: 18 },   // Thursday
  5: { open: 10, close: 18 },   // Friday
  6: { open: 10, close: 15 },   // Saturday
};

function isConfigured() {
  const hasEmail = !!process.env.GOOGLE_CLIENT_EMAIL;
  const hasKey   = !!process.env.GOOGLE_PRIVATE_KEY;
  const hasCalId = !!process.env.SAKKI_CALENDAR_ID;
  if (!hasEmail || !hasKey || !hasCalId) {
    console.warn('[GoogleCalendar] Missing env vars:', {
      GOOGLE_CLIENT_EMAIL: hasEmail ? 'set' : 'MISSING',
      GOOGLE_PRIVATE_KEY:  hasKey   ? 'set' : 'MISSING',
      SAKKI_CALENDAR_ID:   hasCalId ? 'set' : 'MISSING',
    });
  }
  return hasEmail && hasKey && hasCalId;
}

function getClient() {
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: process.env.GOOGLE_CLIENT_EMAIL,
      private_key: process.env.GOOGLE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    },
    scopes: ['https://www.googleapis.com/auth/calendar'],
  });
  return google.calendar({ version: 'v3', auth });
}

// Returns true if the current NY time is within business hours
function isWithinBusinessHours() {
  const nyTime = new Date(new Date().toLocaleString('en-US', { timeZone: TIMEZONE }));
  const day = nyTime.getDay();
  const hour = nyTime.getHours();
  const hours = BUSINESS_HOURS[day];
  if (!hours) return false;
  return hour >= hours.open && hour < hours.close;
}

// Get next open business day after a given date string (YYYY-MM-DD)
function getNextBusinessDay(afterDateStr) {
  const d = new Date(afterDateStr + 'T12:00:00');
  for (let i = 0; i < 14; i++) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (BUSINESS_HOURS[day]) {
      return d.toISOString().split('T')[0];
    }
  }
  return null;
}

// All 30-min slot start times (Date objects in NY) for a given date string
function getSlotsForDay(dateStr) {
  // Build slots as UTC times corresponding to NY business hours
  const date = new Date(dateStr + 'T12:00:00Z'); // noon UTC as anchor
  // Reconstruct NY midnight for that date
  const nyMidnight = new Date(
    new Date(`${dateStr}T00:00:00`).toLocaleString('en-US', { timeZone: TIMEZONE })
  );

  // Simpler: parse the date and build NY times manually
  const [year, month, day] = dateStr.split('-').map(Number);
  const dayOfWeek = new Date(dateStr + 'T12:00:00Z').getDay();
  const hours = BUSINESS_HOURS[dayOfWeek];
  if (!hours) return [];

  const slots = [];
  for (let h = hours.open; h < hours.close; h++) {
    for (let m = 0; m < 60; m += 30) {
      // Build ISO string in NY timezone then convert to Date
      const isoNY = `${dateStr}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
      // Use the Intl approach to get correct UTC offset
      const probe = new Date(`${isoNY}`);
      // Determine NY offset at that moment
      const utcStr = probe.toLocaleString('en-US', { timeZone: TIMEZONE, hour12: false,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit' });
      // Instead: build a Date that represents that local time
      const slotDate = new Date(
        new Date(`${isoNY}`).toLocaleString('en-US', { timeZone: 'UTC' })
      );
      slots.push({ dateStr, localIso: isoNY });
    }
  }
  return slots;
}

// Fetch busy intervals from Google Calendar for a time window
async function getBusyTimes(timeMin, timeMax) {
  const calendarId = process.env.SAKKI_CALENDAR_ID;
  try {
    const calendar = getClient();
    const res = await calendar.freebusy.query({
      requestBody: {
        timeMin,
        timeMax,
        timeZone: TIMEZONE,
        items: [{ id: calendarId }],
      },
    });
    const busy = res.data.calendars?.[calendarId]?.busy || [];
    console.log(`[GoogleCalendar] freebusy returned ${busy.length} busy intervals for ${calendarId}`);
    return busy;
  } catch (err) {
    console.error('[GoogleCalendar] freebusy error:', err.message);
    if (err.code) console.error('[GoogleCalendar] Error code:', err.code, err.errors);
    return [];
  }
}

// Convert a "YYYY-MM-DDTHH:MM:00" NY local string to UTC ISO
function nyLocalToUTC(localNY) {
  // Create a date object treating the string as UTC, then find the offset
  const tempDate = new Date(localNY + 'Z');
  // Get what NY thinks this UTC time is
  const nyStr = tempDate.toLocaleString('en-US', {
    timeZone: TIMEZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
  // Parse "MM/DD/YYYY, HH:MM:SS" back
  const [datePart, timePart] = nyStr.split(', ');
  const [mo, dy, yr] = datePart.split('/');
  const [hh, mm, ss] = timePart.split(':');
  const nyAsUTC = new Date(`${yr}-${mo}-${dy}T${hh}:${mm}:${ss}Z`);
  const offsetMs = nyAsUTC - tempDate; // NY offset in ms
  return new Date(new Date(localNY).getTime() - offsetMs).toISOString();
}

// Get available 30-min slots across the next few business days
async function getAvailableSlots(maxDays = 4, maxSlots = 5) {
  if (!isConfigured()) {
    console.warn('[GoogleCalendar] Not configured — returning empty slots');
    return [];
  }

  const now = new Date();
  const windowEnd = new Date(now);
  windowEnd.setDate(now.getDate() + 14);

  const busyTimes = await getBusyTimes(now.toISOString(), windowEnd.toISOString());

  const results = [];
  let daysChecked = 0;
  const currentDate = new Date(now);

  while (results.length < maxSlots && daysChecked < 14) {
    const dateStr = currentDate.toLocaleDateString('en-CA', { timeZone: TIMEZONE }); // YYYY-MM-DD
    const dayOfWeek = currentDate.getDay();
    const hours = BUSINESS_HOURS[dayOfWeek];

    if (hours) {
      daysChecked++;
      for (let h = hours.open; h < hours.close && results.length < maxSlots; h++) {
        for (let m = 0; m < 60 && results.length < maxSlots; m += 30) {
          const localIso = `${dateStr}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;

          // Build a proper Date for this slot in NY time
          const slotStart = new Date(
            new Date(localIso).toLocaleString('en-US', { timeZone: 'UTC' })
          );

          // Find correct UTC by checking NY offset
          const nyCheck = new Date(slotStart.toLocaleString('en-US', { timeZone: TIMEZONE,
            year: 'numeric', month: '2-digit', day: '2-digit',
            hour: '2-digit', minute: '2-digit', hour12: false }));

          // Use a simpler approach: build UTC from NY local time
          const slotStartUTC = buildUTCFromNYLocal(dateStr, h, m);
          const slotEndUTC = new Date(slotStartUTC.getTime() + 30 * 60 * 1000);

          // Skip past slots
          if (slotStartUTC <= now) continue;

          // Check if busy
          const isBusy = busyTimes.some(b => {
            const bs = new Date(b.start);
            const be = new Date(b.end);
            return slotStartUTC < be && slotEndUTC > bs;
          });

          if (!isBusy) {
            results.push({
              startTime: slotStartUTC.toISOString(),
              endTime: slotEndUTC.toISOString(),
              displayDate: slotStartUTC.toLocaleDateString('en-US', {
                weekday: 'long', month: 'long', day: 'numeric', timeZone: TIMEZONE,
              }),
              displayTime: slotStartUTC.toLocaleTimeString('en-US', {
                hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TIMEZONE,
              }),
              displayFull: slotStartUTC.toLocaleString('en-US', {
                weekday: 'long', month: 'long', day: 'numeric',
                hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TIMEZONE,
              }),
            });
          }
        }
      }
    }

    currentDate.setDate(currentDate.getDate() + 1);
  }

  return results;
}

// Build a UTC Date from a NY local date + hour + minute
function buildUTCFromNYLocal(dateStr, hour, minute) {
  // Determine NY offset by probing with a known timestamp
  const probe = new Date(`${dateStr}T12:00:00Z`);
  const nyProbeStr = probe.toLocaleString('en-US', {
    timeZone: TIMEZONE, hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const [dp, tp] = nyProbeStr.split(', ');
  const [mo, dy, yr] = dp.split('/');
  const [hh] = tp.split(':');
  const probeNYHour = parseInt(hh, 10);
  // NY is 12 UTC + (probeNYHour - 12) offset... simpler:
  const offsetMs = probe.getTime() - new Date(`${yr}-${mo}-${dy}T${String(probeNYHour).padStart(2,'0')}:00:00Z`).getTime();

  const localMs = new Date(`${dateStr}T${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}:00Z`).getTime();
  return new Date(localMs + offsetMs);
}

// Get available slots for a specific date
async function getAvailableSlotsForDate(dateStr) {
  if (!isConfigured()) return [];

  const dayOfWeek = new Date(dateStr + 'T12:00:00Z').getDay();
  const hours = BUSINESS_HOURS[dayOfWeek];
  if (!hours) return [];

  const dayStart = buildUTCFromNYLocal(dateStr, 0, 0);
  const dayEnd = buildUTCFromNYLocal(dateStr, 23, 59);

  const busyTimes = await getBusyTimes(dayStart.toISOString(), dayEnd.toISOString());
  const now = new Date();
  const results = [];

  for (let h = hours.open; h < hours.close; h++) {
    for (let m = 0; m < 60; m += 30) {
      const slotStart = buildUTCFromNYLocal(dateStr, h, m);
      const slotEnd = new Date(slotStart.getTime() + 30 * 60 * 1000);

      if (slotStart <= now) continue;

      const isBusy = busyTimes.some(b => {
        const bs = new Date(b.start);
        const be = new Date(b.end);
        return slotStart < be && slotEnd > bs;
      });

      if (!isBusy) {
        results.push({
          startTime: slotStart.toISOString(),
          endTime: slotEnd.toISOString(),
          displayDate: slotStart.toLocaleDateString('en-US', {
            weekday: 'long', month: 'long', day: 'numeric', timeZone: TIMEZONE,
          }),
          displayTime: slotStart.toLocaleTimeString('en-US', {
            hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TIMEZONE,
          }),
          displayFull: slotStart.toLocaleString('en-US', {
            weekday: 'long', month: 'long', day: 'numeric',
            hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TIMEZONE,
          }),
        });
      }
    }
  }

  return results;
}

// Create a Google Calendar appointment event
async function createAppointment({ summary, description, startTime, endTime, attendeeEmail }) {
  if (!isConfigured()) {
    throw new Error('Google Calendar not configured');
  }

  const calendarId = process.env.SAKKI_CALENDAR_ID;
  const calendar = getClient();

  // Note: service accounts cannot invite attendees without Domain-Wide Delegation.
  // Customer email is already included in description and sent via email service.
  const event = {
    summary,
    description,
    start: { dateTime: startTime, timeZone: TIMEZONE },
    end:   { dateTime: endTime,   timeZone: TIMEZONE },
  };

  const res = await calendar.events.insert({
    calendarId,
    requestBody: event,
    sendUpdates: 'none',
  });

  console.log(`[GoogleCalendar] Event created: ${res.data.id} — ${res.data.summary}`);
  return res.data;
}

module.exports = {
  isConfigured,
  isWithinBusinessHours,
  getAvailableSlots,
  getAvailableSlotsForDate,
  createAppointment,
  getNextBusinessDay,
};
