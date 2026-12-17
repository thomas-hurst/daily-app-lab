import { validateRegistry } from "./registry.mjs";

import { setupOffline } from "./offline.mjs";

const list = document.querySelector("#entries");
const count = document.querySelector("#count");
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

function element(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text) item.textContent = text;
  return item;
}

function link(text, href, className) {
  const item = element("a", className, text);
  item.href = href;
  return item;
}

function notice(title, body, retry = false) {
  const section = element("div", "notice");
  const icon = element("span", "notice-icon");
  icon.setAttribute("aria-hidden", "true");
  const copy = element("div");
  copy.append(element("h3", "", title), element("p", "", body));
  if (retry) {
    const button = element("button", "retry", "Try again");
    button.type = "button";
    button.addEventListener("click", load);
    copy.append(button);
  }
  section.append(icon, copy);
  return section;
}

function card(app) {
  const article = element("article", "app-card");
  article.dataset.slug = app.slug;
  const date = element("time", "published", dateFormat.format(new Date(app.date)));
  date.dateTime = app.date;
  const when = element("div", "when");
  const badge = element("span", "availability");
  badge.hidden = true;
  when.append(date, badge);
  const body = element("div");
  const title = element("h3");
  title.append(link(app.name, app.webUrl));
  const details = element("details");
  const fixes = element("ul");
  for (const point of app.painPointsFixed) fixes.append(element("li", "", point));
  details.append(element("summary", "", "What it fixes"), fixes);
  body.append(element("span", "category", app.category), title, element("p", "summary", app.tagline), details);
  const research = element("p","research");
  if (app.sourceType === "studio") {
    research.textContent = "Original studio project. No review sample recorded.";
  } else {
    const apple = app.sourceStore === "apple";
    const source = apple ? "https://apps.apple.com/app/id" : "https://play.google.com/store/apps/details?id=";
    const evidence = app.reviewEvidence;
    research.append(evidence ? "Based on " + evidence.sampleSize + " three-star reviews · " :
      "Earlier research used one- to three-star reviews · ");
    research.append(link(apple ? "App Store listing ↗" : "Google Play listing ↗", source + encodeURIComponent(app.sourceAppId)));
    if (evidence) {
      [...fixes.children].forEach((item, index) => {
        item.append(element("span", "support", new Set(evidence.support[index]).size + " supporting reviews"));
      });
    }
  }
  details.append(research);
  const actions = element("div", "actions");
  actions.append(link("Open app", app.webUrl, "primary"));
  if (app.apkUrl) actions.append(link("Android APK", app.apkUrl));
  actions.append(link("Feedback", app.feedbackUrl));
  article.append(when, body, actions);
  return article;
}

async function load() {
  list.setAttribute("aria-busy", "true");
  try {
    const response = await fetch("./apps.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("The app registry could not be loaded.");
    const apps = validateRegistry(await response.json());
    apps.sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
    count.textContent = `${apps.length} ${apps.length === 1 ? "app" : "apps"}`;
    if (apps.length) {
      list.replaceChildren(...apps.map(card));
      void setupOffline(apps);
    } else {
      list.replaceChildren(notice("No apps published yet", "The first release will appear here with a link to open it in your browser."));
    }
  } catch (error) {
    console.error(error);
    count.textContent = "";
    list.replaceChildren(notice("The index couldn’t load", "Check your connection and try loading the app list again.", true));
  } finally {
    list.setAttribute("aria-busy", "false");
  }
}

load();
