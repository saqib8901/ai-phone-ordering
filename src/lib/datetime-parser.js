/**
 * DateTime Parser for Natural Language
 *
 * Parses conversational date/time phrases into structured datetime objects
 * Examples: "today", "tomorrow", "next Monday", "2pm", "in the afternoon"
 */

/**
 * Parse relative date from natural language
 * @param {string} phrase - Natural language phrase
 * @param {string} timezone - Timezone (default 'America/New_York')
 * @returns {Date|null} - Parsed date or null if invalid
 */
function parseRelativeDate(phrase, timezone = 'America/New_York') {
  if (!phrase || typeof phrase !== 'string') {
    return null;
  }

  const lowerPhrase = phrase.toLowerCase().trim();
  const now = new Date();

  // Today
  if (lowerPhrase.includes('today')) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  // Tomorrow
  if (lowerPhrase.includes('tomorrow')) {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate());
  }

  // Day after tomorrow
  if (lowerPhrase.includes('day after tomorrow')) {
    const dayAfter = new Date(now);
    dayAfter.setDate(dayAfter.getDate() + 2);
    return new Date(dayAfter.getFullYear(), dayAfter.getMonth(), dayAfter.getDate());
  }

  // Next Monday, Tuesday, etc.
  const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (let i = 0; i < dayNames.length; i++) {
    if (lowerPhrase.includes(dayNames[i]) || lowerPhrase.includes(dayNames[i].substring(0, 3))) {
      const targetDay = i;
      const currentDay = now.getDay();
      let daysToAdd = targetDay - currentDay;

      // If the day has passed this week, get next week
      if (daysToAdd <= 0) {
        daysToAdd += 7;
      }

      const targetDate = new Date(now);
      targetDate.setDate(targetDate.getDate() + daysToAdd);
      return new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
    }
  }

  // This week / next week
  if (lowerPhrase.includes('this week')) {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  if (lowerPhrase.includes('next week')) {
    const nextWeek = new Date(now);
    nextWeek.setDate(nextWeek.getDate() + 7);
    return new Date(nextWeek.getFullYear(), nextWeek.getMonth(), nextWeek.getDate());
  }

  // Try to parse explicit date formats
  // "January 30", "Jan 30", "1/30", "01/30/2026"
  const dateMatch = lowerPhrase.match(/(\d{1,2})[-\/](\d{1,2})([-\/](\d{2,4}))?/);
  if (dateMatch) {
    const month = parseInt(dateMatch[1]) - 1;
    const day = parseInt(dateMatch[2]);
    const year = dateMatch[4] ? parseInt(dateMatch[4]) : now.getFullYear();
    return new Date(year, month, day);
  }

  return null;
}

/**
 * Parse relative time from natural language
 * @param {string} phrase - Natural language phrase
 * @param {string} timezone - Timezone (default 'America/New_York')
 * @returns {object|null} - {hours, minutes} or null if invalid
 */
function parseRelativeTime(phrase, timezone = 'America/New_York') {
  if (!phrase || typeof phrase !== 'string') {
    return null;
  }

  const lowerPhrase = phrase.toLowerCase().trim();

  // Morning (default 9:00 AM)
  if (lowerPhrase.includes('morning')) {
    return { hours: 9, minutes: 0 };
  }

  // Afternoon (default 2:00 PM)
  if (lowerPhrase.includes('afternoon')) {
    return { hours: 14, minutes: 0 };
  }

  // Evening (default 6:00 PM)
  if (lowerPhrase.includes('evening')) {
    return { hours: 18, minutes: 0 };
  }

  // Noon
  if (lowerPhrase.includes('noon') || lowerPhrase.includes('12pm')) {
    return { hours: 12, minutes: 0 };
  }

  // Specific times: "2pm", "2:30pm", "14:30", "2 pm", "2:30 pm"
  const timeMatch = lowerPhrase.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (timeMatch) {
    let hours = parseInt(timeMatch[1]);
    const minutes = timeMatch[2] ? parseInt(timeMatch[2]) : 0;
    const period = timeMatch[3]?.toLowerCase();

    // Convert to 24-hour format
    if (period === 'pm' && hours < 12) {
      hours += 12;
    } else if (period === 'am' && hours === 12) {
      hours = 0;
    }

    // If no AM/PM specified and hours < 12, assume PM if hours are typical business hours
    if (!period && hours >= 1 && hours <= 6) {
      hours += 12;
    }

    return { hours, minutes };
  }

  return null;
}

/**
 * Combine date and time into ISO 8601 string
 * @param {Date} date - Date object
 * @param {object} time - {hours, minutes}
 * @param {string} timezone - Timezone (default 'America/New_York')
 * @returns {string} - ISO 8601 datetime string
 */
function toISO8601(date, time, timezone = 'America/New_York') {
  if (!date || !time) {
    return null;
  }

  const combined = new Date(date);
  combined.setHours(time.hours, time.minutes, 0, 0);

  return combined.toISOString();
}

/**
 * Parse natural language datetime phrase into ISO 8601
 * @param {string} datePhrase - Date phrase ("tomorrow", "next Monday", etc.)
 * @param {string} timePhrase - Time phrase ("2pm", "morning", etc.)
 * @param {string} timezone - Timezone (default 'America/New_York')
 * @returns {string|null} - ISO 8601 string or null
 */
function parseDateTime(datePhrase, timePhrase, timezone = 'America/New_York') {
  const date = parseRelativeDate(datePhrase, timezone);
  const time = parseRelativeTime(timePhrase, timezone);

  if (!date || !time) {
    return null;
  }

  return toISO8601(date, time, timezone);
}

/**
 * Format date for human-readable display
 * @param {Date|string} date - Date object or ISO string
 * @returns {string} - Formatted date (e.g., "Monday, January 30")
 */
function formatDate(date) {
  const d = date instanceof Date ? date : new Date(date);
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  return `${dayNames[d.getDay()]}, ${monthNames[d.getMonth()]} ${d.getDate()}`;
}

/**
 * Format time for human-readable display
 * @param {object} time - {hours, minutes}
 * @returns {string} - Formatted time (e.g., "2:30 PM")
 */
function formatTime(time) {
  const hours12 = time.hours % 12 || 12;
  const period = time.hours >= 12 ? 'PM' : 'AM';
  const minutes = String(time.minutes).padStart(2, '0');

  return `${hours12}:${minutes} ${period}`;
}

/**
 * Format ISO 8601 datetime for human-readable display
 * @param {string} iso - ISO 8601 string
 * @returns {string} - Formatted datetime (e.g., "Monday, January 30 at 2:30 PM")
 */
function formatDateTime(iso) {
  const date = new Date(iso);
  const time = { hours: date.getHours(), minutes: date.getMinutes() };

  return `${formatDate(date)} at ${formatTime(time)}`;
}

/**
 * Add days to a date
 * @param {Date} date - Starting date
 * @param {number} days - Number of days to add
 * @returns {Date} - New date
 */
function addDays(date, days) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

module.exports = {
  parseRelativeDate,
  parseRelativeTime,
  toISO8601,
  parseDateTime,
  formatDate,
  formatTime,
  formatDateTime,
  addDays
};
