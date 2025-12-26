# Few-Shot Learning Guide 📚

## What is This?

**Few-shot learning** teaches your AI to sound more human-like by showing it examples of great conversations. Instead of fine-tuning a model (expensive and complex), we inject real conversation examples directly into the AI's prompt.

Think of it like training a new employee: you show them how experienced staff handle calls, and they learn by example.

---

## How It Works

### 1. **Example Conversations** (`config/example-conversations.json`)

We've included 6 high-quality example conversations that demonstrate:
- ✅ Natural flow with follow-up questions
- ✅ Graceful handling of problems (with alternatives)
- ✅ Enthusiastic, warm tone
- ✅ Active listening and context awareness

### 2. **Automatic Injection**

When enabled, the system:
1. Randomly selects 3 examples before each AI response
2. Injects them into the OpenAI prompt
3. AI learns the patterns and mimics the style

### 3. **Real Conversation Export**

After real calls, you can:
- Review call transcripts
- Rate them 1-10 for quality
- Export the best ones as new training examples
- The AI learns from YOUR actual successful calls

---

## Setup & Configuration

### Enable Few-Shot Learning

Add to your `.env`:

```bash
# Few-shot learning (enabled by default)
ENABLE_FEW_SHOT_LEARNING=true

# How many examples to inject per prompt (default: 3)
FEW_SHOT_EXAMPLE_COUNT=3
```

### Check Status

When you start the server, you'll see:

```
=== AI Phone Ordering System ===
Few-shot learning: ENABLED (6 examples)
================================
```

---

## Adding Training Examples

### Method 1: From Real Calls (Recommended)

After you've had some successful calls:

```bash
# Run the interactive export tool
node scripts/export-training-data.js
```

The tool will:
1. Show you high-quality completed calls
2. Let you review the transcript
3. Ask if you want to export it
4. Rate the quality (1-10)
5. Describe the scenario
6. Save it to `config/example-conversations.json`

**Example workflow:**
```
Found 12 high-quality completed calls to review.

================================================================================
Call SID: CA1234567890
Status: completed
Duration: 45s
Confidence Score: 0.92
================================================================================

TRANSCRIPT:

[ASSISTANT]: Hey there! What can I get started for you today?
[USER]: Large pepperoni pizza
[ASSISTANT]: Great choice! Pickup or delivery?
...

Export this conversation as a training example? (y/n): y
Rate the quality (1-10): 9
Describe the scenario: simple_order_smooth_flow
Why is this conversation good? Natural enthusiasm and clear confirmations

✅ Exported successfully!
```

### Method 2: Via API

Use the training API to rate and export calls programmatically:

```bash
# Rate a call and export it as a training example
curl -X POST http://localhost:3000/api/training/rate-call \
  -H "Content-Type: application/json" \
  -d '{
    "callSid": "CA1234567890",
    "qualityScore": 9,
    "scenario": "customer_asks_about_delivery_zone",
    "whyGood": "Graceful denial with helpful alternative",
    "exportAsExample": true
  }'
```

### Method 3: Manual JSON Editing

Edit `config/example-conversations.json` directly:

```json
{
  "high_quality_examples": [
    {
      "scenario": "your_scenario_name",
      "quality_score": 9,
      "transcript": [
        {"role": "assistant", "content": "Hey there! What can I get for you?"},
        {"role": "user", "content": "Pizza"},
        {"role": "assistant", "content": "Awesome! What size?"}
      ],
      "why_this_is_good": "Brief, enthusiastic, asks natural follow-up"
    }
  ]
}
```

---

## Training API Endpoints

### `GET /api/training/examples`
Get all current training examples

```bash
curl http://localhost:3000/api/training/examples
```

Response:
```json
{
  "examples": [...],
  "totalCount": 6,
  "enabled": true
}
```

### `GET /api/training/recent-calls`
Get recent high-quality calls that could become examples

```bash
curl "http://localhost:3000/api/training/recent-calls?limit=10&minConfidence=0.7"
```

### `POST /api/training/rate-call`
Rate and optionally export a call

```bash
curl -X POST http://localhost:3000/api/training/rate-call \
  -H "Content-Type: application/json" \
  -d '{
    "callSid": "CA123",
    "qualityScore": 8,
    "scenario": "handles_confusion_well",
    "whyGood": "Patient rephrasing",
    "exportAsExample": true
  }'
```

### `POST /api/training/reload`
Reload examples from disk (useful after manual edits)

