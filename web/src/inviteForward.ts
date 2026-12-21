import { invitationMessages } from "./locales/invitation";
import { LANGUAGES, readLanguage } from "./locales/preferences";

const language = readLanguage();
const languageIndex = LANGUAGES.indexOf(language);
document.documentElement.lang = language;
document.title = invitationMessages.title[languageIndex];

const heading = document.querySelector("h1");
const description = document.querySelector("#invite-description");
const link = document.querySelector<HTMLAnchorElement>("#invite-link");
if (heading) heading.textContent = invitationMessages.title[languageIndex];
if (description) description.textContent = invitationMessages.description[languageIndex];

const inviteParam = "einladung";
const code = new URLSearchParams(window.location.search).get(inviteParam);
const target = new URL(`${import.meta.env.BASE_URL}app/`, window.location.origin);
// Ein Fragment bleibt im Browser und sendet den Code nicht in einer zweiten HTTP-Anfrage.
target.hash = code === null ? "gruppen" : new URLSearchParams({ [inviteParam]: code }).toString();
if (link) {
  link.href = target.href;
  link.textContent = invitationMessages.open[languageIndex];
}
window.location.replace(target);
