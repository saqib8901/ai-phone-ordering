// src/services/few-shot-learning.js
const fs = require('fs');
const path = require('path');

const EXAMPLES_PATH = path.join(__dirname, '../../config/example-conversations.json');
const ENABLE_FEW_SHOT = process.env.ENABLE_FEW_SHOT_LEARNING !== 'false'; // Enabled by default
const EXAMPLE_COUNT = parseInt(process.env.FEW_SHOT_EXAMPLE_COUNT || '3', 10);

/**
 * Few-Shot Learning Service
 * Injects example conversations into LLM prompts to teach human-like conversation patterns
 */
class FewShotLearningService {
  constructor() {
    this.examples = null;
    this.loadExamples();
  }

  /**
   * Load example conversations from JSON file
   */
  loadExamples() {
    try {
      const raw = fs.readFileSync(EXAMPLES_PATH, 'utf8');
      this.examples = JSON.parse(raw);
      console.log(`[FewShotLearning] Loaded ${this.examples.high_quality_examples?.length || 0} example conversations`);
    } catch (err) {
      console.error('[FewShotLearning] Failed to load examples:', err.message);
      this.examples = { high_quality_examples: [], avoid_these_patterns: [] };
    }
  }

  /**
   * Reload examples from disk (useful for live updates)
   */
  reloadExamples() {
    this.loadExamples();
  }

  /**
   * Get N random high-quality example conversations
   * @param {number} count - Number of examples to retrieve
   * @returns {Array} Array of example conversation objects
   */
  getRandomExamples(count = EXAMPLE_COUNT) {
    if (!this.examples || !this.examples.high_quality_examples) {
      return [];
    }

    const examples = [...this.examples.high_quality_examples];

    // Shuffle and take N examples
    const shuffled = examples.sort(() => 0.5 - Math.random());
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }

  /**
   * Get examples filtered by scenario type
   * @param {string} scenarioType - Type of scenario to filter by
   * @param {number} count - Number of examples
   * @returns {Array} Filtered examples
   */
  getExamplesByScenario(scenarioType, count = 2) {
    if (!this.examples || !this.examples.high_quality_examples) {
      return [];
    }

    const filtered = this.examples.high_quality_examples.filter(ex =>
      ex.scenario.includes(scenarioType)
    );

    return filtered.slice(0, count);
  }

  /**
   * Convert example conversations to message format for OpenAI
   * @param {Array} examples - Array of example conversation objects
   * @returns {Array} Array of message objects ready for OpenAI
   */
  formatExamplesAsMessages(examples) {
    const messages = [];

    examples.forEach((example, idx) => {
      // Add a separator comment
      if (idx > 0) {
        messages.push({
          role: 'system',
          content: '---'
        });
      }

      // Add scenario description
      messages.push({
        role: 'system',
        content: `Example ${idx + 1}: ${example.scenario.replace(/_/g, ' ')} (Quality: ${example.quality_score}/10)`
      });

      // Add the conversation transcript
      messages.push(...example.transcript);

      // Optionally add why this is good
      if (example.why_this_is_good) {
        messages.push({
          role: 'system',
          content: `Why this works: ${example.why_this_is_good}`
        });
      }
    });

    return messages;
  }

