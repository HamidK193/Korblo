// Gewählte Darstellung (Hell/Dunkel) vor dem ersten Zeichnen setzen, damit nichts aufblitzt.
// Ohne Wahl folgt die Seite der Systemeinstellung (CSS prefers-color-scheme).
// Browserleiste: Die Seiten haben je ein theme-color-Meta für Hell und Dunkel (media); bei fester Wahl
// bekommen beide die Farbe der gewählten Darstellung.
try {
  var choice = localStorage.getItem("korblo-theme-v1");
  if (choice === "light" || choice === "dark") {
    document.documentElement.dataset.theme = choice;
    var metas = document.querySelectorAll('meta[name="theme-color"][media]');
    var color = "";
    for (var i = 0; i < metas.length; i++) if (metas[i].media.indexOf(choice) !== -1) color = metas[i].content;
    if (color) for (var j = 0; j < metas.length; j++) metas[j].content = color;
  }
} catch (error) {
  // Speicher gesperrt: Systemeinstellung gilt.
}
