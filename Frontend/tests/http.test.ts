import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {dispatch} from '../services/api/http'
import {LocalStore} from '../services/api/store'
import {Engine} from '../services/api/engine'
import {redeem} from '../services/api/merchant'
test('demo headers cannot authenticate live calls or access another workspace',async()=>{const db=new LocalStore(),room=randomUUID()
 const req=(path:string,body?:any,other:string=room,actor?:string)=>dispatch(db,{path,actor,method:body?'POST':'GET',body:JSON.stringify(body),headers:{'x-demo-room':other,'x-demo-role':'merchant','idempotency-key':randomUUID()}})
 assert.equal((await req('/live/wallet')).statusCode,401);assert.equal((await req('/live/merchant/dashboard',undefined,room,'visitor')).statusCode,422)
 const j=JSON.parse((await req('/demo/journeys',{offer:'ember-1km',mode:'counter'})).body);assert.equal((await req('/demo/journeys/'+j.id,undefined,randomUUID())).statusCode,404)
 assert.equal((await req('/demo/journeys',{offer:'ember-1km',mode:'broken'})).statusCode,422)
 assert.equal((await req('/demo/journeys', {offer:'ember-1km',mode:'counter'},'bad')).statusCode,400)
})
test('clock expiry, poor fixes, duplicate samples, rotation and release of unused rewards',async()=>{const db=new LocalStore();let now=Date.now();const visitor=new Engine(db,'demo:test','guest',()=>now),merchant=new Engine(db,'demo:test','counter',()=>now)
 const id=await visitor.reserve('ember-1km','walk','r');await visitor.change(id,'start',{});const good={lat:12.9717,lon:77.6412,time:now,accuracy:8}
 await visitor.change(id,'samples',[{...good,accuracy:200}]);await assert.rejects(visitor.change(id,'complete',null))
 await visitor.change(id,'samples',[good,good]);assert.equal((await visitor.raw(id)).data.distance,0);await visitor.change(id,'complete',null);const t=await visitor.token(id);now+=120001;await assert.rejects(redeem(merchant,'ember',t.token,true));now+=1800000
 await visitor.expire(id);assert.equal((await visitor.offer('ember-1km')).data.remaining,40);await assert.rejects(visitor.token(id))
})
test('route preview carries the selected coupon target and reports whether it is met',async()=>{const db=new LocalStore(),room=randomUUID(),headers={'x-demo-room':room,'x-demo-role':'customer'}
 const request=(from:{lat:number,lon:number})=>dispatch(db,{path:'/demo/routes/preview',method:'POST',body:JSON.stringify({venue:'ember',from,targetKm:4}),headers})
 const long=JSON.parse((await request({lat:12.9677,lon:12.6372})).body);assert.equal(long.targetKm,4);assert.equal(long.meetsTarget,true)
 const short=JSON.parse((await request({lat:12.9717,lon:77.6412})).body);assert.equal(short.targetKm,4);assert.equal(short.meetsTarget,false)})
