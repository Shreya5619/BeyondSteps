import {useEffect,useRef} from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {useNavigate} from 'react-router-dom'
import type {VenueRecord} from '../../../packages/contracts/catalog'
export default function Atlas({items,line,position}:{items:readonly VenueRecord[],line?:number[][],position?:{lat:number,lon:number}}){
 const el=useRef<HTMLDivElement>(null),map=useRef<L.Map>(),marker=useRef<L.CircleMarker>(),nav=useNavigate()
 useEffect(()=>{
  if(!el.current)return
  const m=L.map(el.current).setView([12.9717,77.6412],13);map.current=m
  // The public OSM tile endpoint rejects some browser/demo origins with 403.
  // Carto's public basemap is compatible with Leaflet and does not require a key.
  const tiles=L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',{
   subdomains:'abcd',
   maxZoom:20,
   attribution:'&copy; OpenStreetMap contributors &copy; CARTO'
  }).addTo(m)
  tiles.on('tileerror',()=>{
   // Keep the map usable when a network policy blocks raster tiles entirely.
   const pane=m.getPane('tilePane')
   if(pane) pane.setAttribute('aria-label','Basemap unavailable; venue markers remain available')
  })
  const bounds=L.latLngBounds([])
  for(const v of items){const p=L.latLng(v.lat,v.lon);bounds.extend(p);L.circleMarker(p,{radius:9,fillOpacity:1}).bindTooltip(v.name).on('click',()=>nav('/venue/'+v.id)).addTo(m)}
  if(line?.length){const path=L.polyline(line.map(p=>[p[1],p[0]]),{color:'#08739a'}).addTo(m);bounds.extend(path.getBounds())}
  if(bounds.isValid())m.fitBounds(bounds,{padding:[28,28],maxZoom:15})
  // Amplify can finish layout after Leaflet initializes. Recalculate the
  // viewport once the container has its final dimensions.
  requestAnimationFrame(()=>m.invalidateSize())
  return ()=>{m.remove();map.current=undefined;marker.current=undefined}
 },[items.map(v=>v.id).join(','),JSON.stringify(line),nav])
 useEffect(()=>{if(!map.current||!position)return;const p=L.latLng(position.lat,position.lon);if(marker.current)marker.current.setLatLng(p);else marker.current=L.circleMarker(p,{color:'#cf542e',radius:7}).bindTooltip('Your location').addTo(map.current)},[position,items.map(v=>v.id).join(','),JSON.stringify(line)])
 return <div className="atlas" aria-label="Neighbourhood map" ref={el}/>
}
