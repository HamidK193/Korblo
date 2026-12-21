const translations = {
  "title": ["Help and contact – Korblo", "Yardım ve iletişim – Korblo"],
  "back": ["Back to website", "Web sitesine dön"],
  "heading": ["Help and contact", "Yardım ve iletişim"],
  "lead": ["Korblo compares observed grocery prices in Germany. Here are answers to frequently asked questions.", "Korblo, Almanya’da gözlemlenen gıda fiyatlarını karşılaştırır. Sık sorulan soruların yanıtlarını burada bulabilirsin."],
  "write": ["Write to us", "Bize yaz"],
  "write.body": ["Have a question, suggestion, bug or incorrect price? We usually reply within two working days.", "Sorun, önerin, hata bildirimin veya yanlış bir fiyat mı var? Genellikle iki iş günü içinde yanıt veririz."],
  "privacy.contact": ["Privacy questions:", "Gizlilikle ilgili sorular:"],
  "faq": ["Frequently asked questions", "Sık sorulan sorular"],
  "prices.source": ["Where do prices come from?", "Fiyatlar nereden geliyor?"],
  "prices.source.body": ["From open data, supermarket leaflets and verified reports. Every price shows when it was observed.", "Açık verilerden, market broşürlerinden ve doğrulanmış bildirimlerden gelir. Her fiyatın gözlem tarihi gösterilir."],
  "prices.sources.link": ["View data sources and licences", "Veri kaynaklarını ve lisansları gör"],
  "prices.diff": ["Why is the price different in store?", "Marketteki fiyat neden farklı?"],
  "prices.diff.body": ["Prices change and can vary by branch. Korblo shows the last observed price, so check the date alongside it. If you see a newer price, report it in the app or on the website.", "Fiyatlar değişebilir ve şubeye göre farklı olabilir. Korblo son gözlemlenen fiyatı gösterir. Yanındaki tarihe bak. Daha güncel bir fiyat görürsen uygulamadan veya web sitesinden bildirebilirsin."],
  "account": ["Do I need an account?", "Hesap açmam gerekiyor mu?"],
  "account.body": ["You can search, compare prices and use baskets as a guest. Create a free account to report prices, set alerts, sync your baskets across devices or share them with others.", "Hesap açmadan arayabilir, fiyatları karşılaştırabilir ve sepet kullanabilirsin. Fiyat bildirmek, fiyat uyarısı kurmak, sepetlerini cihazlar arasında eşitlemek veya başkalarıyla paylaşmak için ücretsiz bir hesap aç."],
  "app": ["Is there a Korblo app?", "Korblo’nun uygulaması var mı?"],
  "app.body": ["Soon. The iPhone app is coming to the App Store and the Android app to Google Play. Both are currently in testing. In the meantime, find the web app at", "Yakında. iPhone uygulaması App Store’a, Android uygulaması Google Play’e gelecek. İkisi de şu anda test aşamasında. Bu süre içinde web uygulamasını şu adresten kullanabilirsin:"],
  "code": ["My sign-in code has not arrived.", "Giriş kodu gelmiyor."],
  "code.from": ["The code comes from", "Kod şu adresten gelir:"],
  "code.wait": [". Check your spam folder and wait a minute or two. If the code still does not arrive, email", ". Gereksiz posta klasörünü kontrol et ve bir iki dakika bekle. Kod yine gelmezse şu adrese yaz:"],
  "delete": ["How do I delete my account?", "Hesabımı nasıl silerim?"],
  "delete.app": ["In the app, go to", "Uygulamada şu yolu izle:"],
  "delete.app.path": ["Profile → Account → Delete account", "Profil → Hesap → Hesabı sil"],
  "delete.web": [". On the website, go to", ". Web sitesinde şu yolu izle:"],
  "delete.web.path": ["My profile → Delete account", "Profilim → Hesabı sil"],
  "delete.body": [". This deletes your account and its associated data. If you need help, email us from your account’s email address at", ". Hesabın ve ona bağlı veriler silinir. Yardıma ihtiyacın olursa hesabında kayıtlı e-posta adresinden bize yaz:"],
  "rank": ["Can stores buy a better ranking on Korblo?", "Marketler Korblo’da ücret ödeyerek sıralamada yükselebilir mi?"],
  "rank.body": ["Stores cannot pay to change the order of prices. Korblo currently has no ads. Any future ads will be labelled “Anzeige”.", "Marketler para vererek fiyat sıralamasını değiştiremez. Korblo’da şu anda reklam yok. Daha sonra reklam eklenirse “Anzeige” etiketiyle gösterilir."],
  "footer.web": ["Web app", "Web uygulaması"],
  "footer.legal": ["Legal notice", "Yasal bildirim"],
  "footer.privacy": ["Privacy", "Gizlilik"],
};

// Diese statische Seite teilt den gespeicherten Wert mit der Sprachwahl in App und Landingpage.
let selected;
try {
  selected = localStorage.getItem("korblo-language-v1");
} catch {
  // Ohne lesbaren Speicher gilt die Browsersprache.
}
const supported = ["de", "en", "tr"];
const preferred = (navigator.languages?.length ? navigator.languages : [navigator.language])
  .map(language => language.toLowerCase().split(/[-_]/)[0]);
const language = supported.includes(selected) ? selected : preferred.find(value => supported.includes(value)) ?? "de";

if (language !== "de") {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll("[data-i18n]")) {
    const message = translations[element.dataset.i18n];
    if (message) element.textContent = message[language === "en" ? 0 : 1];
  }
}
