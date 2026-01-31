/**
 * Business Hours Validation Library
 *
 * Validates whether a given date/time falls within tenant's business hours
 */

const dbMulti = require('./database-multitenant');

/**
 * Get business hours for a tenant
 * @param {number} tenantId - Tenant ID
 * @returns {object|null} - Parsed business hours or null
 */
function getBusinessHours(tenantId) {
  const settings = dbMulti.getTenantSettings(tenantId);

  if (!settings || !settings.business_hours) {
    return null;
  }

  try {
    return JSON.parse(settings.business_hours);
  } catch (err) {
    console.error(`[Business Hours] Failed to parse business_hours for tenant ${tenantId}:`, err.message);
    return null;
  }
}

/**
 * Check if a datetime falls within business hours
 * @param {number} tenantId - Tenant ID
 * @param {Date|string} datetime - Date/time to check (Date object or ISO string)
 * @param {string} timezone - Timezone (default 'America/New_York')
 * @returns {boolean} - True if within business hours
 */
function isWithinBusinessHours(tenantId, datetime, timezone = 'America/New_York') {
  const hours = getBusinessHours(tenantId);

  if (!hours) {
    // No business hours configured - assume always open
    console.log(`[Business Hours] No hours configured for tenant ${tenantId}, assuming always open`);
    return true;
  }

  const date = datetime instanceof Date ? datetime : new Date(datetime);

  // Get day of week in the tenant's timezone (not UTC!)
  // This is critical because server runs in UTC
  const dayInTZ = date.toLocaleDateString('en-US', { timeZone: timezone, weekday: 'long' }).toLowerCase();
  const dayName = dayInTZ;

  const dayHours = hours[dayName];

  // Check if day exists in config
  if (!dayHours) {
    console.log(`[Business Hours] Day ${dayName} not configured for tenant ${tenantId}, assuming closed`);
    return false;
  }

  // Check if closed
  if (dayHours === 'closed' || dayHours.closed === true) {
    return false;
  }

  // Get open and close times
  const openTime = dayHours.open;
  const closeTime = dayHours.close;

  if (!openTime || !closeTime) {
    console.log(`[Business Hours] Invalid hours for ${dayName}, assuming closed`);
    return false;
  }

  // Convert to the tenant's timezone (default Eastern) to compare correctly
  // This is critical because the server runs in UTC
  const options = { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false };
  const timeInTZ = date.toLocaleTimeString('en-US', options);
  // toLocaleTimeString returns "14:30" format
  const currentTime = timeInTZ;

  // Simple string comparison works for HH:MM format (e.g., "10:00" < "14:30")
  const isOpen = currentTime >= openTime && currentTime < closeTime;

  console.log(`[Business Hours] Tenant ${tenantId}, ${dayName} ${currentTime} ${timezone}: ${isOpen ? 'OPEN' : 'CLOSED'} (hours: ${openTime}-${closeTime})`);

  return isOpen;
}

/**
 * Format business hours for human-readable display
 * @param {number} tenantId - Tenant ID
 * @returns {string} - Formatted hours string
 */
function formatBusinessHours(tenantId) {
  const hours = getBusinessHours(tenantId);

  if (!hours) {
    return 'Business hours not configured';
  }

  const dayNames = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
  const lines = [];

  for (const day of dayNames) {
    const dayHours = hours[day];

    if (!dayHours || dayHours === 'closed' || dayHours.closed === true) {
      lines.push(`${capitalize(day)}: Closed`);
    } else {
      const open = formatTime(dayHours.open);
      const close = formatTime(dayHours.close);
      lines.push(`${capitalize(day)}: ${open} - ${close}`);
    }
  }

  return lines.join('\n');
}

/**
 * Format time from 24-hour to 12-hour format
 * @param {string} time24 - Time in HH:MM format (e.g., "14:30")
 * @returns {string} - Time in 12-hour format (e.g., "2:30 PM")
 */
function formatTime(time24) {
  const [hours, minutes] = time24.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const hours12 = hours % 12 || 12;
  return `${hours12}:${String(minutes).padStart(2, '0')} ${period}`;
}

/**
 * Capitalize first letter
 * @param {string} str - String to capitalize
 * @returns {string} - Capitalized string
 */
function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Get business hours summary for AI agent (concise format)
 * @param {number} tenantId - Tenant ID
 * @returns {string} - AI-friendly hours summary
 */
function getBusinessHoursSummary(tenantId) {
  const hours = getBusinessHours(tenantId);

  if (!hours) {
    return 'Business hours not configured';
  }

  // Group consecutive days with same hours
  const weekdayHours = hours.monday;
  const saturdayHours = hours.saturday;
  const sundayHours = hours.sunday;

  let summary = '';

  // Check if Monday-Friday have same hours
  const allWeekdaysSame = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'].every(
    day => JSON.stringify(hours[day]) === JSON.stringify(weekdayHours)
  );

  if (allWeekdaysSame && weekdayHours && weekdayHours !== 'closed' && !weekdayHours.closed) {
    const open = formatTime(weekdayHours.open);
    const close = formatTime(weekdayHours.close);
    summary += `Monday-Friday: ${open} - ${close}`;
  } else {
    // List each weekday separately
    const weekdays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
    for (const day of weekdays) {
      const dayHours = hours[day];
      if (dayHours && dayHours !== 'closed' && !dayHours.closed) {
        const open = formatTime(dayHours.open);
        const close = formatTime(dayHours.close);
        summary += `${capitalize(day)}: ${open} - ${close}; `;
      } else {
        summary += `${capitalize(day)}: Closed; `;
      }
    }
  }

  // Add Saturday
  if (saturdayHours && saturdayHours !== 'closed' && !saturdayHours.closed) {
    const open = formatTime(saturdayHours.open);
    const close = formatTime(saturdayHours.close);
    summary += `; Saturday: ${open} - ${close}`;
  } else {
    summary += '; Saturday: Closed';
  }

  // Add Sunday
  if (sundayHours && sundayHours !== 'closed' && !sundayHours.closed) {
    const open = formatTime(sundayHours.open);
    const close = formatTime(sundayHours.close);
    summary += `; Sunday: ${open} - ${close}`;
  } else {
    summary += '; Sunday: Closed';
  }

  return summary;
}

module.exports = {
  getBusinessHours,
  isWithinBusinessHours,
  formatBusinessHours,
  getBusinessHoursSummary
};
