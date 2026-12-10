// Local-only font via FontFace API — no CDN, no CSS module import.
export async function fontsReady() {
  try {
    const face = new FontFace(
      'Montserrat',
      "url(/node_modules/@fontsource/montserrat/files/montserrat-latin-900-normal.woff2)",
      { weight: '900', style: 'normal' }
    );
    await face.load();
    document.fonts.add(face);
    await document.fonts.load('900 54px Montserrat');
  } catch (_) { /* fallback fonts still render */ }
}
