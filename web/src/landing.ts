import "./landing.css";

// Erklärungsseite (/). Ohne JavaScript funktioniert alles (Formular geht per GET an /app/?plz=…);
// hier nur: PLZ-Feld auf Ziffern begrenzen.
const plz = document.querySelector<HTMLInputElement>("#plz");
plz?.addEventListener("input", () => {
  const digits = plz.value.replace(/\D/g, "").slice(0, 5);
  if (digits !== plz.value) plz.value = digits;
});
