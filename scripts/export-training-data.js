#!/usr/bin/env node
// scripts/export-training-data.js
// Tool to export call logs as training examples for few-shot learning

const db = require('../src/lib/database');
const fewShotService = require('../src/services/few-shot-learning');
const readline = require('readline');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function question(prompt) {
  return new Promise(resolve => {
    rl.question(prompt, answer => resolve(answer));
  });
}

/**
 * Display a conversation transcript for review
 */
function displayTranscript(callLog) {
  console.log('\n' + '='.repeat(80));
  console.log(`Call SID: ${callLog.callSid}`);
  console.log(`Status: ${callLog.finalStatus}`);
  console.log(`Duration: ${callLog.durationSeconds}s`);
  console.log(`Confidence Score: ${callLog.confidenceScore?.toFixed(2) || 'N/A'}`);
  console.log('='.repeat(80));
  console.log('\nTRANSCRIPT:\n');
  console.log(callLog.transcript);
  console.log('\n' + '='.repeat(80));
}

/**
 * Main function to review and export calls
 */
async function main() {
  console.log('📚 Training Data Export Tool\n');
  console.log('This tool helps you turn real call conversations into training examples.\n');

  // Get all completed calls with high confidence
  const allCalls = db.getAllCallLogs();
  const candidates = allCalls.filter(call =>
    call.finalStatus === 'completed' &&
    call.confidenceScore >= 0.7 &&
    call.transcript
  );

  console.log(`Found ${candidates.length} high-quality completed calls to review.\n`);

  if (candidates.length === 0) {
    console.log('No calls available to export. Complete some successful calls first!');
    rl.close();
    return;
  }

  let exportedCount = 0;

  for (const call of candidates) {
    displayTranscript(call);

    const shouldExport = await question('\nExport this conversation as a training example? (y/n): ');

    if (shouldExport.toLowerCase() === 'y') {
      const qualityScore = await question('Rate the quality (1-10): ');
      const scenario = await question('Describe the scenario (e.g., "customer_asks_about_hours"): ');
      const whyGood = await question('Why is this conversation good? (optional): ');

      const example = fewShotService.exportFromCallLog(call, parseInt(qualityScore), scenario);

      if (whyGood.trim()) {
        example.why_this_is_good = whyGood.trim();
      }

      const success = fewShotService.addExample(example);

      if (success) {
        console.log('✅ Exported successfully!');
        exportedCount++;
      } else {
        console.log('❌ Failed to export');
      }
    }

    const continueReviewing = await question('\nContinue reviewing more calls? (y/n): ');
    if (continueReviewing.toLowerCase() !== 'y') {
      break;
    }
  }

  console.log(`\n✅ Exported ${exportedCount} new training examples!`);
  console.log(`Total examples now: ${fewShotService.examples.high_quality_examples.length}`);
  console.log('\nThe AI will now learn from these real conversations. 🎉\n');

  rl.close();
}

// Run the tool
main().catch(err => {
  console.error('Error:', err);
  rl.close();
  process.exit(1);
});
