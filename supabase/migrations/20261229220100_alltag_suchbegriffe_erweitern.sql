-- Mehr Warengruppen für echte Artikel im gemeinsamen Katalog. Die Begriffe
-- ändern weder Produktstammdaten noch die Regeln für Preise und Verfügbarkeit.
create or replace function public.catalog_household_items(term text)
returns table (
  id text, name_de text, name_en text, name_tr text, category text, article_pattern text, basic_type text
)
language sql immutable strict security invoker
set search_path = ''
as $$
  with input as (
    select btrim(regexp_replace(
      translate(lower(translate(normalize(term), 'İI', 'ii')), 'çğıöşüâîûä', 'cgiosuaiua'),
      '[[:space:][:punct:]  ]+', ' ', 'g')) as key
    where char_length(btrim(term)) between 1 and 80
  ), items(id, name_de, name_en, name_tr, category, article_pattern, basic_type, keys) as (
    values
      ('toilet-paper', 'Toilettenpapier', 'Toilet paper', 'Tuvalet kağıdı', 'Drogerie & Haushalt',
       '\m(toiletten[ -]?papier|klo[ -]?papier|wc[ -]?papier)\M',
       'toilet_paper_10', array['toilettenpapier', 'toiletten papier', 'klopapier', 'klo papier', 'wc papier', 'toilet paper', 'toilet tissue', 'toilet roll', 'toilet rolls', 'tuvalet kagidi']),
      ('facial-tissues', 'Papiertaschentücher', 'Facial tissues', 'Kağıt mendil', 'Drogerie & Haushalt',
       '\m((papier[ -]?)?taschent(ü|ue)ch(er|lein)?|kosmetikt(ü|ue)ch(er|lein)?)\M',
       null, array['papiertaschentucher', 'papiertaschentuecher', 'taschentucher', 'taschentuecher', 'taschentuch', 'kosmetiktucher', 'kosmetiktuecher', 'facial tissue', 'facial tissues', 'paper tissues', 'tissues', 'kagit mendil', 'mendil']),
      ('kitchen-roll', 'Küchenrolle', 'Kitchen roll', 'Kağıt havlu', 'Drogerie & Haushalt',
       '\m((k(ü|ue)chen|haushalts)[ -]?rollen?|k(ü|ue)chen[ -]?papier|k(ü|ue)chen[ -]?papiert(ü|ue)cher)\M',
       'kitchen_towels_4', array['kuchenrolle', 'kuechenrolle', 'kuchenrollen', 'kuechenrollen', 'kuchenpapier', 'kuechenpapier', 'haushaltsrolle', 'haushaltsrollen', 'kitchen roll', 'paper towel', 'paper towels', 'kagit havlu']),
      ('towels', 'Handtücher', 'Towels', 'Havlu', 'Drogerie & Haushalt',
       '\m((hand[ -]?t|bade[ -]?t)(uch|ücher|uecher)|duscht(uch|ücher|uecher)|frottiert(uch|ücher|uecher))\M',
       null, array['handtuch', 'handtucher', 'handtuecher', 'towel', 'towels', 'hand towel', 'hand towels', 'havlu', 'el havlusu']),
      -- Spee Color Gel ist als Waschmittel beim Hersteller belegt. Die Schreibweise steht so im Katalog.
      -- https://www.allyoucare-byhenkel.com/de/de/marken/wasch-und-reinigungsmittel/spee/produkte/color/color-gel.html
      ('laundry-detergent', 'Waschmittel', 'Laundry detergent', 'Çamaşır deterjanı', 'Drogerie & Haushalt',
       '\m((voll|universal[ -]?|color[ -]?|fein[ -]?|fl(ü|ue)ssig[ -]?)?waschmittel|waschpulver|waschgel|waschkapseln|waschpods|spee color gel)\M',
       'detergent_20', array['waschmittel', 'laundry detergent', 'camasir deterjani']),
      ('dish-soap', 'Handspülmittel', 'Dishwashing liquid', 'Elde bulaşık deterjanı', 'Drogerie & Haushalt',
       '\m((hand|geschirr[ -]?)?sp(ü|ue)lmittel)\M',
       'dish_soap_500', array['spulmittel', 'spuelmittel', 'handspulmittel', 'handspuelmittel', 'geschirrspulmittel', 'geschirrspuelmittel', 'dish soap', 'dishwashing liquid', 'washing up liquid', 'elde bulasik deterjani', 'bulasik deterjani']),
      ('dishwasher-tabs', 'Spülmaschinentabs', 'Dishwasher tablets', 'Bulaşık makinesi tableti', 'Drogerie & Haushalt',
       '\m((sp(ü|ue)lmaschinen|geschirrsp(ü|ue)l)[ -]?(tabs|tabletten|kapseln))\M',
       'dishwasher_tabs_40', array['spulmaschinentabs', 'spuelmaschinentabs', 'geschirrspultabs', 'geschirrspueltabs', 'dishwasher tablets', 'dishwasher tabs', 'bulasik makinesi tableti', 'bulasik tableti']),
      ('trash-bags', 'Müllbeutel', 'Bin bags', 'Çöp poşeti', 'Drogerie & Haushalt',
       '\m((m(ü|ue)ll|abfall)[ -]?(beutel|sack|säcke|saecke))\M',
       null, array['mullbeutel', 'muellbeutel', 'mullsack', 'muellsack', 'mullsacke', 'muellsaecke', 'abfallbeutel', 'bin bags', 'trash bags', 'garbage bags', 'cop poseti']),
      ('cleaning-cloths', 'Putztücher', 'Cleaning cloths', 'Temizlik bezi', 'Drogerie & Haushalt',
       '\m((putz|reinigungs|mikrofaser|sp(ü|ue)l)[ -]?t(uch|ücher|uecher)|sp(ü|ue)llappen)\M',
       null, array['putztuch', 'putztucher', 'putztuecher', 'reinigungstucher', 'reinigungstuecher', 'mikrofasertucher', 'mikrofasertuecher', 'spullappen', 'spuellappen', 'cleaning cloth', 'cleaning cloths', 'microfiber cloth', 'microfibre cloth', 'temizlik bezi', 'mikrofiber bez']),
      ('all-purpose-cleaner', 'Allzweckreiniger', 'All-purpose cleaner', 'Çok amaçlı temizleyici', 'Drogerie & Haushalt',
       '\m((allzweck|universal)[ -]?reiniger)\M',
       null, array['allzweckreiniger', 'universalreiniger', 'all purpose cleaner', 'multi surface cleaner', 'cok amacli temizleyici']),
      ('diapers', 'Babywindeln', 'Baby nappies', 'Bebek bezi', 'Baby',
       '\m((baby[ -]?)?windeln?|h(ö|oe)schenwindeln)\M',
       null, array['babywindeln', 'babywindel', 'windeln', 'windel', 'diaper', 'diapers', 'baby diapers', 'nappy', 'nappies', 'baby nappies', 'bebek bezi']),
      ('sanitary-pads', 'Damenbinden', 'Sanitary pads', 'Hijyenik ped', 'Drogerie & Haushalt',
       '\m((damen|hygiene)[ -]?binden|monatsbinden)\M',
       null, array['damenbinden', 'hygienebinden', 'monatsbinden', 'sanitary pads', 'menstrual pads', 'hijyenik ped']),
      ('toothpaste', 'Zahnpasta', 'Toothpaste', 'Diş macunu', 'Drogerie & Haushalt',
       '\m(zahn[ -]?(pasta|creme|gel))\M',
       'toothpaste_75', array['zahnpasta', 'zahncreme', 'zahngel', 'toothpaste', 'dis macunu']),
      ('shower-gel', 'Duschgel', 'Shower gel', 'Duş jeli', 'Drogerie & Haushalt',
       '\m(dusch[ -]?(gel|creme|schaum)|cremedusche|pflegedusche)\M',
       'shower_gel_250', array['duschgel', 'duschcreme', 'cremedusche', 'shower gel', 'body wash', 'dus jeli']),
      ('shampoo', 'Shampoo', 'Shampoo', 'Şampuan', 'Drogerie & Haushalt',
       '\m(haar[ -]?)?shampoos?\M',
       'shampoo_300', array['shampoo', 'haarshampoo', 'sampuan']),
      ('baby-wipes', 'Babyfeuchttücher', 'Baby wipes', 'Bebek ıslak mendili', 'Baby',
       '\m((baby[ -]?)?feucht[ -]?t(uch|ücher|uecher)|feucht[ -]?pfleget(uch|ücher|uecher))\M',
       null, array['babyfeuchttucher', 'babyfeuchttuecher', 'baby feuchttucher', 'baby feuchttuecher', 'feuchttucher', 'feuchttuecher', 'baby wipes', 'bebek islak mendili']),
      ('changing-mats', 'Wickelunterlagen', 'Changing mats', 'Bebek alt değiştirme örtüsü', 'Baby',
       '\m(wickel[ -]?(unterlage[n]?|auflage[n]?))\M',
       null, array['wickelunterlage', 'wickelunterlagen', 'wickelauflage', 'wickelauflagen', 'changing mat', 'changing mats', 'bebek alt degistirme ortusu', 'alt acma ortusu']),
      ('baby-cream', 'Babycreme', 'Baby cream', 'Bebek kremi', 'Baby',
       '\m(baby[ -]?(gesichts[ -]?|pflege[ -]?)?cremes?|wundschutz[ -]?(cremes?|salben?))\M',
       null, array['babycreme', 'babycremes', 'babypflegecreme', 'wundschutzcreme', 'baby cream', 'bebek kremi', 'pisik kremi']),
      ('hand-soap', 'Handseife', 'Hand soap', 'El sabunu', 'Drogerie & Haushalt',
       '\m((hand[ -]?|fl(ü|ue)ssig[ -]?|creme[ -]?|kern[ -]?)?seifen?|wasch[ -]?lotion(en)?)\M',
       null, array['handseife', 'handseifen', 'seife', 'seifen', 'flussigseife', 'fluessigseife', 'kernseife', 'hand soap', 'liquid soap', 'el sabunu', 'sivi sabun']),
      ('deodorant', 'Deodorant', 'Deodorant', 'Deodorant', 'Drogerie & Haushalt',
       '\m(deo([ -]?(dusch)?spray|[ -]?roller|[ -]?stick|dorant)?|antitranspirant|anti[ -]?perspirant)\M',
       null, array['deo', 'deodorant', 'deodorants', 'deospray', 'deo spray', 'deoroller', 'antitranspirant', 'antiperspirant']),
      ('toothbrushes', 'Zahnbürsten', 'Toothbrushes', 'Diş fırçası', 'Drogerie & Haushalt',
       '\m(zahn[ -]?b(ü|ue)rste[n]?|handzahn[ -]?b(ü|ue)rste[n]?|aufsteck[ -]?b(ü|ue)rste[n]?)\M',
       null, array['zahnburste', 'zahnbursten', 'zahnbuerste', 'zahnbuersten', 'handzahnburste', 'handzahnbuerste', 'toothbrush', 'toothbrushes', 'dis fircasi']),
      ('dental-floss', 'Zahnseide', 'Dental floss', 'Diş ipi', 'Drogerie & Haushalt',
       '\m(zahn[ -]?seide|zahn[ -]?seiden[ -]?sticks?)\M',
       null, array['zahnseide', 'zahnseidensticks', 'dental floss', 'dis ipi']),
      ('mouthwash', 'Mundspülung', 'Mouthwash', 'Ağız gargarası', 'Drogerie & Haushalt',
       '\m(mund[ -]?(wasser|sp(ü|ue)lung(en)?|sp(ü|ue)ll(ö|oe)sung(en)?))\M',
       null, array['mundspulung', 'mundspuelung', 'mundspulungen', 'mundspuelungen', 'mundwasser', 'mouthwash', 'agiz gargarasi', 'agiz suyu']),
      ('cotton-pads', 'Wattepads', 'Cotton pads', 'Pamuk ped', 'Drogerie & Haushalt',
       '\m(watte[ -]?pads?|(?:kosmetik|abschmink)[ -]?pads?)\M',
       null, array['wattepad', 'wattepads', 'kosmetikpads', 'abschminkpads', 'cotton pads', 'pamuk ped', 'makyaj pamugu']),
      ('cotton-swabs', 'Wattestäbchen', 'Cotton buds', 'Kulak çubuğu', 'Drogerie & Haushalt',
       '\m((watte|ohren|kosmetik)[ -]?st(ä|ae)bchen)\M',
       null, array['wattestabchen', 'wattestaebchen', 'ohrenstabchen', 'ohrenstaebchen', 'cotton buds', 'cotton swabs', 'kulak cubugu']),
      ('razors', 'Rasierer', 'Razors', 'Tıraş bıçağı', 'Drogerie & Haushalt',
       '\m((einweg[ -]?|system[ -]?|nass[ -]?)?rasierer|rasier[ -]?klinge[n]?)\M',
       null, array['rasierer', 'nassrasierer', 'einwegrasierer', 'rasierklingen', 'razor', 'razors', 'tiras bicagi']),
      ('body-lotion', 'Bodylotion', 'Body lotion', 'Vücut losyonu', 'Drogerie & Haushalt',
       '\m(body[ -]?(lotion|milk|creme)|k(ö|oe)rper[ -]?(lotion|milch|creme))\M',
       null, array['bodylotion', 'body lotion', 'bodymilk', 'korperlotion', 'koerperlotion', 'korpermilch', 'koerpermilch', 'vucut losyonu']),
      ('sun-protection', 'Sonnencreme', 'Sunscreen', 'Güneş kremi', 'Drogerie & Haushalt',
       '\m(sonnen[ -]?(creme|milch|spray|schutz|lotion|gel)|sunscreen|sun[ -]?cream)\M',
       null, array['sonnencreme', 'sonnenmilch', 'sonnenspray', 'sonnenschutz', 'sunscreen', 'sun cream', 'gunes kremi']),
      ('tampons', 'Tampons', 'Tampons', 'Tampon', 'Drogerie & Haushalt',
       '\m(tampons?)\M',
       null, array['tampon', 'tampons']),
      ('panty-liners', 'Slipeinlagen', 'Panty liners', 'Günlük ped', 'Drogerie & Haushalt',
       '\m(slip[ -]?einlage[n]?|slipeinlage[n]?)\M',
       null, array['slipeinlage', 'slipeinlagen', 'panty liners', 'pantyliners', 'gunluk ped']),
      ('glass-cleaner', 'Glasreiniger', 'Glass cleaner', 'Cam temizleyici', 'Drogerie & Haushalt',
       '\m((glas|fenster)[ -]?reiniger)\M',
       null, array['glasreiniger', 'fensterreiniger', 'glass cleaner', 'window cleaner', 'cam temizleyici']),
      ('toilet-cleaner', 'WC-Reiniger', 'Toilet cleaner', 'Tuvalet temizleyici', 'Drogerie & Haushalt',
       '\m((wc|toiletten)[ -]?(reiniger|gel|schaum|reiniger[ -]?gel))\M',
       null, array['wc reiniger', 'wcreiniger', 'toilettenreiniger', 'wc gel', 'toilet cleaner', 'tuvalet temizleyici']),
      ('cleaning-sponges', 'Spülschwämme', 'Dish sponges', 'Bulaşık süngeri', 'Drogerie & Haushalt',
       '\m((sp(ü|ue)l|putz|topf|geschirr|scheuer)[ -]?schw(amm|ämme|aemme)|topf[ -]?reiniger)\M',
       null, array['spulschwamm', 'spuelschwamm', 'spulschwamme', 'spuelschwaemme', 'putzschwamm', 'topfschwamm', 'sponges', 'dish sponge', 'dish sponges', 'bulasik sungeri']),
      ('dish-brushes', 'Spülbürsten', 'Dish brushes', 'Bulaşık fırçası', 'Drogerie & Haushalt',
       '\m((sp(ü|ue)l|geschirr)[ -]?b(ü|ue)rste[n]?)\M',
       null, array['spulburste', 'spulbursten', 'spuelbuerste', 'spuelbuersten', 'geschirrburste', 'dish brush', 'dish brushes', 'bulasik fircasi']),
      ('household-gloves', 'Haushaltshandschuhe', 'Cleaning gloves', 'Temizlik eldiveni', 'Drogerie & Haushalt',
       '\m((haushalts|gummi|putz|sp(ü|ue)l)[ -]?handschuh[e]?)\M',
       null, array['haushaltshandschuh', 'haushaltshandschuhe', 'gummihandschuhe', 'putzhandschuhe', 'cleaning gloves', 'rubber gloves', 'temizlik eldiveni']),
      ('fabric-softener', 'Weichspüler', 'Fabric softener', 'Çamaşır yumuşatıcısı', 'Drogerie & Haushalt',
       '\m(weich[ -]?sp(ü|ue)ler|w(ä|ae)sche[ -]?weichsp(ü|ue)ler)\M',
       null, array['weichspuler', 'weichspueler', 'fabric softener', 'camasir yumusaticisi', 'yumusatici']),
      ('descaler', 'Entkalker', 'Descaler', 'Kireç çözücü', 'Drogerie & Haushalt',
       '\m((schnell[ -]?|maschinen[ -]?)?entkalker|entkalkungs[ -]?(tabletten?|pulver))\M',
       null, array['entkalker', 'entkalkungstabletten', 'schnellentkalker', 'descaler', 'kirec cozucu']),
      ('baking-paper', 'Backpapier', 'Baking paper', 'Pişirme kağıdı', 'Drogerie & Haushalt',
       '\m(back[ -]?(papier|trennpapier|papierzuschnitte?))\M',
       null, array['backpapier', 'backtrennpapier', 'baking paper', 'parchment paper', 'pisirme kagidi']),
      ('aluminium-foil', 'Alufolie', 'Aluminium foil', 'Alüminyum folyo', 'Drogerie & Haushalt',
       '\m(alu(minium)?[ -]?folie[n]?)\M',
       null, array['alufolie', 'aluminiumfolie', 'aluminium foil', 'aluminum foil', 'tin foil', 'aluminyum folyo']),
      ('cling-film', 'Frischhaltefolie', 'Cling film', 'Streç film', 'Drogerie & Haushalt',
       '\m(frischhalte[ -]?folie[n]?|stretch[ -]?folie[n]?)\M',
       null, array['frischhaltefolie', 'stretchfolie', 'cling film', 'plastic wrap', 'strec film']),
      ('freezer-bags', 'Gefrierbeutel', 'Freezer bags', 'Buzdolabı poşeti', 'Drogerie & Haushalt',
       '\m(gefrier[ -]?(beutel|t(ü|ue)te[n]?))\M',
       null, array['gefrierbeutel', 'gefriertute', 'gefriertuete', 'gefriertuten', 'gefriertueten', 'freezer bag', 'freezer bags', 'buzdolabi poseti', 'dondurucu poseti']),
      ('tea-towels', 'Geschirrtücher', 'Tea towels', 'Mutfak kurulama bezi', 'Drogerie & Haushalt',
       '\m((geschirr|trocken)[ -]?t(uch|ücher|uecher)|k(ü|ue)chen[ -]?handt(uch|ücher|uecher))\M',
       null, array['geschirrtuch', 'geschirrtucher', 'geschirrtuecher', 'trockentuch', 'trockentucher', 'tea towel', 'tea towels', 'dish towel', 'dish towels', 'mutfak kurulama bezi']),
      ('napkins', 'Servietten', 'Napkins', 'Peçete', 'Drogerie & Haushalt',
       '\m((papier[ -]?|tisch[ -]?|stoff[ -]?)?serviette[n]?)\M',
       null, array['serviette', 'servietten', 'papierservietten', 'napkin', 'napkins', 'pecete']),
      ('food-containers', 'Vorratsdosen', 'Food storage containers', 'Saklama kabı', 'Drogerie & Haushalt',
       '\m((vorrats|frischhalte|aufbewahrungs|speise|brotzeit|brot)[ -]?dose[n]?|lunch[ -]?box(en)?)\M',
       null, array['vorratsdose', 'vorratsdosen', 'frischhaltedose', 'frischhaltedosen', 'brotdose', 'brotdosen', 'lunchbox', 'food storage containers', 'saklama kabi', 'beslenme cantasi']),
      ('frying-pans', 'Pfannen', 'Frying pans', 'Tava', 'Drogerie & Haushalt',
       '\m((brat|schmor|grill)[ -]?pfanne[n]?|pfanne[n]?)\M',
       null, array['pfanne', 'pfannen', 'bratpfanne', 'bratpfannen', 'frying pan', 'frying pans', 'tava']),
      ('cat-litter', 'Katzenstreu', 'Cat litter', 'Kedi kumu', 'Tierfutter',
       '\m(katzen[ -]?streu|klump[ -]?streu|katzen[ -]?toiletten[ -]?streu)\M',
       null, array['katzenstreu', 'klumpstreu', 'cat litter', 'kedi kumu']),
      ('dog-waste-bags', 'Hundekotbeutel', 'Dog waste bags', 'Köpek dışkı poşeti', 'Tierfutter',
       '\m((hunde[ -]?)?kot[ -]?beutel|hunde[ -]?kot[ -]?t(ü|ue)te[n]?)\M',
       null, array['hundekotbeutel', 'kotbeutel', 'hundekottuten', 'hundekottueten', 'dog waste bags', 'dog poop bags', 'kopek diski poseti']),
      ('batteries', 'Batterien', 'Batteries', 'Pil', 'Drogerie & Haushalt',
       '\m(batterie[n]?|knopf[ -]?zelle[n]?|mignon[ -]?zelle[n]?|alkaline[ -]+aa[a]?)\M',
       null, array['batterie', 'batterien', 'knopfzelle', 'knopfzellen', 'battery', 'batteries', 'pil', 'piller']),
      ('light-bulbs', 'Leuchtmittel', 'Light bulbs', 'Ampul', 'Drogerie & Haushalt',
       '\m(leucht[ -]?mittel|gl(ü|ue)h(licht|birne[n]?|lampen?)|(?:led|spar)[ -]?(lampen?|birne[n]?))\M',
       null, array['leuchtmittel', 'gluhbirne', 'gluehbirne', 'gluhbirnen', 'gluehbirnen', 'led lampe', 'led lampen', 'light bulb', 'light bulbs', 'ampul']),
      ('frozen-pizza', 'Tiefkühlpizza', 'Frozen pizza', 'Dondurulmuş pizza', 'Tiefkühl',
       '\m((tiefk(ü|ue)hl[ -]?)?pizz(a[s]?|en)|pizzetten?)\M',
       null, array['tiefkuhlpizza', 'tiefkuehlpizza', 'tiefkuhlpizzen', 'tiefkuehlpizzen', 'frozen pizza', 'dondurulmus pizza'])
  )
  select items.id, items.name_de, items.name_en, items.name_tr, items.category, items.article_pattern, items.basic_type
  from items cross join input
  where input.key = any(items.keys)
