// src/lib/twilio.js
const { getLanguage, DEFAULT_LANG_KEY } = require('./language');
const { sanitizeSSML } = require('./validators');

/**
 * Get Twilio gather options for a session
 * @param {Object} session - Session object
 * @returns {Object} Gather options
 */
function gatherOpts(session) {
  const langKey = session?.langKey || DEFAULT_LANG_KEY;
  const lang = getLanguage(langKey);

  return {
    input: 'speech',
    action: '/twilio/assistant',
    method: 'POST',
    timeout: 4,
    language: lang.code,
    speechTimeout: 'auto',
    bargeIn: true
  };
}

/**
 * Say text with SSML formatting
 * @param {Object} target - Twilio response or gather object
 * @param {string} text - Text to say
 * @param {Object} opts - Options
 * @param {string} opts.rate - Speech rate (e.g., "94%")
 * @param {Object} opts.session - Session object
 * @param {string} opts.overrideVoice - Override voice
 */
function saySSML(target, text, opts = {}) {
  const { rate = '94%', session, overrideVoice } = opts;
  const langKey = session?.langKey || DEFAULT_LANG_KEY;
  const lang = getLanguage(langKey);
  const voice = overrideVoice || lang.voice;

  target.say(
    { voice },
    `<speak><prosody rate="${rate}">${sanitizeSSML(text)}</prosody></speak>`
  );
}

module.exports = {
  gatherOpts,
  saySSML
};
