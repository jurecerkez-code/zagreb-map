// The photograph's tiles: fetched and decoded here, so that neither the network nor a decode costs the map a frame.
// {url, side} in; {url, bytes, bmp} or {url, error} out. side: a phone takes its tiles at half size.
const PASSING = [408, 425, 429, 500, 502, 503, 504];
// A phone's line drops: a tile that broke is asked for again (a classic worker, so not through net.js).
async function tile(url) {
  for (let n = 0; ; n++) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.blob();
      throw Object.assign(new Error(`${response.status}`), { final: !PASSING.includes(response.status) });
    } catch (e) {
      if (e.final || n === 3) throw e;
      await new Promise(resolve => setTimeout(resolve, 500 * 2 ** n));
    }
  }
}
self.onmessage = async ({ data: { url, side } }) => {
  try {
    const blob = await tile(url);
    const how = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
    if (side) Object.assign(how, { resizeWidth: side, resizeHeight: side, resizeQuality: 'medium' });
    const bmp = await createImageBitmap(blob, how);
    self.postMessage({ url, bytes: blob.size, bmp }, [bmp]);
  } catch (e) {
    self.postMessage({ url, error: String(e?.message ?? e) });
  }
};
