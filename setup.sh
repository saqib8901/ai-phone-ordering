#!/bin/bash
# setup.sh - Quick setup script for AI Phone Ordering System v2

set -e

echo "================================"
echo "AI Phone Ordering System v2"
echo "Setup Script"
echo "================================"
echo ""

# Check Node.js version
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18+ first."
    exit 1
fi

NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js version $NODE_VERSION is too old. Please upgrade to Node.js 18+."
    exit 1
fi

echo "✅ Node.js $(node -v) detected"
echo ""

# Install dependencies
echo "📦 Installing dependencies..."
npm install

echo ""
echo "✅ Dependencies installed"
echo ""

# Create .env if it doesn't exist
if [ ! -f .env ]; then
    echo "📝 Creating .env file..."
    cp .env.example .env
    echo "✅ .env file created from template"
    echo ""
    echo "⚠️  IMPORTANT: Edit .env and add your API keys:"
    echo "   - OPENAI_API_KEY=sk-..."
    echo "   - SQUARE_ACCESS_TOKEN=... (optional)"
    echo "   - SQUARE_LOCATION_ID=... (optional)"
    echo ""
else
    echo "✅ .env file already exists"
    echo ""
fi

# Create data directory
if [ ! -d data ]; then
    echo "📁 Creating data directory..."
    mkdir -p data
    echo "✅ Data directory created"
    echo ""
fi

# Create audio directory
if [ ! -d audio-responses ]; then
    echo "📁 Creating audio-responses directory..."
    mkdir -p audio-responses
    echo "✅ Audio directory created"
    echo ""
fi

# Run tests
echo "🧪 Running tests..."
npm test

echo ""
echo "================================"
echo "✅ Setup Complete!"
echo "================================"
echo ""
echo "Next steps:"
echo "1. Edit .env and add your API keys"
echo "2. Customize config/business.json with your business info"
echo "3. Update src/lib/pricing.js with your prices (or use Square catalog)"
echo "4. Run 'npm start' to start the server"
echo "5. Set up Twilio webhook to point to your server URL"
echo ""
echo "Quick commands:"
echo "  npm start     - Start production server"
echo "  npm run dev   - Start development server (auto-reload)"
echo "  npm test      - Run test suite"
echo ""
echo "Documentation:"
echo "  README.md       - Full documentation"
echo "  MIGRATION.md    - Migration guide from v1"
echo "  API.md          - API documentation"
echo ""
echo "Happy ordering! 🍕☎️"
