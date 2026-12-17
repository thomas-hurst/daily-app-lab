// Shared by the static catalog, the build gate, and the browser check.
export const slugPattern = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/;

function httpsUrl(value) {
  if (typeof value !== "string" || !value.startsWith("https://")) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function validateRegistry(entries) {
  if (!Array.isArray(entries)) throw new Error("The app registry must be an array.");
  const slugs = new Set();
  const sources = new Set();
  const dates = new Set();
  for (const [index, app] of entries.entries()) {
    const invalid = field => { throw new Error(`Invalid ${field} in registry entry ${index + 1}.`); };
    if (!app || typeof app !== "object") invalid("app");
    for (const key of ["name", "tagline", "category"]) {
      if (typeof app[key] !== "string" || !app[key].trim()) invalid(key);
    }
    if (!Array.isArray(app.painPointsFixed) || !app.painPointsFixed.length ||
        app.painPointsFixed.some(point => typeof point !== "string" || !point.trim())) invalid("painPointsFixed");
    if (typeof app.slug !== "string" || !slugPattern.test(app.slug) || slugs.has(app.slug)) invalid("slug");
    if (app.date !== app.slug.slice(0, 10) || !Number.isFinite(Date.parse(app.date)) ||
        new Date(app.date).toISOString().slice(0, 10) !== app.date) invalid("date");
    if (dates.has(app.date)) invalid("duplicate date");
    dates.add(app.date);
    if (app.offlineWorker !== undefined && !["sw.js", "offline.js"].includes(app.offlineWorker)) invalid("offline worker");
    if (app.date >= "2026-12-17" && app.sourceType !== "reviews") invalid("missing review research");
    if (app.sourceType === "reviews") {
      const ev = app.reviewEvidence;
      const validStore = app.sourceStore === "google"
        ? /^[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+$/.test(app.sourceAppId)
        : app.sourceStore === "apple" && /^\d+$/.test(app.sourceAppId);
      if (!validStore || typeof app.sourceAppId !== "string" || sources.has(app.sourceAppId)) invalid("source app");
      if (app.sourceRating !== null && !(Number.isFinite(app.sourceRating) &&
          app.sourceRating >= 1 && app.sourceRating <= 5)) invalid("store rating");
      if (ev?.stars !== 3 || !Number.isInteger(ev.sampleSize) || ev.sampleSize < 2 ||
          !/^\d{4}-\d{2}-\d{2}$/.test(ev.checkedOn) || !Number.isFinite(Date.parse(ev.checkedOn)) ||
          new Date(ev.checkedOn).toISOString().slice(0, 10) !== ev.checkedOn ||
          !Array.isArray(ev.support) || ev.support.length < 2 || ev.support.length !== app.painPointsFixed.length ||
          ev.support.some(refs => !Array.isArray(refs) || new Set(refs).size < 2 ||
            refs.some(n => !Number.isInteger(n) || n < 1 || n > ev.sampleSize))) invalid("three-star review support");
      sources.add(app.sourceAppId);
    } else if (app.sourceType === "studio") {
      if (app.sourceAppId !== null || app.sourceRating !== null) invalid("studio source metadata");
    } else {
      if (typeof app.sourceAppId !== "string" || !app.sourceAppId.trim()) invalid("sourceAppId");
      if (sources.has(app.sourceAppId)) invalid("repeated sourceAppId");
      if (!Number.isFinite(app.sourceRating) || app.sourceRating < 2.5 || app.sourceRating > 3.5) invalid("sourceRating");
      sources.add(app.sourceAppId);
    }
    if (app.webUrl !== `/daily-apps/${app.slug}/`) invalid("webUrl");
    if (!httpsUrl(app.feedbackUrl)) invalid("feedbackUrl");
    if (app.apkUrl !== null && app.apkUrl !== `/downloads/${app.slug}.apk` &&
        !(httpsUrl(app.apkUrl) && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/download\/[^/?#]+\/[^/?#]+\.apk$/.test(app.apkUrl))) {
      invalid("apkUrl");
    }
    slugs.add(app.slug);
  }
  return entries;
}
