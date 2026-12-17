import test from 'node:test'
import assert from 'node:assert/strict'
import {Engine} from '../services/api/engine'
import {redeem,dashboard,publish} from '../services/api/merchant'
import {LocalStore} from '../services/api/store'
test('counter preview, venue isolation, rotation, one redemption and accurate analytics',async()=>{
 const db=new LocalStore(),e=new Engine(db,'demo:test','guest'),m=new Engine(db,'demo:test','counter')
 const id=await e.reserve('ember-1km','counter','r');await e.change(id,'complete','counter');const old=await e.token(id),t=await e.token(id)
 await assert.rejects(redeem(m,'ember',old.token,false));await assert.rejects(redeem(m,'rye',t.token,false));await assert.rejects(redeem(e,'ember',t.token,true));await assert.rejects(redeem(new Engine(db,'live','counter'),'ember',t.token,true))
 assert.equal((await redeem(m,'ember',t.token,false)).redeemed,false)
 const rs=await Promise.allSettled([redeem(m,'ember',t.token,true),redeem(m,'ember',t.token,true)]);assert.equal(rs.filter(r=>r.status==='fulfilled').length,1)
 const [o]=await dashboard(m,'ember');assert.equal(o.used,1);assert.equal(o.arrivals,0);assert.equal(o.reservations,1)
 await publish(m,{...o,status:'paused'});await assert.rejects(e.reserve('ember','counter','next'))
})
