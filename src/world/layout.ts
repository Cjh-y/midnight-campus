export const LAYOUT = {
  spawn: { x: 0, y: 0, z: 46.5 },

  building: {
    xMin: -23.2,
    xMax: 18.2,
    zMin: -9.4,
    zMax: 8.2,
    frontZ: 8.2,
    floorHeight: 3.6,
    wallHeight: 11.2,
  },

  corridor: {
    xMin: -16,
    xMax: 16,
    zMin: -1.45,
    zMax: 1.45,
    ceiling: 3.35,
  },

  lobby: {
    xMin: -4.2,
    xMax: 4.2,
    zMin: 1.45,
    zMax: 8.2,
  },

  stairwell: {
    xMin: -23.0,
    xMax: -16.0,
    zMin: -2.75,
    zMax: 2.75,
    width: 7.0,
    depth: 5.5,
    flightAxStart: -16,
    flightAxEnd: -19.6,
    flightBxStart: -19.6,
    flightBxEnd: -16,
    flightAZMin: -2.45,
    flightAZMax: -0.2,
    flightBZMin: 0.2,
    flightBZMax: 2.45,
    landingXMin: -23,
    landingXMax: -19.6,
    rise: 1.8,
  },

  rooms: {
    classroom101: { xMin: -14.2, xMax: -6.6, zMin: -9.2, zMax: -1.45, doorX: -10.4 },
    classroom102: { xMin: -4.4, xMax: 3.6, zMin: -9.2, zMax: -1.45, doorX: 0.4 },
    classroom103: { xMin: 5.2, xMax: 13.9, zMin: -9.2, zMax: -1.45, doorX: 9.4 },
    office: { xMin: 5.2, xMax: 13.9, zMin: -9.2, zMax: -1.45, doorX: 8.2 },
    broadcast: { xMin: -14.2, xMax: -6.6, zMin: 1.45, zMax: 8.2, doorX: -11.0 },
  },

  guard: { x: 6.2, z: 23.4, w: 3.2, d: 2.5, h: 2.7, doorX: 4.55, doorZ: 23.4 },
  gate: { z: 39.5, halfWidth: 5.6 },
  lamps: [
    { x: -7.6, z: 12.0 },
    { x: 7.6, z: 17.8 },
    { x: -7.6, z: 28.5 },
    { x: 7.6, z: 34.5 },
  ],
  bikeRack: { x: -6.0, z: 22.0 },
  boards: [
    { x: -8.0, z: 18.5, rot: 0.05 },
    { x: 9.8, z: 14.2, rot: -0.1 },
  ],
} as const;

export const INTERACT_DISTANCE = 2.25;
