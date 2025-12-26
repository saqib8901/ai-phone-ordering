#!/usr/bin/env node
// scripts/create-demo-calls.js
// Create demo call logs for testing the analytics dashboard

const db = require('../src/lib/database');

/**
 * Create realistic demo call logs
 */
function createDemoCalls() {
  console.log('[Demo Calls] Creating demo call logs...');

  const now = Date.now();
  const oneDay = 24 * 60 * 60 * 1000;
  const oneHour = 60 * 60 * 1000;

  const demoCalls = [
    // Successful completed call - today
    {
      call_sid: 'DEMO_CALL_001',
      customer_phone: '+15551234567',
      duration_seconds: 142,
      transcript: `[USER]: Hi, I'd like to order a pizza
[ASSISTANT]: Great! What kind of pizza would you like?
[USER]: Large pepperoni please
[ASSISTANT]: Perfect! Pickup or delivery?
[USER]: Delivery to 123 Main Street
[ASSISTANT]: Got it! Your large pepperoni pizza for delivery to 123 Main Street. Your total will be $18.99. Ready in about 30 minutes. Thanks!`,
      extracted_order: JSON.stringify({
        items: [{ name: 'Large Pepperoni Pizza', quantity: 1, price: 1599 }],
        deliveryMethod: 'delivery',
        deliveryAddress: '123 Main Street',
        customerPhone: '+15551234567'
      }),
      validation_errors: '[]',
      confidence_score: 0.95,
      final_status: 'completed',
      stt_confidence: 0.98,
      clarification_count: 0,
      confusion_count: 0,
      state_history: JSON.stringify([
        { fromState: 'GREETING', toState: 'ORDER_TAKING', timestamp: now - 140000 },
        { fromState: 'ORDER_TAKING', toState: 'ORDER_CONFIRMATION', timestamp: now - 30000 }
      ]),
      escalated: 0,
      escalation_reason: null,
      created_at: now - oneHour,
      updated_at: now - oneHour,
      tenant_id: 1
    },

    // Successful call with multiple items - today
    {
      call_sid: 'DEMO_CALL_002',
      customer_phone: '+15559876543',
      duration_seconds: 198,
      transcript: `[USER]: I want to order some food
[ASSISTANT]: Awesome! What can I get started for you?
[USER]: Two large pizzas - one pepperoni and one veggie supreme
[ASSISTANT]: Great choice! Anything else?
[USER]: And a 2-liter Coke
[ASSISTANT]: Perfect! Pickup or delivery?
[USER]: Pickup
[ASSISTANT]: Got it! Two large pizzas (pepperoni and veggie supreme) and a 2-liter Coke for pickup. Your total is $42.97. Ready in 25 minutes!`,
      extracted_order: JSON.stringify({
        items: [
          { name: 'Large Pepperoni Pizza', quantity: 1, price: 1599 },
          { name: 'Large Veggie Supreme Pizza', quantity: 1, price: 1799 },
          { name: '2-Liter Coke', quantity: 1, price: 399 }
        ],
        deliveryMethod: 'pickup',
        customerPhone: '+15559876543'
      }),
      validation_errors: '[]',
      confidence_score: 0.92,
      final_status: 'completed',
      stt_confidence: 0.94,
      clarification_count: 1,
      confusion_count: 0,
      state_history: JSON.stringify([
        { fromState: 'GREETING', toState: 'ORDER_TAKING', timestamp: now - (2 * oneHour) },
        { fromState: 'ORDER_TAKING', toState: 'ORDER_CONFIRMATION', timestamp: now - (2 * oneHour) + 180000 }
      ]),
      escalated: 0,
      escalation_reason: null,
      created_at: now - (2 * oneHour),
      updated_at: now - (2 * oneHour),
      tenant_id: 1
    },

    // Low confidence call with clarifications - yesterday
    {
      call_sid: 'DEMO_CALL_003',
      customer_phone: '+15555551234',
      duration_seconds: 256,
      transcript: `[USER]: [inaudible mumbling]
[ASSISTANT]: I'm sorry, I didn't catch that. What would you like to order?
[USER]: Pizza... large... um...
[ASSISTANT]: A large pizza - what toppings would you like?
[USER]: Pepperoni and... uh... sausage
[ASSISTANT]: Perfect! Large pizza with pepperoni and sausage. Pickup or delivery?
[USER]: Delivery
[ASSISTANT]: What's the delivery address?
[USER]: 456 Oak Avenue
[ASSISTANT]: Got it! Large pepperoni and sausage pizza for delivery to 456 Oak Avenue. Total is $19.99.`,
      extracted_order: JSON.stringify({
        items: [{ name: 'Large Pepperoni & Sausage Pizza', quantity: 1, price: 1999 }],
        deliveryMethod: 'delivery',
        deliveryAddress: '456 Oak Avenue',
        customerPhone: '+15555551234'
      }),
      validation_errors: '["Low STT confidence on first utterance"]',
      confidence_score: 0.62,
      final_status: 'completed',
      stt_confidence: 0.71,
      clarification_count: 3,
      confusion_count: 1,
      state_history: JSON.stringify([
        { fromState: 'GREETING', toState: 'CLARIFICATION', timestamp: now - oneDay },
        { fromState: 'CLARIFICATION', toState: 'ORDER_TAKING', timestamp: now - oneDay + 30000 },
        { fromState: 'ORDER_TAKING', toState: 'ORDER_CONFIRMATION', timestamp: now - oneDay + 200000 }
      ]),
      escalated: 0,
      escalation_reason: null,
      created_at: now - oneDay,
      updated_at: now - oneDay,
      tenant_id: 1
    },

    // Escalated call - yesterday
    {
      call_sid: 'DEMO_CALL_004',
      customer_phone: '+15551112222',
      duration_seconds: 89,
      transcript: `[USER]: I need to talk to a manager
[ASSISTANT]: Of course! Let me transfer you to a manager right away.
[USER]: Thank you
[ASSISTANT]: Transferring you now...`,
      extracted_order: null,
      validation_errors: '[]',
      confidence_score: 0.88,
      final_status: 'escalated',
      stt_confidence: 0.96,
      clarification_count: 0,
      confusion_count: 0,
      state_history: JSON.stringify([
        { fromState: 'GREETING', toState: 'ESCALATION', timestamp: now - oneDay + (3 * oneHour) }
      ]),
      escalated: 1,
      escalation_reason: 'Customer requested human assistance',
      created_at: now - oneDay + (3 * oneHour),
      updated_at: now - oneDay + (3 * oneHour),
      tenant_id: 1
    },

    // Failed call - 2 days ago
    {
      call_sid: 'DEMO_CALL_005',
      customer_phone: '+15553334444',
      duration_seconds: 45,
      transcript: `[USER]: Hello?
[ASSISTANT]: Hi! Welcome to Demo Pizza Restaurant. What can I get for you today?
[USER]: [call disconnected]`,
      extracted_order: null,
      validation_errors: '[]',
      confidence_score: 0.5,
      final_status: 'failed',
      stt_confidence: 0.85,
      clarification_count: 0,
      confusion_count: 0,
      state_history: JSON.stringify([
        { fromState: 'GREETING', toState: 'ERROR', timestamp: now - (2 * oneDay) }
      ]),
      escalated: 0,
      escalation_reason: null,
      created_at: now - (2 * oneDay),
      updated_at: now - (2 * oneDay),
      tenant_id: 1
    },

    // Another successful call - 2 days ago
    {
      call_sid: 'DEMO_CALL_006',
      customer_phone: '+15551234567',
      duration_seconds: 167,
      transcript: `[USER]: Can I get a large Hawaiian pizza?
[ASSISTANT]: Absolutely! Large Hawaiian pizza - anything else?
[USER]: That's all
[ASSISTANT]: Perfect! Pickup or delivery?
[USER]: Pickup please
[ASSISTANT]: Got it! One large Hawaiian pizza for pickup. Total is $16.99. Ready in 20-25 minutes!`,
      extracted_order: JSON.stringify({
        items: [{ name: 'Large Hawaiian Pizza', quantity: 1, price: 1699 }],
        deliveryMethod: 'pickup',
        customerPhone: '+15551234567'
      }),
      validation_errors: '[]',
      confidence_score: 0.97,
      final_status: 'completed',
      stt_confidence: 0.99,
      clarification_count: 0,
      confusion_count: 0,
      state_history: JSON.stringify([
        { fromState: 'GREETING', toState: 'ORDER_TAKING', timestamp: now - (2 * oneDay) + oneHour },
        { fromState: 'ORDER_TAKING', toState: 'ORDER_CONFIRMATION', timestamp: now - (2 * oneDay) + oneHour + 150000 }
      ]),
      escalated: 0,
      escalation_reason: null,
      created_at: now - (2 * oneDay) + oneHour,
      updated_at: now - (2 * oneDay) + oneHour,
      tenant_id: 1
    },

    // General conversation (no order) - today
    {
      call_sid: 'DEMO_CALL_007',
      customer_phone: '+15557778888',
      duration_seconds: 78,
      transcript: `[USER]: What's the capital of France?
[ASSISTANT]: Paris is the capital of France! It's known for the Eiffel Tower, amazing food, and art. Anything else you'd like to know?
[USER]: No, that's it. Thanks!
[ASSISTANT]: You're welcome! If you want to order something later, just give us a call!`,
      extracted_order: null,
      validation_errors: '[]',
      confidence_score: 0.91,
      final_status: 'completed',
      stt_confidence: 0.97,
      clarification_count: 0,
      confusion_count: 0,
      state_history: JSON.stringify([
        { fromState: 'GREETING', toState: 'FREE_CONVERSATION', timestamp: now - (3 * oneHour) },
        { fromState: 'FREE_CONVERSATION', toState: 'COMPLETED', timestamp: now - (3 * oneHour) + 60000 }
      ]),
      escalated: 0,
      escalation_reason: null,
      created_at: now - (3 * oneHour),
      updated_at: now - (3 * oneHour),
      tenant_id: 1
    }
  ];

  // Check if demo calls already exist
  const existingCall = db.getCallLog('DEMO_CALL_001');
  if (existingCall) {
    console.log('[Demo Calls] Demo calls already exist. Skipping creation.');
    console.log(`\n✅ ${demoCalls.length} demo calls are available for testing`);
    return;
  }

  // Insert demo calls directly
  const stmt = db.db.prepare(`
    INSERT INTO call_logs (call_sid, customer_phone, duration_seconds, transcript, extracted_order, validation_errors, confidence_score, final_status, stt_confidence, clarification_count, confusion_count, state_history, escalated, escalation_reason, created_at, updated_at, tenant_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  demoCalls.forEach(call => {
    stmt.run(
      call.call_sid,
      call.customer_phone,
      call.duration_seconds,
      call.transcript,
      call.extracted_order,
      call.validation_errors,
      call.confidence_score,
      call.final_status,
      call.stt_confidence,
      call.clarification_count,
      call.confusion_count,
      call.state_history,
      call.escalated,
      call.escalation_reason,
      call.created_at,
      call.updated_at,
      call.tenant_id
    );
    console.log(`[Demo Calls] Created call ${call.call_sid} - ${call.final_status}`);
  });

  console.log(`\n✅ Created ${demoCalls.length} demo call logs successfully!`);
  console.log('\nDemo Call Summary:');
  console.log('=================================');
  console.log(`- Completed calls: 5`);
  console.log(`- Escalated calls: 1`);
  console.log(`- Failed calls: 1`);
  console.log(`- Calls with transcripts: ${demoCalls.length}`);
  console.log(`- Speech-to-text confidence: Available for all calls`);
  console.log('=================================');
  console.log('\nYour dashboard should now show analytics and call history!');
}

// Run if called directly
if (require.main === module) {
  createDemoCalls();
  process.exit(0);
}

module.exports = { createDemoCalls };
