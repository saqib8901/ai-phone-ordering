// src/services/elevenlabs.js
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
const ELEVENLABS_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || 'EXAVITQu4vr4xnSDxMaL'; // Default: Sarah (warm, friendly)

// Voice options:
// - EXAVITQu4vr4xnSDxMaL: Sarah (warm female)
// - pNInz6obpgDQGcFmaJgB: Adam (deep male)
// - ErXwobaYiN019PkySvjV: Antoni (calm male)
// - MF3mGyEYCl7XYWbV9V6O: Elli (young female)
// - TxGEqnHWrfWFTfGW9XjX: Josh (energetic male)

/**
 * Check if ElevenLabs is configured
 * @returns {boolean}
 */
function isConfigured() {
  return !!ELEVENLABS_API_KEY;
}

/**
 * Generate speech using ElevenLabs
 * @param {string} text - Text to convert to speech
 * @param {string} callSid - Call SID for filename
 * @param {string} audioDir - Directory to save audio
 * @returns {Promise<string|null>} URL path to audio file or null
 */
async function generateSpeech(text, callSid, audioDir, voiceId) {
  if (!ELEVENLABS_API_KEY) {
    console.warn('ElevenLabs API key not configured');
    return null;
  }

  const activeVoiceId = voiceId || ELEVENLABS_VOICE_ID;

  try {
    const response = await axios.post(
      `https://api.elevenlabs.io/v1/text-to-speech/${activeVoiceId}?optimize_streaming_latency=4`,
      {
        text,
        model_id: 'eleven_turbo_v2_5',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.75,
          style: 0.0,
          use_speaker_boost: false
        }
      },
      {
        headers: {
          'Accept': 'audio/mpeg',
          'Content-Type': 'application/json',
          'xi-api-key': ELEVENLABS_API_KEY
        },
        responseType: 'arraybuffer',
        timeout: 5000
      }
    );

    const fileName = `${callSid}-${Date.now()}.mp3`;
    const filePath = path.join(audioDir, fileName);

    // OPTIMIZATION: Use async I/O to not block the event loop (~20ms savings)
    await fs.promises.writeFile(filePath, response.data);
    console.log('ElevenLabs TTS generated:', fileName);

    return `/audio/${fileName}`;
  } catch (err) {
    const errorData = err.response?.data;
    if (errorData) {
      // Parse buffer if needed
      const errorMsg = Buffer.isBuffer(errorData) ? errorData.toString() : JSON.stringify(errorData);
      console.error('ElevenLabs TTS error:', errorMsg);
    } else {
      console.error('ElevenLabs TTS error:', err.message);
    }
    return null;
  }
}

/**
 * Stream speech (for lower latency - future enhancement)
 * @param {string} text - Text to convert
 * @returns {Promise<Stream>}
 */
async function streamSpeech(text) {
  if (!ELEVENLABS_API_KEY) {
    throw new Error('ElevenLabs API key not configured');
  }

  const response = await axios.post(
    `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}/stream`,
    {
      text,
      model_id: 'eleven_turbo_v2',
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75
      }
    },
    {
      headers: {
        'Accept': 'audio/mpeg',
        'Content-Type': 'application/json',
        'xi-api-key': ELEVENLABS_API_KEY
      },
      responseType: 'stream'
    }
  );

  return response.data;
}

module.exports = {
  isConfigured,
  generateSpeech,
  streamSpeech
};
