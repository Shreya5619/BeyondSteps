export const restaurantTypes = ["Restaurant","Café","Bakery","Kitchen","Quick bites","Dessert shop","Juice bar"] as const
export const restaurantType = (food:string) => food === "Coffee" ? "Café" : food
export type MenuItem = {id:string,name:string,description:string,price:number,diet:('Vegan'|'Vegetarian'|'Gluten-free')[],allergens:string,calories?:number,proteinGrams?:number,isHot?:boolean,nutritionEstimated?:boolean}
export type VenueRecord = {id:string,rating:number,diet:readonly string[],name:string,area:string,food:string,special:string,deal:string,address:string,lat:number,lon:number,stepFree:boolean,art:string,allergens:string,description?:string,hours?:string,imageKey?:string,imageUrl?:string,menuItems?:MenuItem[]}

// Nutrition values marked estimated are prototype estimates per serving. Confirm current recipes and allergen handling with each restaurant.
const goNativeMenu:MenuItem[]=[
 {id:'ember-paneer-buddha',name:'Paneer Buddha Bowl',description:'Grilled paneer with seasonal vegetables, brown rice, chickpeas and mint yogurt dressing.',price:450,diet:['Vegetarian'],allergens:'Milk; may contain nuts',calories:520,proteinGrams:24,isHot:true,nutritionEstimated:true},
 {id:'ember-rajma-rice',name:'Rajma Brown Rice Bowl',description:'Slow-cooked kidney beans with brown rice, cucumber kachumber and a mild tomato masala.',price:390,diet:['Vegan','Vegetarian'],allergens:'None declared; ask about kitchen cross-contact',calories:460,proteinGrams:18,isHot:true,nutritionEstimated:true},
 {id:'ember-falafel-mezze',name:'Falafel Mezze Bowl',description:'Baked falafel, hummus, tabbouleh, greens and whole-wheat pita with lemon tahini.',price:420,diet:['Vegan','Vegetarian'],allergens:'Sesame, wheat',calories:490,proteinGrams:17,isHot:true,nutritionEstimated:true},
 {id:'ember-sweet-potato-tikki',name:'Sweet Potato & Sabudana Tikki Chaat',description:'Pan-seared sweet potato and tapioca patties with yogurt, herbs and house chutneys.',price:320,diet:['Vegetarian','Gluten-free'],allergens:'Milk, peanuts',calories:360,proteinGrams:8,isHot:true,nutritionEstimated:true}
]
const mezzikiMenu:MenuItem[]=[
 {id:'crumb-paneer-kefta',name:'Paneer Kefta Rice Bowl',description:'Paneer kefta, rice, crisp vegetables, pickles and house Mediterranean sauce.',price:429,diet:['Vegetarian'],allergens:'Milk, sesame',calories:689,proteinGrams:22.7,isHot:true},
 {id:'crumb-mushroom-bowl',name:'Crispy Mushroom Rice Bowl',description:'Crispy mushrooms over rice with fresh vegetables, herbs and a tangy house dressing.',price:399,diet:['Vegan','Vegetarian'],allergens:'Soy, sesame, gluten may be present',calories:639,proteinGrams:15.9,isHot:true},
 {id:'crumb-chickpea-salad',name:'Falafel & Hummus Salad Bowl',description:'Falafel, hummus, mixed greens, tomato, cucumber and lemon dressing.',price:389,diet:['Vegan','Vegetarian'],allergens:'Sesame',calories:498,proteinGrams:19,isHot:false,nutritionEstimated:true},
 {id:'crumb-halloumi-bowl',name:'Grilled Halloumi Grain Bowl',description:'Grilled halloumi with grains, roasted vegetables and herbed yogurt dressing.',price:449,diet:['Vegetarian'],allergens:'Milk',calories:575,proteinGrams:25,isHot:true,nutritionEstimated:true}
]
const gardenBySuMenu:MenuItem[]=[
 {id:'bowl-superseed',name:'Superseed Bowl',description:'A nourishing bowl of seeds, greens, seasonal vegetables and house dressing.',price:475,diet:['Vegan','Vegetarian','Gluten-free'],allergens:'Sesame, tree nuts',calories:570,proteinGrams:33,isHot:false},
 {id:'bowl-haricot',name:'Wok-Tossed Haricot Vert & Crispy Garlic',description:'French beans wok-tossed with garlic and a light savoury seasoning.',price:370,diet:['Vegan','Vegetarian','Gluten-free'],allergens:'Soy',calories:88,proteinGrams:2.3,isHot:true},
 {id:'bowl-broccoli-mushroom',name:'Broccoli & Mushroom Stir Fry',description:'Broccoli and mushrooms quickly stir-fried with aromatics.',price:475,diet:['Vegan','Vegetarian','Gluten-free'],allergens:'Soy',calories:114,proteinGrams:6,isHot:true},
 {id:'bowl-pumpkin-tomkha',name:'Pumpkin Tom Kha',description:'Warm pumpkin soup with coconut, galangal and aromatic herbs.',price:280,diet:['Vegan','Vegetarian','Gluten-free'],allergens:'Coconut',calories:130,proteinGrams:3,isHot:true}
]
const greenTheoryMenu:MenuItem[]=[
 {id:'cocoa-broccoli-soup',name:'Broccoli & Almond Soup',description:'Creamy broccoli soup finished with toasted almonds and herbs.',price:380,diet:['Vegetarian','Gluten-free'],allergens:'Tree nuts, milk',calories:250,proteinGrams:9,isHot:true,nutritionEstimated:true},
 {id:'cocoa-vietnamese-pho',name:'Vietnamese Vegetable Pho',description:'Fragrant vegetable broth with rice noodles, fresh herbs and sesame oil.',price:380,diet:['Vegan','Vegetarian'],allergens:'Sesame, soy',calories:390,proteinGrams:12,isHot:true,nutritionEstimated:true},
 {id:'cocoa-lotus-root',name:'Sichuan Lotus Root',description:'Lotus root tossed with peppers, scallions and a savoury Sichuan-style sauce.',price:450,diet:['Vegan','Vegetarian'],allergens:'Soy, sesame',calories:240,proteinGrams:6,isHot:true,nutritionEstimated:true},
 {id:'cocoa-corn-pepper',name:'Corn Pepper Nibbles',description:'Sweet corn and peppers seasoned with herbs and cracked black pepper.',price:350,diet:['Vegan','Vegetarian','Gluten-free'],allergens:'Ask about seasoning and kitchen cross-contact',calories:220,proteinGrams:7,isHot:true,nutritionEstimated:true}
]

