// scripts/seed-menu.js - Add sample menu items for testing
const db = require('../src/lib/database');

console.log('🌱 Seeding menu database...\n');

// Sample restaurant menu
const sampleItems = [
  {
    name: 'Large Pepperoni Pizza',
    price_cents: 1599,
    category: 'Pizza',
    description: 'Classic large pizza with pepperoni',
    aliases: ['large pep', 'big pepperoni', 'pepperoni large'],
    required_choices: [],
    optional_modifiers: [
      { name: 'Extra Cheese', price_cents: 200 },
      { name: 'Extra Pepperoni', price_cents: 300 },
      { name: 'Well Done', price_cents: 0 }
    ],
    incompatible_with: []
  },
  {
    name: 'Medium Margherita Pizza',
    price_cents: 1299,
    category: 'Pizza',
    description: 'Fresh mozzarella, basil, and tomato sauce',
    aliases: ['margherita', 'cheese pizza', 'plain pizza'],
    required_choices: [],
    optional_modifiers: [
      { name: 'Extra Basil', price_cents: 0 },
      { name: 'Extra Mozzarella', price_cents: 200 }
    ],
    incompatible_with: []
  },
  {
    name: 'Small Veggie Pizza',
    price_cents: 1099,
    category: 'Pizza',
    description: 'Bell peppers, onions, mushrooms, olives',
    aliases: ['vegetable pizza', 'veggie small'],
    required_choices: [],
    optional_modifiers: [
      { name: 'Add Spinach', price_cents: 100 }
    ],
    incompatible_with: []
  },
  {
    name: 'Caesar Salad',
    price_cents: 899,
    category: 'Salads',
    description: 'Romaine lettuce with parmesan and croutons',
    aliases: ['caesar', 'classic salad'],
    required_choices: [],
    optional_modifiers: [
      { name: 'Add Grilled Chicken', price_cents: 400 },
      { name: 'Extra Dressing', price_cents: 50 }
    ],
    incompatible_with: []
  },
  {
    name: 'Garden Salad',
    price_cents: 699,
    category: 'Salads',
    description: 'Mixed greens with tomatoes and cucumbers',
    aliases: ['side salad', 'house salad'],
    required_choices: [],
    optional_modifiers: [
      { name: 'Add Avocado', price_cents: 200 }
    ],
    incompatible_with: []
  },
  {
    name: 'Garlic Bread',
    price_cents: 599,
    category: 'Sides',
    description: 'Toasted bread with garlic butter',
    aliases: ['garlic toast', 'bread sticks'],
    required_choices: [],
    optional_modifiers: [
      { name: 'Add Cheese', price_cents: 100 }
    ],
    incompatible_with: []
  },
  {
    name: 'Buffalo Wings',
    price_cents: 1299,
    category: 'Appetizers',
    description: '10 pieces with ranch or blue cheese',
    aliases: ['wings', 'chicken wings', 'hot wings'],
    required_choices: ['sauce'],
    optional_modifiers: [
      { name: 'Extra Sauce', price_cents: 50 },
      { name: 'Celery Sticks', price_cents: 0 }
    ],
    incompatible_with: []
  },
  {
    name: 'Coca-Cola (20oz)',
    price_cents: 299,
    category: 'Drinks',
    description: 'Classic Coca-Cola',
    aliases: ['coke', 'cola', 'soda'],
    required_choices: [],
    optional_modifiers: [],
    incompatible_with: []
  },
  {
    name: 'Bottled Water',
    price_cents: 199,
    category: 'Drinks',
    description: 'Purified bottled water',
    aliases: ['water', 'h2o'],
    required_choices: [],
    optional_modifiers: [],
    incompatible_with: []
  },
  {
    name: 'Tiramisu',
    price_cents: 699,
    category: 'Desserts',
    description: 'Classic Italian dessert',
    aliases: ['dessert', 'sweet'],
    required_choices: [],
    optional_modifiers: [],
    incompatible_with: []
  }
];

let successCount = 0;
let errorCount = 0;

for (const item of sampleItems) {
  try {
    const id = db.saveMenuItem(item);
    console.log(`✓ Added: ${item.name} ($${(item.price_cents / 100).toFixed(2)}) - ID: ${id}`);
    successCount++;
  } catch (err) {
    console.error(`✗ Failed: ${item.name} - ${err.message}`);
    errorCount++;
  }
}

console.log(`\n📊 Summary:`);
console.log(`   ✓ Successfully added: ${successCount} items`);
console.log(`   ✗ Failed: ${errorCount} items`);
console.log(`\n🎉 Done! Your menu is ready.`);
console.log(`\n💡 Next steps:`);
console.log(`   1. Start the server: npm start`);
console.log(`   2. Visit: http://localhost:3000/public/admin-menu.html`);
console.log(`   3. Make a test call to your Twilio number`);

db.close();
