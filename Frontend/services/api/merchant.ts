import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {Engine,fail,hash,write} from './engine'
import {restaurantTypes,initialOffers,venues,type Offer,type VenueRecord} from '../../packages/contracts/catalog'
import {ownsRestaurantPhoto} from './photos'
export const venueId=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,79}$/)
const menuItemInput=z.object({id:z.string().min(1).max(100).optional(),name:z.string().trim().min(2,'Dish names must contain at least 2 characters.').max(100),description:z.string().trim().max(300).default(''),price:z.number().min(0).max(100000),diet:z.array(z.enum(['Vegan','Vegetarian','Gluten-free'])).max(3),allergens:z.string().trim().max(300).default(''),calories:z.number().positive().max(5000).optional(),proteinGrams:z.number().min(0).max(500).optional(),isHot:z.boolean().optional()})
const restaurantInput=z.object({food:z.enum(restaurantTypes).default('Restaurant'),name:z.string().trim().min(2).max(100),description:z.string().trim().max(500).default(''),area:z.string().trim().min(2).max(80),address:z.string().trim().min(4).max(200),hours:z.string().trim().min(2).max(100),lat:z.number().min(-90).max(90),lon:z.number().min(-180).max(180),stepFree:z.boolean(),demoPhoto:z.string().max(180000).regex(/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+=*$/).optional(),imageKey:z.string().min(1).max(200).optional(),menuItems:z.array(menuItemInput).min(1).max(40)})
const restaurantUpdate=z.object({venue:venueId, name:z.string().trim().min(2).max(100),description:z.string().trim().max(500),area:z.string().trim().min(2).max(80),address:z.string().trim().min(4).max(200),hours:z.string().trim().min(2).max(100),lat:z.number().min(-90).max(90),lon:z.number().min(-180).max(180),stepFree:z.boolean(),food:z.enum(restaurantTypes),imageKey:z.string().min(1).max(200).optional()})
export const campaign=z.object({id:z.string().max(80).optional(),venue:venueId,title:z.string().trim().min(2).max(100),deal:z.string().trim().min(1).max(40),terms:z.string().trim().min(4).max(500),capacity:z.number().int().min(1).max(10000),targetKm:z.number().int().min(1).max(4).default(1),validityDays:z.number().int().min(1).max(365).default(7),preorderDiscountPercent:z.number().int().min(0).max(50).default(0),start:z.number().int().nonnegative(),end:z.number().int().positive(),status:z.enum(['active','paused','draft'])}).refine(v=>v.end>v.start,'End must follow the start.')
export async function member(e:Engine,venue:string){if(!venues.some(v=>v.id===venue)&&!await e.db.get('catalog#venues',venue))fail(404,'VENUE_NOT_FOUND','Unknown restaurant.')
 if(e.space.startsWith('demo:')&&e.user==='counter')return
 if(!(await e.db.get('members#'+venue,e.user))?.data.approved)fail(403,'MERCHANT_ONLY','This venue requires an approved merchant account.')}
export async function registerRestaurant(e:Engine,input:unknown){
 const v=restaurantInput.parse(input);if(v.imageKey&&!ownsRestaurantPhoto(e.user,v.imageKey))fail(403,'PHOTO_OWNER','Upload the restaurant image with this account.')
 if(!e.space.startsWith('demo:')&&!v.imageKey)fail(422,'RESTAURANT_PHOTO','Upload a restaurant photo.')
 const ownerPk=e.space.startsWith('demo:')?e.key('merchant#'+e.user):'merchant#'+e.user
 const id='restaurant-'+randomUUID(),menuItems=v.menuItems.map(item=>({...item,id:randomUUID()})),diet=[...new Set(menuItems.flatMap(item=>item.diet))]
 const allergens=[...new Set(menuItems.flatMap(item=>item.allergens.split(',').map(a=>a.trim()).filter(Boolean)))].join(', ')||'Ask restaurant staff'
 const profile:VenueRecord={id,rating:0,diet,name:v.name,area:v.area,food:v.food,special:menuItems[0].name,deal:'Seasonal offers',address:v.address,lat:v.lat,lon:v.lon,stepFree:v.stepFree,art:'restaurant',allergens,description:v.description,hours:v.hours,...(v.imageKey?{imageKey:v.imageKey}:{}),menuItems}
 const changes=[write('catalog#venues',id,undefined,profile),write(ownerPk,id,undefined,{venue:id}),write('members#'+id,e.user,undefined,{approved:true,owner:true}),...initialOffers(profile).map(offer=>write(e.key('offers'),offer.id,undefined,offer))]
 if(v.demoPhoto && e.space.startsWith('demo:'))changes.push(write(e.key('photos'),id,undefined,{url:v.demoPhoto}))
 if(!await e.db.commit(changes))fail(409,'REGISTRATION_CONFLICT','Restaurant registration conflicted with another update. Please retry.')
 return profile
}
export async function restaurantProfiles(e:Engine){
 const ownerPk=e.space.startsWith('demo:')?e.key('merchant#'+e.user):'merchant#'+e.user,owners=await e.db.list(ownerPk),ids=new Set(owners.map(owner=>owner.sk==='profile'?owner.data.venue:owner.sk))
 return (await Promise.all([...ids].map(async id=>(await e.db.get('catalog#venues',id))?.data as VenueRecord|undefined))).filter((profile):profile is VenueRecord=>!!profile)}
