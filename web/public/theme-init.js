// Gewählte Darstellung (Hell/Dunkel) vor dem ersten Zeichnen setzen, damit nichts aufblitzt.
// Ohne Wahl folgt die Seite der Systemeinstellung (CSS prefers-color-scheme).
try {
  var choice = localStorage.getItem("korblo-theme-v1");
  if (choice === "light" || choice === "dark") document.documentElement.dataset.theme = choice;
} catch (error) {
  // Speicher gesperrt: Systemeinstellung gilt.
}
