// Alte Links auf die Startseite (Einladungen, geteilte Listen, Rückkehr von der Anmeldung,
// Profil-Anker) gehören seit 08.12.2026 zur Web-App unter /app/. Läuft vor dem ersten Zeichnen.
(function () {
  var anchors = ["", "#fruehstart", "#so-gehts", "#ehrlich", "#daten", "#preise", "#fragen", "#top", "#inhalt"];
  var params = new URLSearchParams(window.location.search);
  // Klick-IDs von Werbeplattformen gehören wie UTM-Parameter zur Erklärungsseite.
  var campaignParams = ["gclid", "dclid", "gbraid", "wbraid", "fbclid", "ttclid", "msclkid"];
  var appParams = false;
  params.forEach(function (_value, key) {
    if (key.indexOf("utm_") !== 0 && campaignParams.indexOf(key) === -1) appParams = true;
  });
  var appHash = anchors.indexOf(window.location.hash) === -1;
  if (!appParams && !appHash) return;
  var target = new URL("app/", document.baseURI);
  target.search = window.location.search;
  target.hash = window.location.hash;
  window.location.replace(target.toString());
})();
