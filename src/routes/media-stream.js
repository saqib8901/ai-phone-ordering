// src/routes/media-stream.js
const WebSocket = require('ws');
const deepgramService = require('../services/deepgram');
const { LiveTranscriptionEvents } = require('@deepgram/sdk');

// Store active streams by call SID
const activeStreams = new Map();

/**
 * Initialize WebSocket server for Twilio Media Streams
 * @param {Object} server - HTTP server instance
 */
function initMediaStreamServer(server) {
  // Create WebSocket server WITHOUT attaching to HTTP server
  // We'll handle upgrades manually to avoid conflicts with other WS servers
  const wss = new WebSocket.Server({ noServer: true });

  console.log('[MediaStream] WebSocket server initialized on /media-stream');

  // Log WebSocket server errors
  wss.on('error', (error) => {
    console.error('[MediaStream] WebSocket server error:', error);
  });

  // Manually handle upgrade requests for /media-stream path
  server.on('upgrade', (request, socket, head) => {
    const pathname = request.url;
    console.log(`[MediaStream] Upgrade request for path: ${pathname}`);

    if (pathname === '/media-stream') {
      console.log('[MediaStream] Handling WebSocket upgrade for /media-stream');
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
    // Let other paths pass through to other WebSocket servers (like /ws for dashboard)
  });

  wss.on('connection', (ws, req) => {
    console.log(`[MediaStream] New WebSocket connection from ${req.socket.remoteAddress}`);

    let callSid = null;
    let streamSid = null;
    let deepgramConnection = null;
    let transcriptBuffer = '';
    let finalTranscript = '';
    let silenceTimer = null;
    let onTranscriptComplete = null;
    let streamStartTime = null;  // Track when stream started to filter TTS echo

    // Handle incoming messages from Twilio
    ws.on('message', async (message) => {
      try {
        const data = JSON.parse(message);

        switch (data.event) {
          case 'connected':
            console.log('[MediaStream] Twilio connected');
            break;

          case 'start':
            // Stream started - get call info
            callSid = data.start.callSid;
            streamSid = data.start.streamSid;
            streamStartTime = Date.now();  // Track start time to filter TTS echo

            console.log(`[MediaStream] Stream started for call ${callSid}`);

            // Get the stored callback for this call
            const streamInfo = activeStreams.get(callSid);
            if (streamInfo) {
              onTranscriptComplete = streamInfo.onComplete;
            }

            // Initialize Deepgram connection
            if (deepgramService.isConfigured()) {
              try {
                deepgramConnection = deepgramService.createLiveConnection({
                  model: 'nova-2',           // Use general model for better letter-by-letter recognition
                  language: 'en-US',
                  smart_format: true,
                  punctuate: false,          // Don't add punctuation for email
                  interim_results: true,
                  utterance_end_ms: 2500,    // 2.5 second silence (more time between letters)
                  vad_events: true,
                  encoding: 'mulaw',
                  sample_rate: 8000,
                  channels: 1,
                  // Boost recognition of individual letters and email-related words
                  keywords: [
                    'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm',
                    'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z',
                    'at', 'dot', 'gmail', 'yahoo', 'outlook', 'hotmail', 'icloud',
                    'eight', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'nine', 'zero'
                  ]
                });

                // Handle transcription events
                deepgramConnection.on(LiveTranscriptionEvents.Open, () => {
                  console.log(`[MediaStream] Deepgram connection opened for ${callSid}`);
                });

                deepgramConnection.on(LiveTranscriptionEvents.Transcript, (result) => {
                  // Check if we should reset the buffer (signaled by voice.js after using transcript)
                  const streamInfo = activeStreams.get(callSid);
                  if (streamInfo?.shouldReset) {
                    console.log(`[MediaStream] Resetting transcript buffer for call ${callSid}`);
                    finalTranscript = '';
                    transcriptBuffer = '';
                    streamStartTime = Date.now();  // Reset start time to filter echo after TTS plays again
                    streamInfo.shouldReset = false;
                    streamInfo.transcript = null;
                  }

                  const transcript = result.channel?.alternatives[0]?.transcript || '';
                  const isFinal = result.is_final;
                  const speechFinal = result.speech_final;

                  // Filter out TTS echo/noise at start of stream
                  // Single letters like "i", "a", "o" are likely echo from TTS playback
                  const timeSinceStart = streamStartTime ? Date.now() - streamStartTime : 0;
                  const trimmedTranscript = transcript.trim().toLowerCase();
                  const isSingleLetter = trimmedTranscript.length === 1;
                  const isVowel = /^[aeiou]$/i.test(trimmedTranscript);

                  // More aggressive TTS echo filtering:
                  // 1. ANY single letter in first 2 seconds (TTS just finished playing)
                  // 2. Single VOWELS in first 4 seconds when transcript is empty (vowels echo from word endings like "address" -> "e")
                  const isVeryEarlyEcho = isSingleLetter && timeSinceStart < 2000;
                  const isVowelEcho = isVowel && finalTranscript === '' && timeSinceStart < 4000;
                  const isEchoSingleLetter = isVeryEarlyEcho || isVowelEcho;

                  if (isEchoSingleLetter) {
                    console.log(`[MediaStream] Ignoring TTS echo single letter: "${transcript}" (${timeSinceStart}ms after start, ${isVeryEarlyEcho ? 'very early' : 'vowel echo'})`);
                    return; // Skip this transcript
                  }

                  if (transcript) {
                    if (isFinal) {
                      // Accumulate final transcripts within this turn
                      finalTranscript += (finalTranscript ? ' ' : '') + transcript;
                      console.log(`[MediaStream] Final segment: "${transcript}" -> Full: "${finalTranscript}"`);

                      // Update session with running transcript so voice.js has latest
                      updateTranscript(finalTranscript);
                    } else {
                      transcriptBuffer = transcript;
                      console.log(`[MediaStream] Interim: "${transcript}"`);
                    }
                  }

                  // Speech ended - but DON'T complete yet for email spelling!
                  // User pauses between letters, so we need to keep accumulating
                  if (speechFinal && finalTranscript) {
                    console.log(`[MediaStream] Speech pause detected. Current transcript: "${finalTranscript}"`);
                    // Just update the transcript, don't complete until stream stops
                    updateTranscript(finalTranscript);
                  }
                });

                deepgramConnection.on(LiveTranscriptionEvents.UtteranceEnd, () => {
                  console.log(`[MediaStream] Utterance end detected. Current: "${finalTranscript}"`);
                  // Just update, don't complete - Twilio Gather will complete when user is done
                  if (finalTranscript) {
                    updateTranscript(finalTranscript);
                  }
                });

                deepgramConnection.on(LiveTranscriptionEvents.Error, (error) => {
                  console.error(`[MediaStream] Deepgram error:`, error);
                });

                deepgramConnection.on(LiveTranscriptionEvents.Close, () => {
                  console.log(`[MediaStream] Deepgram connection closed for ${callSid}`);
                });

              } catch (err) {
                console.error('[MediaStream] Failed to create Deepgram connection:', err.message);
              }
            } else {
              console.warn('[MediaStream] Deepgram not configured, transcription disabled');
            }
            break;

          case 'media':
            // Forward audio to Deepgram
            if (deepgramConnection && deepgramConnection.getReadyState() === 1) {
              const audioBuffer = Buffer.from(data.media.payload, 'base64');
              deepgramConnection.send(audioBuffer);
            }
            break;

          case 'stop':
            console.log(`[MediaStream] Stream stopped for call ${callSid}`);

            // Finalize transcription if we have content
            if (finalTranscript || transcriptBuffer) {
              completeTranscription();
            }

            cleanup();
            break;

          default:
            // console.log('[MediaStream] Unknown event:', data.event);
            break;
        }
      } catch (err) {
        console.error('[MediaStream] Error processing message:', err.message);
      }
    });

    ws.on('close', () => {
      console.log(`[MediaStream] WebSocket closed for call ${callSid}`);
      cleanup();
    });

    ws.on('error', (error) => {
      console.error(`[MediaStream] WebSocket error:`, error.message);
      cleanup();
    });

    // Update transcript in session (called continuously as speech comes in)
    function updateTranscript(transcript) {
      if (transcript && onTranscriptComplete) {
        // Update the stream info with the latest transcript
        const streamInfo = activeStreams.get(callSid);
        if (streamInfo) {
          streamInfo.transcript = transcript;
        }

        // Call the callback to update session.deepgramEmailTranscript
        onTranscriptComplete(transcript, callSid);
      }
    }

    // Final completion when stream stops (called once when Twilio ends the stream)
    function completeTranscription() {
      if (silenceTimer) {
        clearTimeout(silenceTimer);
        silenceTimer = null;
      }

      const transcript = finalTranscript || transcriptBuffer;

      if (transcript && onTranscriptComplete) {
        console.log(`[MediaStream] Stream ended. Final transcript: "${transcript}"`);

        // Update the stream info with the transcript
        const streamInfo = activeStreams.get(callSid);
        if (streamInfo) {
          streamInfo.transcript = transcript;
          streamInfo.completed = true;
        }

        // Final callback
        onTranscriptComplete(transcript, callSid);
      }

      // Now reset buffers (stream is done)
      finalTranscript = '';
      transcriptBuffer = '';
    }

    // Cleanup resources
    function cleanup() {
      if (silenceTimer) {
        clearTimeout(silenceTimer);
        silenceTimer = null;
      }

      if (deepgramConnection) {
        try {
          deepgramConnection.finish();
        } catch (e) {
          // Ignore close errors
        }
        deepgramConnection = null;
      }

      if (callSid) {
        activeStreams.delete(callSid);
      }
    }
  });

  return wss;
}

/**
 * Register a call for Deepgram transcription
 * @param {string} callSid - Twilio call SID
 * @param {Function} onComplete - Callback when transcription completes
 */
function registerStreamCallback(callSid, onComplete) {
  console.log(`[MediaStream] Registering callback for call ${callSid}`);
  activeStreams.set(callSid, {
    onComplete,
    transcript: null,
    completed: false,
    registeredAt: Date.now()
  });
}

/**
 * Get pending transcript for a call
 * @param {string} callSid - Twilio call SID
 * @returns {Object|null} Stream info
 */
function getStreamInfo(callSid) {
  return activeStreams.get(callSid) || null;
}

/**
 * Clear a stream registration
 * @param {string} callSid - Twilio call SID
 */
function clearStream(callSid) {
  activeStreams.delete(callSid);
}

/**
 * Signal the stream to reset its transcript buffer
 * Called after voice.js uses the transcript to start fresh for next turn
 * @param {string} callSid - Twilio call SID
 */
function resetTranscriptBuffer(callSid) {
  const streamInfo = activeStreams.get(callSid);
  if (streamInfo) {
    console.log(`[MediaStream] Reset requested for call ${callSid}`);
    streamInfo.shouldReset = true;
    streamInfo.transcript = null;
  }
}

module.exports = {
  initMediaStreamServer,
  registerStreamCallback,
  getStreamInfo,
  clearStream,
  resetTranscriptBuffer
};
