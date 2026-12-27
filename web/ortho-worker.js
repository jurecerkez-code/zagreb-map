// The photograph's tiles: fetched and decoded here, so that neither the network nor a decode costs the map a frame.
// {url, side} in; {url, bytes, bmp} or {url, error} out. side: a phone takes its tiles at half size.
self.onmessage = async ({ data: { url, side } }) => {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status}`);
    const blob = await response.blob();
    const how = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
    if (side) Object.assign(how, { resizeWidth: side, resizeHeight: side, resizeQuality: 'medium' });
    const bmp = await createImageBitmap(blob, how);
    self.postMessage({ url, bytes: blob.size, bmp }, [bmp]);
  } catch (e) {
    self.postMessage({ url, error: String(e?.message ?? e) });
  }
};
