// Where the line of sight meets the ground. The map turns and zooms about its target; a pan carries the target level over
// hill and valley, so it has to find the ground again. It does so along the line of sight: the picture does not change by it.
// gap: how far the ground lies over the target there (below: negative); rise: the sine of the line of sight's angle over the
// ground; dist: from the camera to the target; share: how much of the way to go now. → metres towards the camera.
export function sightToGround({ gap, rise, dist, share }) {
  // A flat glance meets the ground far away or behind a ridge: there the step stays small, and the zoom steady.
  const all = gap / Math.max(0.25, rise);
  return Math.max(-0.12 * dist, Math.min(0.12 * dist, all * share));
}
