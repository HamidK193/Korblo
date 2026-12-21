import { translator } from "./locales/messages";
import { readLanguage } from "./locales/preferences";

const language = readLanguage();
const t = translator(language);
document.documentElement.lang = language;
document.title = t("entry.invite.title");

const heading = document.querySelector("h1");
const description = document.querySelector("#invite-description");
const link = document.querySelector<HTMLAnchorElement>("#invite-link");
if (heading) heading.textContent = t("entry.invite.title");
if (description) description.textContent = t("entry.invite.description");

const inviteParam = "einladung";
const code = new URLSearchParams(window.location.search).get(inviteParam);
const target = new URL(`${import.meta.env.BASE_URL}app/`, window.location.origin);
// Ein Fragment bleibt im Browser und sendet den Code nicht in einer zweiten HTTP-Anfrage.
target.hash = code === null ? "gruppen" : new URLSearchParams({ [inviteParam]: code }).toString();
if (link) {
  link.href = target.href;
  link.textContent = t("entry.invite.open");
}
window.location.replace(target);
