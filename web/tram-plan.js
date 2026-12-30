// The plan of a TMK 2200's inside: one table for the model (blender/tmk2200.py reads this very text) and for the page, which
// seats people in it (web/street.js) and puts the visitor's eyes there (web/passenger.js).
//
// Known: 41 seats and room for 161 to stand in the cars from 2271 on (46 and 156 in the first seventy); in those later cars
// the seats over the wheels face the aisle, the ways between them are wider and more rails hang from the ceiling; six
// doors, all on the right; the wheels stand inside the car, for a floor this low has no axles. Not known from any drawing:
// where along the car each seat is. That is laid out here to those numbers.
//
// Metres from a section's middle: x forward, y to the left. A seat: [x, y, the way it faces], in degrees from forward
// round to the left. A pole: [x, y]. A box over the wheels: [from, to]. A place to stand: [x, y, the way one faces].
export const PLAN = {
  "front": {
    "seats": [[-1.58, 0.66, -90], [-1.06, 0.66, -90], [-0.54, 0.66, -90], [-0.02, 0.66, -90],
              [-1.58, -0.66, 90], [-1.06, -0.66, 90], [-0.54, -0.66, 90], [-0.02, -0.66, 90], [0.86, 0.80, 180]],
    "poles": [[0.42, -0.50], [-1.98, 0.45], [-1.98, -0.45], [0.40, 0.45]],
    "wheels": [[-2.04, 0.44]],
    "stands": [[0.78, -0.20, 200], [-2.62, 0.42, -40], [-2.90, -0.45, 60]]
  },
  "second": {
    "seats": [[-0.62, -0.440, 0], [-0.62, -0.880, 0], [0.62, -0.440, 180], [0.62, -0.880, 180],
              [-0.62, 0.86, 0], [0.62, 0.86, 180], [-2.72, 0.86, 0], [2.72, 0.86, 180]],
    "poles": [[-2.52, -0.60], [-1.00, -0.60], [1.00, -0.60], [2.52, -0.60], [-1.00, 0.62], [1.00, 0.62]],
    "wheels": [],
    "stands": [[-1.75, -0.30, 100], [1.62, 0.45, -80], [-1.70, 0.48, -20], [1.80, -0.42, 170]]
  },
  "middle": {
    "seats": [[-0.78, 0.66, -90], [-0.26, 0.66, -90], [0.26, 0.66, -90], [0.78, 0.66, -90],
              [-0.78, -0.66, 90], [-0.26, -0.66, 90], [0.26, -0.66, 90], [0.78, -0.66, 90]],
    "poles": [[-1.20, 0.45], [1.20, -0.45]],
    "wheels": [[-1.24, 1.24]],
    "stands": []
  },
  "rear": {
    "seats": [[0.28, 0.66, -90], [0.80, 0.66, -90], [1.32, 0.66, -90],
              [0.28, -0.66, 90], [0.80, -0.66, 90], [1.32, -0.66, 90], [-1.15, 0.84, 0], [-1.15, -0.84, 0]],
    "poles": [[2.06, -0.50], [3.08, -0.56], [2.06, 0.45]],
    "wheels": [[-0.44, 2.04]],
    "stands": [[2.55, 0.30, -90], [2.72, -0.30, 100], [-0.72, 0.02, 0]]
  }
};
// The rails overhead: how far from the middle of the car they run, how high over the rails, and the step from strap to strap.
export const RAIL = { "y": 0.50, "h": 2.24, "step": 0.62 };
// Each section from end to end of its passengers' room, and which of the model's meshes it is.
export const ROOM = { "front": [-3.45, 1.20], "second": [-3.15, 3.15], "middle": [-1.80, 1.80], "rear": [-2.23, 3.45] };
export const SECTION_MESH = ['front', 'second', 'middle', 'second', 'rear'];
// The printed things aboard, each at its place on one sheet of 1024 x 512 (web/tram-panels.js draws it): [left, top, width,
// height]. The map over the doors is the line's own, with the stops it calls at today.
export const PICTURES = {
  "line": [0, 0, 1024, 80],
  "driver": [0, 84, 336, 240],
  "chair": [340, 84, 200, 200], "pram": [544, 84, 200, 200], "camera": [748, 84, 200, 200],
  "card": [340, 288, 122, 200], "stop": [466, 288, 200, 92]
};
