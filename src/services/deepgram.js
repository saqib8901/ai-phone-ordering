// src/services/deepgram.js
const { createClient, LiveTranscriptionEvents } = require('@deepgram/sdk');

const DEEPGRAM_API_KEY = process.env.DEEPGRAM_API_KEY;

/**
 * Deepgram STT Service
 * Provides real-time speech-to-text with much better accuracy than Twilio's built-in STT
 */
class DeepgramService {
  constructor() {
    this.client = null;
    this.initialized = false;
  }

  /**
   * Initialize the Deepgram client
   */
  initialize() {
    if (!DEEPGRAM_API_KEY) {
      console.warn('[Deepgram] API key not configured - using Twilio STT fallback');
      return false;
    }

    try {
      this.client = createClient(DEEPGRAM_API_KEY);
      this.initialized = true;
      console.log('[Deepgram] Client initialized successfully');
      return true;
    } catch (error) {
      console.error('[Deepgram] Failed to initialize:', error.message);
      return false;
    }
  }

  /**
   * Check if Deepgram is configured and available
   */
  isConfigured() {
    return !!DEEPGRAM_API_KEY && this.initialized;
  }

  /**
   * Create a live transcription connection
   * @param {Object} options - Configuration options
   * @returns {Object} Live transcription connection
   */
  createLiveConnection(options = {}) {
    if (!this.isConfigured()) {
      throw new Error('Deepgram not configured');
    }

    const defaultOptions = {
      model: 'nova-2-phonecall',  // Best for phone calls
      language: 'en-US',
      smart_format: true,          // Better formatting
      punctuate: true,
      interim_results: true,       // Get partial results
      utterance_end_ms: 1500,      // Detect end of speech
      vad_events: true,            // Voice activity detection
      encoding: 'mulaw',           // Twilio uses mulaw
      sample_rate: 8000,           // Phone quality
      channels: 1
    };

    const mergedOptions = { ...defaultOptions, ...options };

    console.log('[Deepgram] Creating live connection with options:', JSON.stringify(mergedOptions));

    return this.client.listen.live(mergedOptions);
  }

  /**
   * Transcribe audio buffer (for non-streaming use)
   * @param {Buffer} audioBuffer - Audio data
   * @param {Object} options - Transcription options
   * @returns {Promise<string>} Transcription text
   */
  async transcribeBuffer(audioBuffer, options = {}) {
    if (!this.isConfigured()) {
      throw new Error('Deepgram not configured');
    }

    const defaultOptions = {
      model: 'nova-2-phonecall',
      language: 'en-US',
      smart_format: true,
      punctuate: true
    };

    const mergedOptions = { ...defaultOptions, ...options };

    try {
      const { result, error } = await this.client.listen.prerecorded.transcribeFile(
        audioBuffer,
        mergedOptions
      );

      if (error) {
        console.error('[Deepgram] Transcription error:', error);
        throw error;
      }

      const transcript = result.results?.channels[0]?.alternatives[0]?.transcript || '';
      const confidence = result.results?.channels[0]?.alternatives[0]?.confidence || 0;

      console.log(`[Deepgram] Transcribed: "${transcript}" (confidence: ${confidence.toFixed(2)})`);

      return {
        transcript,
        confidence,
        words: result.results?.channels[0]?.alternatives[0]?.words || []
      };
    } catch (error) {
      console.error('[Deepgram] Transcription failed:', error.message);
      throw error;
    }
  }
}

// Singleton instance
const deepgramService = new DeepgramService();

// Initialize on load
deepgramService.initialize();

module.exports = deepgramService;
