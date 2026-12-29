// Story mode (owner: story agent): every position used by the story, in one place. Pure data (no imports) so the node test can read it.
// All of them were checked against a headless build of the world: walkable (reachable from the spawn on foot), dry (or on a deck),
// off the fight stages and away from the pandits' writeup circles. `y` is only given where the ground is a deck above the terrain.
export const PLACES = {
  meenuStart: { x: 2.8, z: 86 },            // the opening: she runs up to the parked rickshaw
  meenuKeeper: { x: -10, z: -58 },
  meenuStone: { x: -73, z: -52 },
  meenuPond: { x: 64.5, z: 13 },

  keeper: { x: -12, z: -60 },               // Devayani-amma, mandapa forecourt
  ledger: { x: -13.4, z: -61 },
  stone: { x: -75, z: -54 },                // the endowment stone, watchtower ruins
  velu: { x: 7, z: 15.5 },                  // chai stall, the plaza
  ponni: { x: 15, z: 55 },                  // flower seller, river ghat
  basket: { x: -2, z: 45, y: 3.05 },        // on the stone bridge deck
  gopal: { x: -7, z: -34.5 },               // night watchman, outside the gopuram
  vetala: { x: -37, z: 17 },                // the Tenant, under the banyan
  cipher: { x: -70.5, z: -13.2 },           // chalked stone by the stepwell
  bellbox: { x: 64.2, z: 8.3 },             // water-lock, lotus pond shore
  bell0: { x: 62.8, z: 5.2 },
  bell1: { x: 62.8, z: 7.3 },
  bell2: { x: 62.8, z: 9.4 },
  bell3: { x: 62.8, z: 11.5 },
  ghatLamp: { x: 22, z: 50 },               // river ghat: where the last lamp is set afloat
  lampDrift: { x: 19, z: 41.5, y: 0.05 },   // and where it drifts to

  // where people gather
  finVelu: { x: -14.5, z: -58.5 },
  finGopal: { x: -9, z: -59.5 },
  finPonni: { x: -11, z: -64.2 },
  finSahaj: { x: -8.8, z: -62.8 },
  ghatDevayani: { x: 20, z: 49 },
  ghatMeenu: { x: 24, z: 50 },
  ghatVelu: { x: 17, z: 50.5 },
  ghatPonni: { x: 26, z: 51 },
  ghatGopal: { x: 15, z: 51 },
  ghatSahaj: { x: 28, z: 52 },

  // optional old stones
  loreHill: { x: 90, z: -66 },
  loreHoysala: { x: -98, z: 20 },
  loreTorana: { x: 38, z: 76 },
};

// the walk Baba Sahaj takes from the banyan to the stepwell stone (he is followed along it)
export const TAIL = [
  { x: -40, z: 15 }, { x: -42, z: 10 }, { x: -44.4, z: 4.6 }, { x: -52, z: -1.3 }, { x: -61, z: -8.4 }, { x: -69.5, z: -15 },
];
