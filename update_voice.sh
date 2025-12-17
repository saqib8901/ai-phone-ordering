#!/bin/bash
# Replace saySSML with sayWithElevenLabs and add callSid parameter

sed -i '' 's/saySSML(gather, reply, { rate: '\''92%'\'', session });/await sayWithElevenLabs(gather, reply, { rate: '\''92%'\'', session, callSid });/g' src/routes/voice.js
sed -i '' 's/saySSML(gather, reply, { session });/await sayWithElevenLabs(gather, reply, { session, callSid });/g' src/routes/voice.js
sed -i '' 's/saySSML(gather, repairLine(), { session });/await sayWithElevenLabs(gather, repairLine(), { session, callSid });/g' src/routes/voice.js
sed -i '' 's/saySSML(gather, switchReply, { rate: '\''92%'\'', session });/await sayWithElevenLabs(gather, switchReply, { rate: '\''92%'\'', session, callSid });/g' src/routes/voice.js
sed -i '' 's/saySSML(gather, fallbackReply, { session });/await sayWithElevenLabs(gather, fallbackReply, { session, callSid });/g' src/routes/voice.js
sed -i '' 's/saySSML(gather, hedge, { session });/await sayWithElevenLabs(gather, hedge, { session, callSid });/g' src/routes/voice.js
sed -i '' 's/saySSML(gather, fallback, { session });/await sayWithElevenLabs(gather, fallback, { session, callSid });/g' src/routes/voice.js
sed -i '' 's/saySSML(twiml, closingLine, { rate: '\''90%'\'', session });/await sayWithElevenLabs(twiml, closingLine, { rate: '\''90%'\'', session, callSid });/g' src/routes/voice.js
