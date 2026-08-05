// src/lib/twilio.js
const { getLanguage, DEFAULT_LANG_KEY } = require('./language');
const { sanitizeSSML } = require('./validators');

const USE_ELEVENLABS = process.env.USE_ELEVENLABS === 'true';
const TTS_PROVIDER = process.env.TTS_PROVIDER || (USE_ELEVENLABS ? 'elevenlabs' : 'polly');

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
    timeout: 5,
    language: lang.code,
    speechTimeout: 'auto',
    bargeIn: true,
    // Background noise filtering
    speechModel: 'phone_call',  // Optimized for phone calls, filters background noise
    enhanced: true,              // Use enhanced speech recognition
    profanityFilter: false       // Don't filter profanity (could block valid words)
  };
}

/**
 * Get Twilio gather options optimized for CPA agents
 * Uses longer timeouts and fixed speech timeout to prevent cutting off users
 * @param {Object} session - Session object
 * @returns {Object} Gather options
 */
function gatherCPAOpts(session) {
  const langKey = session?.langKey || DEFAULT_LANG_KEY;
  const lang = getLanguage(langKey);

  // Comprehensive hints for better speech recognition
  // Twilio uses these to bias the STT towards expected words
  const hints = [
    // Affirmative responses (many variations)
    'yes', 'yeah', 'yep', 'yup', 'uh huh', 'mm hmm', 'sure', 'okay', 'ok',
    'correct', 'right', 'that is correct', 'that is right', 'thats right',
    'sounds good', 'perfect', 'great', 'absolutely', 'definitely', 'of course',

    // Negative responses
    'no', 'nope', 'nah', 'not really', 'no thanks', 'wrong', 'incorrect',
    'thats not right', 'thats wrong', 'not correct',

    // Appointment related
    'appointment', 'schedule', 'book', 'booking', 'consultation', 'meeting',
    'available', 'availability', 'open', 'slot', 'time slot',

    // Tax/CPA specific
    'taxes', 'tax', 'personal', 'business', 'both', 'personal taxes',
    'business taxes', 'personal and business', 'filing', 'file', 'return',
    'tax return', 'accountant', 'CPA', 'accounting',

    // Days of week
    'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
    'this monday', 'next monday', 'this week', 'next week',

    // Times
    'morning', 'afternoon', 'evening', 'today', 'tomorrow',
    'ten', 'eleven', 'twelve', 'one', 'two', 'three', 'four', 'five',
    'ten am', 'eleven am', 'ten oclock', 'eleven oclock',
    'one pm', 'two pm', 'three pm', 'four pm', 'five pm',
    '10', '11', '12', '1', '2', '3', '4', '5', 'am', 'pm', 'oclock',

    // New vs returning client
    'first time', 'new', 'new client', 'returning', 'returning client',
    'been here before', 'came before', 'used you before', 'ive been here',

    // Referral sources (expanded - common issue area)
    'google', 'google search', 'googled', 'searched online',
    'tiktok', 'tick tock', 'tik tok', 'instagram', 'insta', 'facebook', 'fb',
    'youtube', 'twitter', 'social media', 'online',
    'friend', 'family', 'referral', 'referred', 'someone referred me',
    'word of mouth', 'recommendation', 'coworker', 'colleague',
    'yelp', 'drove by', 'saw the sign', 'advertisement', 'ad', 'flyer',

    // Common phrases
    'my name is', 'this is', 'im calling', 'i would like', 'i want to',
    'can i', 'could i', 'may i', 'id like to', 'i need to',
    'thank you', 'thanks', 'please', 'sorry', 'excuse me',

    // Email related (for when asking about email)
    'email', 'e mail', 'at', 'dot', 'gmail', 'yahoo', 'outlook', 'hotmail',

    // Phone number words
    'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',

    // Common names (helps with name recognition)
    'john', 'james', 'michael', 'david', 'robert', 'william', 'richard',
    'mary', 'jennifer', 'linda', 'elizabeth', 'susan', 'jessica', 'sarah',
    'ahmed', 'mohammad', 'ali', 'omar', 'hassan', 'fatima', 'aisha',

    // Filler words (so they dont get misrecognized as something else)
    'um', 'uh', 'like', 'so', 'well', 'actually', 'basically'
  ];

  return {
    input: 'speech',
    action: '/twilio/assistant',
    method: 'POST',
    timeout: 8,                   // Longer overall timeout
    language: lang.code,
    speechTimeout: 3,             // Fixed 3-second silence before submitting (not 'auto')
    bargeIn: false,               // DON'T interrupt - let user finish speaking
    speechModel: 'phone_call',
    enhanced: true,
    profanityFilter: false,
    hints: hints.join(',')
  };
}

