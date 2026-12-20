import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {dispatch} from '../services/api/http'
import {LocalStore} from '../services/api/store'
import {Engine,hash} from '../services/api/engine'
import {redeem,registerRestaurant,restaurantProfiles} from '../services/api/merchant'
test('demo headers cannot authenticate live calls or access another workspace',async()=>{const db=new LocalStore(),room=randomUUID()
 const req=(path:string,body?:any,other:string=room,actor?:string)=>dispatch(db,{path,actor,method:body?'POST':'GET',body:JSON.stringify(body),headers:{'x-demo-room':other,'x-demo-role':'merchant','idempotency-key':randomUUID()}})
 assert.equal((await req('/live/wallet')).statusCode,401);assert.equal((await req('/live/merchant/dashboard',undefined,room,'visitor')).statusCode,422)
 const j=JSON.parse((await req('/demo/journeys',{offer:'ember-1km',mode:'counter'})).body);assert.equal((await req('/demo/journeys/'+j.id,undefined,randomUUID())).statusCode,404)
 assert.equal((await req('/demo/journeys',{offer:'ember-1km',mode:'broken'})).statusCode,422)
 assert.equal((await req('/demo/journeys', {offer:'ember-1km',mode:'counter'},'bad')).statusCode,400)
})
test('CORS preflight does not require authentication or demo workspace headers',async()=>{for(const path of ['/demo/offers','/live/merchant/profile']){const response=await dispatch(new LocalStore(),{path,method:'OPTIONS',headers:{}});assert.equal(response.statusCode,204)}})
test('past-route history is publicly readable while live route remains administrator restricted',async()=>{const db=new LocalStore();assert.equal((await dispatch(db,{path:'/live/roads/past-routes',method:'GET',actor:'visitor',headers:{}})).statusCode,403);assert.equal((await dispatch(db,{path:'/live/roads/past-routes',method:'GET',actor:'admin',admin:true,headers:{}})).statusCode,200);assert.equal((await dispatch(db,{path:'/public/roads/past-routes',method:'GET',headers:{}})).statusCode,200);assert.equal((await dispatch(db,{path:'/public/wallet',method:'GET',headers:{}})).statusCode,404)})
test('restaurant signup supports multiple profiles per owner and lists all owned restaurants',async()=>{const db=new LocalStore(),user='restaurant-owner',e=new Engine(db,'live:restaurant-test',user),photo=`restaurants/${hash(user).slice(0,32)}/${randomUUID()}.png`
 const profile=await registerRestaurant(e,{name:'Garden Table',description:'Seasonal plant-forward plates',area:'Indiranagar',address:'12 Sample Road',hours:'08:00-20:00',lat:12.9717,lon:77.6412,stepFree:true,imageKey:photo,menuItems:[{name:'Herb Bowl',description:'Greens and grains',price:280,diet:['Vegan','Gluten-free'],allergens:''}]})
 assert.equal((await db.get('catalog#venues',profile.id))?.data.name,'Garden Table')
 assert.equal((await db.get('catalog#venues',profile.id))?.data.menuItems[0].diet.join(','),'Vegan,Gluten-free')
 assert.equal((await db.get('members#'+profile.id,user))?.data.approved,true)
 assert.ok((await e.offers()).some(offer=>offer.venue===profile.id))
 assert.equal(await db.commit([{pk:'merchant#'+user,sk:'profile',before:0,data:{venue:profile.id}}]),true)
 const another=await registerRestaurant(e,{name:'Another Place',description:'Description',area:'Koramangala',address:'15 Sample Road',hours:'08:00-20:00',lat:12.9717,lon:77.6412,stepFree:true,imageKey:photo,menuItems:[{name:'Green Bowl',description:'',price:100,diet:[],allergens:''}]})
 assert.notEqual(another.id,profile.id);assert.equal((await db.get('members#'+another.id,user))?.data.approved,true)
 const listed=await restaurantProfiles(e);assert.deepEqual(listed.map(v=>v.id).sort(),[profile.id,another.id].sort())
})
test('local demo restaurant signup saves a profile and exposes it to customers without photo storage',async()=>{const db=new LocalStore(),room=randomUUID(),headers={'x-demo-room':room,'x-demo-role':'merchant'}
 const body={name:'Local Test Kitchen',description:'Local preview restaurant',area:'Indiranagar',address:'12 Sample Road',hours:'08:00-20:00',lat:12.9717,lon:77.6412,stepFree:true,menuItems:[{name:'Herb Bowl',description:'Greens and grains',price:280,diet:['Vegan'],allergens:''}]}
 const signup=await dispatch(db,{path:'/demo/merchant/signup',method:'POST',headers,body:JSON.stringify(body)})
 assert.equal(signup.statusCode,200,signup.body);const profile=JSON.parse(signup.body)
 const owner=await dispatch(db,{path:'/demo/merchant/profile',method:'GET',headers})
 assert.equal(owner.statusCode,200);assert.deepEqual(JSON.parse(owner.body).profiles.map((v:{id:string})=>v.id),[profile.id])
 const venuesResponse=await dispatch(db,{path:'/demo/venues',method:'GET',headers})
 assert.ok(JSON.parse(venuesResponse.body).some((v:{id:string})=>v.id===profile.id))
 const offers=await dispatch(db,{path:'/demo/offers',method:'GET',headers})
 assert.ok(JSON.parse(offers.body).some((offer:{venue:string})=>offer.venue===profile.id))
})
test('restaurant owners can edit menu details and customers receive the updated menu and description',async()=>{const db=new LocalStore(),room=randomUUID(),headers={'x-demo-room':room,'x-demo-role':'merchant'},body={name:'Local Test Kitchen',description:'Fresh neighbourhood meals',area:'Indiranagar',address:'12 Sample Road',hours:'08:00-20:00',lat:12.9717,lon:77.6412,stepFree:true,menuItems:[{name:'Herb Bowl',description:'Greens and grains',price:280,diet:['Vegan'],allergens:''}]}
 const signup=await dispatch(db,{path:'/demo/merchant/signup',method:'POST',headers,body:JSON.stringify(body)}),profile=JSON.parse(signup.body),updated=await dispatch(db,{path:'/demo/merchant/menu',method:'POST',headers,body:JSON.stringify({venue:profile.id,menuItems:[{...profile.menuItems[0],name:'Roasted Herb Bowl',description:'Warm greens and grains',price:310,allergens:'Sesame',calories:420,proteinGrams:24,isHot:true}]})})
 assert.equal(updated.statusCode,200,updated.body);const venue=await dispatch(db,{path:'/demo/venue/'+profile.id,method:'GET',headers}),customer=JSON.parse(venue.body)
 assert.equal(customer.menuItems[0].name,'Roasted Herb Bowl');assert.equal(customer.menuItems[0].price,310);assert.equal(customer.menuItems[0].calories,420);assert.equal(customer.menuItems[0].proteinGrams,24);assert.equal(customer.menuItems[0].isHot,true);assert.equal(customer.description,'Fresh neighbourhood meals');assert.equal(customer.special,'Roasted Herb Bowl');assert.equal(customer.allergens,'Sesame')
})
test('clock expiry, poor fixes, duplicate samples, rotation and release of unused rewards',async()=>{const db=new LocalStore();let now=Date.now();const visitor=new Engine(db,'demo:test','guest',()=>now),merchant=new Engine(db,'demo:test','counter',()=>now)
 const id=await visitor.reserve('ember-1km','walk','r');await visitor.change(id,'start',{});const good={lat:12.9717,lon:77.6412,time:now,accuracy:8}
 await visitor.change(id,'samples',[{...good,accuracy:200}]);await assert.rejects(visitor.change(id,'complete',null),/quota/i)
 await visitor.change(id,'samples',[good,good]);assert.equal((await visitor.raw(id)).data.distance,0);await assert.rejects(visitor.change(id,'complete',null),/quota/i);await visitor.change(id,'simulate',null);assert.equal((await visitor.change(id,'complete',null)).verification.status,'Not verified');assert.ok((await visitor.token(id)).token);now+=7200000
 await visitor.expire(id);assert.equal((await visitor.offer('ember-1km')).data.remaining,40);await assert.rejects(visitor.token(id))
})
test('route preview carries the selected coupon target and reports whether it is met',async()=>{const db=new LocalStore(),room=randomUUID(),headers={'x-demo-room':room,'x-demo-role':'customer'}
 const request=(from:{lat:number,lon:number})=>dispatch(db,{path:'/demo/routes/preview',method:'POST',body:JSON.stringify({venue:'ember',from,targetKm:4}),headers})
 const long=JSON.parse((await request({lat:12.9677,lon:12.6372})).body);assert.equal(long.targetKm,4);assert.equal(long.meetsTarget,true)
 const short=JSON.parse((await request({lat:12.9717,lon:77.6412})).body);assert.equal(short.targetKm,4);assert.equal(short.meetsTarget,true)})

