import React from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter,Routes,Route,Link,useParams} from 'react-router-dom'
import {venues} from '../../../packages/contracts/catalog'
function Discovery(){return <main><h1>Cold days. Warm destinations.</h1>{venues.map(v=><article key={v.id}><Link to={'/venue/'+v.id}>{v.name}</Link> · {v.special}</article>)}</main>}
function Detail(){const id=useParamsSafe();const v=venues.find(v=>v.id===id);return <main><Link to="/">Discover</Link><h1>{v?.name??'Unknown café'}</h1>{v?.special}</main>}
function useParamsSafe(){return useParams().id}
createRoot(document.getElementById('root')!).render(<BrowserRouter><Routes><Route path="/venue/:id" element={<Detail/>}/><Route path="*" element={<Discovery/>}/></Routes></BrowserRouter>)

