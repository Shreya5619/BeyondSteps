import {Leaderboard} from './leaderboard'
import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter,Routes,Route,Link,NavLink,useLocation} from 'react-router-dom'
import {Compass,MapPin,Wallet as WalletIcon,UserRound,Sun,Moon,Radio,House,Trophy} from 'lucide-react'
import '@fontsource-variable/plus-jakarta-sans/index.css'
import '@fontsource-variable/inter/index.css'
import {Home,Explore,Detail,Notice} from './discover'
import {Wallet,Reward,Journey,Profile} from './journey'
import {Merchant,RestaurantSignup} from './merchant'
import {auth,demo} from './client'
import './style.css'
import './landing.css'
function Callback(){const [error,set]=useState('');useEffect(()=>{if(!auth){set('Authentication is not configured.');return}const role=sessionStorage.getItem('authRole'),intent=sessionStorage.getItem('authIntent');auth.signinRedirectCallback().then(()=>{sessionStorage.setItem('mode','live');sessionStorage.removeItem('authRole');sessionStorage.removeItem('authIntent');location.replace(role==='restaurant'?(intent==='signup'?'/merchant/signup':'/merchant/dashboard'):'/explore')}).catch(e=>set(e.message))},[]);return <><h1>Completing sign-in</h1><Notice message={error}/></>}
function Demo(){return <section className="slab"><h1>BeyondSteps demo</h1><p>Explore fictional cafés, simulate a walk and redeem your coupon with the demo merchant. Both roles share one private demo workspace.</p><button className="warm" onClick={()=>{sessionStorage.setItem('mode','demo');location.assign('/explore')}}>Enter demo guide</button></section>}
function Shell(){const [light,setLight]=useState(localStorage.getItem('beyond-theme')!=='dark'),[online,setOnline]=useState(navigator.onLine),{pathname}=useLocation()
 useEffect(()=>{document.documentElement.dataset.theme=light?'light':'dark';localStorage.setItem('beyond-theme',light?'light':'dark')},[light])
 useEffect(()=>{window.scrollTo(0,0)},[pathname]);useEffect(()=>{const change=()=>setOnline(navigator.onLine);window.addEventListener('online',change);window.addEventListener('offline',change);return()=>{window.removeEventListener('online',change);window.removeEventListener('offline',change)}},[])
 if(pathname==='/')return <main className="landing"><Home/></main>
 return <><a className="skip" href="#content">Skip to content</a><header><div className="bar"><Link to="/" className="brand"><img width="34" height="34" src="/icon.svg" alt=""/>BeyondSteps</Link><nav aria-label="Main navigation">{(pathname==='/'?[]:pathname.startsWith('/merchant')?[['/','Switch role',House]]:[['/','Switch role',House],['/explore','Explore',Compass],['/wallet','Coupons',WalletIcon],['/leaderboard','Leaderboard',Trophy]]).map(([p,n,I])=>{const Icon=I as typeof Compass;return <NavLink end={p==='/'} key={String(p)} to={String(p)}><Icon/>{String(n)}</NavLink>})}</nav><div className="tools">{pathname!=='/'&&<Link className="demoTag" to="/demo"><i/>{demo?'Demo mode':'Demo guide'}</Link>}<button className="icon" aria-label={light?"Use dark theme":"Use light theme"} onClick={()=>setLight(!light)}>{light?<Moon/>:<Sun/>}</button>{pathname!=='/'&&!pathname.startsWith('/merchant')&&<Link className="icon" aria-label="Profile" to="/profile"><UserRound/></Link>}</div></div></header><main id="content" className="wrap" key={pathname}><div className="context"><span><MapPin/> Bengaluru, India</span><span><Radio/>{demo?'Demo restaurants':'Sample restaurants'}</span></div>{!online&&<Notice message="You are offline. Reconnect to update journeys and redeem coupons."/>}<Routes><Route path="/" element={<Home/>}/><Route path="/explore" element={<Explore/>}/><Route path="/venue/:id" element={<Detail/>}/><Route path="/journey/:id" element={<Journey/>}/><Route path="/reward/:id" element={<Reward/>}/><Route path="/leaderboard" element={<Leaderboard/>}/><Route path="/wallet" element={<Wallet/>}/><Route path="/profile" element={<Profile/>}/><Route path="/callback" element={<Callback/>}/><Route path="/merchant/signup" element={<RestaurantSignup/>}/><Route path="/merchant/*" element={<Merchant/>}/><Route path="/demo" element={<Demo/>}/><Route path="*" element={<><h1>Page not found</h1><Link to="/">Return home</Link></>}/></Routes></main><footer><img width="24" height="24" src="/icon.svg" alt=""/> BeyondSteps</footer></>}
createRoot(document.getElementById('root')!).render(<BrowserRouter><Shell/></BrowserRouter>)
if(import.meta.env.PROD&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})

