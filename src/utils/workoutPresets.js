// Curated Workout Splits, Nutrition Presets, POS Add-On Catalog & Schedule Helpers

export const WORKOUT_ROUTINE_PRESETS = {
  ppl: {
    label: 'Push / Pull / Legs (Intermediate)',
    text: `Mon — Push: Bench Press 4x8, Incline DB Press 3x10, Overhead Press 3x10, Triceps Pushdown 3x12
Tue — Pull: Deadlift 3x5, Lat Pulldown 4x10, Seated Row 3x12, Barbell Curl 3x12
Wed — Active Cardio & Core: 25m Incline Walk + Planks 3x60s
Thu — Legs: Barbell Squat 4x8, Romanian Deadlift 3x10, Leg Press 3x12, Calf Raises 4x15
Fri — Upper Power: Bench 3x6, Pull-Ups 3xMax, Lateral Raises 4x15
Sat — Conditioning: Kettlebell Swings + 20m HIIT`
  },
  fatloss: {
    label: 'Fat Loss + Conditioning',
    text: `Mon — Full Body Strength + 20m Treadmill Brisk Walk
Tue — HIIT Circuit (4 rounds): Goblet Squat, Push-ups, KB Swing, Mountain Climbers + Core
Wed — Recovery Walk 8,000+ steps & Mobility
Thu — Upper Body + Rowing Intervals (10x 1 min hard / 1 min easy)
Fri — Lower Body + Stairmaster 20m
Sat — Outdoor Jog / Functional Circuit`
  },
  beginner: {
    label: 'Beginner 4-Day Foundation',
    text: `Mon (Full Body A): Goblet Squat 3x10, Chest Press Machine 3x12, Lat Pulldown 3x12, Plank 3x40s
Tue — Rest / 7,500 Steps
Wed (Full Body B): Leg Press 3x12, Shoulder Press 3x10, Seated Row 3x12, Back Extension 3x12
Thu — Rest / Stretch
Fri (Repeat Full Body A with progressive weight)
Sat (Optional Light Cardio 25m Cycling + Mobility)`
  }
};

export const DIET_GUIDANCE_PRESETS = {
  veg_protein: {
    label: 'High-Protein Veg (~1,900 kcal)',
    text: `Target: ~1,900 kcal • 120g+ Protein • 3.5L Water
• Breakfast: Paneer Bhurji (150g low-fat) / Moong Dal Chilla + 250ml milk
• Lunch: 2 Multigrain Roti + 1 bowl Dal/Rajma + 150g Curd + Mixed Salad
• Pre-Workout (45m prior): Black coffee + 1 banana + 5 almonds
• Post-Workout: 1 scoop Whey Protein in water
• Dinner: Soya chunks (50g dry) or 150g Tofu stir-fry + sautéed veggies`
  },
  lean_gain: {
    label: 'Lean Muscle Gain (~2,500 kcal)',
    text: `Target: ~2,500 kcal • 150g Protein • Complex Carbs
• Breakfast: 4 Whole Eggs (or 3 eggs + 3 whites) + 2 Brown Bread toast + Oats 50g
• Lunch: 180g Chicken Breast / Fish + 180g cooked Rice + Dal + Veggies
• Pre-Workout: 1 Apple + 1 tbsp Peanut Butter + Black Coffee
• Post-Workout: 1 scoop Whey Protein + Creatine Monohydrate (3–5g)
• Dinner: 150g Chicken / Paneer + Sweet Potato / Roti + Green Salad`
  }
};

export const POS_ADDON_PRESETS = [
  { id: 'addon_day_pass', name: '1-Day Walk-In Guest Pass', priceRupees: 300, ptCredits: 0, lockerPrompt: false, icon: 'confirmation_number' },
  { id: 'addon_pt_12', name: 'Personal Training Pack (12 Sessions)', priceRupees: 6000, ptCredits: 12, lockerPrompt: false, icon: 'fitness_center' },
  { id: 'addon_pt_24', name: 'Personal Training Pack (24 Sessions)', priceRupees: 11000, ptCredits: 24, lockerPrompt: false, icon: 'fitness_center' },
  { id: 'addon_locker_1m', name: 'Monthly Private Locker Rental', priceRupees: 500, ptCredits: 0, lockerPrompt: true, icon: 'lock' },
  { id: 'addon_whey', name: 'Post-Workout Whey Shake / Beverage', priceRupees: 180, ptCredits: 0, lockerPrompt: false, icon: 'local_cafe' },
  { id: 'addon_custom', name: 'Custom Retail / PT / Merchandise Item', priceRupees: 500, ptCredits: 0, lockerPrompt: false, icon: 'shopping_bag' }
];

export const POPULAR_EXERCISES = [
  'Bench Press',
  'Squat',
  'Deadlift',
  'Overhead Press',
  'Lat Pulldown',
  'Barbell Row',
  'Leg Press',
  'Treadmill Run'
];

export function parseClassScheduleLines(rawText) {
  return String(rawText || '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
    .slice(0, 15)
    .map(line => {
      const parts = line.split('|').map(p => p.trim());
      return {
        time: parts[0] || '07:00 AM',
        title: parts[1] || line,
        coach: parts[2] || 'Gym Floor Coach',
        slots: parts[3] || 'Open Batch'
      };
    });
}
