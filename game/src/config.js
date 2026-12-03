// Ember Apex GP — configuration: the tracks, the racers and the tuning numbers.
// Everything the game balances on lives here, so a track or a car can be retuned
// by editing data instead of code.
export const CANVAS_W = 1280;
export const CANVAS_H = 720;
export const LAPS = 3;
export const ROAD_HALF = 46; // half the road width, in world pixels
export const CAR_RADIUS = 17; // collision circle radius

export const TUNING = {
  playerAccel: 560, // px/s^2 on the road
  playerTopSpeed: 560, // px/s on the road
  offroadAccel: 0.55, // multiplier while on the grass
  offroadTopSpeed: 300,
  reverseTopSpeed: 200,
  steerRate: 2.9, // rad/s at full lock and full grip
  roadGrip: 9.0, // how fast sideways velocity is scrubbed off, on road
  grassGrip: 4.5,
  driftGrip: 1.4, // handbrake held: the car slides
  drag: 0.22, // gentle exponential drag
  boostImpulse: 300, // px/s added by a boost pad
  boostCooldown: 1.2, // seconds before the same car can boost again
  kmh: 0.46, // px/s -> km/h shown on the speedometer
};

// Boost pads sit at fractions of the track length; the track builder turns
// each one into a chevron strip painted across the road.
export const TRACKS = [
  {
    id: 'ember',
    name: 'Ember Ridge',
    blurb: 'Twisty mountain pass. Brake early, drift the hairpin.',
    points: [
      [600, 1380], [1040, 1640], [1600, 1730], [2160, 1650], [2600, 1400],
      [2840, 960], [2720, 560], [2300, 350], [1760, 280], [1240, 360],
      [840, 600], [660, 960],
    ],
    boosts: [0.24, 0.66],
  },
  {
    id: 'harbor',
    name: 'Harbor Loop',
    blurb: 'Fast seaside sweepers with one nasty chicane.',
    points: [
      [700, 1320], [1300, 1670], [2000, 1710], [2660, 1400], [2900, 900],
      [2600, 440], [2000, 300], [1300, 360], [760, 600], [600, 960],
    ],
    boosts: [0.18, 0.55],
  },
];

// The field: the player plus four rivals. Each rival has its own silhouette
// (length/width), colour and skill, so the cars read apart at a glance.
export const RACERS = [
  { name: 'YOU', color: '#ff7a1a', dark: '#c85a08', length: 46, width: 24, player: true },
  { name: 'VEX', color: '#19c2c2', dark: '#0d8a8a', length: 44, width: 23, skill: 0.97 },
  { name: 'NOVA', color: '#a55eea', dark: '#7d3fc0', length: 48, width: 25, skill: 0.93 },
  { name: 'BOLT', color: '#ffd32a', dark: '#d9a400', length: 42, width: 22, skill: 0.90 },
  { name: 'MOSS', color: '#3ddc5a', dark: '#1f9e35', length: 50, width: 26, skill: 0.86 },
];

export const DIFFICULTY = [
  { id: 'rookie', name: 'ROOKIE', ai: 0.88, label: 'Relaxed rivals' },
  { id: 'pro', name: 'PRO', ai: 1.0, label: 'Even fight' },
  { id: 'legend', name: 'LEGEND', ai: 1.1, label: 'Rivals on rails' },
];
