"""KI-Produktbilder über eine Gratis-GPU auf Kaggle (Prototyp, läuft in GitHub Actions).

1. Manifest bauen: für Markenartikel das beste Open-Food-Facts-Foto als Vorlage, für Basics
   eine neutrale Bildbeschreibung ohne Marke. PACKSHOT_SOURCE=priced nimmt alle Katalogartikel
   mit aktuellem Preis (öffentliche Views, nur Lesezugriff), Artikel ohne geprüftes Foto zuerst;
   PACKSHOT_OFFSET/PACKSHOT_LIMIT teilen die Liste in Abschnitte.
2. `kaggle/ai_packshot_kernel.py` mit dem Manifest als privates Kaggle-Script hochladen
   (GPU, Internet für Modell- und Foto-Download) und auf das Ende warten.
3. Ergebnis herunterladen, Kontaktbogen bauen. In die Datenbank wird nichts geschrieben.
   Das Repo ist privat, Actions-Minuten zählen: Läufe mit mehr als 60 Minuten Kaggle-Budget
   warten nicht, sondern enden nach dem Start. PACKSHOT_MODE=status zeigt den Stand (1 Minute),
   fetch bzw. fetch-check holen ein fertiges Ergebnis ab.

Braucht KAGGLE_API_TOKEN und KAGGLE_USERNAME (GitHub-Secrets), für PACKSHOT_SOURCE=priced
zusätzlich SUPABASE_URL und SUPABASE_ANON_KEY (öffentlicher Schlüssel).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

import requests
from PIL import Image

from packshot_studio import USER_AGENT, off_folder, photo_candidates

HERE = Path(__file__).resolve().parent
KERNEL_TEMPLATE = HERE / "kaggle" / "ai_packshot_kernel.py"
# Ein zweiter Erzeuger-Kernel (PACKSHOT_KERNEL=korblo-ai-packshots-2) kann parallel rechnen, ohne die
# Ausgabe des ersten zu überschreiben; die Prüfung liest den gewählten Erzeuger als Quelle.
SLUG = os.getenv("PACKSHOT_KERNEL") or "korblo-ai-packshots"
# Je Erzeuger ein eigener Prüf-Kernel (korblo-packshot-check, -2, -3 …), damit Prüfungen parallel laufen.
CHECK_SLUG = SLUG.replace("korblo-ai-packshots", "korblo-packshot-check")
if not re.fullmatch(r"korblo-ai-packshots(-[a-z0-9]{1,12})?", SLUG):
    raise SystemExit(f"Ungültiger Kernel-Name: {SLUG}")
PRODUCT_TYPES = HERE.parent.parent / "data" / "product_types.json"
# Je GTIN ein besseres Open-Food-Facts-Foto und/oder ein Hinweis zur Verpackung (z. B. „ganzes Glas“).
OVERRIDES = HERE.parent.parent / "data" / "ai_packshot_overrides.json"
NEUTRAL = HERE.parent.parent / "data" / "neutral_packshots.json"  # neutrale Bilder je Artikelgruppe
# Bildmodell; zimage-turbo kann nur Basics (ohne Vorlage), z. B. wenn der PC aus ist.
MODEL = os.getenv("PACKSHOT_MODEL") or "flux2-klein-4b"
if MODEL not in ("flux2-klein-4b", "zimage-turbo"):
    raise SystemExit(f"Unbekanntes Bildmodell: {MODEL}")

# Neutrale Motive für Basics: keine Marke, keine Schrift.
BASIC_SUBJECTS = {  # je Produkttyp (data/product_types.json): neutrale Ware ohne Marke und Schrift
    "milk_35": "one standard German 1 litre carton of fresh whole milk: a tall slim rectangular carton with a square base and a pitched gable top, a white screw cap on the front slope of the gable, about three times as tall as it is wide. The carton is printed edge to edge in deep royal blue and white, with a big white milk splash and flying milk droplets across the lower half and a friendly cartoon cow drawn in blue. The first label line is printed large in bold white rounded letters across the middle of the front, the second line sits inside a white circle badge with blue letters, and the last line is small in the lower right corner. Seen from the front and slightly above, glossy carton board with crisp folded edges and a fine sealed seam along the gable ridge.",
    "milk_15": "one standard German 1 litre carton of fresh low-fat milk: a tall slim rectangular carton with a square base and a pitched gable top, a white screw cap on the front slope of the gable, about three times as tall as wide. The carton is printed in pale sky blue with large soft-edged white cow-hide patches and a white milk splash near the bottom. The first label line is printed large in bold dark blue rounded letters on a white field in the middle of the front, the second line sits in a round sky-blue badge, and the last line is small in the lower right corner. Seen from the front and slightly above, crisp folded edges.",
    "butter_250": "one 250 gram block of German butter, a flat rectangular brick about one and a half times as long as wide and much lower than wide, tightly wrapped in printed foil-laminated paper with neat folded flaps on the short ends. The wrapper is deep royal blue with a soft light-blue glow and a large photograph of a golden butter curl on the right half of the top face, framed by a thin gold line. The first label line is printed large in bold white letters on the left half of the top face, and the last line is small in the lower right corner. Seen from above at about 45 degrees so the printed top face fills most of the picture and the narrow front side shows below it, with a soft metallic sheen and fine creases at the folds.",
    "eggs_10": "one closed German carton of ten eggs: a light grey moulded recycled-pulp egg box for two rows of five eggs, with a flat rectangular lid, softly rounded ends, a fibrous matte texture and a short closing flap along the front. A printed paper label wraps over the whole top of the lid and folds down over its front edge; the label has warm orange and red colour fields, a photograph of brown eggs resting in golden straw on the right and a simple white hen silhouette. The first label line is printed large in bold white letters on the left part of the label, and the second line in cream letters on a dark brown ribbon below it. Seen from the front and above at about 40 degrees, the carton lying flat with its lid shut, so the lid and its label cover the eggs completely.",
    "yogurt_500": "one closed 500 gram cup of plain yogurt: a round white plastic cup slightly taller than wide, gently tapering towards the base, with a rolled rim and a flat printed aluminium foil lid with a small pull tab. A printed sleeve wraps around the cup, white at the top fading into rich royal blue at the bottom, with a photograph of a creamy white yogurt swirl; the foil lid repeats the blue and white design. The first label line is printed large in bold dark blue letters in the upper middle of the front, the second line sits in a blue drop-shaped badge with white letters on the left, and the last line is small in the lower right. Seen from the front and slightly above so the edge of the lid is visible.",
    "quark_500": "one closed 500 gram tub of low-fat quark: a low, wide rectangular white plastic tub with rounded corners and a narrow flat rim, less than half as tall as it is wide, sealed with a printed aluminium foil lid. The foil lid carries the main design: a light sky-blue background with soft white wave shapes and a photograph of a spoonful of smooth white quark in the lower right, and the tub side shows a matching blue band. The first label line is printed large in bold dark blue letters across the upper half of the lid, and the last line is small in the lower right corner of the lid. Seen from above at a steep angle of about 60 degrees so the lid fills most of the picture, with a slight metallic sheen on the foil.",
    "cream_200": "one closed 200 gram cup of fresh whipping cream: a small round white plastic cup clearly taller than wide, gently tapering towards the base, sealed with a printed aluminium foil lid. A printed sleeve in royal blue and white wraps around the cup, with a photograph of a fluffy swirl of whipped cream in the lower half. The first label line is printed large in bold white letters on the blue upper part, the second line sits inside a white round badge with blue letters, and the last line is small in the lower right. Seen from the front and slightly above so the edge of the foil lid is visible.",
    "cheese_slices_400": "one 400 gram pack of sliced gouda: a flat portrait-format plastic tray, about one and a half times as tall as wide, sealed with a printed resealable top film with a peel tab at the upper right. The film is white in the upper third with a green band below, a photograph of folded cheese slices in the lower left, and a large clear window on the right showing the stacked pale yellow slices. The first label line is printed large in bold dark green letters in the white upper part, the second line in white letters on the green band, and the last line is small in the lower right corner. Seen from directly above with a slight tilt.",
    "mozzarella_125": "one 125 gram pouch of fresh mozzarella: a small soft upright pouch of clear plastic film, sealed straight across the top, rounded and plump at the bottom where one white mozzarella ball floats in milky brine. The upper part of the pouch is printed with a white field, a green, white and red ribbon and a small photograph of sliced mozzarella with a basil leaf, and through the clear lower part the white ball is visible. The first label line is printed large in bold green letters on the white field, and the last line is small in the lower right. Straight front view, the film glossy with soft wrinkles and bright reflections.",
    "bananas_1kg": "one hand of six ripe yellow bananas joined only at a short green-brown crown, gently curved and lying on their side with the curves stacked neatly, each finger clearly separate from its neighbours with its own ridges and its own dark tip, the peel bright yellow with green-tinged tips and a few tiny brown freckles. Seen from the front and slightly above.",
    "apples_1kg": "one 1 kilogram bag of apples: an upright clear perforated produce bag holding six ripe red apples with a yellow blush, the apples tumbled at different angles, some leaning, one lying on its side, their short stalks pointing in mixed directions, the bag neck twisted and closed with one small flat white square bread-bag clip with a short twisted tail of film above it, thin film with a few soft broad highlights. Seen from the front and slightly above, the bag centred and filling most of the picture.",
    "oranges_1kg": "one loose group of four large ripe oranges lying close together, two in front and two behind, with bright orange dimpled peel, a tiny flat dull green-brown stem scar on top that sits level with the peel, and a soft natural sheen. Seen from the front and slightly above.",
    "strawberries_500": "one 500 gram punnet of freshly picked German strawberries: a shallow clear PET punnet about 18 by 11 centimetres and 7 centimetres deep with a rolled rim, filled level with about twenty-five medium-sized strawberries and a gentle mound above the rim, a natural mix of shapes, wedge-shaped, roundish, double-lobed and a few small berries, slightly uneven red colour with some pale shoulders, most berries lying on their sides with their green caps pointing in all directions as if loosely tipped into the punnet, satin-dull skin with only a few small highlights, the seeds sitting flush in the skin, irregularly spaced and denser toward the tip. Soft large overhead softbox light, the camera high in front looking down at 45 to 50 degrees so the far rim and the whole top layer are visible, the punnet centred.",
    "grapes_500": "one large full bunch of about sixty green seedless table grapes on a woody brown stem, lying on its side, the oval pale green berries plump, clearly translucent with a glow of light inside, a fine even dusty bloom and small crisp highlights, each berry slightly different in size. Seen from the front and slightly above, the bunch filling most of the picture.",
    "pears_1kg": "one 1 kilogram bag of pears: an upright clear perforated produce bag holding five ripe green-yellow pears with a soft russet blush, the pears tumbled at different angles, some leaning, one lying on its side, their slim brown stalks pointing in mixed directions, the bag neck twisted and closed with one small flat white square bread-bag clip with a short twisted tail of film above it, thin film with a few soft broad highlights. Seen from the front and slightly above, the bag centred and filling most of the picture.",
    "lemons_500": "one 500 gram net of lemons lying on its side: a small tubular mesh bag of fine yellow plastic netting completely enclosing four medium elongated lemons with pointed tips, their finely dimpled peel in natural slightly uneven yellow with a faint green tint at the ends, each end of the net gathered into a small U-shaped matte grey aluminium clip the size of a fingernail, a short tuft of yellow netting beyond each clip. Seen from the front and slightly above, the net centred and filling most of the picture.",
    "tomatoes_500": "one 500 gram tray of vine tomatoes: a shallow clear plastic tray with a rim on all four sides, holding one truss of six tomatoes in clearly mixed sizes, two large, three medium and one small, hanging at different heights along one curved green vine running diagonally across the tray, their skin dry and satin-matte, clear lidding film sealed onto the tray rim with one broad glare band across it and fine wrinkles at the corners. Seen from the front and above at about 50 degrees, the tray centred and filling most of the picture.",
    "cucumber_each": "one long seedless English cucumber, a hothouse cucumber as sold in German supermarkets, tightly sealed in thin clear shrink wrap, about eight times as long as it is thick, its dark green skin smooth and even like an aubergine with faint pale lengthwise stripes and a soft satin sheen, both ends evenly rounded, the wrap pulled tight and sealed flat at both ends, lying diagonally from lower left to upper right and filling the picture. Seen from the front and slightly above, the cucumber centred.",
    "carrots_1kg": "one 1 kilogram bag of washed orange carrots: a clear perforated plastic bag lying flat on its back, filled with about twelve slender carrots two to three centimetres thick, all pointing the same way, each carrot tapering from a single broad trimmed shoulder at the upper end of the bag to a long thin pointed root tip at the lower end, only thin pointed tips at the lower end of the bag, every tip and root hair ending inside the film, the bag neck above the carrot shoulders twisted and closed with a small flat white plastic bread-bag clip clearly visible at the top centre, the film with soft reflections and creases. Seen from above at about 45 degrees, the bag centred and filling most of the picture.",
    "potatoes_25kg": "one large net of potatoes: a plump tubular mesh bag of red plastic netting lying on its side, filled with about sixteen clean waxy potatoes of slightly different sizes with smooth light yellow skins that press against the mesh, all potatoes held inside the closed net, the net gathered at both ends and tied off with a small simple knot of the same red netting. Seen from the front and slightly above.",
    "onions_1kg": "one closed net of onions: a tubular mesh bag of fine orange plastic netting, completely enclosing exactly seven round onions of slightly different sizes settled unevenly, one tilted and one lower than the rest, every onion inside the mesh, their dry, dull, papery skins ranging from straw yellow to amber with a soft matte surface and loose thin flakes at the tips, the net rounded and smooth at the bottom and closed at the top by one simple overhand knot with two short frayed cut ends of netting sticking up. Photographed in low-contrast diffuse overcast daylight, seen from the front and slightly above, the net centred.",
    "bell_peppers_500": "one set of three bell peppers, one glossy red, one yellow and one green, standing upright close together with the green one in the middle slightly behind, each with a short fresh green stem and firm smooth skin with natural lobes and soft reflections. Seen from the front and slightly above.",
    "salad_each": "one fresh head of Boston lettuce, the soft German Kopfsalat: a loose round head with large tender bright green leaves that are smooth, soft and cup-shaped like open petals, flat plain leaf edges, the leaves opening outward like a loose green rose, the pale yellow-green heart of small cupped leaves visible in the centre, the leaves thin enough that light glows through them. Every leaf is round, about as wide as long, with fine thin veins and a short slender pale base, overlapping the next leaf in soft round layers like a camellia. Photographed in soft diffuse daylight, seen from directly above, the round rosette centred and filling most of the picture.",
    "broccoli_500": "one fresh head of broccoli with a large, dense, deep green domed crown of tight florets and a short, thick, cleanly cut pale green stalk, lying slightly on its side so both the crown and the cut end of the stalk are visible. Seen from the front and slightly above, the crown filling most of the picture.",
    "pasta_500": "one 500 gram long narrow flat clear plastic bag of dry uncooked spaghetti lying flat, about three times as long as wide, sealed straight across both ends; the thin round golden spaghetti strands run straight and parallel along the whole length of the bag. The first label line is printed large in bold white capital letters on a deep navy blue band across the middle, and the last line is small in the lower right corner of the band. Seen from slightly above, the film slightly glossy.",
    "rice_1kg": "one 1 kilogram bag of long grain rice: a pillow-shaped bag of printed plastic film standing upright, about two thirds as wide as tall, firm and full, with crimped heat-sealed seams across the top and bottom. The bag is printed in deep green with a golden curved band and a small photograph of fluffy cooked white rice, and a large window in the middle shows the slender white rice grains packed inside. The first label line is printed large in bold white letters in the upper part, and the last line is small in the lower right corner. Straight front view, the film glossy with soft wrinkles near the seams.",
    "oats_500": "one 500 gram paper bag of rolled oats: an upright block-bottom bag of matte light brown kraft paper, nearly twice as tall as wide, the top folded down flat and glued, with fine natural creases. The front is printed with a cream field in the upper half and a warm golden lower half showing a photograph of a heap of pale rolled oat flakes with a few golden oat ears beside it. The first label line is printed large in bold dark brown letters in the cream field, the second line smaller in green letters below it, and the last line is small in the lower right corner. Straight front view, slightly from above.",
    "lentils_500": "one 500 gram bag of dry brown lentils: a pillow-shaped bag of printed plastic film standing upright, about three quarters as wide as tall, with crimped heat-sealed seams across the top and bottom. The bag is printed in warm earthy orange-brown with a cream band across the upper part, and a large rounded window in the lower half shows the dry brown lentils packed inside: each lentil a tiny flat disc about 5 mm across, shaped like a thin lens and much flatter than a pea, many lying flat and some on edge, never round balls. The first label line is printed large in bold dark brown letters on the cream band, and the last line is small in the lower right corner. Straight front view, the film slightly glossy with soft wrinkles near the seams.",
    "canned_tomatoes_400": "one closed 400 gram tin can of chopped tomatoes: a round steel can about one and a half times as tall as wide, with a rolled rim and a flat silver ring-pull lid. A printed paper label wraps around the can, deep tomato red with a green band near the bottom and a large photograph of glossy chopped red tomato pieces with a fresh basil leaf. The first label line is printed large in bold white letters in the upper middle of the front and curves around the can, and the last line is small in the lower right. Seen from the front and slightly above so the edge of the lid and the ring pull are visible.",
    "tuna_195": "one closed 195 gram tin of tuna: a low round steel can about twice as wide as tall, with a rolled rim and a flat silver ring-pull lid. A printed paper label wraps around the side in deep ocean blue with a thin gold stripe and a photograph of pale pink tuna chunks with a lemon wedge. The first label line is printed large in bold white letters across the front of the side band and curves around the can, the second line in gold letters below it, and the last line is small on the right. Seen from the front and above at about 30 degrees so the lid with the ring pull is visible.",
    "flour_1kg": "one 1 kilogram paper bag of wheat flour: a tall upright block-bottom bag nearly twice as tall as wide, the top folded down flat and glued, made of matte white paper with fine natural creases. The front is printed with a light yellow upper half and a warm yellow lower half showing a photograph of a wooden bowl heaped with white flour and a few golden wheat ears beside it. The first label line is printed large in bold brown letters in the upper half, the second line smaller directly below it, and the last line is small in the lower right corner. Straight front view, slightly from above.",
    "sugar_1kg": "one 1 kilogram paper pack of granulated sugar: an upright rectangular block of matte white paper, about one and a half times as tall as wide, the top folded flat and glued with neat tucked flaps, with fine natural creases and slightly soft corners. The front is printed white in the upper half and deep royal blue in the lower half, with a photograph of a heap of sparkling white sugar crystals where the two colours meet. The first label line is printed large in bold blue letters in the white upper half, and the last line is small in white letters in the lower right corner. Straight front view, slightly from above so the folded top is visible.",
    "oil_1l": "one 1 litre bottle of sunflower oil: a tall slim round clear plastic bottle, about four times as tall as wide, with sloping shoulders, a short neck, a small bright yellow screw cap and moulded horizontal grip rings above and below the label, filled with clear golden oil. A wrap-around label covers the middle of the bottle, sky blue fading into sunny yellow, with a photograph of a large sunflower head in the lower left. The first label line is printed large in bold dark green letters in the upper half of the label, and the last line is small in the lower right. Straight front view with bright vertical reflections on the bottle and the oil glowing golden.",
    "water_15l": "one 1.5 litre bottle of still mineral water: a tall clear plastic bottle, about three and a half times as tall as wide, with rounded shoulders, a ribbed lower body and a light blue screw cap, filled with perfectly calm, crystal clear water. A printed wrap-around label covers the middle of the bottle in white with a soft light blue wave and a photograph of calm clear water ripples. The first label line is printed large in bold dark blue letters in the upper part of the label, the second line in light blue letters below it, and the last line is small in the lower right. Straight front view with bright vertical reflections on the bottle.",
    "orange_juice_1l": "one 1 litre carton of orange juice: a tall slim rectangular beverage carton with a square base and a flat top, about three times as tall as wide, an orange screw cap near the front edge of the top. The carton is printed in warm sunny orange with a soft yellow glow, and a large photograph of a juicy halved orange beside two whole oranges fills the lower half. The first label line is printed large in bold white letters across the upper middle, and the last line is small in the lower right corner. Seen from the front and slightly above so a thin strip of the top is visible, coated carton board with crisp folded edges.",
    "nuts_200": "one 200 gram bag of trail mix: a small pillow-shaped bag of printed plastic film standing upright, about three quarters as wide as tall, with crimped heat-sealed seams across the top and bottom. The bag is printed in deep forest green with a warm golden band, and a large oval window in the lower half shows the mix of hazelnuts, cashews, almonds, walnut halves and dark raisins packed inside. The first label line is printed large in bold white letters above the window, and the last line is small in the lower right corner. Straight front view, the film glossy with soft wrinkles near the seams.",
    "frozen_pizza_each": "one frozen salami pizza in its box: a flat square folding carton, about seven times as wide as deep, made of coated carton board with crisp edges. The top of the box is printed in deep red and dark green with a large photograph of a whole stone-baked salami pizza with melted cheese and round salami slices filling most of the top face. The first label line is printed large in bold white letters on a red strip along the upper edge, and the last line is small in the lower right corner. Seen from above at about 45 degrees so the printed top fills most of the picture and the narrow front edge shows below it.",
    "fries_750": "one 750 gram bag of frozen oven fries: a soft pillow-shaped bag of printed plastic film standing upright, taller than wide, heat-sealed across the top and bottom with crimped seams and slightly lumpy from the frozen fries inside. The bag is printed in bright red with a curved yellow band and a large photograph of crisp golden french fries piled high in the lower half, and a small clear window on the right shows the pale frozen fries. The first label line is printed large in bold yellow letters on the red upper part, and the last line is small in the lower right corner. Straight front view, the film glossy with soft wrinkles and a faint frost.",
    "fish_sticks_450": "one 450 gram frozen food carton of fish fingers: a flat rectangular folding box standing upright, about one and a half times as wide as tall and fairly shallow, made of coated carton board with crisp edges. The box is printed in deep ocean blue with a white wave across the top and a large photograph of golden breaded fish fingers, one broken open to show flaky white fish, filling the lower half. The first label line is printed large in bold white letters in the upper part, and the last line is small in the lower right corner. Seen from the front and slightly above so the top edge of the box is visible.",
    "toast_500": "one 500 gram loaf of sliced multigrain toast bread lying on its side in a thin clear plastic bag, the square light brown slices speckled with visible sunflower seeds, linseeds and oat flakes, with golden brown crusts visible through the film, the bag ends folded neatly under the loaf. A wide printed panel wraps around the middle of the bag in bright yellow with a red band, pale wheat ears and a small photograph of two toast slices on the right. The first label line is printed large in bold red letters on the yellow panel, and the last line is small in the lower right of the panel. Seen from the front and slightly above at a three-quarter angle so one end of the loaf with the slice edges is visible.",
    "wholegrain_bread_500": "one 500 gram pack of sliced dark wholegrain bread: a compact rectangular block of square dark brown slices lying flat, wider than tall, tightly wrapped in printed plastic film with neat folded ends. The film is printed in warm brown and golden yellow with a pattern of rye ears and a photograph of a dark grain-studded slice, and a clear window on the front shows the dense dark slices with whole grains. The first label line is printed large in bold cream letters on the brown field, and the last line is small in the lower right corner. Seen from the front and slightly above at a three-quarter angle so one end of the block is visible.",
    "muesli_500": "one 500 gram stand-up pouch of fruit muesli: an upright pouch of printed matte plastic film with a flat gusseted base and a straight heat-sealed top, about two thirds as wide as tall. The pouch is printed in warm cream with a soft berry-red band across the middle and a photograph of rolled oats, raisins, dried apple pieces and red berries, and a tall rounded window on the right shows the muesli inside. The first label line is printed large in bold dark red letters in the upper part, the second line in white letters on the red band, and the last line is small in the lower right corner. Straight front view, with soft creases near the base.",
    "cornflakes_500": "one 500 gram box of cornflakes: a tall flat rectangular cardboard box standing upright, about one and a half times as tall as wide and about a quarter as deep as wide, with a glued top flap. The box is printed in bright sunny yellow with a deep blue band across the top and a large photograph of crisp golden cornflakes heaped high with a splash of milk in the lower half. The first label line is printed large in bold dark blue letters in the upper part, and the last line is small in the lower right corner. Seen from the front and slightly turned so the narrow left side shows, coated carton board with crisp edges.",
    "jam_450": "one 450 gram glass jar of strawberry jam: a round clear glass jar slightly taller than wide, filled with glossy deep red jam with visible fruit pieces, closed with a plain red metal twist-off lid. A printed paper label wraps around the middle in cream with a red band at the bottom and a photograph of ripe red strawberries. The first label line is printed in dark red letters across the top of the label, the second line is printed largest below it in bold dark red letters, and the last line is small in the lower right. Seen from the front and slightly above so the edge of the lid is visible.",
    "honey_500": "one 500 gram glass jar of creamy honey: a round clear glass jar slightly taller than wide, filled to the top with set creamy honey that is fully opaque, thick and matte like soft butter, pale cream-beige in colour and not see-through at all, closed with a golden metal twist-off lid. A printed paper label wraps around the middle in warm amber with a pattern of light honeycomb cells and a photograph of a spoon of pale creamy honey. The first label line is printed large in bold dark brown letters on a cream field in the middle of the label, the second line in white letters on an amber ribbon below it, and the last line is small in the lower right of the label. Seen from the front and slightly above so the edge of the lid is visible.",
    "ketchup_500": "one 500 millilitre squeeze bottle of tomato ketchup standing upside down on its wide white flip-top cap: a soft rounded clear plastic bottle, slightly flattened, filled with glossy deep red ketchup. A printed label covers most of the front in rich tomato red with a green leaf-shaped band and a photograph of two ripe red tomatoes. The first label line is printed large in bold white letters across the middle, and the last line is small in the lower right. Straight front view, slightly from above, with soft glossy reflections on the plastic.",
    "mayonnaise_500": "one 500 millilitre squeeze bottle of mayonnaise standing upright on its flat bottom with its white flip-top cap on top: a soft rounded, slightly flattened clear plastic bottle filled with thick creamy pale yellow-white mayonnaise. A printed label covers most of the front in white with a warm yellow lower half and a photograph of a glossy swirl of mayonnaise. The first label line is printed large in bold dark blue letters across the upper middle, the second line sits on a dark blue ribbon in white letters, and the last line is small in the lower right. Straight front view, slightly from above, with soft glossy reflections on the plastic.",
    "mustard_250": "one 250 millilitre glass jar of medium hot mustard: a round clear glass jar slightly taller than wide, filled with smooth bright yellow mustard, closed with a golden metal twist-off lid. A printed paper label wraps around the jar in deep blue with a sunny yellow lower half and a photograph of a heap of golden mustard seeds. The first label line is printed large in bold yellow letters across the blue upper part, the second line in dark blue letters on the yellow part below it, and the last line is small in the lower right. Seen from the front and slightly above so the edge of the lid is visible.",
    "chicken_breast_400": "one 400 gram tray of fresh raw chicken breast fillets: a shallow rectangular black plastic tray sealed with a taut clear top film, two plump pale pink fillets lying side by side inside, visible through the film. A printed cardboard sleeve wraps around the left third of the tray in white and warm yellow with a small photograph of golden grilled chicken slices. The first label line is printed large in bold dark red letters on the sleeve, the second line directly below it in the same colour, and the last line is small at the bottom of the sleeve. Seen from above at about 45 degrees so the top film and the front edge of the tray are visible.",
    "minced_meat_500": "one 500 gram tray of fresh minced beef: a shallow rectangular black plastic tray, wider than deep, sealed with a taut clear top film, the finely ground deep red beef pressed into an even flat layer inside and visible through the film. The top film is printed across its left third with a deep red field, a white stripe and a small photograph of browned meatballs. The first label line is printed in bold white letters on the red field, and the last line is small in the lower right of the red field. Seen from above at about 45 degrees so the top film and the front edge of the tray are visible.",
    "salami_200": "one 200 gram pack of sliced salami: a flat rectangular plastic tray, wider than tall, sealed with a printed resealable top film with a small peel tab at the upper right corner. The top film is printed in dark burgundy with a cream field on the left and a photograph of fanned salami slices, and a large clear window on the right shows round deep red slices with white marbling in overlapping rows. The first label line is printed large in bold dark burgundy letters in the cream field, the second line in white letters on the burgundy area below, and the last line is small in the lower right corner. Seen from above with a slight tilt, lying flat.",
    "ham_200": "one 200 gram pack of sliced cooked ham: a flat rectangular plastic tray, wider than tall, sealed with a printed resealable top film with a small peel tab at the upper right corner. The top film is printed with a deep red band across the top and a warm cream area with a photograph of rolled pink ham slices, and a large clear window on the right shows the thin pink slices folded neatly in layers. The first label line is printed large in bold white letters on the red band, and the last line is small in the lower right corner. Seen from above with a slight tilt, lying flat, with soft reflections on the film.",
    "sausages_400": "one 400 gram pack of Vienna sausages: a flat rectangular vacuum pack of clear film, wider than tall, holding eight slender pink-brown sausages lying side by side, the film drawn tightly around them. The upper third of the film is printed with a warm red band and a small photograph of a sausage snapped in half. The first label line is printed large in bold white letters on the red band, the second line in gold letters below it, and the last line is small in the lower right corner. Seen from above with a slight tilt, lying flat, the film glossy and tight around each sausage.",
    "toilet_paper_10": "one pack of ten toilet paper rolls: ten white rolls standing upright in two stacked layers of five side by side, tightly wrapped together in thin plastic film with a neat seal across the top. The film is printed with a wide soft blue band across the middle, fading into white, with a photograph of a fluffy white feather, and the clear parts show the quilted white rolls. The first label line is printed large in bold dark blue letters on the band, the second line in white letters on a blue ribbon, and the last line is small in the lower right of the band. Straight front view, slightly from above, the film with soft wrinkles and gentle reflections.",
    "detergent_20": "one box of laundry powder for twenty washes: a sturdy upright rectangular cardboard box, slightly taller than wide and about half as deep, with a fold-out white plastic carry handle on top. The box is printed in deep blue fading into bright turquoise, with a white swirl and a photograph of folded white and light blue towels beside sparkling water splashes on the lower right. The first label line is printed large in bold white letters across the upper part, the second line in blue letters in a white round badge, and the last line is small on a yellow strip at the bottom. Seen from the front and slightly turned so the narrow side shows.",
    "dish_soap_500": "one 500 millilitre bottle of hand dishwashing liquid: a tall flattened oval clear plastic bottle with a gentle waist, filled with clear bright lemon-yellow liquid, closed with a white push-pull cap. A printed front label covers the lower two thirds, white fading into sunny yellow, with a photograph of juicy lemon halves and sparkling foam bubbles. The first label line is printed large in bold dark green letters in the upper part of the label, the second line sits on a green ribbon in white letters, and the last line is small in the lower right. Straight front view, slightly from above, with bright vertical reflections on the bottle and the liquid glowing.",
    "kitchen_towels_4": "one pack of four kitchen paper rolls: four tall white rolls standing upright in a square two by two block, tightly wrapped in thin clear plastic film. A wide printed band runs around the middle of the film in fresh light green fading into white, with a photograph of a quilted white paper towel soaking up a splash of water. The first label line is printed large in bold dark green letters on the band, the second line in white letters on a green ribbon, and the last line is small in the lower right of the band. Seen from the front and slightly above so the round tops of all four rolls are visible.",
    "wet_wipes_80": "one pack of eighty wet wipes: a soft flat rectangular flow-wrap pack of printed plastic film, about twice as long as wide, lying flat, with crimped ends and a hinged white flip lid in the middle of the top face. The film is printed in white with a soft light blue gradient and a photograph of fluffy white cotton blossoms. The first label line is printed large in bold dark blue letters on the left part of the top face, the second line in light blue letters below it, and the last line is small in the lower right corner. Seen from above at about 45 degrees so the printed top with the lid fills most of the picture.",
    "cat_food_400": "one closed 400 gram tin of wet cat food: a round steel can about one and a half times as tall as wide, with a rolled rim and a flat silver ring-pull lid. A printed paper label wraps around the can in soft violet fading into white, with a photograph of a grey tabby cat on the left and meaty chunks in gravy on the right. The first label line is printed large in bold white letters across the upper front and curves around the can, the second line in dark violet letters on a white ribbon, and the last line is small in the lower right. Seen from the front and slightly above so the lid edge is visible.",
    "dog_food_1kg": "one 1 kilogram bag of dry dog food: an upright gusseted bag of sturdy printed plastic film, taller than wide, with a flat heat-sealed top and a firm square base, slightly bulging from the kibble inside. The bag is printed in warm red-brown fading into golden yellow at the bottom, with a photograph of a friendly golden retriever head on the upper right and a small heap of round brown kibble. The first label line is printed large in bold white letters in the upper left, the second line in dark red letters on a cream ribbon, and the last line is small in the lower right corner. Straight front view, slightly from above.",
    "cat_litter_10l": "one 10 litre bag of clumping cat litter: a large upright bag of sturdy printed plastic film, taller than wide, bulging softly at the bottom, the flat heat-sealed top with a punched carrying handle. The bag is printed in fresh light blue with a white wave across the middle and a photograph of a fluffy white cat on the right, and a small window near the bottom shows the fine pale grey granules. The first label line is printed large in bold dark blue letters in the upper part, the second line sits in a white oval badge, and the last line is small in the lower right corner. Straight front view, slightly from above, soft wrinkles in the film.",
    "margarine_500": "one closed 500 gram tub of margarine: a low, wide rectangular plastic tub with rounded corners, about twice as wide as tall, closed with a snug printed plastic lid with a small grip tab at the front. The lid is sunny yellow fading into soft green at the edges, with a photograph of a large sunflower blossom on the right and a curl of pale yellow margarine in the lower left. The first label line is printed large in bold dark green letters across the upper half of the lid, and the last line is small in the lower right corner. Seen from above at about 50 degrees so the lid fills most of the picture.",
    "cheese_block_400": "one 400 gram piece of young gouda: a flat rectangular block of pale yellow cheese, about twice as long as wide, tightly vacuum-sealed in clear glossy film with neat sealed edges. The film is printed across its left half in warm golden yellow with a green ribbon and a photograph of a gouda wedge, and on the right the smooth cheese shows through the clear film. The first label line is printed large in bold dark green letters on the yellow field, the second line in white letters on the green ribbon, and the last line is small in the lower right of the yellow field. Seen from above at about 45 degrees, lying flat.",
    "cream_cheese_200": "one closed 200 gram tub of cream cheese: a low rectangular white plastic tub with strongly rounded corners, wider than tall, closed with a snug printed plastic lid. The lid is silvery white with a soft light blue wave across the lower half and a photograph of a swirl of white cream cheese in the lower right. The first label line is printed large in bold dark blue letters across the upper half of the lid, the second line in white letters in a light blue oval, and the last line is small in the lower right corner of the lid. Seen from above at about 50 degrees so the lid fills most of the picture.",
    "water_sparkling_15l": "one 1.5 litre bottle of sparkling mineral water: a tall clear plastic bottle, about three and a half times as tall as wide, with rounded shoulders, a ribbed lower body and a dark blue screw cap, filled with clear water full of tiny rising bubbles. A printed wrap-around label covers the middle of the bottle in deep blue with a pattern of white bubbles and a photograph of fizzing water. The first label line is printed large in bold white letters in the upper part of the label, the second line in light blue letters below it, and the last line is small in the lower right. Straight front view with bright vertical reflections on the bottle.",
    "apple_juice_1l": "one 1 litre carton of clear apple juice: a tall slim rectangular carton with a square base and a flat top, about three times as tall as wide, a green screw cap near the front edge of the top. The carton is printed in fresh apple green fading into white at the top, with a large photograph of a red and a green apple in the lower half. The first label line is printed large in bold dark green letters in the white upper part, the second line in white letters on a small red ribbon, and the last line is small in the lower right corner. Seen from the front and slightly above, crisp folded edges.",
    "dishwasher_tabs_40": "one resealable pack of forty dishwasher tablets: a tall upright stand-up pouch of printed plastic film with a flat gusseted base, a zip closure along the straight sealed top and a tear notch at one corner. The pouch is printed in deep navy blue with a bright blue glow in the middle, sparkling water droplets and a large photograph of two square tablets, white with a blue layer, splashing into clear water. The first label line is printed large in bold white letters in the upper part, and the last line sits in a bright yellow round badge with dark blue letters. Straight front view, slightly from above, the film glossy with soft creases near the base.",
    "toothpaste_75": "one 75 millilitre tube of toothpaste lying horizontally: a slim plastic tube, gently rounded in the middle, with a wide white flip-top cap on the left and a flat crimped seal on the right. The tube is printed in white with a deep blue lower half, a fresh mint green wave and a photograph of a ribbon of white toothpaste beside a few mint leaves. The first label line is printed large in bold dark blue letters along the upper middle of the tube, the second line in mint green letters below it, and the last line is small near the crimped end. Seen from the front and slightly above, the plastic with a soft satin sheen.",
    "shower_gel_250": "one 250 millilitre bottle of shower gel: a slim flattened oval clear plastic bottle with a gentle waist, filled with clear pale green gel with a few tiny suspended air bubbles, closed with a white flip-top cap. A printed front label covers the lower two thirds in white with a soft green wave and a photograph of a fresh aloe vera leaf with water drops. The first label line is printed large in bold dark green letters in the upper part of the label, the second line in green letters below it, and the last line is small in the lower right. Straight front view, slightly from above, with bright vertical reflections on the bottle.",
    "shampoo_300": "one 300 millilitre bottle of shampoo: a tall flattened oval plastic bottle with soft shoulders, opaque warm white with a satin sheen, closed with a pale yellow flip-top cap. The front is printed with a soft yellow gradient rising from the bottom and a photograph of small white chamomile blossoms with yellow centres. The first label line is printed large in bold dark green letters in the upper middle, the second line in green letters below it, and the last line is small in the lower right. Straight front view, slightly from above, with a soft vertical highlight along the curved bottle.",
}

# Basics mit Etikett wie im Laden, ohne Marke (Betreiberentscheidung 11.12.2026): genau dieser Text steht
# auf der Packung, die Prüfung vergleicht ihn Wort für Wort (kaggle/ai_packshot_kernel.py, label_check).
# Motive mit grüner Textfläche (12.12.2026): das Modell malt keine Schrift, label_overlay.py setzt sie ein.
# Aufruf mit basics=panel:<typ>; Fotos statt Zeichnungen, Packungsform nach Blindbewertung korrigiert.
PANEL_SUBJECTS = {
    "milk_35": "one standard German 1 litre carton of fresh whole milk: a tall slim rectangular carton with a square base and a pitched gable top, a white screw cap on the front slope of the gable, about three times as tall as it is wide. The carton is printed in deep royal blue and white: the green panel is a large upright rectangle with softly rounded corners on the upper half of the front face, nearly as wide as the face, framed by a narrow white border; below it the lowest quarter of the front is plain white with one gentle royal blue wave line. The rest of the carton is plain flat colour print. Seen from slightly to the left and slightly above, so the front face and the right side face are both visible; the side face is plain royal blue. Glossy carton board with crisp folded edges and a fine sealed seam along the gable ridge.",
    "butter_250": "one 250 gram block of German butter wrapped in matte printed parchment paper: a flat brick about twice as long as wide, with neatly folded and tucked ends and a few soft creases in the paper. The wrapper is printed in deep blue with a thin gold line along the edges of the top face; the green panel is a rectangle in the middle of the top face, framed on all four sides by a wide plain deep blue border and the gold line; the rest of the wrapper is plain deep blue. Seen from the front and above at about 35 degrees, the long side facing the camera; the long front side of the wrapper is plain deep blue.",
    "eggs_10": "one closed German carton of ten eggs, shut and seen from outside: a long low box of moulded light grey recycled pulp, about twice as long as wide, with a flat rectangular lid that rests fully on the lower tray, softly rounded egg-shaped domes bulging at both short ends, a row of five rounded cup bulges along the lower front side and a short closing flap with a small tab. The tray holds exactly two rows of five cups: each short end shows exactly two cup bulges side by side, and the carton holds just these two rows. The eggs are hidden inside the closed box. A printed paper label covers the whole flat top of the lid: its right third shows a printed photograph of brown eggs lying in golden straw, and the green panel is a large rectangle covering the left two thirds of the label. Seen from the front and above at about 40 degrees, the long side facing the camera.",
    "yogurt_500": "one closed 500 gram cup of plain yogurt: a round white plastic cup clearly taller than wide, about 95 mm across and 115 mm tall, gently tapering towards the base, with a rolled rim and a flat printed aluminium foil lid. A printed paper sleeve wraps around the cup, white at the top fading into royal blue at the bottom, with a printed photograph of a bowl of creamy white yogurt with a spoon in the lower half; the green panel is a wide rectangle wrapped around the upper half of the front of the sleeve. Seen from the front and slightly above so the edge of the lid is visible.",
    "quark_500": "one closed 500 gram tub of German low-fat quark: a shallow rectangular white plastic tub with rounded corners, sealed with a flat printed aluminium foil lid on a narrow flat rim; the foil follows the rim with a crimped sealing edge and has a small rounded pull tab sticking out at the front left corner, and its unprinted margin shows a bright silvery metallic sheen. The foil lid is printed in light blue and white, with a printed photograph of creamy white quark on a spoon on its right third; the green panel is a large rectangle covering the left two thirds of the foil lid. Seen from the front and above at about 45 degrees so the lid and the front wall are visible; the front wall of the tub is plain smooth white plastic.",
    "flour_1kg": "one 1 kilogram paper bag of German wheat flour: an upright rectangular paper bag with a flat folded and glued top, matte paper with fine fibres and soft creases. The bag is printed in white and warm yellow with a printed photograph of golden wheat ears on the lower third of the front; the green panel is a large rectangle covering the upper middle of the front. Seen from the front and slightly to the left so the front and one narrow side are visible.",
    "canned_tomatoes_400": "one 400 gram tin can of chopped tomatoes: a standard cylindrical steel food can clearly taller than wide, about 73 mm across and 110 mm tall, with ribbed silver rims and a ring-pull lid. A printed paper label wraps all the way around the can, printed in deep red, with a printed photograph of ripe chopped tomatoes on the right side of the front; the green panel is a wide rectangle wrapped around the left half of the front of the label. Seen from the front and slightly above so the lid is just visible.",
    "cheese_slices_400": "one 400 gram pack of sliced gouda: a flat portrait-format plastic tray, about one and a half times as tall as wide and only a few centimetres deep, sealed with a printed resealable top film with a small peel tab at the upper right corner. The top film is printed in warm golden yellow with a deep orange band across the middle; the green panel is a large rectangle covering the upper half of the film, above the band. Below the band, a printed photograph of softly folded pale yellow cheese slices fills the lower left, and a clear window in the lower right shows the neatly stacked pale yellow slices inside. Seen from above at about 60 degrees, lying flat, so the top film fills most of the picture and the thin front edge of the tray is visible, with soft reflections on the film.",
    "cream_200": "one closed 200 gram cup of fresh whipping cream: a small round white plastic cup clearly taller than wide, about 75 mm across and 90 mm tall, gently tapering towards the base, with a rolled rim and a flat printed aluminium foil lid. A printed paper sleeve wraps around the cup, deep royal blue in the upper half and white in the lower half, with a printed photograph of a fluffy swirl of whipped cream in the lower half; the green panel is a wide rectangle wrapped around the upper half of the front of the sleeve, on the blue field. Seen from the front and slightly above so the edge of the foil lid is visible.",
    "milk_15": "one standard German 1 litre carton of fresh low-fat milk: a tall slim rectangular carton with a square base and a pitched gable top, a white screw cap on the front slope of the gable, about three times as tall as it is wide. The carton is printed in light sky blue and white: the green panel is a large upright rectangle covering the upper middle of the front face, nearly as wide as the face, and the lower third of the front is plain white with one gentle sky blue wave line. The rest of the carton is plain flat colour print. Seen from slightly to the left and slightly above, so the front face and the left side face are both visible; glossy carton board with crisp folded edges and a fine sealed seam along the gable ridge.",
    "oil_1l": "one 1 litre bottle of sunflower oil: a tall slim round clear plastic bottle, about four times as tall as wide, with sloping shoulders, a short neck, a small bright yellow screw cap and moulded horizontal grip rings above and below the label, filled with clear golden oil. A printed paper label wraps around the middle of the bottle and covers about a third of its height, sky blue in its upper part fading into sunny yellow at the bottom, with a printed photograph of a bright yellow sunflower blossom in the yellow part; the green panel is a wide rectangle wrapped around the upper two thirds of the front of the label, on the sky blue field. Seen from the front and slightly above, with bright vertical reflections on the bottle and the oil glowing golden.",
    "pasta_500": "one 500 gram long narrow flat clear plastic bag of dry uncooked spaghetti lying flat, about three times as long as wide, sealed straight across both ends; the thin round golden spaghetti strands run straight and parallel along the whole length of the bag. The green panel is a wide rectangle across the middle of the bag. Seen from slightly above, the film slightly glossy.",
    "toast_500": "one 500 gram loaf of sliced white toast bread lying on its side in a thin clear plastic bag, the bag ends folded neatly under the loaf, the square slices with golden crusts visible through the clear ends of the bag. A wide printed band wraps around the middle of the bag and covers most of the long front side, bright yellow with a red stripe along its lower edge and a printed photograph of two golden toast slices on its right third; the green panel is a large rectangle covering the left two thirds of the yellow band on the long front side. Seen from the front and slightly above at a three-quarter angle so one end of the loaf with the slice edges is visible, the film showing soft glossy highlights.",
    "apple_juice_1l": "one 1 litre carton of clear apple juice: a tall slim rectangular carton with a square base and a flat top, about three times as tall as wide, with a white screw cap near the front edge of the top. The carton is printed in warm golden yellow with a deep red band along the bottom: the lower third of the front shows a printed photograph of a glass of clear golden apple juice beside two shiny red apples, and the green panel is a large upright rectangle covering the upper middle of the front face, nearly as wide as the face. Seen from slightly to the left and slightly above, so the front face, the left side face and a thin strip of the top are visible; coated carton board with crisp folded edges.",
    "cat_food_400": "one closed 400 gram tin of wet cat food: a round steel can about one and a half times as tall as wide, with ribbed silver rims and a flat silver ring-pull lid. A printed paper label wraps all the way around the can in soft violet fading into white at the bottom, with a printed photograph of tender chicken chunks in glossy gravy in the lower half; the green panel is a wide rectangle wrapped around the upper half of the front of the label, on the violet field. Seen from the front and slightly above so the lid is just visible.",
    "cat_litter_10l": "one 10 litre bag of clumping cat litter: a large upright bag of sturdy printed plastic film, taller than wide, with a flat square gusseted base, bulging softly at the bottom, and a flat heat-sealed top with a punched carrying handle. The bag is printed in fresh light blue with a white wave across the lower third and a printed photograph of a heap of fine pale grey litter granules in the lower right; the green panel is a large rectangle covering the upper half of the front, just below the handle. Seen from the front and slightly to the left and above, so the front and one narrow gusseted side are visible, with soft wrinkles in the film.",
    "cheese_block_400": "one 400 gram piece of young gouda: a flat rectangular block of pale yellow cheese, about twice as long as wide and much lower than wide, tightly vacuum-sealed in glossy film with neat sealed edges. The film is clear along the sides, so the smooth pale yellow cheese shows on the front side of the block, and the top face is printed in warm golden yellow with a deep red stripe along its lower edge: the right third of the top face shows a printed photograph of a cut wedge of gouda with a few small holes, and the green panel is a large rectangle covering the left two thirds of the top face. Seen from the front and above at about 40 degrees, the long side facing the camera.",
    "chicken_breast_400": "one 400 gram tray of fresh raw chicken breast fillets: a shallow rectangular black plastic tray, wider than deep, sealed with a taut clear top film; two plump pale pink fillets lie snugly side by side, their surfaces smooth and moist. A printed white cardboard sleeve wraps tightly around the left two thirds of the tray: it lies flat on the film, bends down over the front and back walls of the tray, and its straight cut edge runs from front to back, so the thin card edge is visible at the front of the tray. The top of the sleeve is white with a warm orange stripe along its front edge; a printed photograph of golden pan-fried chicken slices fills the right third of the sleeve top, and the green panel is a large rectangle covering the left two thirds of the sleeve top. The fillets show through the clear film on the right third of the tray. Seen from above at about 45 degrees, the tray straight and centred, with soft reflections on the film.",
    "cornflakes_500": "one 500 gram box of cornflakes: a tall flat rectangular cardboard box standing upright, about one and a half times as tall as wide and about a quarter as deep as wide, with a glued top flap. The box is printed in bright sunny yellow with a deep blue band along the top edge and a printed photograph of a white bowl heaped with crisp golden cornflakes and a splash of milk in the lower half; the green panel is a large rectangle covering the upper half of the front, just below the blue band. The top flap and the narrow side are plain flat yellow and blue colour. Seen from the front and slightly to the left and above, so the front and the narrow left side are visible, coated carton board with crisp edges.",
    "cream_cheese_200": "one closed 200 gram tub of cream cheese: a low rectangular white plastic tub with strongly rounded corners, wider than deep and much lower than wide, closed with a snug printed plastic lid with a small grip tab at the front. The lid is printed in light sky blue with a white wave across its lower edge and a printed photograph of a smooth swirl of white cream cheese on its right third; the green panel is a large rectangle covering the left two thirds of the lid. Seen from above at about 50 degrees so the lid fills most of the picture and the front wall of the tub is visible.",
    "detergent_20": "one box of laundry powder for twenty washes: a sturdy upright rectangular cardboard box, slightly taller than wide and about half as deep as wide, with a fold-out white plastic carrying handle on top. The box is printed in deep blue fading into bright sky blue at the bottom, with a white wave across the lower third and a printed photograph of fluffy folded white towels beside a small heap of white washing powder with blue speckles in the lower right; the green panel is a large rectangle covering the upper half of the front. Seen from the front and slightly to the left and above, so the front, the narrow left side and the handle are visible.",
    "dish_soap_500": "one 500 millilitre bottle of hand dishwashing liquid: a tall flattened oval clear plastic bottle with a gentle waist, filled with clear bright lemon-yellow liquid, closed with a white push-pull cap. A printed film label covers the lower two thirds of the front, sunny yellow with a white wave across its lower part and a printed photograph of juicy lemon halves in white foam bubbles at the bottom; the green panel is a large rectangle covering the upper half of the label. Seen from the front and slightly above, with bright vertical reflections on the bottle and the liquid glowing.",
    "dishwasher_tabs_40": "one resealable pack of forty dishwasher tablets: a tall upright stand-up pouch of printed plastic film with a flat gusseted base, a zip closure along the straight sealed top and a tear notch at one corner. The pouch is printed in deep navy blue with a bright blue glow in the lower half and a printed photograph of two square tablets, white with a bright blue layer, splashing into clear water; the green panel is a large rectangle covering the upper half of the front, just below the zip. Seen from the front and slightly above, the film glossy with soft creases near the base.",
    "dog_food_1kg": "one 1 kilogram bag of dry dog food: an upright gusseted bag of sturdy printed plastic film, taller than wide, with a flat heat-sealed top and a firm square base, slightly bulging from the kibble inside. The bag is printed in warm red-brown fading into golden yellow at the bottom, with a printed photograph of a heap of round brown kibble beside a few chunks of cooked beef in the lower half; the green panel is a large rectangle covering the upper half of the front. Seen from the front and slightly to the left and above, so the front and one narrow gusseted side are visible.",
    "fish_sticks_450": "one 450 gram frozen food carton of fish fingers: a flat rectangular folding box of coated carton board, about one and a half times as wide as tall and only a few centimetres deep, standing upright on its long edge, with crisp edges. The front is printed in deep ocean blue with a white wave across the middle and a large printed photograph of golden breaded fish fingers, one broken open to show flaky white fish, filling the lower half; the green panel is a large rectangle covering the upper half of the front, above the wave. Seen from the front and slightly to the left and above, so the front, the narrow left side and the top edge are visible.",
    "fries_750": "one 750 gram bag of frozen oven fries: a soft pillow-shaped bag of printed plastic film standing upright, taller than wide, heat-sealed across the top and bottom with crimped seams and slightly lumpy from the frozen fries inside. The bag is printed in bright red with a curved yellow band across the middle and a large printed photograph of crisp golden french fries piled high in the lower half; the green panel is a large rectangle covering the upper half of the front, above the yellow band, where the film lies smooth. Straight front view, slightly from above, the film glossy with soft wrinkles near the seams and a faint frost.",
    "frozen_pizza_each": "one frozen salami pizza in its retail carton from the supermarket freezer: a thin, flat, square folding carton of smooth glossy printed board, like a slim cereal box laid flat, about seven times as wide as thick, with sharp straight glued edges and every side fully printed in deep red. The carton stands upright like on a shop shelf, its large square front face toward the camera and turned slightly so the thin right side shows. The front face is printed in deep red: a large printed photograph of a whole stone-baked salami pizza with melted cheese and round salami slices fills the right half and runs off the right edge, and the green panel is a large rectangle covering the left half of the front face. Straight front view at eye level, the carton centred and filling most of the picture.",
    "ham_200": "one 200 gram pack of sliced cooked ham: a flat rectangular plastic tray, wider than tall, lying flat and sealed with a printed resealable top film with a small peel tab at the upper right corner. The left half of the top film is printed in deep red with a warm cream strip along its bottom edge showing a printed photograph of rolled pink ham slices, and the green panel is a large rectangle covering the red area above the strip; the right half of the film is a clear window through which thin pink ham slices folded neatly in layers are visible. Seen from above at about 60 degrees, with soft reflections on the film.",
    "honey_500": "one 500 gram glass jar of creamy honey: a round clear glass jar slightly taller than wide, filled with smooth opaque pale golden honey, closed with a golden metal twist-off lid. A printed paper label wraps around the middle of the jar, warm cream in its upper part and deep amber at the bottom, with a printed photograph of golden honey running from a spoon in the amber part; the green panel is a wide rectangle wrapped around the upper two thirds of the front of the label, on the cream field. Seen from the front and slightly above so the edge of the lid is visible.",
    "jam_450": "one 450 gram glass jar of strawberry jam: a round clear glass jar slightly taller than wide, filled with glossy deep red jam with visible fruit pieces, closed with a red metal twist-off lid. A printed paper label wraps around the middle of the jar in cream with a deep red band along the bottom and a printed photograph of halved ripe red strawberries in the band; the green panel is a wide rectangle wrapped around the upper two thirds of the front of the label, on the cream field. Seen from the front and slightly above so the edge of the lid is visible.",
    "ketchup_500": "one 500 millilitre squeeze bottle of tomato ketchup standing upside down on its wide white flip-top cap: a soft rounded, slightly flattened clear plastic bottle filled with glossy deep red ketchup. A printed film label covers most of the front in rich tomato red, with a printed photograph of halved ripe red tomatoes in its lower part; the green panel is a large rectangle covering the upper half of the label. Seen from the front and slightly above, with soft glossy reflections on the plastic.",
    "kitchen_towels_4": "one pack of four kitchen paper rolls: four tall white rolls standing upright in a square two by two block, tightly wrapped in thin clear plastic film. A wide printed band covers the middle half of the pack's height and runs all around it, white with a sky blue stripe along its lower edge and a printed photograph of a quilted white paper towel soaking up a splash of water on the right quarter of the front; the green panel is a large rectangle covering the left three quarters of the band on the front, where the film is pulled taut and smooth across the two front rolls. Seen from the front and slightly above so the round tops of all four rolls are visible through the film.",
    "lentils_500": "one 500 gram bag of dry brown lentils: a pillow-shaped bag of printed plastic film standing upright, about three quarters as wide as tall, with crimped heat-sealed seams across the top and bottom. The bag is printed in warm cream in its upper half and earthy orange-brown in its lower half, with a large printed photograph of a heap of small flat brown lentils filling the lower half; the green panel is a large rectangle covering the upper half of the front, on the cream field. Straight front view, slightly from above, the film slightly glossy with soft wrinkles near the seams.",
    "margarine_500": "one closed 500 gram tub of margarine: a low, wide rectangular plastic tub with rounded corners, about twice as wide as tall, closed with a snug printed plastic lid with a small grip tab at the front. The lid is printed in sunny yellow with a deep blue stripe along its edge and a printed photograph of a smooth curl of pale yellow margarine on a knife on its right third; the green panel is a large rectangle covering the left two thirds of the lid. Seen from above at about 50 degrees so the lid fills most of the picture and the front wall of the tub is visible.",
    "mayonnaise_500": "one 500 millilitre glass jar of mayonnaise: a round clear glass jar slightly taller than wide, filled with thick, smooth, creamy pale yellow-white mayonnaise, closed with a white metal twist-off lid. A printed paper label wraps around the middle of the jar, white in its upper part and warm yellow at the bottom, with a printed photograph of a glossy swirl of mayonnaise on a spoon in the yellow part; the green panel is a wide rectangle wrapped around the upper two thirds of the front of the label, on the white field. Seen from the front and slightly above so the edge of the lid is visible.",
    "minced_meat_500": "one 500 gram tray of fresh minced beef: a shallow rectangular black plastic tray, wider than deep, sealed with a taut clear top film, the finely ground deep red beef pressed into an even layer inside. A printed paper label covers the left two thirds of the top film, white with a deep red band along its bottom edge and a printed photograph of browned meatballs in the band, and the red minced beef shows through the clear film on the right third; the green panel is a large rectangle covering the upper two thirds of the label. Seen from above at about 45 degrees so the top film and the front edge of the tray are visible, with soft reflections on the film.",
    "mozzarella_125": "one 125 gram pouch of fresh mozzarella: a small soft upright pouch of plastic film, sealed straight across the top, rounded and plump at the bottom where one white mozzarella ball floats in milky brine. The upper two thirds of the pouch are printed opaque white with a sky blue band along the top seam and a printed photograph of sliced white mozzarella along the lower edge of the print, and through the clear lower third the white ball and the brine are visible; the green panel is a large rectangle covering the middle of the printed white area, between the blue band and the photograph. Straight front view, slightly from above, the film glossy with soft wrinkles and bright reflections.",
    "muesli_500": "one 500 gram stand-up pouch of fruit muesli: an upright pouch of printed matte plastic film with a flat gusseted base and a straight heat-sealed top, about two thirds as wide as tall. The pouch is printed in warm cream with a deep berry-red band across the lower half and a printed photograph of rolled oats with raisins, dried apple pieces and red berries in the band; the green panel is a large rectangle covering the upper half of the front, on the cream field. Seen from the front and slightly above, with soft creases near the base.",
    "mustard_250": "one 250 millilitre glass jar of medium hot mustard: a round clear glass jar slightly taller than wide, filled with smooth bright yellow mustard, closed with a golden metal twist-off lid. A printed paper label wraps around the middle of the jar, deep blue in its upper part and sunny yellow at the bottom, with a printed photograph of a heap of golden mustard seeds in the yellow part; the green panel is a wide rectangle wrapped around the upper two thirds of the front of the label, on the blue field. Seen from the front and slightly above so the edge of the lid is visible.",
    "nuts_200": "one 200 gram bag of trail mix: a small pillow-shaped bag of printed plastic film standing upright, about three quarters as wide as tall, with crimped heat-sealed seams across the top and bottom. The bag is printed in deep chocolate brown with a warm golden band across the middle. The lower third of the front is a clear rectangular window with rounded corners, framed by the brown print, showing natural matte hazelnuts, pale cashews, almonds and dark raisins pressed against the film. The green panel is a large rectangle covering the upper half of the front, above the golden band. Straight front view, slightly from above, the film glossy with soft wrinkles near the seams.",
    "oats_500": "one 500 gram paper bag of rolled oats: an upright block-bottom bag of matte light brown kraft paper, nearly twice as tall as wide, the top folded down flat and glued, with fine natural creases. The front is printed with a cream field in the upper half and a warm golden lower half showing a printed photograph of a heap of pale rolled oat flakes with a few golden oat ears; the green panel is a large rectangle covering the upper middle of the front, on the cream field. Seen from the front and slightly to the left and above, so the front and the narrow left side are visible.",
    "orange_juice_1l": "one 1 litre carton of orange juice: a tall slim rectangular beverage carton with a square base and a flat top, about three times as tall as wide, with an orange screw cap near the front edge of the top. The carton is printed in warm sunny orange with a deep blue band along the top edge: the lower third of the front shows a printed photograph of a juicy halved orange beside two whole oranges, and the green panel is a large upright rectangle covering the upper middle of the front face, nearly as wide as the face. Seen from slightly to the left and slightly above, so the front face, the left side face and a thin strip of the top are visible; coated carton board with crisp folded edges.",
    "rice_1kg": "one 1 kilogram bag of long grain rice: a pillow-shaped bag of printed plastic film standing upright, about two thirds as wide as tall, firm and full, with crimped heat-sealed seams across the top and bottom. The bag is printed in deep red with a warm golden curved band across the middle; in the lower half, a large clear window shows the slender white rice grains inside, beside a printed photograph of a bowl of fluffy cooked white rice; the green panel is a large rectangle covering the upper half of the front, above the golden band. Straight front view, slightly from above, the film glossy with soft wrinkles near the seams.",
    "salami_200": "one 200 gram pack of sliced salami: a flat rectangular plastic tray, wider than tall, lying flat and perfectly straight with its long side parallel to the bottom of the picture, sealed with a glossy clear top film with a small peel tab at the upper right corner. Inside, many thin round deep red slices with fine white marbling overlap like roof tiles in two neat rows, the film reflecting soft light over them. A printed cream label strip covers the left third of the film, with a dark burgundy band along its bottom edge; the green panel is a large rectangle covering the cream strip above the band. Seen from above at about 60 degrees, centred.",
    "sausages_400": "one 400 gram pack of Vienna sausages: a flat rectangular vacuum pack of clear film, wider than tall, holding eight slender pink-brown sausages lying side by side, the film pulled tight around them. A printed cardboard sleeve with a flat smooth front wraps around the left half of the pack, warm red with a golden stripe along its bottom edge and a small printed photograph of a sausage snapped in half just above the stripe on the right; the green panel is a large rectangle covering the upper three quarters of the sleeve front. Seen from above at about 45 degrees, lying flat, the film glossy and tight around each sausage.",
    "shampoo_300": "one 300 millilitre bottle of shampoo: a tall flattened oval plastic bottle with soft shoulders, opaque warm white with a satin sheen, standing on a flat base and closed with a pale yellow flip-top cap. The front is printed with a soft golden yellow gradient rising from the bottom and a printed photograph of small white chamomile blossoms with golden centres in the lower third; the green panel is a large rectangle covering the upper middle of the front, on the white part. Seen from the front and slightly above, with a soft vertical highlight along the curved bottle.",
    "shower_gel_250": "one 250 millilitre bottle of shower gel: a slim flattened oval clear plastic bottle with a gentle waist, filled with pearly creamy white gel, closed with a white flip-top cap. A printed film label covers the lower two thirds of the front in warm honey gold fading into cream at the top, with a printed photograph of golden honey flowing into white milk in its lower part; the green panel is a large rectangle covering the upper half of the label, on the cream field. Seen from the front and slightly above, with bright vertical reflections on the bottle.",
    "sugar_1kg": "one 1 kilogram paper pack of granulated sugar: an upright rectangular block of matte white paper, about one and a half times as tall as wide, the top folded flat and glued with neat tucked flaps, with fine natural creases and slightly soft corners. The front is printed white in the upper half and deep royal blue in the lower half, with a printed photograph of a heap of sparkling white sugar crystals in the blue part; the green panel is a large rectangle covering the upper middle of the front, on the white field. Seen from the front and slightly to the left and above, so the front, the narrow left side and the folded top are visible.",
    "toilet_paper_10": "one pack of ten toilet paper rolls: ten white rolls standing upright in two rows of five, tightly wrapped together in thin clear plastic film with a neat heat-sealed seam across the top. A wide printed band runs around the pack across the middle of the rolls, white with a soft sky blue stripe along its lower edge and a printed photograph of a soft white feather on quilted paper at its right end; the green panel is a long wide rectangle covering the left three quarters of the band on the long front side, where the film is pulled taut and smooth across the rolls. Seen from the front and above at about 30 degrees, the long side facing the camera, so the round tops of the rolls are visible through the clear film.",
    "toothpaste_75": "one 75 millilitre tube of toothpaste standing upright on its wide white flip-top cap: a slim plastic tube, gently rounded near the cap and pressed flat into a crimped seal at the top. The tube is printed white in its upper half and deep blue in its lower half, with a printed photograph of a curling strand of white toothpaste with a light blue stripe on the blue part; the green panel is a large rectangle covering the upper half of the front of the tube, on the white field. Seen from the front and slightly above, the plastic with a soft satin sheen.",
    "tuna_195": "one closed 195 gram tin of tuna: a low round steel can about twice as wide as tall, with a rolled rim and a flat silver ring-pull lid. A printed paper label wraps around the side of the can in deep ocean blue with a thin golden stripe along its lower edge, and a printed photograph of pale pink tuna chunks with a lemon wedge sits on the right part of the front; the green panel is a wide rectangle covering the left two thirds of the front of the label, from just below its top edge down to the golden stripe. Seen from the front and above at about 30 degrees so the lid with the ring pull is visible.",
    "water_15l": "one 1.5 litre bottle of still mineral water: a tall clear plastic bottle, about three and a half times as tall as wide, with rounded shoulders, a ribbed lower body and a light blue screw cap, filled with calm, crystal clear water. A printed film label wraps around the middle of the bottle, white with a soft light blue wave along its lower edge and a printed photograph of calm clear water ripples in the wave; the green panel is a wide rectangle wrapped around the upper two thirds of the front of the label, on the white field. Seen from the front and slightly above, with bright vertical reflections on the bottle.",
    "water_sparkling_15l": "one 1.5 litre bottle of sparkling mineral water: a tall clear plastic bottle, about three and a half times as tall as wide, with rounded shoulders, a ribbed lower body and a dark blue screw cap, filled with clear water full of tiny rising bubbles. A printed film label wraps around the middle of the bottle in deep blue, with a printed photograph of fizzing water with sparkling bubbles along its lower part; the green panel is a wide rectangle wrapped around the upper two thirds of the front of the label, on the deep blue field. Seen from the front and slightly above, with bright vertical reflections on the bottle.",
    "wet_wipes_80": "one pack of eighty wet wipes: a soft flat rectangular flow-wrap pack of printed plastic film, about twice as long as wide, lying flat, with crimped ends and a hinged white flip lid centred on the back half of the top face. The film is printed in white with a soft light blue gradient towards the ends and a printed photograph of fluffy white cotton blossoms at the right end; the green panel is a wide rectangle covering the front half of the top face, between the lid and the front edge, along most of its length. Seen from above at about 45 degrees, the long side facing the camera, so the printed top with the lid fills most of the picture.",
    "wholegrain_bread_500": "one 500 gram pack of sliced dark wholegrain bread: a compact rectangular block of square dark brown slices standing upright, wider than tall, tightly wrapped in printed plastic film with neatly folded ends. The film is printed in warm brown with a golden yellow band across the lower part and a printed photograph of a dark grain-studded slice of wholegrain bread in the band; the green panel is a large rectangle covering the upper half of the front face, on the brown field. Seen from the front and slightly to the left and above, so the front face, the narrow left end and the top are visible.",
}

BASIC_LABELS = {
    "milk_35": ["Vollmilch", "3,5 % Fett", "1 Liter"],
    "butter_250": ["Butter", "250 Gramm"],
    "eggs_10": ["10 Eier", "aus Bodenhaltung"],  # „10“ groß vorn wie auf echten Packungen
    "yogurt_500": ["Naturjoghurt", "3,5 % Fett", "500 Gramm"],
    "quark_500": ["Magerquark", "500 Gramm"],
    # Serie 12.12.2026 (Agent-Recherche, scratchpad realism/serie.json): Wortlaut wie im Handel, Umlaute
    # möglichst vermieden, Mengen ausgeschrieben. Lose Ware (Obst, Gemüse) hat kein Etikett.
    "cheese_slices_400": ["Gouda", "in Scheiben", "400 Gramm"],
    "cream_200": ["Sahne", "30 % Fett", "200 Gramm"],
    "flour_1kg": ["Weizenmehl", "Type 405", "1000 Gramm"],
    "milk_15": ["Fettarme Milch", "1,5 % Fett", "1 Liter"],
    "oil_1l": ["Sonnenblumenöl", "1 Liter"],
    "pasta_500": ["Spaghetti", "500 Gramm"],
    "toast_500": ["Mehrkorntoast", "500 Gramm"],
    "apple_juice_1l": ["Apfelsaft", "klar", "1 Liter"],
    "canned_tomatoes_400": ["Gehackte Tomaten", "400 Gramm"],
    "cat_food_400": ["Katzenfutter", "mit Huhn", "400 Gramm"],
    "cat_litter_10l": ["Katzenstreu", "klumpend", "10 Liter"],
    "cheese_block_400": ["Gouda", "am Stück", "400 Gramm"],
    "chicken_breast_400": ["Hähnchen", "Brustfilet", "400 Gramm"],
    "cornflakes_500": ["Cornflakes", "500 Gramm"],
    "cream_cheese_200": ["Frischkäse", "natur", "200 Gramm"],
    "detergent_20": ["Vollwaschmittel", "Pulver", "20 Waschladungen"],
    "dish_soap_500": ["Spülmittel", "Zitrone", "500 Milliliter"],
    "dishwasher_tabs_40": ["Spülmaschinentabs", "40 Tabs"],
    "dog_food_1kg": ["Hundefutter", "mit Rind", "1 Kilogramm"],
    "fish_sticks_450": ["Fischstäbchen", "450 Gramm"],
    "fries_750": ["Pommes frites", "750 Gramm"],
    "frozen_pizza_each": ["Pizza Salami", "350 Gramm"],
    "ham_200": ["Kochschinken", "200 Gramm"],
    "honey_500": ["Honig", "cremig", "500 Gramm"],
    "jam_450": ["Konfitüre extra", "Erdbeere", "450 Gramm"],
    "ketchup_500": ["Tomatenketchup", "500 Milliliter"],
    "kitchen_towels_4": ["Haushaltsrolle", "saugstark", "4 Rollen"],
    "lentils_500": ["Tellerlinsen", "500 Gramm"],
    "margarine_500": ["Margarine", "500 Gramm"],
    "mayonnaise_500": ["Mayonnaise", "Delikatess", "500 Milliliter"],
    "minced_meat_500": ["Rinderhackfleisch", "500 Gramm"],
    "mozzarella_125": ["Mozzarella", "125 Gramm"],
    "muesli_500": ["Müsli", "Frucht", "500 Gramm"],
    "mustard_250": ["Senf", "mittelscharf", "250 Milliliter"],
    "nuts_200": ["Studentenfutter", "200 Gramm"],
    "oats_500": ["Haferflocken", "kernig", "500 Gramm"],
    "orange_juice_1l": ["Orangensaft", "1 Liter"],
    "rice_1kg": ["Langkornreis", "1 Kilogramm"],
    "salami_200": ["Salami", "in Scheiben", "200 Gramm"],
    "sausages_400": ["Wiener", "Delikatess", "400 Gramm"],
    "shampoo_300": ["Shampoo", "Kamille", "300 Milliliter"],
    "shower_gel_250": ["Duschgel", "Aloe Vera", "250 Milliliter"],
    "sugar_1kg": ["Zucker", "1 Kilogramm"],
    "toilet_paper_10": ["Toilettenpapier", "extra weich", "10 Rollen"],
    "toothpaste_75": ["Zahncreme", "Kariesschutz", "75 Milliliter"],
    "tuna_195": ["Thunfisch", "in eigenem Saft", "195 Gramm"],
    "water_15l": ["Mineralwasser", "still", "1,5 Liter"],
    "water_sparkling_15l": ["Mineralwasser", "spritzig", "1,5 Liter"],
    "wet_wipes_80": ["Feuchttücher", "sensitiv", "80 Stück"],
    "wholegrain_bread_500": ["Vollkornbrot", "500 Gramm"],
}


def off_products(codes: list[str]) -> dict[str, dict]:
    """Produktdaten in Sammelabrufen: die Suche nimmt bis zu 100 GTINs auf einmal.

    Einzelabrufe je GTIN laufen von GitHub-Rechnern schnell in die OFF-Drosselung (429).
    Die Suche erlaubt etwa 10 Abrufe pro Minute; bei 429 wird gewartet und erneut gefragt.
    """
    found: dict[str, dict] = {}
    search_down = False
    for start in range(0, len(codes), 100):
        chunk = codes[start:start + 100]
        if search_down:
            found.update(off_single(chunk))
            continue
        for attempt in range(4):
            response = requests.get("https://world.openfoodfacts.org/api/v2/search", timeout=90, headers=USER_AGENT,
                                    params={"code": ",".join(chunk), "page_size": 100,
                                            "fields": "code,product_name,brands,quantity,images"})
            if response.status_code not in (429, 502, 503, 504) or attempt == 3:
                break
            time.sleep(int(response.headers.get("Retry-After") or 0) or 60 * (attempt + 1))
        if response.status_code in (502, 503, 504):  # Suche gestört: einzeln und langsam abrufen
            print(f"OFF-Suche antwortet {response.status_code}, rufe {len(chunk)} GTINs einzeln ab", flush=True)
            found.update(off_single(chunk))
            search_down = True
            continue
        response.raise_for_status()
        for product in response.json().get("products") or []:
            found[str(product.get("code"))] = product
        time.sleep(7)
    return found


def off_single(codes: list[str]) -> dict[str, dict]:
    """Ausweichweg, wenn die Suche ausfällt: ein Abruf je GTIN, höchstens etwa 60 pro Minute."""
    found: dict[str, dict] = {}
    for code in codes:
        for attempt in range(3):
            response = requests.get(f"https://world.openfoodfacts.org/api/v2/product/{code}", timeout=60,
                                    headers=USER_AGENT, params={"fields": "code,product_name,brands,quantity,images"})
            if response.status_code != 429 or attempt == 2:
                break
            time.sleep(int(response.headers.get("Retry-After") or 0) or 60)
        if response.status_code == 200 and response.json().get("product"):
            found[code] = {"code": code, **response.json()["product"]}
        elif response.status_code not in (404, 200):
            response.raise_for_status()
        time.sleep(1)
    return found


def rest_rows(base: str, key: str, path: str, params: dict) -> list[dict]:
    """Alle Zeilen einer öffentlichen View, seitenweise (PostgREST liefert höchstens 1000)."""
    headers = {"apikey": key, "Authorization": f"Bearer {key}"}
    rows: list[dict] = []
    while True:
        response = requests.get(f"{base}/rest/v1/{path}", params=params, timeout=60,
                                headers={**headers, "Range": f"{len(rows)}-{len(rows) + 999}"})
        response.raise_for_status()
        batch = response.json()
        rows += batch
        if len(batch) < 1000:
            return rows


def priced_gtins() -> list[str]:
    """GTINs aller Katalogartikel mit aktuellem Preis; ohne geprüftes Foto zuerst, sonst nach GTIN."""
    base, key = os.environ["SUPABASE_URL"].rstrip("/"), os.environ["SUPABASE_ANON_KEY"]
    ids = sorted({row["article_id"] for row in rest_rows(base, key, "current_price_observations",
                                                        {"select": "article_id"}) if row.get("article_id")})
    articles: list[dict] = []
    for start in range(0, len(ids), 150):
        articles += rest_rows(base, key, "public_catalog_articles", {
            "select": "gtin,image_url", "article_id": f"in.({','.join(ids[start:start + 150])})"})
    ranked = sorted({(bool(row.get("image_url")), row["gtin"]) for row in articles if row.get("gtin")})
    return list(dict.fromkeys(gtin for _, gtin in ranked))


def catalog_names(gtins: list[str]) -> dict[str, str]:
    """Unsere Katalognamen (Marke + Name) je GTIN: zweiter Vergleich für die Schriftprüfung,
    weil Open-Food-Facts-Namen fehlen oder in anderer Sprache sein können."""
    base, key = os.getenv("SUPABASE_URL", "").rstrip("/"), os.getenv("SUPABASE_ANON_KEY", "")
    if not base or not key:
        return {}
    names: dict[str, str] = {}
    for start in range(0, len(gtins), 100):
        for row in rest_rows(base, key, "public_catalog_articles", {
                "select": "gtin,name,brand_name", "gtin": f"in.({','.join(gtins[start:start + 100])})"}):
            names[row["gtin"]] = " ".join(filter(None, (row.get("brand_name"), row.get("name"))))
    return names


def build_manifest(gtins: list[str], basics: list[str]) -> dict:
    items = []
    names = catalog_names(gtins)
    products = off_products(gtins)
    print(f"{len(products)} von {len(gtins)} GTINs bei Open Food Facts gefunden", flush=True)
    for code in gtins:
        product = products.get(code)
        if product is None:
            print(f"{code}: nicht bei Open Food Facts, übersprungen", flush=True)
            continue
        options = photo_candidates(code, product.get("images") or {})
        if not options:
            print(f"{code}: kein Foto, übersprungen", flush=True)
            continue
        name = " ".join(part for part in (product.get("brands", "").split(",")[0], product.get("product_name"),
                                          product.get("quantity")) if part)
        # Bis zu 4 Fotos: der Kernel nimmt das erste, das wirklich die Vorderseite zeigt.
        items.append({"key": code, "kind": "artikel", "name": name, "photo_url": options[0]["url"],
                      "photo_candidates": [option["url"] for option in options[:4]],
                      "names": [names[code]] if code in names else []})
    types = {entry["id"]: entry["name"] for entry in json.loads(PRODUCT_TYPES.read_text())["types"]}
    if basics == ["all"]:
        basics = list(BASIC_SUBJECTS)
    neutral = json.loads(NEUTRAL.read_text()).get("subjects", {}) if NEUTRAL.exists() else {}
    for type_id in basics:
        if type_id.startswith("panel:") and type_id[6:] in PANEL_SUBJECTS:  # grüne Fläche statt Schrift
            base = type_id[6:]
            items.append({"key": base, "kind": "basic", "name": types.get(base, base), "panel": True,
                          "subject": PANEL_SUBJECTS[base],
                          **({"label": BASIC_LABELS[base]} if base in BASIC_LABELS else {})})
            continue
        if type_id in neutral:  # neutrales Bild für Artikel ohne Marke, wie ein Basic ohne Vorlage
            items.append({"key": type_id, "kind": "basic", "name": neutral[type_id]["name"],
                          "subject": neutral[type_id]["subject"]})
            continue
        if type_id not in BASIC_SUBJECTS:
            print(f"{type_id}: kein Motiv hinterlegt, übersprungen", flush=True)
            continue
        items.append({"key": type_id, "kind": "basic", "name": types.get(type_id, type_id),
                      "subject": BASIC_SUBJECTS[type_id],
                      **({"label": BASIC_LABELS[type_id]} if type_id in BASIC_LABELS else {})})
    return apply_overrides({"model": MODEL, "items": items})


def apply_overrides(manifest: dict) -> dict:
    """Setzt Foto und Verpackungshinweis aus data/ai_packshot_overrides.json (auch für alte Listen)."""
    overrides = json.loads(OVERRIDES.read_text())["overrides"] if OVERRIDES.exists() else {}
    for item in manifest["items"]:
        entry = overrides.get(item["key"]) if item.get("kind") == "artikel" else None
        if not entry:
            continue
        if entry.get("photo"):
            if not re.fullmatch(r"\d{1,4}", str(entry["photo"])):
                raise SystemExit(f"{item['key']}: Foto-Nummer ungültig: {entry['photo']}")
            url = f"https://images.openfoodfacts.org/images/products/{off_folder(item['key'])}/{entry['photo']}.jpg"
            item["photo_url"] = url
            item["photo_candidates"] = [url]  # bewusst gewählt: nicht auf ein anderes Foto ausweichen
        if entry.get("hint"):
            item["hint"] = str(entry["hint"])[:300]
    return manifest


def kaggle(*args: str) -> str:
    result = subprocess.run(["kaggle", *args], capture_output=True, text=True)
    output = (result.stdout + result.stderr).strip()
    if result.returncode != 0:
        raise SystemExit(f"kaggle {' '.join(args[:2])} fehlgeschlagen: {output[-800:]}")
    return output


def render_kernel(manifest: dict, template: Path = KERNEL_TEMPLATE, name: str = "MANIFEST") -> str:
    """Kernel-Quelltext mit eingesetzten Daten (für Kaggle und für local_packshots.py)."""
    source = template.read_text()
    marker = f"{name} = {{}}  # wird beim Hochladen ersetzt"
    if marker not in source:
        raise SystemExit(f"Platzhalter {name} im Kernel fehlt")
    payload = json.dumps(manifest, ensure_ascii=False)
    return source.replace(marker, f"{name} = json.loads({payload!r})")


def push(manifest: dict, user: str, machine: str, work: Path, *, slug: str = SLUG, template: Path = KERNEL_TEMPLATE,
         name: str = "MANIFEST", sources: list[str] | None = None) -> str:
    """Lädt ein Kernel-Script mit eingesetzten Daten als privates Kaggle-Script hoch und startet es."""
    kernel_dir = work / f"kernel-{slug}"
    kernel_dir.mkdir(parents=True, exist_ok=True)
    (kernel_dir / "script.py").write_text(render_kernel(manifest, template, name))
    metadata = {
        "id": f"{user}/{slug}", "title": slug, "code_file": "script.py", "language": "python",
        "kernel_type": "script", "is_private": True, "enable_gpu": True, "enable_internet": True,
        "machine_shape": machine, "dataset_sources": [], "competition_sources": [],
        "kernel_sources": sources or [], "model_sources": [],
    }
    (kernel_dir / "kernel-metadata.json").write_text(json.dumps(metadata, indent=1))
    output = kaggle("kernels", "push", "-p", str(kernel_dir))
    print(output, flush=True)
    if "push error" in output.lower():  # z. B. Wochenkontingent: sonst holt der Job das alte Ergebnis
        raise SystemExit(f"Kaggle hat den Lauf nicht angenommen: {output[-400:]}")
    return f"{user}/{slug}"


def wait(kernel_id: str, run_minutes: int, queue_minutes: int = 240, give_up_minutes: float = 300) -> str:
    """Wartet auf das Ende des Kaggle-Laufs; liefert "complete", "error", "timeout" oder "running".

    Die Gratis-GPUs haben eine Warteschlange: Wartezeit dort zählt nicht zur Laufzeit.
    "running": der GitHub-Job muss vorher enden (give_up_minutes), der Kaggle-Lauf geht weiter.
    """
    queue_deadline = time.monotonic() + queue_minutes * 60
    give_up = time.monotonic() + give_up_minutes * 60
    run_deadline = None
    last = ""
    time.sleep(30 if give_up_minutes > 0 else 0)
    while True:
        status = kaggle("kernels", "status", kernel_id).lower()
        if status != last:
            print(time.strftime("%H:%M:%S"), status, flush=True)
            last = status
        if "complete" in status:
            return "complete"
        if "error" in status or "cancel" in status:
            return "error"
        if time.monotonic() >= give_up:
            return "running"
        if "queued" in status:
            if time.monotonic() > queue_deadline:
                return "timeout"
        else:
            run_deadline = run_deadline or time.monotonic() + run_minutes * 60
            if time.monotonic() > run_deadline:
                return "timeout"
        time.sleep(45)


def contact_sheet(out: Path, manifest: dict) -> None:
    cell = 280
    if len(manifest["items"]) > 60:  # große Läufe: Prüfseite statt Kontaktbogen
        return
    rows = []
    for item in manifest["items"]:
        generated = next(out.rglob(f"{item['key']}-ki.jpg"), None)
        if generated:
            rows.append((next(out.rglob(f"{item['key']}-vorher.jpg"), None), generated))
    if not rows:
        return
    columns = 3
    sheet = Image.new("RGB", (columns * (cell * 2 + 16), ((len(rows) + columns - 1) // columns) * cell), "white")
    for index, (before, after) in enumerate(rows):
        x, y = (index % columns) * (cell * 2 + 16), (index // columns) * cell
        for offset, path in ((0, before), (cell, after)):
            if path is None:
                continue
            image = Image.open(path)
            image.thumbnail((cell, cell))
            sheet.paste(image, (x + offset + (cell - image.width) // 2, y + (cell - image.height) // 2))
    sheet.save(out / "kontaktbogen.jpg", quality=85)


def main() -> None:
    work = Path(sys.argv[1] if len(sys.argv) > 1 else "ai-packshots")
    out = work / "output"
    out.mkdir(parents=True, exist_ok=True)
    user = os.environ.get("KAGGLE_USERNAME", "").strip()
    if not os.environ.get("KAGGLE_API_TOKEN") and os.environ.get("KAGGLE_KEY", "").startswith("KGAT_"):
        # Neuer Token-Typ, als KAGGLE_KEY abgelegt: so liest ihn die Kaggle-CLI.
        os.environ["KAGGLE_API_TOKEN"] = os.environ.pop("KAGGLE_KEY")
    if not user or not (os.environ.get("KAGGLE_API_TOKEN") or os.environ.get("KAGGLE_KEY")):
        raise SystemExit("KAGGLE_USERNAME und KAGGLE_API_TOKEN (oder KAGGLE_KEY) fehlen (GitHub-Secrets).")
    split = lambda name: [value.strip() for value in os.getenv(name, "").split(",") if value.strip()]  # noqa: E731
    started = time.monotonic()
    budget = int(os.getenv("KAGGLE_BUDGET_MINUTES", "40"))
    mode = os.getenv("PACKSHOT_MODE", "run")
    # Warten kostet Actions-Minuten: nur bei kurzen Läufen; sonst später mit fetch abholen.
    # fetch fragt ohne JOB_WAIT_MINUTES genau einmal nach (budget gilt dort nicht).
    short = mode in ("run", "check") and budget <= 60
    job_minutes = float(os.getenv("JOB_WAIT_MINUTES") or (300 if short else 0))
    kernel_id = f"{user}/{SLUG}"
    if mode == "status":
        for slug in (SLUG, CHECK_SLUG):
            print(slug, kaggle("kernels", "status", f"{user}/{slug}"), flush=True)
        return
    if mode == "logs":  # Fortschritt des laufenden Kernels (Ende des Protokolls)
        print(kaggle("kernels", "logs", kernel_id)[-6000:], flush=True)
        return
    if mode == "delete":  # Kaggle kennt kein Abbrechen: Kernel samt Versionen löschen, der nächste Lauf legt ihn neu an
        print(kaggle("kernels", "delete", kernel_id, "-y"), flush=True)
        return
    if mode == "check":
        # Prüfung (Vorlage, Sicht, Schrift) der letzten Ausgabe des Erzeugers, eingebunden als Quelle;
        # derselbe Kernel wie beim Erzeugen, nur ohne Erzeugen.
        manifest = {"model": MODEL, "items": [], "source": "input", "check": True, "budget_minutes": budget,
                    "subjects": BASIC_SUBJECTS, "names": catalog_names(priced_gtins())}
        if split("PACKSHOT_GTINS") or split("PACKSHOT_BASICS"):  # nur diese Bilder prüfen
            manifest["keys"] = split("PACKSHOT_GTINS") + split("PACKSHOT_BASICS")
        kernel_id = push(manifest, user, os.getenv("KAGGLE_MACHINE", "NvidiaTeslaT4"), work,
                         slug=CHECK_SLUG, sources=[f"{user}/{SLUG}"])
        status = wait(kernel_id, budget + 15, give_up_minutes=job_minutes)
    elif mode in ("fetch", "fetch-check"):
        # Nichts neu starten: Ergebnis abholen, wenn fertig (mit JOB_WAIT_MINUTES auch warten).
        kernel_id = f"{user}/{CHECK_SLUG if mode == 'fetch-check' else SLUG}"
        status = wait(kernel_id, 720, queue_minutes=job_minutes, give_up_minutes=job_minutes)
    else:
        if os.getenv("PACKSHOT_SOURCE") == "priced":
            gtins = priced_gtins()
            offset, limit = int(os.getenv("PACKSHOT_OFFSET") or 0), int(os.getenv("PACKSHOT_LIMIT") or 0)
            print(f"{len(gtins)} Artikel mit Preis und GTIN", flush=True)
            gtins = gtins[offset:offset + limit] if limit else gtins[offset:]
        else:
            gtins = split("PACKSHOT_GTINS")
        manifest = build_manifest(gtins, split("PACKSHOT_BASICS"))
        if MODEL == "zimage-turbo" and any(item["kind"] != "basic" for item in manifest["items"]):
            raise SystemExit("zimage-turbo kann nur Basics (ohne Vorlage) erzeugen")
        manifest["budget_minutes"] = budget  # Kernel beendet sich danach selbst
        manifest["variants"] = int(os.getenv("PACKSHOT_VARIANTS") or 2)  # beste Fassung gewinnt
        manifest["check"] = os.getenv("PACKSHOT_CHECK", "1") != "0"  # Vorderseite, Sicht, Schrift
        manifest["keep_variants"] = MODEL == "zimage-turbo"  # Basics: alle Fassungen zur Bewertung
        (out / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1))
        print(f"{len(manifest['items'])} Bilder werden auf Kaggle erzeugt ({MODEL})", flush=True)
        kernel_id = push(manifest, user, os.getenv("KAGGLE_MACHINE", "NvidiaTeslaT4"), work)
        left = job_minutes - (time.monotonic() - started) / 60
        status = wait(kernel_id, budget + 15, give_up_minutes=left)
    if status == "running":
        print("Kaggle rechnet noch. Später mit mode=fetch abholen.", flush=True)
        return
    print(kaggle("kernels", "output", kernel_id, "-p", str(out)), flush=True)
    for log in out.rglob("*.log"):  # Kaggle-Protokoll, auch bei Fehlern
        print(f"--- {log.name} (Ende) ---\n{log.read_text(errors='replace')[-6000:]}", flush=True)
    report = next(out.rglob("report.json"), None)
    items = json.loads(report.read_text()).get("items", []) if report else []
    contact_sheet(out, {"items": items})
    summary = json.loads(report.read_text()) if report else None
    if summary and len(summary.get("items", [])) > 60:  # große Läufe: nur Zusammenfassung ins Protokoll
        done = [item for item in summary["items"] if not item.get("error")]
        summary = {**summary, "items": f"{len(done)} erzeugt, {len(summary['items']) - len(done)} Fehler"}
    print(json.dumps(summary, ensure_ascii=False, indent=1) if summary else "Kein report.json im Kaggle-Ergebnis")
    if status != "complete":
        raise SystemExit(f"Kaggle-Lauf: {status}")


if __name__ == "__main__":
    main()
