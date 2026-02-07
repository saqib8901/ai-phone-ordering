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
                  model: 'nova-2-phonecall',
                  language: 'en-US',
                  smart_format: true,
                  punctuate: false,        // Don't add punctuation for email
                  interim_results: true,
                  utterance_end_ms: 2000,  // 2 second silence = end of utterance
                  vad_events: true,
                  encoding: 'mulaw',
                  sample_rate: 8000,
                  channels: 1
                });

                // Handle transcription events
                deepgramConnection.on(LiveTranscriptionEvents.Open, () => {
                  console.log(`[MediaStream] Deepgram connection opened for ${callSid}`);
                });

                deepgramConnection.on(LiveTranscriptionEvents.Transcript, (result) => {
                  const transcript = result.channel?.alternatives[0]?.transcript || '';
                  const isFinal = result.is_final;
                  const speechFinal = result.speech_final;

                  if (transcript) {
                    if (isFinal) {
                      finalTranscript += (finalTranscript ? ' ' : '') + transcript;
                      console.log(`[MediaStream] Final transcript: "${finalTranscript}"`);
                    } else {
                      transcriptBuffer = transcript;
                      console.log(`[MediaStream] Interim: "${transcript}"`);
                    }
                  }

                  // Speech ended - user stopped talking
                  if (speechFinal && finalTranscript) {
                    console.log(`[MediaStream] Speech ended. Full transcript: "${finalTranscript}"`);

                    // Clear any existing timer
                    if (silenceTimer) clearTimeout(silenceTimer);

                    // Wait a bit for any final words, then complete
                    silenceTimer = setTimeout(() => {
                      completeTranscription();
                    }, 500);
                  }
                });

                deepgramConnection.on(LiveTranscriptionEvents.UtteranceEnd, () => {
                  console.log(`[MediaStream] Utterance end detected`);
                  if (finalTranscript) {
                    // Clear any existing timer
                    if (silenceTimer) clearTimeout(silenceTimer);
                    silenceTimer = setTimeout(() => {
                      completeTranscription();
                    }, 300);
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

    // Complete the transcription and notify callback
    function completeTranscription() {
      if (silenceTimer) {
        clearTimeout(silenceTimer);
        silenceTimer = null;
      }

      const transcript = finalTranscript || transcriptBuffer;

      if (transcript && onTranscriptComplete) {
        console.log(`[MediaStream] Completing transcription: "${transcript}"`);

        // Update the stream info with the transcript
        const streamInfo = activeStreams.get(callSid);
        if (streamInfo) {
          streamInfo.transcript = transcript;
          streamInfo.completed = true;
        }

        // Call the callback
        onTranscriptComplete(transcript, callSid);
      }

      // Reset buffers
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

module.exports = {
  initMediaStreamServer,
  registerStreamCallback,
  getStreamInfo,
  clearStream
};
