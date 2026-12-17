export const venues = [
  {id:'ember',name:'Ember & Oak',area:'Indiranagar',food:'Coffee',special:'Cardamom flat white',deal:'20% off',address:'12, sample 12th Main',lat:12.9717,lon:77.6412,stepFree:true,art:'coffee',allergens:'Milk'},
  {id:'crumb',name:'The Morning Crumb',area:'Indiranagar',food:'Bakery',special:'Brown butter croissant',deal:'15% off',address:'38, sample 100 Feet Road',lat:12.9754,lon:77.6405,stepFree:true,art:'bakery',allergens:'Wheat, milk'},
  {id:'bowl',name:'Green Bowl Kitchen',area:'Indiranagar',food:'Kitchen',special:'Roast pumpkin soup',deal:'₹80 off',address:'24, sample Double Road',lat:12.9688,lon:77.6372,stepFree:false,art:'soup',allergens:'Ask staff about the seasonal stock'},
  {id:'cocoa',name:'Cocoa House',area:'Koramangala',food:'Coffee',special:'Dark drinking chocolate',deal:'15% off',address:'16, sample 5th Block',lat:12.934,lon:77.619,stepFree:true,art:'coffee',allergens:'Milk'},
  {id:'rye',name:'Rye on Fifth',area:'Koramangala',food:'Bakery',special:'Cinnamon morning bun',deal:'₹50 off',address:'8, sample 5th Cross',lat:12.935,lon:77.622,stepFree:false,art:'bakery',allergens:'Wheat, milk, eggs'},
  {id:'kettle',name:'Little Kettle',area:'Koramangala',food:'Kitchen',special:'Ginger lentil bowl',deal:'20% off',address:'22, sample 6th Cross',lat:12.937,lon:77.62,stepFree:true,art:'soup',allergens:'Ask staff about preparation'}
] as const
export type Venue = typeof venues[number]
export type Offer = {id:string,venue:string,title:string,deal:string,terms:string,capacity:number,remaining:number,start:number,end:number,status:'active'|'paused'|'draft',targetKm:number,discountPercent:number}
export const couponTiers = [{targetKm:1,discountPercent:5},{targetKm:2,discountPercent:7},{targetKm:4,discountPercent:10}] as const
export function initialOffers(v:Venue):Offer[] {return couponTiers.map(tier => ({id:`${v.id}-${tier.targetKm}km`,venue:v.id,title:v.special,deal:`${tier.discountPercent}% off`,terms:`Walk at least ${tier.targetKm} km to unlock this seasonal reward. Counter pickup remains available as an accessible alternative.`,capacity:40,remaining:40,start:0,end:Date.UTC(2030,0,1),status:'active',targetKm:tier.targetKm,discountPercent:tier.discountPercent}))}
export function initialOffer(v:Venue):Offer {return initialOffers(v)[0]}
export type Fix={lat:number,lon:number,accuracy:number,time:number}
export function metres(a:{lat:number,lon:number},b:{lat:number,lon:number}){
 const rad=Math.PI/180
 const d=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2
 return Math.round(12742000*Math.asin(Math.sqrt(Math.min(1,d))))
}
