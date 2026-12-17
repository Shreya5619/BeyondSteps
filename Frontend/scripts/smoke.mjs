import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
export async function smoke(base){const room=randomUUID(),headers={'content-type':'application/json','x-demo-room':room,'idempotency-key':randomUUID()}
 const req=async(path,body,merchant=false)=>{const r=await fetch(base+'/demo'+path,{method:body?'POST':'GET',headers:{...headers,'x-demo-role':merchant?'merchant':'customer'},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()}}
 const must=async(...args)=>{const r=await req(...args);assert.equal(r.status,200,JSON.stringify(r.data));return r.data}
 const j=await must('/journeys',{offer:'ember-1km',mode:'counter'});await must('/journeys/'+j.id+'/complete',{mode:'counter'});const {token}=await must('/journeys/'+j.id+'/token',{})
 await must('/merchant/redeem/preview',{venue:'ember',token},true);await must('/merchant/redeem/confirm',{venue:'ember',token},true)
 const replay=await req('/merchant/redeem/confirm',{venue:'ember',token},true);assert.equal(replay.data.code,'ALREADY_REDEEMED')
 const denied=await fetch(base+'/live/wallet');assert.equal(denied.status,401);console.log('Hosted smoke passed: reserve, pickup, token, preview, redemption, replay and live authentication gate.')}

