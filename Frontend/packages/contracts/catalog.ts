export const restaurantTypes = ["Restaurant","Café","Bakery","Kitchen","Quick bites","Dessert shop","Juice bar"] as const
export const restaurantType = (food:string) => food === "Coffee" ? "Café" : food
export const venues = [
  {id:'ember',rating:4.6,diet:['Vegetarian', 'Gluten-free'],name:'Ember & Oak',area:'Indiranagar',food:'Coffee',special:'Cardamom flat white',deal:'20% off',address:'12, sample 12th Main',lat:12.9717,lon:77.6412,stepFree:true,art:'coffee',allergens:'Milk'},
  {id:'crumb',rating:4.8,diet:['Vegetarian'],name:'The Morning Crumb',area:'Indiranagar',food:'Bakery',special:'Brown butter croissant',deal:'15% off',address:'38, sample 100 Feet Road',lat:12.9754,lon:77.6405,stepFree:true,art:'bakery',allergens:'Wheat, milk'},
  {id:'bowl',rating:4.7,diet:['Vegan', 'Vegetarian', 'Gluten-free'],name:'Green Bowl Kitchen',area:'Indiranagar',food:'Kitchen',special:'Roast pumpkin soup',deal:'₹80 off',address:'24, sample Double Road',lat:12.9688,lon:77.6372,stepFree:false,art:'soup',allergens:'Ask staff about the seasonal stock'},
  {id:'cocoa',rating:4.3,diet:['Vegetarian'],name:'Cocoa House',area:'Koramangala',food:'Coffee',special:'Dark drinking chocolate',deal:'15% off',address:'16, sample 5th Block',lat:12.934,lon:77.619,stepFree:true,art:'coffee',allergens:'Milk'},
  {id:'rye',rating:4.5,diet:['Vegetarian'],name:'Rye on Fifth',area:'Koramangala',food:'Bakery',special:'Cinnamon morning bun',deal:'₹50 off',address:'8, sample 5th Cross',lat:12.935,lon:77.622,stepFree:false,art:'bakery',allergens:'Wheat, milk, eggs'},
  {id:'kettle',rating:4.9,diet:['Vegan', 'Vegetarian', 'Gluten-free'],name:'Little Kettle',area:'Koramangala',food:'Kitchen',special:'Ginger lentil bowl',deal:'20% off',address:'22, sample 6th Cross',lat:12.937,lon:77.62,stepFree:true,art:'soup',allergens:'Ask staff about preparation'}
] as const
export type Venue = typeof venues[number]
export type MenuItem = {id:string,name:string,description:string,price:number,diet:('Vegan'|'Vegetarian'|'Gluten-free')[],allergens:string,calories?:number,proteinGrams?:number,isHot?:boolean}
export type VenueRecord = {id:string,rating:number,diet:readonly string[],name:string,area:string,food:string,special:string,deal:string,address:string,lat:number,lon:number,stepFree:boolean,art:string,allergens:string,description?:string,hours?:string,imageKey?:string,imageUrl?:string,menuItems?:MenuItem[]}
export function menuForVenue(v:VenueRecord):MenuItem[]{
 if(v.menuItems?.length)return v.menuItems
 const base=[{id:`${v.id}-special`,name:v.special,description:`House ${v.special.toLowerCase()}`,price:180,diet:v.diet.filter((d):d is MenuItem['diet'][number]=>['Vegan','Vegetarian','Gluten-free'].includes(d)),allergens:v.allergens}]
 const extras=v.food==='Bakery'?[['Classic sourdough toast','Toasted sourdough with butter',140],['Seasonal fruit danish','Fresh fruit and flaky pastry',160]]:v.food==='Kitchen'?[['Herbed grain bowl','Seasonal vegetables with grains',240],['Citrus cooler','Fresh citrus and mint',120]]:[['House filter coffee','Slow brewed single origin coffee',130],['Chocolate chip cookie','Baked in-house each morning',90]]
 return [...base,...extras.map(([name,description,price],i)=>({id:`${v.id}-menu-${i+1}`,name:name as string,description:description as string,price:price as number,diet:[] as MenuItem['diet'],allergens:v.allergens}))]
}
export type Offer = {id:string,venue:string,title:string,deal:string,terms:string,capacity:number,remaining:number,inventoryDay?:string,start:number,end:number,status:'active'|'paused'|'draft',targetKm:number,discountPercent:number,validityDays?:number}
export const couponTiers = [{targetKm:1,discountPercent:5},{targetKm:2,discountPercent:7},{targetKm:4,discountPercent:10}] as const
export function initialOffers(v:VenueRecord):Offer[] {return couponTiers.map(tier => ({id:`${v.id}-${tier.targetKm}km`,venue:v.id,title:v.special,deal:`${tier.discountPercent}% off`,terms:`Walk at least ${tier.targetKm} km to unlock this seasonal reward. Counter pickup remains available as an accessible alternative.`,capacity:40,remaining:40,start:0,end:Date.UTC(2030,0,1),status:'active',targetKm:tier.targetKm,discountPercent:tier.discountPercent,validityDays:7}))}
export function initialOffer(v:VenueRecord):Offer {return initialOffers(v)[0]}
export type Fix={lat:number,lon:number,accuracy:number,time:number}
export function metres(a:{lat:number,lon:number},b:{lat:number,lon:number}){
 const rad=Math.PI/180
 const d=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2
 return Math.round(12742000*Math.asin(Math.sqrt(Math.min(1,d))))
}
