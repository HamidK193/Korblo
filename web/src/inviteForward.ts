const inviteParam = "einladung";
const code = new URLSearchParams(window.location.search).get(inviteParam);
const target = new URL(`${import.meta.env.BASE_URL}app/`, window.location.origin);
// Ein Fragment bleibt im Browser und sendet den Code nicht in einer zweiten HTTP-Anfrage.
target.hash = code === null ? "gruppen" : new URLSearchParams({ [inviteParam]: code }).toString();
window.location.replace(target);