/**
 * Get Twilio gather options for phone number collection (supports speech + DTMF)
 * @param {Object} session - Session object
 * @returns {Object} Gather options with dual input
 */
function gatherPhoneOpts(session) {
  const langKey = session?.langKey || DEFAULT_LANG_KEY;
  const lang = getLanguage(langKey);

  return {
    input: 'speech dtmf',        // Accept both speech AND keypad input
    action: '/twilio/assistant',
    method: 'POST',
    timeout: 6,                   // Longer timeout for typing
    language: lang.code,
    speechTimeout: 'auto',
    bargeIn: true,
    numDigits: 10,                // Expect 10-digit phone number on keypad
    finishOnKey: '#',             // User can press # when done typing
    // Background noise filtering
    speechModel: 'phone_call',
    enhanced: true,
    profanityFilter: false,
    // Hints for better speech recognition of phone numbers
    hints: '0,1,2,3,4,5,6,7,8,9,zero,one,two,three,four,five,six,seven,eight,nine'
  };
}

/**
 * Get Twilio gather options optimized for email collection (spelled out letters)
 * @param {Object} session - Session object
 * @returns {Object} Gather options with alphabet hints
 */
function gatherEmailOpts(session) {
  const langKey = session?.langKey || DEFAULT_LANG_KEY;
  const lang = getLanguage(langKey);

  return {
    input: 'speech',
    action: '/twilio/assistant',
    method: 'POST',
    timeout: 10,                  // Longer timeout for spelling
    language: lang.code,
    speechTimeout: 4,             // Fixed 4-second silence (not auto) - gives time between letters
    bargeIn: false,               // Don't interrupt while user is spelling
    speechModel: 'phone_call',
    enhanced: true,
    profanityFilter: false,
    // Extensive hints for spelled-out email - Twilio uses these to bias STT
    hints: [
      // Individual letters (both cases, explicit)
      'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
      'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z',
      'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm',
      'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
      // Spelled letter names (how people say individual letters)
      'ay', 'bee', 'cee', 'dee', 'ee', 'eff', 'gee', 'aitch', 'eye',
      'jay', 'kay', 'ell', 'em', 'en', 'oh', 'pee', 'cue', 'arr', 'ess',
      'tee', 'you', 'vee', 'double u', 'ex', 'why', 'zee', 'zed',
      // Numbers
      '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
      'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
      // Common misheard numbers
      'ate', 'to', 'too', 'for', 'won', 'tree', 'sex', 'niner',
      // NATO phonetic alphabet
      'alpha', 'bravo', 'charlie', 'delta', 'echo', 'foxtrot', 'golf', 'hotel',
      'india', 'juliet', 'kilo', 'lima', 'mike', 'november', 'oscar', 'papa',
      'quebec', 'romeo', 'sierra', 'tango', 'uniform', 'victor', 'whiskey',
      'xray', 'x-ray', 'yankee', 'zulu',
      // Common phonetic alternatives (what people actually say)
      'apple', 'boy', 'cat', 'david', 'edward', 'frank', 'george', 'henry',
      'ice', 'john', 'king', 'larry', 'mary', 'nancy', 'orange', 'peter',
      'queen', 'robert', 'sam', 'tom', 'uncle', 'victory', 'water', 'yellow',
      // "As in" patterns
      'as in', 'like', 'for', 'as in apple', 'as in boy', 'as in cat',
      // Email specific terms
      'at', 'at sign', 'at symbol', 'dot', 'period', 'dash', 'hyphen', 'underscore',
      // Common email domains
      'gmail', 'g mail', 'yahoo', 'outlook', 'hotmail', 'hot mail',
      'icloud', 'i cloud', 'aol', 'msn', 'live', 'proton', 'protonmail',
      'dot com', 'dot net', 'dot org', 'dot edu', 'dot gov',
      // Confirmation words
      'yes', 'no', 'yeah', 'nope', 'correct', 'wrong', 'incorrect',
      'that is correct', 'that is right', 'thats right', 'thats wrong'
    ].join(',')
  };
}

/**
 * Get Twilio gather options for message recording (5-second silence timeout)
 * @param {Object} session - Session object
 * @returns {Object} Gather options with 5-second silence timeout
 */
