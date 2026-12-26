// What the page got wrong while a test ran: exceptions, console errors and failed requests.
// /rt is ZET's live feed through scripts/serve.py and /build.json is deploy metadata: the page does without either
// (a tram follows the timetable), so an outage at ZET is not the page's error.
const optional = url => !!url && ['/rt', '/build.json'].includes(new URL(url).pathname);

export function watchErrors(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
  page.on('console', m => {
    const url = m.location().url;
    if (m.type() === 'error' && !optional(url)) errors.push(`console: ${m.text()} (${url})`);
  });
  page.on('response', r => {
    if (r.status() >= 400 && !optional(r.url())) errors.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  return errors;
}
