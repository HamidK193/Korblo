const plusPageCopy = {
  de: {
    title: "Gemeinsam einkaufen mit Korblo Plus",
    intro: "Plant eure Einkäufe mit bis zu sechs Personen und setzt unbegrenzt Preisalarme.",
    close: "Plus-Ansicht schließen",
    pricing: "Geplante Tarife in Deutschland",
    year: ["Jährlich", "pro Jahr"],
    month: ["Monatlich", "pro Monat"],
    terms: "14 Tage kostenlos für berechtigte Neukunden geplant. Ohne fristgerechte Kündigung verlängert sich das Abo automatisch zum gewählten Tarif. Preise inkl. MwSt.",
    store: "Geplanter Abschluss in der App über App Store oder Google Play.",
    signIn: "Jetzt anmelden oder registrieren",
    later: "Vielleicht später",
    back: "Zurück",
    loading: "Plus-Status wird geprüft …",
    error: "Der Plus-Status konnte nicht geprüft werden.",
    retry: "Erneut versuchen",
    active: "Plus ist für dein Konto aktiv",
    inactive: "Du nutzt Korblo kostenlos.",
    access: "Plus gilt in der App und hier auf der Website.",
    until: (date: string) => `Gültig bis ${date}.`,
    status: { abo: "Store-Abo", freigabe: "Kostenlos freigeschaltet", testphase: "Kostenlos in der offenen Testphase" },
    compare: "Alle Vorteile vergleichen",
    columns: ["Funktion", "Kostenlos", "Plus"],
    rows: [
      ["Personen pro Gruppe", "2", "Bis 6"],
      ["Gruppen", "1", "Bis 3"],
      ["Live geteilte Körbe", "1", "Unbegrenzt"],
      ["Preisalarme", "3", "Unbegrenzt"],
      ["Aufteilen auf Märkte", "2", "3"]
    ],
    free: "Preisvergleich, Korb und Preise melden bleiben kostenlos. Die Preis-Rangliste ist nie käuflich."
  },
  en: {
    title: "Shop together with Korblo Plus",
    intro: "Plan your shopping with up to six people and set unlimited price alerts.",
    close: "Close Plus page",
    pricing: "Planned prices in Germany",
    year: ["Yearly", "per year"],
    month: ["Monthly", "per month"],
    terms: "A 14-day free store trial is planned for eligible new customers. Unless cancelled in time, the subscription renews automatically at the chosen price. Prices include VAT.",
    store: "Subscriptions are planned in the Korblo app via the App Store or Google Play.",
    signIn: "Sign in or create an account",
    later: "Maybe later",
    back: "Back",
    loading: "Checking Plus status …",
    error: "We couldn’t check your Plus status.",
    retry: "Try again",
    active: "Plus is active on your account",
    inactive: "You’re using Korblo for free.",
    access: "Plus works in the app and on this website.",
    until: (date: string) => `Valid until ${date}.`,
    status: { abo: "Store subscription", freigabe: "Free access", testphase: "Free access during open testing" },
    compare: "Compare all benefits",
    columns: ["Feature", "Free", "Plus"],
    rows: [
      ["People per group", "2", "Up to 6"],
      ["Groups", "1", "Up to 3"],
      ["Live shared baskets", "1", "Unlimited"],
      ["Price alerts", "3", "Unlimited"],
      ["Split across stores", "2", "3"]
    ],
    free: "Comparing prices, using your basket and reporting prices stay free. Stores can’t buy a higher price ranking."
  },
  tr: {
    title: "Korblo Plus ile birlikte alışveriş yap",
    intro: "Alışverişinizi altı kişiye kadar birlikte planlayın ve sınırsız fiyat alarmı kurun.",
    close: "Plus sayfasını kapat",
    pricing: "Almanya için planlanan ücretler",
    year: ["Yıllık", "yıl başına"],
    month: ["Aylık", "ay başına"],
    terms: "Uygun yeni müşteriler için mağazada 14 günlük ücretsiz deneme planlanıyor. Zamanında iptal edilmezse abonelik seçilen ücretle otomatik olarak yenilenir. Fiyatlara KDV dahildir.",
    store: "Aboneliğin Korblo uygulamasından App Store veya Google Play üzerinden sunulması planlanıyor.",
    signIn: "Giriş yap veya hesap oluştur",
    later: "Belki daha sonra",
    back: "Geri dön",
    loading: "Plus durumu kontrol ediliyor …",
    error: "Plus durumu kontrol edilemedi.",
    retry: "Tekrar dene",
    active: "Plus hesabında etkin",
    inactive: "Korblo’yu ücretsiz kullanıyorsun.",
    access: "Plus uygulamada ve bu web sitesinde geçerli.",
    until: (date: string) => `${date} tarihine kadar geçerli.`,
    status: { abo: "Mağaza aboneliği", freigabe: "Ücretsiz erişim", testphase: "Açık test döneminde ücretsiz erişim" },
    compare: "Tüm avantajları karşılaştır",
    columns: ["Özellik", "Ücretsiz", "Plus"],
    rows: [
      ["Grup başına kişi", "2", "En fazla 6"],
      ["Gruplar", "1", "En fazla 3"],
      ["Anlık paylaşılan sepetler", "1", "Sınırsız"],
      ["Fiyat alarmları", "3", "Sınırsız"],
      ["Marketlere bölme", "2", "3"]
    ],
    free: "Fiyat karşılaştırma, sepet kullanımı ve fiyat bildirme ücretsiz kalır. Marketler fiyat sıralamasında para karşılığı yükselemez."
  }
};

export function getPlusPageCopy(language: string) {
  const languageCode = language.toLowerCase().split("-")[0];
  return plusPageCopy[languageCode === "en" || languageCode === "tr" ? languageCode : "de"];
}
