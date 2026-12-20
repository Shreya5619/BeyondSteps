import {useCallback,useEffect,useState} from 'react'
import {UserManager,WebStorageStateStore} from 'oidc-client-ts'
declare global {interface Window {FROST?:{api:string,issuer:string,client:string,domain:string,mapKey?:string,mapRegion?:string}}}
const config=window.FROST
export const auth=config?new UserManager({authority:config.issuer,client_id:config.client,redirect_uri:location.origin+'/callback',post_logout_redirect_uri:location.origin+'/',response_type:'code',scope:'openid email',userStore:new WebStorageStateStore({store:sessionStorage}),metadata:{issuer:config.issuer,authorization_endpoint:config.domain+'/oauth2/authorize',token_endpoint:config.domain+'/oauth2/token',userinfo_endpoint:config.domain+'/oauth2/userInfo',jwks_uri:config.issuer+'/.well-known/jwks.json'}}):undefined
const shared=new URLSearchParams(location.hash.slice(1)).get('room')
if(shared&&/^[0-9a-f-]{36}$/i.test(shared)){sessionStorage.setItem('room',shared);sessionStorage.setItem('mode','demo');history.replaceState(null,'',location.pathname+location.search)}
if(!sessionStorage.getItem('room'))sessionStorage.setItem('room',localStorage.getItem('defaultRoom')??crypto.randomUUID())
if(!localStorage.getItem('defaultRoom'))localStorage.setItem('defaultRoom',sessionStorage.getItem('room')!)
export const room=sessionStorage.getItem('room')!
export const demo=!auth||sessionStorage.getItem('mode')!=='live'
export async function api<T=any>(path:string,body?:unknown,requestId?:string,method?:string):Promise<T>{
 const headers:Record<string,string>={'Content-Type':'application/json'}
 const adminPage=location.pathname.startsWith('/admin')
 const publicPastRoutes=path==='/roads/past-routes'
 const useDemoApi=demo&&!publicPastRoutes
 if(useDemoApi){headers['x-demo-room']=room;headers['x-demo-role']=adminPage?'admin':location.pathname.startsWith('/merchant')?'merchant':'customer'}
 else if(!publicPastRoutes){const u=await auth!.getUser();if(!u||u.expired)throw Error('Sign in again from Profile.');headers.Authorization='Bearer '+u.access_token}
 if(requestId)headers['idempotency-key']=requestId
 const scope=publicPastRoutes?'public':useDemoApi?'demo':'live'
 const r=await fetch((config?.api??'/api')+'/'+scope+path,{method:method??(body===undefined?'GET':'POST'),headers,body:body===undefined?undefined:JSON.stringify(body)})
 if(!r.ok){const error=await r.json().catch(()=>({}));throw Error(error.message??'Service unavailable. Try again.')}return r.json()
}
export function useData<T=any>(path:string|null){const [value,set]=useState<T>(),[error,setError]=useState(''),[version,bump]=useState(0)
 const reload=useCallback(()=>bump(n=>n+1),[])
 useEffect(()=>{let current=true;set(undefined);setError('');if(!path)return()=>{current=false};api<T>(path).then(x=>{if(current)set(x)}).catch(e=>{if(current)setError(e.message)});return()=>{current=false}},[path,version]);return {value,error,reload,set}}
export function useAction(){const [busy,setBusy]=useState(false),[error,setError]=useState('');async function run(fn:()=>Promise<void>){setBusy(true);setError('');try{await fn()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}return {busy,error,run}}

