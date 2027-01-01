// Fixed official source and bounded dates. No user-supplied host or path.
export async function monthlyExport(key) {
  const now = new Date();
  const elapsed =
    (now.getUTCFullYear() - Number(key.slice(0, 4))) * 12 +
    now.getUTCMonth() +
    1 -
    Number(key.slice(4));
  if (!/^20\d\d(0[1-9]|1[012])$/.test(key) || elapsed < 1 || elapsed > 16)
    return new Response("Unsupported month", { status: 404 });
  const url =
    "https://kriminalita.policie.gov.cz/api/v2/downloads/" + key + ".zip";
  const unavailable = (reason) =>
    Response.json({ source: url, reason }, { status: 502 });
  try {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(45000),
      cf: {
        cacheEverything: true,
        cacheTtlByStatus: { "200-299": 43200, "400-599": 0 },
      },
    });
    if (!response.ok) return unavailable("HTTP " + response.status);
    const bytes = await response.arrayBuffer();
    if (new DataView(bytes).getUint32(0) !== 0x504b0304)
      return unavailable("Not a ZIP archive");
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="' + key + '.zip"',
        "Cache-Control": "public, max-age=21600",
        "X-Source": url,
        "X-Attribution": "Policie CR - Mapy kriminality",
      },
    });
  } catch (e) {
    return unavailable(e.name);
  }
}
