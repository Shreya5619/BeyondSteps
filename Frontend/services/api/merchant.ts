import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {type Engine,fail,hash,write} from './engine'
import {venues,type Offer} from '../../packages/contracts/catalog'
export const venueId=z.string().refine(id=>venues.some(v=>v.id===id))
export const campaign=z.object({id:z.string().max(80).optional(),venue:venueId,title:z.string().trim().min(2).max(100),deal:z.string().trim().min(1).max(40),terms:z.string().trim().min(4).max(500),capacity:z.number().int().min(1).max(10000),start:z.number().int().nonnegative(),end:z.number().int().positive(),status:z.enum(['active','paused','draft'])}).refine(v=>v.end>v.start,'End must follow the start.')
export async function member(e:Engine,venue:string){if(e.space.startsWith('demo:')&&e.user==='counter')return
 if(!(await e.db.get('members#'+venue,e.user))?.data.approved)fail(403,'MERCHANT_ONLY','This venue requires an approved merchant account.')}
export async function publish(e:Engine,input:unknown){const v=campaign.parse(input);await member(e,v.venue);const id=v.id??randomUUID()
 return e.atomic<Offer>(async()=>{const existing=v.id?await e.offer(id):undefined;if(existing&&existing.data.venue!==v.venue)fail(403,'WRONG_VENUE','Campaign belongs to another venue.')
 const allocated=existing?existing.data.capacity-existing.data.remaining:0
 if(v.capacity<allocated)fail(409,'CAPACITY','Capacity is below the number already allocated.')
 const data={...v,id,remaining:v.capacity-allocated,targetKm:existing?.data.targetKm??1,discountPercent:existing?.data.discountPercent??0};return [data,[write(e.key('offers'),id,existing?.row,data)]]})
}
export async function redeem(e:Engine,venue:string,token:string,confirm:boolean){
 await member(e,venue);const h=hash(z.string().regex(/^[A-F0-9]{24}$/,'Enter the complete coupon code.').parse(token.trim().toUpperCase()))
 const ref=await e.db.get(e.key('tokens'),h);if(!ref)fail(404,'INVALID_CODE','Coupon code not recognized.')
 return e.atomic(async()=>{const r=await e.raw(ref.data.id),j=r.data
 if(j.venue!==venue)fail(403,'WRONG_VENUE','This coupon belongs to a different venue.')
 if(j.state==='used')fail(409,'ALREADY_REDEEMED','This coupon has already been redeemed.')
 if(j.state!=='available'||j.hash!==h||!j.tokenEnd||j.tokenEnd<=e.now()||j.expires<=e.now())fail(409,'TOKEN_EXPIRED','Coupon expired or replaced. Ask for a refreshed code.')
 const preview={title:j.title,deal:j.deal,terms:j.terms,mode:j.mode,redeemed:confirm}
 if(!confirm)return [preview,[]]
 const lock=await e.db.get(e.key('locks#'+j.user),j.offer),due=await e.db.get('due',e.space+'|'+j.id)
 const changes=[write(e.key('journeys'),j.id,r,{...j,state:'used',last:undefined}),write(e.key('redemptions#'+venue),j.id,undefined,{offer:j.offer,at:e.now(),by:e.user})]
 if(lock?.data.id===j.id)changes.push(write(lock.pk,lock.sk,lock));if(due)changes.push(write('due',due.sk,due))
 return [preview,changes]})
}
export async function dashboard(e:Engine,venue:string){await member(e,venue);const visits=await e.db.list(e.key('visits#'+venue))
 const journeys=await Promise.all(visits.map(r=>e.raw(r.sk)));const offers=(await e.offers()).filter(o=>o.venue===venue)
 return offers.map(o=>{const js=journeys.filter(j=>j.data.offer===o.id);return {...o,reservations:js.length,used:js.filter(j=>j.data.state==='used').length,arrivals:js.filter(j=>['available','used'].includes(j.data.state)&&j.data.mode==='walk').length}})}
