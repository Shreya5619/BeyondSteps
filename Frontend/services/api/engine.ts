import {randomUUID,randomBytes,createHash} from 'node:crypto'
import {z} from 'zod'
import {venues,initialOffers,metres,type Fix,type Offer} from '../../packages/contracts/catalog'
import type {Row,Store,Change} from './store'
export class Problem extends Error {constructor(public status:number,public code:string,message:string){super(message)}}
export function fail(status:number,code:string,message:string):never {throw new Problem(status,code,message)}
export type Journey={id:string,user:string,offer:string,venue:string,title:string,deal:string,terms:string,targetKm:number,mode:'walk'|'counter',state:'reserved'|'active'|'available'|'used'|'cancelled'|'expired',created:number,expires:number,end:number,distance:number,last?:Fix,hash?:string,tokenEnd?:number}
export const fixSchema=z.object({lat:z.number().min(-90).max(90),lon:z.number().min(-180).max(180),accuracy:z.number().positive().max(10000),time:z.number().int().positive()})
export const hash=(s:string)=>createHash('sha256').update(s).digest('hex')
export const write=(pk:string,sk:string,row:Row|undefined,data?:unknown):Change=>({pk,sk,before:row?.version??0,data})
export class Engine{
 constructor(public db:Store,public space:string,public user:string,public now=Date.now){}
 key(kind:string){return this.space+'#'+kind}
 async offers():Promise<Offer[]>{const records=await this.db.list(this.key('offers'));const all=new Map<string,Offer>(venues.flatMap(v=>initialOffers(v)).map(o=>[o.id,o]));for(const r of records)all.set(r.sk,r.data);return [...all.values()]}
 async offer(id:string){const row=await this.db.get(this.key('offers'),id);const data:Offer|undefined=row?.data??(await this.offers()).find(o=>o.id===id);if(!data)fail(404,'NO_OFFER','Offer not found.');return {row,data}}
 async atomic<T>(fn:()=>Promise<[T,Change[]]>){for(let n=0;n<8;n++){const [result,changes]=await fn();if(!changes.length||await this.db.commit(changes))return result;await new Promise(r=>setTimeout(r,5*(n+1)))}return fail(409,'BUSY','Another update is in progress. Try again.')}
 async reserve(id:string,mode:Journey['mode'],request:string){
  const requestKey=this.key('requests#'+this.user),lockKey=this.key('locks#'+this.user)
  return this.atomic<string>(async()=>{
   const prior=await this.db.get(requestKey,request)
   if(prior){if(prior.data.offer!==id||prior.data.mode!==mode)fail(409,'REQUEST_CONFLICT','Use a new request for this offer.');return [prior.data.id,[]]}
   const lock=await this.db.get(lockKey,id)
   if(lock){await this.expire(lock.data.id);if(await this.db.get(lockKey,id))fail(409,'RESERVED','This offer is already in your wallet.')}
   const {row,data}=await this.offer(id),now=this.now()
   if(data.status!=='active'||data.start>now||data.end<=now||data.remaining<=0)fail(409,'OFFER_UNAVAILABLE','This offer is unavailable.')
   const jid=randomUUID(),expires=Math.min(now+1800000,data.end)
   const journey:Journey={id:jid,user:this.user,offer:id,venue:data.venue,title:data.title,deal:data.deal,terms:data.terms,targetKm:data.targetKm,mode,state:'reserved',created:now,expires,end:data.end,distance:0}
   return [jid,[write(this.key('offers'),id,row,{...data,remaining:data.remaining-1}),write(this.key('journeys'),jid,undefined,journey),write(this.key('wallet#'+this.user),jid,undefined,{id:jid}),write(this.key('visits#'+data.venue),jid,undefined,{id:jid}),write(lockKey,id,undefined,{id:jid}),write(requestKey,request,undefined,{id:jid,offer:id,mode,ttl:Math.ceil((now+86400000)/1000)}),write('due',this.space+'|'+jid,undefined,{space:this.space,id:jid,expires})]]
  })
 }
 async raw(id:string){const r=await this.db.get(this.key('journeys'),id) as Row<Journey>|undefined;if(!r)fail(404,'NOT_FOUND','Journey not found.');return r}
 async owned(id:string){const r=await this.raw(id);if(r.data.user!==this.user)fail(403,'FORBIDDEN','This journey belongs to another visitor.');return r}
 async release(id:string,state:'cancelled'|'expired'){return this.atomic(async()=>{
  const row=state==='cancelled'?await this.owned(id):await this.raw(id),j=row.data
  if(['expired','cancelled','used'].includes(j.state)||(state==='expired'&&j.expires>this.now()))return [false,[]]
  const {row:offerRow,data}=await this.offer(j.offer),lk=this.key('locks#'+j.user),lock=await this.db.get(lk,j.offer),due=await this.db.get('due',this.space+'|'+id)
  const changes=[write(this.key('journeys'),id,row,{...j,state,last:undefined,hash:undefined}),write(this.key('offers'),j.offer,offerRow,{...data,remaining:data.remaining+1})]
  if(lock?.data.id===id)changes.push(write(lk,j.offer,lock))
  if(due)changes.push(write('due',due.sk,due))
  return [true,changes]
 })}
 expire(id:string){return this.release(id,'expired')}
 async change(id:string,action:string,input:unknown){await this.owned(id);await this.expire(id)
  return this.atomic<Journey>(async()=>{const r=await this.owned(id),j={...r.data},now=this.now()
   if(action==='erase'){delete j.last;j.distance=0}
   else{
    if(j.expires<=now||!['reserved','active'].includes(j.state))fail(409,'JOURNEY_CLOSED','This journey is no longer active.')
    if(action==='start'||action==='pause'){j.state=action==='start'?'active':'reserved';delete j.last}
    else if(action==='samples'){
     if(j.state!=='active'||j.mode!=='walk')fail(409,'START_REQUIRED','Start location recording first.')
     for(const f of z.array(fixSchema).min(1).max(24).parse(input)){
      if(f.time<now-120000||f.time>now+5000||f.accuracy>65)continue
      if(j.last){const dt=(f.time-j.last.time)/1000,d=metres(f,j.last);if(dt<=0||d>dt*4+Math.max(f.accuracy,j.last.accuracy))continue;if(d>Math.max(5,f.accuracy/2))j.distance+=d}
      j.last=f
     }
    }else if(action==='complete'){
     const counter=input==='counter'||j.mode==='counter'
     const dest=venues.find(v=>v.id===j.venue)!
     if(!counter&&(!j.last||now-j.last.time>60000||metres(j.last,dest)>85))fail(422,'LOCATION_UNCERTAIN','Arrival is uncertain. Try a new reading or use counter pickup.')
     j.mode=counter?'counter':'walk';j.state='available';j.expires=Math.min(j.end,now+1800000);delete j.last
    }else fail(404,'NOT_FOUND','Unknown action.')
   }
   const changes=[write(this.key('journeys'),id,r,j)]
   if(action==='complete'){const due=await this.db.get('due',this.space+'|'+id);changes.push(write('due',this.space+'|'+id,due,{space:this.space,id,expires:j.expires}))}
   return [j,changes]
  })
 }
 async wallet(){const refs=await this.db.list(this.key('wallet#'+this.user));return Promise.all(refs.reverse().map(async r=>{await this.expire(r.sk);return (await this.owned(r.sk)).data}))}
 async token(id:string){await this.owned(id);await this.expire(id);return this.atomic(async()=>{
  const r=await this.owned(id),j=r.data;if(j.state!=='available'||j.expires<=this.now())fail(409,'REWARD_CLOSED','This coupon is no longer available.')
  const token=randomBytes(12).toString('hex').toUpperCase(),h=hash(token),expires=Math.min(this.now()+120000,j.expires)
  return [{token,expires},[write(this.key('journeys'),id,r,{...j,hash:h,tokenEnd:expires}),write(this.key('tokens'),h,undefined,{id,ttl:Math.ceil(expires/1000)})]]
 })}
}
export function customerView(j:Journey){const {user,hash,last,tokenEnd,...safe}=j;return {...safe,accuracy:last?.accuracy??null}}
