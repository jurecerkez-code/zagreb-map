// The picture in front of the map while it opens (web/boot.js puts it there): the first view, as the map itself draws it
// (scripts/curtain.mjs), so that nobody watches the ground, the woods and the colours arrive one after the other. It goes
// when the map behind it is whole, at the visitor's first touch, when the city cannot be had, and in any case LONGEST_MS
// after the map has opened: until then the count in front of it says how far the city is, however slow the line. A picture
// of the city is a better thing to look at than a city without its streets and trees, so a slow device gets its time.
export const LONGEST_MS = 45000;

export function makeCurtain({ box = globalThis.document?.getElementById('curtain'), longest = LONGEST_MS, later = setTimeout } = {}) {
  let up = !!box;
  function lift() {
    if (!up) return;
    up = false;
    box.classList.add('lifted');
    later(() => box.remove(), 1400);
  }
  return { lift, opened() { if (up) later(lift, longest); }, get up() { return up; } };
}
export const curtain = makeCurtain();
