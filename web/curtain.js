// The picture in front of the map while it opens (web/boot.js puts it there): the first view, as the map itself draws it
// (scripts/curtain.mjs), so that nobody watches the ground, the woods and the colours arrive one after the other. It goes
// when the map behind it is whole, at the visitor's first touch, and in any case before anyone would think it hangs.
export const LONGEST_MS = 20000;

export function makeCurtain({ box = globalThis.document?.getElementById('curtain'), longest = LONGEST_MS, later = setTimeout } = {}) {
  let up = !!box;
  function lift() {
    if (!up) return;
    up = false;
    box.classList.add('lifted');
    later(() => box.remove(), 1400);
  }
  if (up) later(lift, longest);
  return { lift, get up() { return up; } };
}
export const curtain = makeCurtain();
