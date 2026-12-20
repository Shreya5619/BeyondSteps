# Bengaluru Restaurant Catalog

BeyondSteps' built-in restaurant catalog now features four Bengaluru businesses with a plant-forward or balanced menu focus. It is a prototype directory: confirm addresses, opening hours, current menu availability, prices, allergens and dietary suitability with the restaurant before visiting.

## Restaurants and dishes

| Restaurant | Neighbourhood | Address | Hours shown | Menu focus |
| --- | --- | --- | --- | --- |
| [Go Native](https://gonative.in/pages/locations) | Jayanagar | #64, 10th Main Road, Pattabhirama Nagar, Jayanagar, Bengaluru 560041 | 12:00–22:30 | Indian-inspired vegetarian bowls and snacks |
| [Mezziki](https://mezziki.com/) | HSR Layout | Ground Floor, 1090/C, 18th Cross Road, Sector 3, HSR Layout, Bengaluru 560102 | 11:30–23:00 | Mediterranean bowls, salads and grilled dishes |
| [Garden by Su](https://gardenbysu.com/) | Jayanagar | 499/32-4, 5th Block, 9th Main Road, Jayanagar, Bengaluru | 12:00–23:00 | Vegetable-led bowls, soups and stir-fries |
| [Green Theory](https://www.district.in/dining/bangalore/green-theory-residency-road) | Residency Road | 15, Convent Road, near Residency Road, Bengaluru 560025 | 11:00–22:45 | Vegetarian soups and globally inspired dishes |

Each built-in entry contains four menu items with descriptions, prices in INR, dietary tags, allergen notes, calories and protein per serving, and a served-hot flag. Menu entries are prototype catalog data, and live menus and prices may differ.

### Go Native

- Paneer Buddha Bowl — ₹450; vegetarian; 520 kcal, 24 g protein (estimate); contains milk.
- Rajma Brown Rice Bowl — ₹390; vegan; 460 kcal, 18 g protein (estimate).
- Falafel Mezze Bowl — ₹420; vegan; 490 kcal, 17 g protein (estimate); contains sesame and wheat.
- Sweet Potato & Sabudana Tikki Chaat — ₹320; vegetarian and gluten-free; 360 kcal, 8 g protein (estimate); contains milk and peanuts.

### Mezziki

- Paneer Kefta Rice Bowl — ₹429; vegetarian; 689 kcal, 22.7 g protein (published menu values).
- Crispy Mushroom Rice Bowl — ₹399; vegan; 639 kcal, 15.9 g protein (published menu values).
- Falafel & Hummus Salad Bowl — ₹389; vegan; 498 kcal, 19 g protein (estimate); contains sesame.
- Grilled Halloumi Grain Bowl — ₹449; vegetarian; 575 kcal, 25 g protein (estimate); contains milk.

### Garden by Su

- Superseed Bowl — ₹475; vegan and gluten-free; 570 kcal, 33 g protein.
- Wok-Tossed Haricot Vert & Crispy Garlic — ₹370; vegan and gluten-free; 88 kcal, 2.3 g protein.
- Broccoli & Mushroom Stir Fry — ₹475; vegan and gluten-free; 114 kcal, 6 g protein.
- Pumpkin Tom Kha — ₹280; vegan and gluten-free; 130 kcal, 3 g protein.

Values above are transcribed from the restaurant's [nutrition menu](https://assets.zyrosite.com/AQEexoW5EjhxnoLz/new-menu-with-nutritional-description-171125-nGCuoxJu18lNg5Z5.pdf). Confirm the latest recipe and serving size directly with the venue.

### Green Theory

- Broccoli & Almond Soup — ₹380; vegetarian and gluten-free; 250 kcal, 9 g protein (estimate); contains almonds and milk.
- Vietnamese Vegetable Pho — ₹380; vegan; 390 kcal, 12 g protein (estimate); contains sesame and soy.
- Sichuan Lotus Root — ₹450; vegan; 240 kcal, 6 g protein (estimate); contains soy and sesame.
- Corn Pepper Nibbles — ₹350; vegan and gluten-free; 220 kcal, 7 g protein (estimate).

## Nutrition and allergens

Catalog items set `nutritionEstimated: true` whenever the calorie or protein values are prototype estimates. The menu and recommendation views label these values as estimates. Unmarked values are taken from a published menu where available; that does not guarantee they reflect the current recipe or serving. Nutrition is informational, not medical advice. Allergens and cross-contact risk must be confirmed with restaurant staff.

## Images

Restaurant cards use locally bundled images in `apps/web/public/art/` (`soup.jpg`, `bakery.jpg`, and `ember-evening.jpg`). They are illustrative food/ambience assets, not verified photographs of each named venue or dish.

## Catalog refresh

The built-in IDs `ember`, `crumb`, `bowl` and `cocoa` remain stable for existing routes, coupons and demo links; they now resolve to Go Native, Mezziki, Garden by Su and Green Theory. On the next `/venues` request, the API updates those seeded catalog records and their built-in offer descriptions, deletes only the retired `rye` and `kettle` sample entries and related offers, and preserves registered merchant profiles (`restaurant-*`).

## Sources

- Go Native locations and venue information: [official locations](https://gonative.in/pages/locations), [Jayanagar listing](https://www.swiggy.com/restaurants/bangalore/jayanagar/go-native-36460/dineout).
- Mezziki address and menu: [official site](https://mezziki.com/), [official menu](https://mezziki.com/menu).
- Garden by Su menu and nutrition: [official site](https://gardenbysu.com/), [published nutrition menu PDF](https://assets.zyrosite.com/AQEexoW5EjhxnoLz/new-menu-with-nutritional-description-171125-nGCuoxJu18lNg5Z5.pdf).
- Green Theory address and menu references: [District listing](https://www.district.in/dining/bangalore/green-theory-residency-road), [menu listing](https://indiarestros.com/r/green-theory-residency-road-y33xnjdtd7/menu).
