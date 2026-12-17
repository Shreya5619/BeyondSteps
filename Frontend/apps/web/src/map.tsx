import {useEffect,useRef,useState} from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import {useNavigate} from 'react-router-dom'
import {type Venue} from '../../../packages/contracts/catalog'
export default function Atlas({items,line}:{items:readonly Venue[],line?:number[][]}){const el=useRef<HTMLDivElement>(null),nav=useNavigate(),[error,setError]=useState(false)
 useEffect(()=>{if(!el.current||!items.length)return;let map:maplibregl.Map
 try{map=new maplibregl.Map({container:el.current,center:[items[0].lon,items[0].lat],zoom:14,style:{version:8,sources:{osm:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}},layers:[{id:'base',type:'raster',source:'osm'}]}})}catch{setError(true);return}
 const bounds=new maplibregl.LngLatBounds();items.forEach(v=>{const p:[number,number]=[v.lon,v.lat];bounds.extend(p);const b=document.createElement('button');b.className='pin';b.textContent=v.name;b.onclick=()=>nav('/venue/'+v.id);new maplibregl.Marker({element:b}).setLngLat(p).addTo(map)})
 if(line){line.forEach(p=>bounds.extend([p[0],p[1]]));map.on('load',()=>{map.addSource('route',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:line}}});map.addLayer({id:'route',type:'line',source:'route',paint:{'line-color':'#08739a','line-width':5}})})}
 map.fitBounds(bounds,{padding:75,maxZoom:15,duration:0});map.addControl(new maplibregl.NavigationControl());return()=>map.remove()},[items.map(v=>v.id).join(','),JSON.stringify(line),nav])
 return <>{error&&<p>Map graphics unavailable. Venue details remain available below.</p>}<div className="atlas" aria-label="Neighbourhood map" ref={el}/></>}