export async function publish(e:Engine,input:unknown){const v=campaign.parse(input);await member(e,v.venue);const id=v.id??randomUUID()
 return e.atomic<Offer>(async()=>{const existing=v.id?await e.offer(id):undefined;if(existing&&existing.data.venue!==v.venue)fail(403,'WRONG_VENUE','Campaign belongs to another venue.')
 const allocated=existing?existing.data.capacity-existing.data.remaining:0
 if(v.capacity<allocated)fail(409,'CAPACITY','Capacity is below the number already allocated.')
 const data={...v,id,inventoryDay:e.day(),remaining:v.capacity-allocated,targetKm:v.targetKm,discountPercent:Number(v.deal.match(/(\d+(?:\.\d+)?)\s*%/)?.[1]??0)};return [data,[write(e.key('offers'),id,existing?.row,data)]]})
}
export async function updateRestaurant(e:Engine,input:unknown){
 const v=restaurantUpdate.parse(input);await member(e,v.venue);if(venues.some(x=>x.id===v.venue))fail(422,'BUILT_IN_VENUE','Built-in restaurants cannot be edited.');if(v.imageKey&&!ownsRestaurantPhoto(e.user,v.imageKey))fail(403,'PHOTO_OWNER','Upload the restaurant image with this account.')
 const row=await e.db.get('catalog#venues',v.venue);if(!row)fail(404,'VENUE_NOT_FOUND','Unknown restaurant.')
 const old=row.data as VenueRecord;const profile={...old,name:v.name,description:v.description,area:v.area,address:v.address,hours:v.hours,lat:v.lat,lon:v.lon,stepFree:v.stepFree,food:v.food,...(v.imageKey?{imageKey:v.imageKey}: {})};
 if(!await e.db.commit([write('catalog#venues',v.venue,row,profile)]))fail(409,'BUSY','Restaurant changed. Reload and try again.')
 return profile
}
export async function updateRestaurantMenu(e:Engine,input:unknown){
 const v=z.object({venue:venueId,menuItems:z.array(menuItemInput).min(1,'A restaurant menu must include at least one dish.').max(40)}).parse(input)
 await member(e,v.venue);if(venues.some(x=>x.id===v.venue))fail(422,'BUILT_IN_VENUE','Built-in restaurant menus cannot be edited.')
 const row=await e.db.get('catalog#venues',v.venue);if(!row)fail(404,'VENUE_NOT_FOUND','Unknown restaurant.')
 const menuItems=v.menuItems.map(item=>({...item,id:item.id??randomUUID()})),diet=[...new Set(menuItems.flatMap(item=>item.diet))]
 const allergens=[...new Set(menuItems.flatMap(item=>item.allergens.split(',').map(a=>a.trim()).filter(Boolean)))].join(', ')||'Ask restaurant staff'
 const profile={...row.data as VenueRecord,menuItems,special:menuItems[0].name,diet,allergens}
 if(!await e.db.commit([write('catalog#venues',v.venue,row,profile)]))fail(409,'BUSY','Menu changed. Reload and try again.')
 return profile
}
export async function deleteRestaurant(e:Engine,venue:string){
 await member(e,venue);if(venues.some(x=>x.id===venue))fail(422,'BUILT_IN_VENUE','Built-in restaurants cannot be deleted.')
 const row=await e.db.get('catalog#venues',venue);if(!row)fail(404,'VENUE_NOT_FOUND','Unknown restaurant.')
 const ownerPk=e.space.startsWith('demo:')?e.key('merchant#'+e.user):'merchant#'+e.user,owner=await e.db.get(ownerPk,venue)
 const changes=[write('catalog#venues',venue,row),write('members#'+venue,e.user,await e.db.get('members#'+venue,e.user)),write(ownerPk,venue,owner),write(e.key('settings'),venue,await e.db.get(e.key('settings'),venue))]
 for(const offer of await e.db.list(e.key('offers')))if(offer.data.venue===venue)changes.push(write(offer.pk,offer.sk,offer))
 if(!await e.db.commit(changes))fail(409,'BUSY','Restaurant changed. Reload and try again.')
 return {deleted:true,venue}
}
export async function redeem(e:Engine,venue:string,token:string,confirm:boolean){
 await member(e,venue);const h=hash(z.string().regex(/^[A-F0-9]{24}$/,'Enter the complete coupon code.').parse(token.trim().toUpperCase()))
 let ref=await e.db.get(e.key('tokens'),h),space=e.space
 if(!ref&&e.space.startsWith('demo:')){ref=await e.db.get('demo-global#tokens',h);if(ref?.data.space)space=ref.data.space}
 if(!ref)fail(404,'INVALID_CODE','Coupon code not recognized. Check that the visitor is using the counter link for this demo, then refresh the coupon code.')
 const owner=new Engine(e.db,space,space.startsWith('demo:')?'guest':e.user,e.now)
 return e.atomic(async()=>{const r=await owner.raw(ref!.data.id),j=r.data
 if(j.venue!==venue)fail(403,'WRONG_VENUE','This coupon belongs to a different venue.')
 if(j.state==='used')fail(409,'ALREADY_REDEEMED','This coupon has already been redeemed.')
 if(j.state!=='available'||j.hash!==h||!j.tokenEnd||j.tokenEnd<=e.now()||j.expires<=e.now())fail(409,'TOKEN_EXPIRED','Coupon expired or replaced. Ask for a refreshed code.')
 const preview={title:j.title,deal:j.deal,terms:j.terms,mode:j.mode,simulated:!!j.simulated,demo:space.startsWith('demo:')||e.space.startsWith('demo:'),redeemed:confirm}
 if(!confirm)return [preview,[]]
 const lock=await e.db.get(owner.key('locks#'+j.user),j.offer),due=await e.db.get('due',space+'|'+j.id)
 const changes=[write(owner.key('journeys'),j.id,r,{...j,state:'used',redeemedAt:e.now(),last:undefined}),write(e.key('redemptions#'+venue),j.id,undefined,{offer:j.offer,at:e.now(),by:e.user})]
 if(lock?.data.id===j.id)changes.push(write(lock.pk,lock.sk,lock));if(due)changes.push(write('due',due.sk,due))
 const localToken=await e.db.get(owner.key('tokens'),h),globalToken=space.startsWith('demo:')?await e.db.get('demo-global#tokens',h):undefined
 if(localToken)changes.push(write(localToken.pk,localToken.sk,localToken));if(globalToken)changes.push(write(globalToken.pk,globalToken.sk,globalToken))
 return [preview,changes]})
}
export async function dashboard(e:Engine,venue:string){await member(e,venue);const visits=await e.db.list(e.key('visits#'+venue))
 const journeys=await Promise.all(visits.map(async r=>{await e.expire(r.sk);return e.raw(r.sk)}));const offers=(await e.offers()).filter(o=>o.venue===venue)
 return offers.map(o=>{const js=journeys.filter(j=>j.data.offer===o.id),orders=js.filter(j=>j.data.order),open=orders.filter(j=>!['cancelled','expired'].includes(j.data.state));return {...o,reservations:js.length,used:js.filter(j=>j.data.state==='used').length,arrivals:js.filter(j=>j.data.completedAt||(['available','used'].includes(j.data.state)&&j.data.mode==='walk')).length,reservationTimes:js.map(j=>j.data.created),startedTimes:js.filter(j=>j.data.startedAt||['active','available','used'].includes(j.data.state)).map(j=>j.data.startedAt??j.data.created),completedTimes:js.filter(j=>j.data.completedAt||(['available','used'].includes(j.data.state)&&j.data.mode==='walk')).map(j=>j.data.completedAt??j.data.created),redeemedTimes:js.filter(j=>j.data.redeemedAt||j.data.state==='used').map(j=>j.data.redeemedAt??j.data.completedAt??j.data.created),preorders:orders.length,placed:open.filter(j=>j.data.order?.status==='Placed').length,preparing:open.filter(j=>j.data.order?.status==='Preparing').length,ready:open.filter(j=>j.data.order?.status==='Ready').length,sharedWalkers:js.filter(j=>j.data.share&&j.data.last).length,totalWalkDistance:js.reduce((n,j)=>n+j.data.distance,0),avgDistanceLeft:js.filter(j=>j.data.distanceLeft!==undefined).reduce((n,j)=>n+(j.data.distanceLeft??0),0)/(js.filter(j=>j.data.distanceLeft!==undefined).length||1)}})}
