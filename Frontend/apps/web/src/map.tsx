import {useEffect,useRef} from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {useNavigate} from 'react-router-dom'
import type {VenueRecord} from '../../../packages/contracts/catalog'
export default function Atlas({items,line,position}:{items:readonly VenueRecord[],line?:number[][],position?:{lat:number,lon:number}}){
 const el=useRef<HTMLDivElement>(null),map=useRef<L.Map>(),marker=useRef<L.Marker>(),nav=useNavigate()
 useEffect(()=>{
  if(!el.current)return
  const m=L.map(el.current).setView([12.9717,77.6412],13);map.current=m
  // The public OSM tile endpoint rejects some browser/demo origins with 403.
  // Carto's public basemap is compatible with Leaflet and does not require a key.
  const cartoKey=import.meta.env.VITE_CARTO_API_KEY as string|undefined
  const cartoUrl='https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'+(cartoKey?'?key='+encodeURIComponent(cartoKey):'')
  const fallbackUrl='https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
  let tiles=L.tileLayer(cartoKey?cartoUrl:fallbackUrl,{
   subdomains:'abcd',
   maxZoom:20,
   attribution:'&copy; OpenStreetMap contributors &copy; CARTO'
  }).addTo(m)
  let fallbackUsed=false
  tiles.on('tileerror',()=>{
   if(!fallbackUsed&&cartoKey){
    fallbackUsed=true
    tiles.remove()
    tiles=L.tileLayer(fallbackUrl,{maxZoom:19,attribution:'&copy; Esri'}).addTo(m)
    return
   }
   // Keep the map usable when a network policy blocks raster tiles entirely.
   const pane=m.getPane('tilePane')
   if(pane) pane.setAttribute('aria-label','Basemap unavailable; venue markers remain available')
  })
  const bounds=L.latLngBounds([])
  for(const v of items){const p=L.latLng(v.lat,v.lon);bounds.extend(p);L.marker(p,{icon:L.divIcon({className:'venue-pin',html:'<span></span>',iconSize:[22,22],iconAnchor:[11,11]})}).bindTooltip(v.name).on('click',()=>nav('/venue/'+v.id)).addTo(m)}
  if(line && line.length>=2){
   const coordinates=line.map(p=>[p[1],p[0]] as [number,number])
   const casing=L.polyline(coordinates,{color:'#ffffff',weight:10,opacity:.9,lineCap:'round',lineJoin:'round'}).addTo(m)
   const path=L.polyline(coordinates,{color:'#08739a',weight:6,opacity:1,lineCap:'round',lineJoin:'round'}).addTo(m)
   bounds.extend(path.getBounds());bounds.extend(casing.getBounds())
  }
  if(position)bounds.extend([position.lat,position.lon])
  if(bounds.isValid())m.fitBounds(bounds,{padding:[28,28],maxZoom:15})
  // Amplify can finish layout after Leaflet initializes. Recalculate the
  // viewport once the container has its final dimensions.
  requestAnimationFrame(()=>m.invalidateSize())
  return ()=>{m.remove();map.current=undefined;marker.current=undefined}
 },[items.map(v=>v.id).join(','),JSON.stringify(line),nav])
 useEffect(()=>{if(!map.current||!position)return;const p=L.latLng(position.lat,position.lon);if(marker.current)marker.current.setLatLng(p);else marker.current=L.marker(p,{icon:L.divIcon({className:'user-pin',html:'',iconSize:[18,18],iconAnchor:[9,9]})}).bindTooltip('Your location').addTo(map.current);const bounds=L.latLngBounds([p]);items.forEach(v=>bounds.extend([v.lat,v.lon]));line?.forEach(point=>bounds.extend([point[1],point[0]]));if(bounds.isValid())map.current.fitBounds(bounds,{padding:[28,28],maxZoom:15})},[position,items.map(v=>v.id).join(','),JSON.stringify(line)])
 return <div className="atlas" aria-label="Neighbourhood map" ref={el}/>
}