```bash
curl -X POST http://localhost:3000/api/training/reload
```

### `DELETE /api/training/example/:index`
Remove a training example by index

```bash
curl -X DELETE http://localhost:3000/api/training/example/2
```

---

## Best Practices

### What Makes a Good Training Example?

✅ **DO include examples that:**
- Show natural, conversational flow
- Handle edge cases gracefully (out of stock, confusion, etc.)
- Demonstrate enthusiasm and warmth
- Use follow-up questions ("Does that work?", "Make sense?")
- Offer alternatives when saying "no"
- Are relatively short (under 10 exchanges)

❌ **DON'T include examples that:**
- Are robotic or transactional
- Just say "no" without alternatives
- Have errors or confusion
- Are too long or repetitive
- Lack personality

### How Many Examples Should You Have?

- **Minimum**: 5-6 (we provide this)
- **Sweet spot**: 10-15 diverse scenarios
- **Maximum**: 20-25 (more can dilute effectiveness)

Quality > Quantity. Better to have 10 great examples than 50 mediocre ones.

### Example Scenarios to Cover

1. ✅ Simple straightforward order
2. ✅ Customer asks policy question mid-order
3. ✅ Customer confused about menu/sizes
4. ✅ Item unavailable, offers alternative
5. ✅ Customer changes mind mid-order
6. ✅ Delivery zone denial, suggests pickup
7. Customer with dietary restrictions
8. Multiple items with upsell
9. Rushed customer (brief, efficient)
10. Chatty customer (warmer, more engaged)

---

## Monitoring & Iteration

### Check What Examples Are Being Used

The AI randomly selects examples each time. To see what it's learning from:

```bash
curl http://localhost:3000/api/training/examples | jq '.examples[] | .scenario'
```

### Refresh Examples Live

After editing `example-conversations.json`:

```bash
curl -X POST http://localhost:3000/api/training/reload
```

No server restart needed!

### A/B Testing Different Examples

1. Keep two versions of `example-conversations.json`
2. Swap them and reload
3. Compare call quality metrics
4. Keep the better-performing set

---

## Advanced: Contextual Examples

The system can choose examples based on conversation context:

- If customer just asked about hours → shows "policy question" examples
- If just starting order → shows "initial greeting" examples
- If customer says "actually" → shows "handles corrections" examples

This is automatically enabled when the session object is passed to the AI.

---

## Troubleshooting

### "Few-shot learning: DISABLED"

Check your `.env`:
```bash
ENABLE_FEW_SHOT_LEARNING=true
```

### "0 examples loaded"

1. Check `config/example-conversations.json` exists
2. Verify JSON syntax is valid
3. Check server logs for parse errors

### Prompts getting too long / token limit errors

Reduce example count:
```bash
FEW_SHOT_EXAMPLE_COUNT=2
```

Or keep conversation history shorter (already limited to last 10 messages).

---

## How This Compares to Fine-Tuning

| Aspect | Few-Shot Learning (This) | Fine-Tuning |
|--------|-------------------------|-------------|
| **Cost** | Free (uses existing API) | Expensive ($100s+) |
| **Speed** | Immediate | Days/weeks |
| **Flexibility** | Change anytime | Permanent until retrained |
| **Technical Difficulty** | Easy (JSON edits) | Complex (data prep, training) |
| **Best For** | Conversation style & patterns | Domain-specific knowledge |

**TL;DR**: Few-shot learning is perfect for teaching conversational style. Fine-tuning is better for specialized knowledge (e.g., medical terminology).

---

## Example Workflow

### Week 1: Use Provided Examples
- Start with the 6 examples we provide
- Make 20-30 test calls
- See what works and what doesn't

### Week 2: Export Your Best Calls
```bash
node scripts/export-training-data.js
```
- Review your best calls (confidence > 0.8)
- Export 5-10 new examples
- Now you have 11-16 examples total

### Week 3: Refine
- Remove examples that don't match your style
- Add examples for edge cases you encounter
- Test and iterate

### Ongoing: Continuous Improvement
- After every 50 calls, review transcripts
- Export 1-2 exceptional conversations
- Replace weaker examples
- The AI gets better over time!

---

## Next Steps

1. ✅ Enable few-shot learning in `.env`
2. ✅ Make 10-20 test calls
3. ✅ Run `node scripts/export-training-data.js`
4. ✅ Export your best 3-5 calls
5. ✅ Test again and see the improvement!

---

Need help? Check the main README or open an issue on GitHub.

Happy training! 🎉
