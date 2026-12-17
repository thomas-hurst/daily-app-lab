// The individual workers finish installing only after the required files are cached.
function activated(registration) {
  const worker = registration.installing || registration.waiting || registration.active;
  return new Promise((resolve, reject) => {
    if (!worker) return reject(Error("Missing worker"));
    const timeout = setTimeout(() => finish(false), 45000);
    function finish(ok) {
      clearTimeout(timeout);
      worker.removeEventListener("statechange", check);
      if (ok) resolve();
      else reject(Error("Offline setup incomplete"));
    }
    function check() {
      if (worker.state === "activated") finish(true);
      else if (worker.state === "redundant") finish(false);
    }
    worker.addEventListener("statechange", check);
    check();
  });
}

export async function setupOffline(apps) {
  const button = document.getElementById("save-offline");
  const note = document.getElementById("offline-status");
  if (!apps.length) return;
  if (!("serviceWorker" in navigator) || !("caches" in window)) {
    note.textContent = "Offline storage isn’t available here. You can still use the apps online.";
    return;
  }
  const cards = [...document.querySelectorAll(".app-card")];
  const cacheReady = async url => Boolean(await caches.match(url, {ignoreVary:true}));
  const base = new URL("./", location.href);
  let saving = false;
  const ready = new Set();
  const missing = new Set();
  function mark(app, i, ok) {
    if (ok) ready.add(app.slug);
    else ready.delete(app.slug);
    const badge = cards[i].querySelector(".availability");
    badge.textContent = ok ? "Saved offline" : missing.has(app.slug) ? "Retry offline save" : "";
    badge.hidden = !badge.textContent;
  }
  async function check(app, i) {
    const scope = new URL(app.webUrl, base);
    const reg = await navigator.serviceWorker.getRegistration(scope.href);
    const ok = reg?.scope === scope.href && reg.active?.state === "activated" &&
      (await Promise.all(["./","app.js","styles.css"].map(file => cacheReady(new URL(file, scope).href)))).every(Boolean);
    mark(app, i, ok);
    return ok;
  }
  function status() {
    const all = ready.size === apps.length;
    button.disabled = saving || all || !navigator.onLine;
    button.textContent = saving ? "Saving…" : all ? "All saved ✓" : missing.size ? "Retry missing apps" : "Save all offline";
    note.textContent = saving ? "Saving apps on this device · " + ready.size + " of " + apps.length :
      all ? "All " + apps.length + " apps are saved in this browser. Bookmark this page to open them offline." :
      !navigator.onLine ? "You’re offline. " + ready.size + " of " + apps.length + " apps are saved here." :
      missing.size ? "Some apps couldn’t be saved. Check your connection and browser storage." :
      ready.size ? ready.size + " of " + apps.length + " saved here. Save the rest before going offline." :
      "Save the apps in this browser before you go offline. Clearing site data removes them.";
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration(base.href);
    if (!registration?.active || navigator.onLine) {
      await activated(await navigator.serviceWorker.register("./lab-sw.js",{scope:"./"}));
    }
    await Promise.all(apps.map(check));
  } catch {
    note.textContent = "Offline setup didn’t finish. Reopen this page online with site storage enabled.";
    return;
  }
  button.hidden = false;
  button.onclick = async () => {
    if (saving) return;
    saving = true;
    missing.clear();
    status();
    let next = 0;
    async function saveNext() {
      while (next < apps.length) {
        const i = next++, app = apps[i];
        if (ready.has(app.slug)) continue;
        try {
          const path = app.webUrl + (app.offlineWorker || "offline.js");
          const worker = await navigator.serviceWorker.register(path, {scope:app.webUrl});
          await activated(worker);
          if (!await check(app,i)) throw Error("Uncached app");
        } catch {
          missing.add(app.slug);
          mark(app,i,false);
        }
        status();
      }
    }
    await Promise.all([saveNext(), saveNext()]);
    saving = false;
    status();
  };
  window.addEventListener("online",status);
  window.addEventListener("offline",status);
  window.addEventListener("pageshow", async e => {
    if (e.persisted && !saving) {
      await Promise.allSettled(apps.map(check));
      status();
    }
  });
  status();
}
