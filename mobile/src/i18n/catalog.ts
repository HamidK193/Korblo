export type Language = 'de' | 'en' | 'tr';
export type LanguagePreference = 'system' | Language;
type Translation = readonly [german: string, english: string, turkish: string];

// Fachliche Schlüssel sind unabhängig von der Sprache und von IDs aus dem Warenkatalog.
const messages = {
  'tabs.home': ['Start', 'Home', 'Ana sayfa'],
  'tabs.search': ['Suche', 'Search', 'Ara'],
  'tabs.offers': ['Angebote', 'Offers', 'Fırsatlar'],
  'tabs.basket': ['Korb', 'Basket', 'Sepet'],
  'tabs.profile': ['Profil', 'Profile', 'Profil'],
  'common.back': ['Zurück', 'Back', 'Geri'],
  'common.cancel': ['Abbrechen', 'Cancel', 'İptal'],
  'common.close': ['Schließen', 'Close', 'Kapat'],
  'common.next': ['Weiter', 'Next', 'İleri'],
  'common.save': ['Speichern', 'Save', 'Kaydet'],
  'common.retry': ['Erneut versuchen', 'Try again', 'Tekrar dene'],
  'common.reload': ['Erneut laden', 'Reload', 'Yeniden yükle'],
  'common.loading': ['Wird geladen …', 'Loading …', 'Yükleniyor …'],
  'common.error': ['Das hat nicht geklappt. Versuch es gleich noch einmal.', 'Something went wrong. Please try again.', 'Bir sorun oluştu. Lütfen tekrar dene.'],
  'common.networkError': ['Keine Verbindung. Versuch es gleich noch einmal.', 'No connection. Please try again.', 'Bağlantı yok. Lütfen tekrar dene.'],
  'common.all': ['Alle', 'All', 'Tümü'],
  'common.items': ['{count} Artikel', '{count} items', '{count} ürün'],
  'common.item': ['{count} Artikel', '{count} item', '{count} ürün'],
  'language.title': ['Sprache', 'Language', 'Dil'],
  'language.system': ['System', 'System', 'Sistem'],
  'language.systemHelp': ['Verwendet die erste unterstützte Gerätesprache. Sonst Deutsch.', 'Uses the first supported device language, or German.', 'Desteklenen ilk cihaz dilini kullanır. Yoksa Almanca kullanılır.'],
  'account.title': ['Konto', 'Account', 'Hesap'],
  'account.signIn': ['Anmelden', 'Sign in', 'Giriş yap'],
  'account.signOut': ['Abmelden', 'Sign out', 'Çıkış yap'],
  'account.signedIn': ['Angemeldet als {email}', 'Signed in as {email}', '{email} ile giriş yapıldı'],
  'account.guest': ['Du nutzt Korblo ohne Konto.', 'You’re using Korblo without an account.', 'Korblo’yu hesapsız kullanıyorsun.'],
  'account.delete': ['Konto löschen', 'Delete account', 'Hesabı sil'],
  'account.deleteAction': ['Löschen', 'Delete', 'Sil'],
  'account.deleteConfirm': ['Konto löschen?', 'Delete your account?', 'Hesabın silinsin mi?'],
  'account.deleteText': ['Du verlässt alle Gruppen, und dein Konto wird mit seinen Körben endgültig gelöscht. Eine Kopie deiner Körbe bleibt auf diesem Gerät.', 'You’ll leave all groups and your account and its baskets will be permanently deleted. A copy of your baskets stays on this device.', 'Tüm gruplardan ayrılırsın. Hesabın ve sepetlerin kalıcı olarak silinir. Sepetlerinin bir kopyası bu cihazda kalır.'],
  'account.deleteError': ['Das Konto konnte nicht gelöscht werden.', 'Your account could not be deleted.', 'Hesabın silinemedi.'],
  'account.signOutError': ['Abmelden hat nicht geklappt.', 'Could not sign out.', 'Çıkış yapılamadı.'],
  'account.checkInternet': ['Prüfe deine Internetverbindung.', 'Check your internet connection.', 'İnternet bağlantını kontrol et.'],
  'profile.shopping': ['Einkauf', 'Shopping', 'Alışveriş'],
  'profile.baskets': ['Körbe verwalten', 'Manage baskets', 'Sepetleri yönet'],
  'profile.location': ['Standort', 'Location', 'Konum'],
  'profile.germany': ['Ganz Deutschland', 'All of Germany', 'Almanya geneli'],
  'profile.stores': ['Meine Märkte', 'My stores', 'Marketlerim'],
  'profile.notifications': ['Mitteilungen', 'Notifications', 'Bildirimler'],
  'profile.scanReceipt': ['Kassenbon scannen', 'Scan receipt', 'Fişi tara'],
  'profile.sources': ['Datenquellen', 'Data sources', 'Veri kaynakları'],
  'profile.legal': ['Rechtliches', 'Legal', 'Yasal bilgiler'],
  'profile.intro': ['Einführung ansehen', 'View introduction', 'Tanıtımı göster'],
  'profile.help': ['Hilfe', 'Help', 'Yardım'],
  'profile.helpFeedback': ['Hilfe & Feedback', 'Help & feedback', 'Yardım ve geri bildirim'],
  'profile.recommend': ['Korblo weiterempfehlen', 'Recommend Korblo', 'Korblo’yu öner'],
  'profile.restart': ['Einrichtung erneut starten', 'Restart setup', 'Kurulumu yeniden başlat'],
  'profile.restartConfirm': ['Einrichtung erneut starten?', 'Restart setup?', 'Kurulum yeniden başlatılsın mı?'],
  'profile.restartText': ['Standort, Märkte und Körbe bleiben erhalten.', 'Your location, stores and baskets will stay as they are.', 'Konumun, marketlerin ve sepetlerin korunur.'],
  'profile.restartAction': ['Starten', 'Start', 'Başlat'],
  'profile.appearance': ['Darstellung', 'Appearance', 'Görünüm'],
  'profile.auto': ['Automatisch', 'Automatic', 'Otomatik'],
  'profile.light': ['Hell', 'Light', 'Açık'],
  'profile.dark': ['Dunkel', 'Dark', 'Koyu'],
  'profile.demo': ['Demo-Daten', 'Demo data', 'Örnek veriler'],
  'profile.selection': ['{count} von {total}', '{count} of {total}', '{total} marketten {count} tanesi'],
  'profile.savings': ['Im {month} ca. {amount} gespart (geschätzt)', 'Saved about {amount} in {month} (estimate)', '{month} ayında yaklaşık {amount} tasarruf (tahmini)'],
  'price.observation': ['Preise sind Beobachtungen, keine garantierten Marktpreise.', 'Prices are observations and may differ in store.', 'Fiyatlar gözlemlere dayanır; mağazadaki fiyatlar farklı olabilir.'],
  'price.branch': ['Preise sind Beobachtungen und können je Filiale abweichen.', 'Observed prices may vary by branch.', 'Gözlemlenen fiyatlar şubeye göre değişebilir.'],
  'groups.title': ['Familie & Gruppen', 'Family & groups', 'Aile ve gruplar'],
  'groups.group': ['Gruppe', 'Group', 'Grup'],
  'groups.new': ['Gruppe erstellen', 'Create group', 'Grup oluştur'],
  'groups.invitation': ['Gruppeneinladung', 'Group invitation', 'Grup daveti'],
  'groups.manualCode': ['Einladungscode eingeben', 'Enter invitation code', 'Davet kodunu gir'],
  'groups.invalidCode': ['Der Code ist ungültig oder abgelaufen.', 'The code is invalid or has expired.', 'Kod geçersiz veya süresi dolmuş.'],
  'groups.invitesUnavailable': ['Einladungen sind in dieser Version nicht verfügbar.', 'Invitations are unavailable in this version.', 'Bu sürümde davet kullanılamıyor.'],
  'groups.checkingLogin': ['Anmeldung wird geprüft', 'Checking sign-in', 'Oturum kontrol ediliyor'],
  'groups.signInToJoin': ['Melde dich an, um der Gruppe beizutreten.', 'Sign in to join the group.', 'Gruba katılmak için giriş yap.'],
  'groups.accepting': ['Einladung wird angenommen', 'Accepting invitation', 'Davet kabul ediliyor'],
  'basket.copyReceive': ['Korb übernehmen', 'Import basket', 'Sepeti içe aktar'],
  'basket.shoppingMode': ['Einkaufsmodus', 'Shopping mode', 'Alışveriş modu'],
  'help.faq': ['Häufige Fragen', 'Frequently asked questions', 'Sık sorulan sorular'],
  'help.contact': ['Kontakt', 'Contact', 'İletişim'],
  'help.feedback': ['Feedback senden', 'Send feedback', 'Geri bildirim gönder'],
  'help.email': ['Support per E-Mail', 'Email support', 'E-posta desteği'],
  'help.website': ['Hilfe auf korblo.de', 'Help on korblo.de', 'korblo.de yardım sayfası'],
  'help.noMail': ['Keine Mail-App gefunden', 'No email app found', 'E-posta uygulaması bulunamadı'],
  'help.writeUs': ['Schreib uns an {email}.', 'Email us at {email}.', 'Bize {email} adresinden yaz.'],
  'help.mailSubject': ['Feedback zu Korblo', 'Korblo feedback', 'Korblo geri bildirimi'],
  'help.pricesQuestion': ['Woher kommen die Preise?', 'Where do prices come from?', 'Fiyatlar nereden geliyor?'],
  'help.pricesAnswer': ['Aus Händler-Prospekten, der offenen Datenbank Open Prices und Meldungen der Community. Jeder Preis zeigt, wann er beobachtet wurde. Alle Datenquellen und Lizenzen stehen unter Profil → Datenquellen.', 'From retailer flyers, the Open Prices database and community reports. Every price shows when it was observed. See Profile → Data sources for sources and licences.', 'Market broşürlerinden, Open Prices açık veri tabanından ve topluluk bildirimlerinden. Her fiyatın gözlem tarihi gösterilir. Kaynaklar ve lisanslar Profil → Veri kaynakları bölümünde.'],
  'help.storesQuestion': ['Warum fehlt mein Markt?', 'Why is my store missing?', 'Marketim neden görünmüyor?'],
  'help.storesAnswer': ['Für manche Ketten liegen noch keine Preise vor. Unter Profil → Meine Märkte siehst du, welche Märkte im Vergleich sind. Weitere Ketten kommen mit neuen Datenquellen dazu.', 'Some chains do not yet have price data. Profile → My stores shows which stores are included. New sources let us add more chains.', 'Bazı zincirlerin fiyat verileri henüz yok. Profil → Marketlerim bölümünde karşılaştırılan marketleri görebilirsin. Yeni veri kaynaklarıyla daha fazla zincir eklenecek.'],
  'help.comparisonQuestion': ['Wie funktioniert der Marktvergleich?', 'How does the store comparison work?', 'Market karşılaştırması nasıl çalışır?'],
  'help.comparisonAnswer': ['Korblo addiert die beobachteten Preise deines Korbs pro Markt. Fehlende Artikel werden nicht eingerechnet, sondern angezeigt. Auf Wunsch rechnet Korblo aus, ob sich zwei Märkte lohnen.', 'Korblo adds up the observed prices for your basket at each store. Missing items are shown separately. Korblo can also check whether shopping at two stores is worthwhile.', 'Korblo her markette sepetindeki ürünlerin gözlemlenen fiyatlarını toplar. Eksik ürünler ayrı gösterilir ve toplama katılmaz. İstersen iki markete gitmenin avantajlı olup olmadığını da hesaplar.'],
  'help.plusQuestion': ['Was kostet Korblo Plus?', 'How much does Korblo Plus cost?', 'Korblo Plus ne kadar?'],
  'help.plusAnswer': ['In der Testphase ist Plus mit Konto für alle frei. Angebote und Preise stehen in Korblo Plus, sobald der Kauf verfügbar ist.', 'During the preview, Plus is free with an account. Offers and prices will appear in Korblo Plus when purchases are available.', 'Deneme döneminde Plus, hesabı olan herkes için ücretsiz. Satın alma açıldığında teklifler ve fiyatlar Korblo Plus’ta gösterilir.'],
  'help.deleteQuestion': ['Wie lösche ich meine Daten?', 'How do I delete my data?', 'Verilerimi nasıl silerim?'],
  'help.deleteAnswer': ['Unter Profil → Rechtliches → Alle Daten löschen. Ohne Konto liegen deine Daten nur auf diesem Gerät.', 'Go to Profile → Legal → Delete all data. Without an account, your data is stored on this device.', 'Profil → Yasal bilgiler → Tüm verileri sil yolunu izle. Hesabın yoksa verilerin yalnızca bu cihazda saklanır.'],
} satisfies Record<string, Translation>;

const indexes: Record<Language, number> = { de: 0, en: 1, tr: 2 };
export type TextKey = keyof typeof messages;
export type Translate = (key: TextKey, values?: Record<string, string | number>) => string;

export function translate(language: Language, key: TextKey, values?: Record<string, string | number>): string {
  const entry = messages[key];
  const template = entry[indexes[language]] || entry[0];
  return values ? template.replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match)) : template;
}

export function parseLanguagePreference(value: string | null): LanguagePreference {
  return value === 'de' || value === 'en' || value === 'tr' ? value : 'system';
}

export function systemLanguage(languageTags: readonly string[]): Language {
  for (const tag of languageTags) {
    const language = tag.split(/[-_]/, 1)[0].toLowerCase();
    if (language === 'de' || language === 'en' || language === 'tr') return language;
  }
  return 'de';
}