$$;

revoke all on function public.catalog_household_items(text) from public, anon, authenticated;
grant execute on function public.catalog_household_items(text) to anon, authenticated, service_role;

-- Hundefutter ist im Katalog bereits als Unterkategorie Hund erschlossen. Die
-- Suche soll auch Sorten ohne den Wortlaut „Hundefutter“ im Namen finden.
create or replace function public.catalog_search_category(term text)
returns table(category text, subcategory text)
language sql stable strict security invoker
set search_path = ''
as $$
  with input as (select public.catalog_search_key(term) as value),
  aliases(key, id) as (
    values ('kekse', 'suesses-snacks/kekse'), ('waffeln', 'suesses-snacks/kekse'),
           ('bonbons', 'suesses-snacks/suessigkeiten'), ('fruchtgummi', 'suesses-snacks/suessigkeiten'),
           ('suessigkeiten', 'suesses-snacks'), ('suesses', 'suesses-snacks'),
           ('backwaren', 'brot-backwaren'), ('molkerei', 'molkerei-eier'),
           ('getraenk', 'getraenke'), ('drogerie', 'drogerie-haushalt'),
           ('tiefkuehlkost', 'tiefkuehl'),
           ('hundefutter', 'tier/hund'), ('hundenahrung', 'tier/hund'),
           ('dog food', 'tier/hund'), ('koepek maması', 'tier/hund'), ('kopek mamasi', 'tier/hund')
  )
  select min(coalesce(parent.name, c.name)), min(case when c.parent_id is not null then c.name end)
  from input
  cross join public.catalog_categories c
  left join public.catalog_categories parent on parent.id = c.parent_id
  where input.value <> ''
    and (public.catalog_search_key(c.name) = input.value
         or c.id in (select a.id from aliases a where a.key = input.value))
  having count(*) = 1
$$;