function gatherMessageOpts(session) {
  const langKey = session?.langKey || DEFAULT_LANG_KEY;
  const lang = getLanguage(langKey);

  return {
    input: 'speech',
    action: '/twilio/assistant',
    method: 'POST',
    timeout: 60,                  // Long timeout - wait for user to start speaking
    language: lang.code,
    speechTimeout: 5,             // 5-second silence before ending (natural pause = done)
    bargeIn: false,               // Don't interrupt while user is speaking their message
    speechModel: 'phone_call',
    enhanced: true,
    profanityFilter: false,
    // Hints for end-of-message phrases
    hints: 'thats it, that is it, thats all, that is all, im done, i am done, end message, done, finished'
  };
}

/**
 * Get Twilio gather options optimized for Sakki (fast, snappy IT shop)
 * Short silence timeout so callers don't wait; barge-in on so they can interrupt.
 * @param {Object} session - Session object
 * @returns {Object} Gather options
 */
function gatherSakkiOpts(session) {
  const langKey = session?.langKey || DEFAULT_LANG_KEY;
  const lang = getLanguage(langKey);

  return {
    input: 'speech',
    action: '/twilio/assistant',
    method: 'POST',
    timeout: 5,
    language: lang.code,
    speechTimeout: 1,
    bargeIn: true,
    speechModel: 'phone_call',
    enhanced: true,
    profanityFilter: false,
    hints: 'computer, laptop, phone, screen, repair, hours, location, price, sales, camera, security, IT, voicemail, yes, no'
  };
}

/**
 * Say text with SSML formatting (Polly) or play audio (ElevenLabs)
 * @param {Object} target - Twilio response or gather object
 * @param {string} text - Text to say
 * @param {Object} opts - Options
 * @param {string} opts.rate - Speech rate (e.g., "94%")
 * @param {Object} opts.session - Session object
 * @param {string} opts.overrideVoice - Override voice
 * @param {string} opts.audioUrl - Pre-generated audio URL (for ElevenLabs)
 */
function saySSML(target, text, opts = {}) {
  const { rate = '94%', session, overrideVoice, audioUrl } = opts;

  // If ElevenLabs audio URL provided, use it
  if (USE_ELEVENLABS && audioUrl) {
    target.play(audioUrl);
    return;
  }

  // Fallback to Polly SSML
  const langKey = session?.langKey || DEFAULT_LANG_KEY;
  const lang = getLanguage(langKey);
  const voice = overrideVoice || lang.voice;

  target.say(
    { voice },
    `<speak><prosody rate="${rate}">${sanitizeSSML(text)}</prosody></speak>`
  );
}

/**
 * Say text with optional ElevenLabs pre-generation
 * @param {Object} target - Twilio response or gather object
 * @param {string} text - Text to say
 * @param {Object} opts - Options
 * @param {string} opts.callSid - Call SID for audio generation
 * @param {Object} opts.session - Session object
 * @returns {Promise<void>}
 */
async function sayWithElevenLabs(target, text, opts = {}) {
  if (!USE_ELEVENLABS) {
    saySSML(target, text, opts);
    return;
  }

  const { callSid, session } = opts;
  const elevenlabs = require('../services/elevenlabs');
  const path = require('path');

  if (!elevenlabs.isConfigured()) {
    console.warn('ElevenLabs not configured, falling back to Polly');
    saySSML(target, text, opts);
    return;
  }

  try {
    const audioDir = path.join(__dirname, '../../audio-responses');
    const agentKey = opts.session?.tenant?.agent_template_key || opts.session?.tenantSettings?.agent_template_key;
    const voiceId = agentKey === 'sakki'
      ? (process.env.SAKKI_ELEVENLABS_VOICE_ID || 'ZSNL4hPqCnqoMPaI4jGX')
      : undefined;
    const audioUrl = await elevenlabs.generateSpeech(text, callSid, audioDir, voiceId);

    if (audioUrl) {
      // Use full URL for Twilio
      const baseUrl = process.env.BASE_URL || 'https://your-app.onrender.com';
      target.play(`${baseUrl}${audioUrl}`);
    } else {
      // Fallback to Polly
      saySSML(target, text, opts);
    }
  } catch (err) {
    console.error('ElevenLabs error, falling back to Polly:', err.message);
    saySSML(target, text, opts);
  }
}

module.exports = {
  gatherOpts,
  gatherCPAOpts,
  gatherSakkiOpts,
  gatherPhoneOpts,
  gatherEmailOpts,
  gatherMessageOpts,
  saySSML,
  sayWithElevenLabs
};
