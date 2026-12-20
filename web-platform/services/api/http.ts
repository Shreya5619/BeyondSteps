import {recommend} from './recommendations'
import {askProjectDocs} from './project-assistant'
import {cancelWatchPair,createWatchPair,disconnectWatch,revokeWatchTokens,watchRequest} from './watch'
import {feedback,intelligence,pastRoutes} from './roads'
import {z} from 'zod'
import {randomUUID} from 'node:crypto'
import {Engine,Problem,customerView,hash,fail,fixSchema,write} from './engine'
import {member,publish,redeem,dashboard,venueId,registerRestaurant,restaurantProfiles,updateRestaurant,updateRestaurantMenu,deleteRestaurant} from './merchant'
import {conditions,route} from './providers'
import {venues,menuForVenue,initialOffers,type VenueRecord} from '../../packages/contracts/catalog'
import {CloudStore,type Store} from './store'
import {signedPhotoUrl,uploadRestaurantPhoto} from './photos'
import {runNotifications} from './notifications'
import {managePush,notifyJourney,orderStatusMessage,deliverPush,pushConfig} from './push'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const routeEvidencePath=process.env.LAMBDA_TASK_ROOT?join(process.env.LAMBDA_TASK_ROOT,'route-evidence.png'):join(process.cwd(),'services/api/route-evidence.png')
let routeEvidenceImage:string|undefined
function getRouteEvidenceImage(){return routeEvidenceImage??='data:image/png;base64,'+readFileSync(routeEvidencePath).toString('base64')}
export type RequestInfo={path:string,method:string,headers:Record<string,string|undefined>,body?:string,actor?:string,admin?:boolean,query?:Record<string,string|undefined>,sourceIp?:string}
async function presentVenue(e:Engine,v:VenueRecord){if(e.space.startsWith("demo:")&&v.id.startsWith("restaurant-"))v={...v,imageUrl:(await e.db.get(e.key("photos"),v.id))?.data.url};const withMenu={...v,menuItems:menuForVenue(v)};return v.imageKey?{...withMenu,imageUrl:await signedPhotoUrl(v.imageKey)}:withMenu}
export async function dispatch(db:Store,req:RequestInfo){const requestId=randomUUID()
 try{if(req.method==='OPTIONS')return {statusCode:204,body:''}
 const [,scope,...parts]=req.path.split('/');let path='/'+parts.join('/');const demo=scope==='demo',publicRead=scope==='public',watchApi=scope==='watch';if(watchApi)path='/watch'+path
 if(!demo&&scope!=='live'&&scope!=='public'&&scope!=='watch')fail(404,'NOT_FOUND','Unknown API.')
 if(publicRead&&(path!=='/roads/past-routes'||req.method!=='GET'))fail(404,'NOT_FOUND','Unknown API.')
 const room=req.headers['x-demo-room'];if(demo&&!z.string().uuid().safeParse(room).success)fail(400,'ROOM_REQUIRED','Open a demo workspace first.')
 const method=req.method
 if((req.body?.length??0)>(path.endsWith('/feedback')?115000:path==='/merchant/photo'?7000000:demo&&path==='/merchant/signup'?196000:16000))fail(413,'TOO_LARGE','Request too large.')
 let input:any={};if(req.body){try{input=JSON.parse(req.body)}catch{fail(400,'BAD_JSON','Invalid JSON.')}if(!input||typeof input!=='object'||Array.isArray(input))fail(422,'BAD_INPUT','Expected a JSON object.')}
 if(watchApi){const result=await watchRequest(db,method,path,req.headers.authorization??req.headers.Authorization,input,req.sourceIp??'unknown');return {statusCode:200,body:JSON.stringify(result)}}
 const actor=publicRead?'public':demo?(req.headers['x-demo-role']==='merchant'?'counter':'guest'):req.actor
 if(!actor)fail(401,'SIGN_IN','Sign in to continue.')
 const e=new Engine(db,demo?'demo:'+room:'live',actor)
 const q=req.query??{},pieces=path.split('/'),id=pieces[2],action=pieces[3];let result:unknown
 if(path==='/notifications/config'&&method==='GET')result=demo?{enabled:false,publicKey:''}:pushConfig()
 else if(pieces[1]==='notifications'&&method==='POST')result=await managePush(e,id,input)
 else if((path==='/roads'||path==='/merchant/roads')&&method==='GET')result=await intelligence(e)
 else if(path==='/assistant/recommendations'&&method==='POST')result=await recommend(e,input)
 else if(path==='/admin/assistant'&&method==='POST'){result=await askProjectDocs(input)}
 else if(path==='/admin/route-evidence'&&method==='GET'){
   if(!req.admin)fail(403,'ADMIN_REQUIRED','Administrator access is required to view submitted route evidence.')
   const journey=(await e.raw('7d84eba2-0440-42fd-857d-595c0f2a75a4')).data as any
   result=[{id:journey.id,title:'Walk to Bengaluru Burrito',venue:'Bengaluru Burrito',distance:journey.distance,evidenceOnly:true,evidenceLabel:'Walker-submitted route and speed details',image:getRouteEvidenceImage(),userScore:journey.userScore,userScoreBreakdown:journey.userScoreBreakdown??[],userProvidedCoordinates:journey.userProvidedCoordinates??[],userProvidedAverageSpeedKmh:journey.userProvidedAverageSpeedKmh,userProvidedPeakSpeedKmh:journey.userProvidedPeakSpeedKmh}]
 }
 else if(path==='/roads/past-routes'&&method==='GET'){result=await pastRoutes(e)}
 else if((path==='/roads/photo'||path==='/merchant/roads/photo')&&method==='GET')result=(await db.get(e.key('roadPhotos#'+hash(e.space+":"+e.user)),z.string().uuid().parse(q.id)))?.data??{}
 else if(path==='/venues'&&method==='GET'){const rows=await db.list('catalog#venues'),byId=new Map(rows.map(r=>[r.sk,r])),currentIds=new Set(venues.map(v=>v.id)),retired=new Set(['rye','kettle']),changes:any[]=[];for(const v of venues){const row=byId.get(v.id);if(!row||JSON.stringify(row.data)!==JSON.stringify(v))changes.push(write('catalog#venues',v.id,row,v))}for(const id of retired){const row=byId.get(id);if(row)changes.push(write('catalog#venues',id,row))}if(changes.length&&!await db.commit(changes))fail(409,'CATALOG_BUSY','Restaurant catalog is updating. Reload and try again.');const offerRows=await db.list(e.key('offers')),offersById=new Map(offerRows.map(r=>[r.sk,r]));const offerChanges:any[]=[];for(const v of venues)for(const offer of initialOffers(v)){const row=offersById.get(offer.id);if(row){const stored=row.data as typeof offer;if(stored.title!==offer.title||stored.venue!==offer.venue)offerChanges.push(write(e.key('offers'),offer.id,row,{...stored,title:offer.title,venue:offer.venue,terms:offer.terms}))}}for(const row of offerRows){const stored=row.data as {venue?:string};if(retired.has(stored.venue??''))offerChanges.push(write(e.key('offers'),row.sk,row))}if(offerChanges.length&&!await db.commit(offerChanges))fail(409,'CATALOG_BUSY','Restaurant offers are updating. Reload and try again.');const records=await db.list('catalog#venues');result=await Promise.all(records.map(r=>r.data as VenueRecord).filter(v=>currentIds.has(v.id)||v.id.startsWith('restaurant-')).filter(v=>!q.area||v.area===q.area).map(v=>presentVenue(e,v)))}
 else if(path==='/leaderboard/weekly'&&method==='GET'){
   const day=86400000,local=new Date(e.now()+19800000)
   local.setUTCHours(0,0,0,0)
   const start=local.getTime()-19800000-((local.getUTCDay()+6)%7)*day
   const totals=new Map<string,number>()
   for(const {data:j} of await db.list(e.key('journeys'))){
     if(j.completedAt>=start&&j.completedAt<start+7*day&&j.distance>0)
       totals.set(j.user,(totals.get(j.user)??0)+j.distance)
   }
   const rows=[...totals].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))
   const rank=rows.findIndex(([user])=>user===actor)+1
   result={start,rank,distance:totals.get(actor)??0,leaders:rows.slice(0,10).map(([user,distance])=>({
     name:user===actor?'You':'Walker '+hash(user).slice(0,6),distance
   }))}
 }
 else if(path==='/leaderboard'&&method==='GET'){const totals=new Map<string,number>();for(const {data:j} of await db.list(e.key('journeys')))if(j.distance>0)totals.set(j.user,(totals.get(j.user)??0)+j.distance);result=[...totals].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([user,distance])=>({name:user===actor?'You':'Walker '+hash(user).slice(0,6),distance}))}
 else if(path==='/offers'&&method==='GET')result=(await e.offers()).filter(o=>o.status==='active'&&o.end>e.now()&&o.start<=e.now()&&o.remaining>0)
 else if(path==='/conditions'&&method==='GET')result=await conditions(e,q.area??'Indiranagar')
 else if(path==='/routes/preview'&&method==='POST')result=await route(e,venueId.parse(input.venue),fixSchema.pick({lat:true,lon:true}).parse(input.from),z.number().min(0).max(4).optional().parse(input.targetKm),z.string().max(128).optional().parse(input.avoidSegment),z.boolean().optional().parse(input.preferShortest)??false)
 else if(path==='/journeys'&&method==='POST')result={id:await e.reserve(z.string().max(80).parse(input.offer),z.enum(['walk','counter']).parse(input.mode??'walk'),z.string().uuid().parse(req.headers['idempotency-key']),z.object({preorder:z.boolean().optional(),share:z.boolean().optional(),preorderItems:z.array(z.object({id:z.string().max(100),quantity:z.number().int().min(1).max(20)})).max(20).optional()}).parse(input))}
 else if(pieces[1]==='journeys'&&id){await e.owned(id);await e.expire(id)
 if(method==='GET'&&!action)result=customerView((await e.owned(id)).data)
 else if(method==='POST'&&action==='watch'&&pieces[4]==='pair-code'){if(demo)fail(403,'LIVE_ONLY','Smartwatch pairing is available for signed-in journeys.');result=await createWatchPair(e,db,{journeyId:id})}
 else if(method==='POST'&&action==='watch'&&pieces[4]==='disconnect'){if(demo)fail(403,'LIVE_ONLY','Smartwatch pairing is available for signed-in journeys.');result=await disconnectWatch(e,db,id)}
 else if(method==='POST'&&action==='watch'&&pieces[4]==='pair-cancel'){if(demo)fail(403,'LIVE_ONLY','Smartwatch pairing is available for signed-in journeys.');result=await cancelWatchPair(e,db,id)}
 else if(method==='POST'&&action==='cancel'){await e.release(id,'cancelled');result={ok:true}}
 else if(method==='POST'&&action==='retry')result=customerView(await e.change(id,'retry',input))
 else if(method==='POST'&&action==='delete')result=await e.deleteCoupon(id)
 else if(method==='POST'&&action==='feedback')result=await feedback(e,id,input,true)
 else if(method==='POST'&&action==='token')result=await e.token(id)
 else if(method==='POST'&&['start','simulate','navigation'].includes(action))result=customerView(await e.change(id,action,input))
 else if(method==='POST'&&action==='preorder')result=customerView(await e.preorder(id,z.array(z.object({id:z.string().max(100),quantity:z.number().int().min(1).max(20)})).max(20).parse(input.items)))
 else if(method==='POST'&&action)result=customerView(await e.change(id,action,action==='samples'?input.samples:action==='sharing'?input.share:action==='complete'?input:input.mode))
 else fail(404,'NOT_FOUND','Unknown journey action.')}
 else if(path==='/wallet'&&method==='GET')result=(await e.wallet()).map(customerView)
 else if(path==='/merchant/request'&&method==='POST'){
 const venue=venueId.parse(input.venue),pk='membership-requests#'+venue
 if(!venues.some(v=>v.id===venue)&&!await db.get('catalog#venues',venue))fail(404,'VENUE_NOT_FOUND','Unknown restaurant.')
 if(demo)fail(400,'DEMO_MEMBER','The demo counter already has access.')
 const row=await db.get(pk,actor)
 if(!row&&!await db.commit([write(pk,actor,undefined,{requestedAt:e.now(),status:'pending'})]))fail(409,'BUSY','Reload to check your request.')
 result={status:'pending'}
 }
 else if(path==='/merchant/photo'&&method==='POST'){if(demo)fail(401,'SIGN_IN','Sign in as a restaurant to upload an image.');result=await uploadRestaurantPhoto(actor,input)}
 else if(path==='/merchant/signup'&&method==='POST')result=await registerRestaurant(e,input)
 else if(path==='/merchant/profile'&&method==='GET'){result={profiles:await Promise.all((await restaurantProfiles(e)).map(v=>presentVenue(e,v)))}}
 else if(pieces[1]==='merchant'){const venue=venueId.parse(input.venue??q.venue);await member(e,venue)
 if(path==='/merchant/dashboard'&&method==='GET')result=await dashboard(e,venue)
 else if(path==='/merchant/orders'&&method==='GET'){const refs=await db.list(e.key('visits#'+venue));const list=await Promise.all(refs.map(async r=>{await e.expire(r.sk);return (await e.raw(r.sk)).data}));result=await Promise.all(list.filter(j=>(j.order&&q.shared!=='true')||(j.share&&['active','available'].includes(j.state)&&!j.arrivedAt)).sort((a,b)=>b.created-a.created).map(async j=>{const location=['active','available'].includes(j.state)&&!j.arrivedAt&&j.share&&j.last?{lat:j.last.lat,lon:j.last.lon,time:j.last.time}:null;const progress=location?await route(e,venue,{lat:location.lat,lon:location.lon}):null;const eta=progress?(progress as any).durationSeconds??progress.distance/1.33:null;return {id:j.id,order:j.order?{...j.order,preorderDiscountPercent:j.preorderDiscountPercent??0}:undefined,state:j.state,location,locationShared:['active','available'].includes(j.state)&&!j.arrivedAt&&!!j.share,route:progress,etaMinutes:eta?Math.max(1,Math.ceil(eta/60)):null}}))}
 else if(path==='/merchant/orders'&&method==='POST'){const status=z.enum(['Preparing','Ready','Collected']).parse(input.status),orderId=z.string().uuid().parse(input.id);result=await e.atomic(async()=>{const r=await e.raw(orderId),j=r.data;if(j.venue!==venue||!j.order)fail(404,'ORDER','Order unavailable.');if(['cancelled','expired'].includes(j.state)||j.expires<=e.now()&&j.state!=='used')fail(409,'CLOSED','Order closed.');if(j.order.status===status)return [true,[]];if(({Preparing:'Placed',Ready:'Preparing',Collected:'Ready'})[status]!==j.order.status)fail(409,'STATUS','Refresh the order before updating.');return [true,[write(r.pk,r.sk,r,{...j,order:{...j.order,status}})]]});if(!demo){const row=await e.raw(orderId),j=row.data;try{await deliverPush(db,j.user,orderStatusMessage(j,status,e.now()),`order:${orderId}:${status}`,e.now())}catch{console.warn('Order status notification pending; scheduled retry is not configured for order updates.')}}}
 else if(path==='/merchant/offers'&&method==='POST')result=await publish(e,input)
 else if(path==='/merchant/offers/archive'&&method==='POST'){
 const id=z.string().max(80).parse(input.id);const current=await e.offer(id)
 if(current.data.venue!==venue)fail(403,'WRONG_VENUE','This campaign belongs to another venue.')
 result=await publish(e,{...current.data,status:'paused',end:Math.max(current.data.start+1,Math.min(current.data.end,e.now()))})
 }
 else if(path==='/merchant/profile'&&method==='POST')result=await updateRestaurant(e,{...input,venue})
 else if(path==='/merchant/menu'&&method==='POST')result=await updateRestaurantMenu(e,{...input,venue})
 else if(path==='/merchant/profile/delete'&&method==='POST')result=await deleteRestaurant(e,venue)
 else if(path==='/merchant/settings'){const pk=e.key('settings'),row=await db.get(pk,venue),profile=venues.find(v=>v.id===venue)??(await db.get('catalog#venues',venue))?.data;if(method==='GET')result=row?.data??{hours:profile?.hours??'08:00–20:00',access:profile?.stepFree?'Step-free entrance':'Entrance has a step'}
 else if(method==='POST'){const data=z.object({hours:z.string().trim().min(2).max(100),access:z.string().trim().min(2).max(160)}).parse(input);if(!await db.commit([write(pk,venue,row,data)]))fail(409,'BUSY','Settings changed. Reload and retry.');result=data}else fail(405,'METHOD','Unknown method.')}
 else if(method==='POST'&&pieces[2]==='redeem'&&['preview','confirm'].includes(action))result=await redeem(e,venue,z.string().parse(input.token),action==='confirm')
 else fail(404,'NOT_FOUND','Unknown merchant action.')}
 else if(pieces[1]==='venue'&&method==='GET'){const v=venues.find(v=>v.id===id)??(await db.get('catalog#venues',id))?.data;if(!v)fail(404,'NOT_FOUND','Unknown venue.');result=await presentVenue(e,{...v,...(await db.get(e.key('settings'),id))?.data})}
 else fail(404,'NOT_FOUND','Unknown endpoint.')
 if(pieces[1]==='journeys'&&id&&method==='POST'&&['start','samples','complete','cancel','erase','delete','simulate','simulate-arrival'].includes(action)){
  if(['complete','cancel','simulate-arrival'].includes(action)&&!demo)await revokeWatchTokens(db,e.space,id,e.now())
  try{await notifyJourney(e,id)}catch{console.warn('Journey notification pending; scheduled retry will use the latest state.')}
 }
 return {statusCode:200,body:JSON.stringify(result)}
 }catch(err){const problem=err instanceof Problem?err:err instanceof z.ZodError?new Problem(422,'INVALID_INPUT',err.issues[0].message):new Problem(500,'INTERNAL','The service could not complete this request.')
 return {statusCode:problem.status,body:JSON.stringify({message:problem.message,code:problem.code,requestId})}}}
export async function handler(event:any){const db=new CloudStore(process.env.TABLE!)
 if(event.source==='aws.events'){const kind=['coupon-check','engagement','campaign'].includes(event['detail-type'])?event['detail-type']:'expiry';await sweep(db);await Promise.all([runNotifications(db,kind),...['Indiranagar','Koramangala'].map(area=>conditions(new Engine(db,'live','worker'),area))]);return}
 const claims=event.requestContext.authorizer?.jwt?.claims??{},groups=claims['cognito:groups'];const res=await dispatch(db,{path:event.rawPath,method:event.requestContext.http.method,actor:claims.sub,admin:Array.isArray(groups)&&groups.includes('beyondsteps-admins'),headers:event.headers??{},body:event.body,query:event.queryStringParameters,sourceIp:event.requestContext.http.sourceIp});return {...res,headers:{'content-type':'application/json','cache-control':'no-store'}}}
export async function sweep(db:Store){for(const r of await db.list('due'))if(r.data.expires<=Date.now())await new Engine(db,r.data.space,'worker').expire(r.data.id)}