export const venues:VenueRecord[] = [
 {id:'ember',rating:4.5,diet:['Vegan','Vegetarian','Gluten-free'],name:'Go Native',area:'Jayanagar',food:'Healthy vegetarian',special:'Paneer Buddha Bowl',deal:'20% off',address:'#64, 10th Main Road, Pattabhirama Nagar, Jayanagar, Bengaluru 560041',lat:12.92261,lon:77.58465,stepFree:true,art:'soup',allergens:'See dish-level allergen information; confirm cross-contact with restaurant',description:'Vegetarian restaurant serving Indian-inspired bowls, snacks and wholesome comfort food.',hours:'12:00–22:30',menuItems:goNativeMenu},
 {id:'crumb',rating:4.4,diet:['Vegan','Vegetarian'],name:'Mezziki',area:'HSR Layout',food:'Mediterranean bowls',special:'Paneer Kefta Rice Bowl',deal:'15% off',address:'Ground Floor, 1090/C, 18th Cross Road, Sector 3, HSR Layout, Bengaluru 560102',lat:12.91181,lon:77.63993,stepFree:true,art:'bakery',allergens:'See dish-level allergen information; confirm cross-contact with restaurant',description:'Mediterranean-inspired kitchen with customizable rice bowls, salads and grilled dishes.',hours:'11:30–23:00',menuItems:mezzikiMenu},
 {id:'bowl',rating:4.4,diet:['Vegan','Vegetarian','Gluten-free'],name:'Garden by Su',area:'Jayanagar',food:'Vegetarian restaurant',special:'Superseed Bowl',deal:'₹80 off',address:'499/32-4, 5th Block, 9th Main Road, Jayanagar, Bengaluru',lat:12.9167,lon:77.5834,stepFree:true,art:'soup',allergens:'See dish-level allergen information; confirm cross-contact with restaurant',description:'Plant-forward restaurant with salads, bowls, soups and vegetable-led mains.',hours:'12:00–23:00',menuItems:gardenBySuMenu},
 {id:'cocoa',rating:4.3,diet:['Vegan','Vegetarian','Gluten-free'],name:'Green Theory',area:'Residency Road',food:'Vegetarian restaurant',special:'Broccoli & Almond Soup',deal:'15% off',address:'15, Convent Road, near Residency Road, Bengaluru 560025',lat:12.96835,lon:77.60272,stepFree:true,art:'ember-evening',allergens:'See dish-level allergen information; confirm cross-contact with restaurant',description:'Vegetarian café and restaurant with soups, salads and globally inspired vegetable dishes.',hours:'11:00–22:45',menuItems:greenTheoryMenu}
]
export type Venue = typeof venues[number]
export function menuForVenue(v:VenueRecord):MenuItem[]{return v.menuItems?.length?v.menuItems:[]}
export type Offer = {id:string,venue:string,title:string,deal:string,terms:string,capacity:number,remaining:number,inventoryDay?:string,start:number,end:number,status:'active'|'paused'|'draft',targetKm:number,discountPercent:number,validityDays?:number,preorderDiscountPercent?:number}
export const couponTiers = [{targetKm:1,discountPercent:5},{targetKm:2,discountPercent:7},{targetKm:4,discountPercent:10}] as const
export function initialOffers(v:VenueRecord):Offer[] {return couponTiers.map(tier => ({id:`${v.id}-${tier.targetKm}km`,venue:v.id,title:v.special,deal:`${tier.discountPercent}% off`,terms:`Walk at least ${tier.targetKm} km to unlock this seasonal reward. Counter pickup remains available as an accessible alternative.`,capacity:40,remaining:40,start:0,end:Date.UTC(2030,0,1),status:'active',targetKm:tier.targetKm,discountPercent:tier.discountPercent,validityDays:7}))}
export function initialOffer(v:VenueRecord):Offer {return initialOffers(v)[0]}
export type Fix={lat:number,lon:number,accuracy:number,time:number}
export function metres(a:{lat:number,lon:number},b:{lat:number,lon:number}){
 const rad=Math.PI/180
 const d=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2
 return Math.round(12742000*Math.asin(Math.sqrt(Math.min(1,d))))
}
