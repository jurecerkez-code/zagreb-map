// A street's name lies on the ground and reads from left to right from wherever the city is looked at: seen from its
// other side it is turned about. `degrees` is the way it runs, from +x towards +z; right: the camera's own right hand
// ([x, z]); was: whether it is turned about now. The slack keeps a name that is looked at end on from flapping.
export function turnedAbout(degrees, right, was = false) {
  const a = degrees * Math.PI / 180, along = Math.cos(a) * right[0] + Math.sin(a) * right[1];
  return Math.abs(along) < 0.12 ? was : along < 0;
}