  /**
   * Get formatted system message with examples for OpenAI prompt
   * @param {Object} options
   * @param {number} options.exampleCount - Number of examples to include
   * @param {string} options.scenarioFilter - Optional scenario filter
   * @returns {string} Formatted system message with examples
   */
  getExamplesPrompt({ exampleCount = EXAMPLE_COUNT, scenarioFilter = null } = {}) {
    if (!ENABLE_FEW_SHOT) {
      return '';
    }

    const examples = scenarioFilter
      ? this.getExamplesByScenario(scenarioFilter, exampleCount)
      : this.getRandomExamples(exampleCount);

    if (examples.length === 0) {
      return '';
    }

    let prompt = '\n\n**LEARN FROM THESE EXAMPLE CONVERSATIONS**\n\n';
    prompt += 'Study how these conversations flow naturally. Notice the:\n';
    prompt += '- Warm, enthusiastic tone ("Great choice!", "Love it!", "Perfect!")\n';
    prompt += '- Follow-up questions that close the loop ("Does that work?", "Make sense?")\n';
    prompt += '- Graceful handling of problems (always offer alternatives)\n';
    prompt += '- Natural transitions between topics\n';
    prompt += '- Active listening (references what customer said earlier)\n\n';

    examples.forEach((example, idx) => {
      prompt += `**Example ${idx + 1}: ${example.scenario.replace(/_/g, ' ')}** (Quality: ${example.quality_score}/10)\n\n`;

      example.transcript.forEach(msg => {
        const speaker = msg.role === 'user' ? 'CUSTOMER' : 'YOU';
        prompt += `${speaker}: "${msg.content}"\n`;
      });

      if (example.why_this_is_good) {
        prompt += `\n✅ Why this works: ${example.why_this_is_good}\n`;
      }

      prompt += '\n---\n\n';
    });

    // Add anti-patterns
    if (this.examples.avoid_these_patterns && this.examples.avoid_these_patterns.length > 0) {
      prompt += '**PATTERNS TO AVOID**\n\n';

      this.examples.avoid_these_patterns.slice(0, 3).forEach((antiPattern, idx) => {
        prompt += `${idx + 1}. ❌ DON'T say: "${antiPattern.bad_example.content}"\n`;
        prompt += `   Reason: ${antiPattern.why_bad}\n`;
        prompt += `   ✅ INSTEAD say: "${antiPattern.better_version.content}"\n\n`;
      });
    }

    prompt += '**NOW, use these patterns in your responses below.**\n';

    return prompt;
  }

  /**
   * Get contextual examples based on current conversation state
   * @param {Object} session - Current session object
   * @returns {string} Contextual examples prompt
   */
  getContextualExamples(session) {
    if (!ENABLE_FEW_SHOT) {
      return '';
    }

    // Determine what scenario is most relevant
    let scenarioFilter = null;

    if (session.conversationContext?.lastInformationalTopic) {
      // They just asked a policy question
      scenarioFilter = 'asks_about';
    } else if (session.order?.items?.length === 0) {
      // Just starting the order
      scenarioFilter = 'customer_orders';
    } else if (session.lastUserInput?.toLowerCase().includes('actually')) {
      // Customer is changing their mind
      scenarioFilter = 'changes_mind';
    }

    return this.getExamplesPrompt({
      exampleCount: 2,
      scenarioFilter
    });
  }

  /**
   * Add a new example conversation to the dataset
   * @param {Object} example - New example conversation
   * @param {string} example.scenario - Scenario name
   * @param {number} example.quality_score - Quality rating (1-10)
   * @param {Array} example.transcript - Conversation transcript
   * @param {string} example.why_this_is_good - Explanation
   * @returns {boolean} Success status
   */
  addExample(example) {
    try {
      if (!this.examples) {
        this.loadExamples();
      }

      // Validate example structure
      if (!example.scenario || !example.transcript || !Array.isArray(example.transcript)) {
        throw new Error('Invalid example structure');
      }

      // Add to in-memory examples
      this.examples.high_quality_examples.push(example);

      // Save to disk
      fs.writeFileSync(EXAMPLES_PATH, JSON.stringify(this.examples, null, 2), 'utf8');

      console.log(`[FewShotLearning] Added new example: ${example.scenario}`);
      return true;
    } catch (err) {
      console.error('[FewShotLearning] Failed to add example:', err.message);
      return false;
    }
  }

  /**
   * Export conversation transcript from call logs as a training example
   * @param {Object} callLog - Call log from database
   * @param {number} qualityScore - Quality rating (1-10)
   * @param {string} scenario - Scenario description
   * @returns {Object} Formatted example ready to add
   */
  exportFromCallLog(callLog, qualityScore, scenario) {
    // Parse transcript string into message array
    const lines = callLog.transcript.split('\n');
    const transcript = [];

    lines.forEach(line => {
      const match = line.match(/\[(USER|ASSISTANT)\]:\s*(.+)/);
      if (match) {
        transcript.push({
          role: match[1].toLowerCase(),
          content: match[2].trim()
        });
      }
    });

    return {
      scenario,
      quality_score: qualityScore,
      transcript,
      why_this_is_good: 'Exported from real conversation',
      exported_from_call: callLog.callSid,
      exported_at: new Date().toISOString()
    };
  }

  /**
   * Check if few-shot learning is enabled
   * @returns {boolean}
   */
  isEnabled() {
    return ENABLE_FEW_SHOT;
  }
}

// Singleton instance
const fewShotService = new FewShotLearningService();

module.exports = fewShotService;
