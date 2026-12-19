import {useEffect,useState} from 'react'
import {api,demo} from './client'

export const supportsPush=()=>window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window
export async function disableNotifications(){
 if(!supportsPush())return
 const registration=await navigator.serviceWorker.getRegistration('/'),subscription=await registration?.pushManager.getSubscription()
 if(subscription){await api('/notifications/unsubscribe',{endpoint:subscription.endpoint});await subscription.unsubscribe()}
 for(const notification of await registration?.getNotifications()??[])notification.close()
}
export function NotificationSettings(){
 const [config,setConfig]=useState<{enabled:boolean;publicKey:string}>(),[registration,setRegistration]=useState<ServiceWorkerRegistration>(),
  [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[ready,setReady]=useState(false)
 const supported=supportsPush()
 useEffect(()=>{
  if(demo||!supported)return
  let active=true
  Promise.all([api('/notifications/config'),navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready)]).then(async([c,r])=>{
   const subscription=await r.pushManager.getSubscription()
   const status=subscription?await api('/notifications/status',{endpoint:subscription.endpoint}):{subscribed:false}
   if(active){setConfig(c);setRegistration(r);setEnabled(status.subscribed&&Notification.permission==='granted');setReady(true)}
  }).catch(e=>{if(active)setMessage(e.message)})
  return()=>{active=false}
 },[supported])
 async function enable(){
  if(!registration||!config?.enabled)return
  setBusy(true);setMessage('')
  try{
   // Permission must be requested directly from the user's click, never on page load.
   const permission=await Notification.requestPermission()
   if(permission!=='granted')throw Error('Notifications are blocked. Allow them in your browser’s site settings to enable reminders.')
   const key=Uint8Array.from(atob(config.publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
   const subscription=await registration.pushManager.getSubscription()??await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})
   await api('/notifications/subscribe',subscription.toJSON())
   setEnabled(true);setMessage('Notifications enabled for this browser.')
  }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}
 }
 return <section className="slab" aria-label="Browser notifications">
  <h2>Walking notifications</h2>
  <p>Get journey progress and reward reminders on this device, even when you are not viewing the app.</p>
  <p>Progress shows the last synced distance. Keep the journey page open to track your walk; your browser may pause GPS when the screen locks or the app is in the background.</p>
  {demo?<p>Sign in to enable notifications. Demo journeys do not send push messages.</p>:!supported?<p>This browser does not support push here. On iPhone or iPad, add BeyondSteps to your Home Screen and open it from there. Notifications require HTTPS.</p>:<>
   <p>{enabled?'Enabled on this browser':config&&!config.enabled?'Notifications will be available once the server is configured.':'Receive notifications only after you choose to enable them.'}</p>
   <button disabled={busy||!ready||(!enabled&&!config?.enabled)} onClick={enabled?async()=>{setBusy(true);setMessage('');try{await disableNotifications();setEnabled(false);setMessage('Notifications disabled on this browser.')}catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}:enable}>{busy?'Updating…':enabled?'Disable notifications':'Enable notifications'}</button>
  </>}
  {message&&<p role="status">{message}</p>}
 </section>
}