test('restaurant tracks preorders and only receives opted-in active locations',async()=>{
 const db=new LocalStore(),room=randomUUID()
 const req=async(path:string,body?:object,merchant=false)=>{
  const r=await dispatch(db,{path:'/demo'+path,method:body?'POST':'GET',query:{venue:'ember'},headers:{'x-demo-room':room,'x-demo-role':merchant?'merchant':'customer','idempotency-key':randomUUID()},body:JSON.stringify(body)})
  assert.equal(r.statusCode,200,r.body);return JSON.parse(r.body)
 }
 const {id}=await req('/journeys',{offer:'ember-1km',mode:'walk',preorderItems:[{id:'ember-special',quantity:1}]})
 const order=async()=>(await req('/merchant/orders',undefined,true))[0]
 await req('/journeys/'+id+'/simulate',{});assert.equal((await order()).location,null);assert.equal((await req('/journeys/'+id)).state,'active');assert.equal((await db.get('demo:'+room+'#journeys',id))?.data.simulated,true)
 await req('/journeys/'+id+'/sharing',{share:true});assert.ok((await order()).location)
 await req('/merchant/orders',{venue:'ember',id,status:'Preparing'},true);assert.equal((await order()).order.status,'Preparing')
 await req('/journeys/'+id+'/sharing',{share:false});assert.equal((await order()).location,null)
 assert.equal((await req('/leaderboard'))[0].distance,1000) // demo journey reports retain the prototype simulated distance
})

test('daily stock rolls over at midnight in Bengaluru without refunding yesterday twice',async()=>{
 let now=Date.UTC(2026,11,17,18,25)
 const e=new Engine(new LocalStore(),'demo:stock','guest',()=>now)
 const yesterday=await e.reserve('ember-1km','counter','one')
 assert.equal((await e.offer('ember-1km')).data.remaining,39)
 now+=600000
 assert.equal((await e.offer('ember-1km')).data.remaining,40)
 const second=new Engine(e.db,e.space,'second',()=>now)
 await second.reserve('ember-1km','counter','two')
 await e.release(yesterday,'cancelled')
 assert.equal((await e.offer('ember-1km')).data.remaining,39)
})
