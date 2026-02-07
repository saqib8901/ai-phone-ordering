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
    // Hints for CPA-specific words and common phrases
    hints: 'appointment,schedule,book,consultation,taxes,tax,personal,business,' +
           'yes,no,yeah,correct,that is correct,' +
           'my name is,this is,first time,returning,google,referral,friend,' +
           'monday,tuesday,wednesday,thursday,friday,morning,afternoon,' +
           '10,11,12,1,2,3,4,5,am,pm'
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
    // Extensive hints for spelled-out email
    hints: 'A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y,Z,' +
           // Numbers as digits and words
           '0,1,2,3,4,5,6,7,8,9,' +
           'zero,one,two,three,four,five,six,seven,eight,nine,' +
           // Common misheard words for numbers
           'ate,to,too,for,won,tree,sex,niner,' +
           // Phonetic alphabet
           'alpha,bravo,charlie,delta,echo,foxtrot,golf,hotel,india,juliet,' +
           'kilo,lima,mike,november,oscar,papa,quebec,romeo,sierra,tango,' +
           'uniform,victor,whiskey,xray,yankee,zulu,' +
           // Common phonetic helpers
           'as in,like,' +
           // Email specific
           'at,at sign,dot,period,dash,hyphen,underscore,' +
           'gmail,yahoo,outlook,hotmail,icloud,aol,msn,live,' +
           'dot com,dot net,dot org,' +
           // Confirmation words
           'yes,no,correct,that is correct,that is right,wrong,incorrect'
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
    const audioUrl = await elevenlabs.generateSpeech(text, callSid, audioDir);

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
  gatherPhoneOpts,
  gatherEmailOpts,
  saySSML,
  sayWithElevenLabs
};
