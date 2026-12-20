export type MapCoordinates={lat:number,lon:number}

function coordinatePair(value:string):MapCoordinates|undefined{
 const match=value.match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/)
 if(!match)return
 const lat=Number(match[1]),lon=Number(match[2])
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat < -90||lat > 90||lon < -180||lon > 180)return
 return {lat,lon}
}

export function parseMapLocation(value:string):MapCoordinates|undefined{
 const text=value.trim()
 let url:URL
 try{url=new URL(text)}catch{return coordinatePair(text)}
 if(url.protocol!=='https:'&&url.protocol!=='http:')return
 const host=url.hostname.toLowerCase()
 if(!/^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host)&&host!=='maps.app.goo.gl'&&host!=='goo.gl')return
 const decoded=decodeRepeated(url.href)
 const dataPair=decoded.match(/!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/)
 if(dataPair)return coordinatePair(dataPair[1]+','+dataPair[2])
 for(const key of ['query','q','destination','ll','center']){
  const pair=coordinatePair(url.searchParams.get(key)??'')
  if(pair)return pair
 }
 const pathPair=decoded.match(/@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/)
 if(pathPair)return coordinatePair(pathPair[1]+','+pathPair[2])
 const orderedPair=decoded.match(/!1d(-?\d{1,3}(?:\.\d+)?)!2d(-?\d{1,2}(?:\.\d+)?)/)
 if(orderedPair)return coordinatePair(orderedPair[2]+','+orderedPair[1])
 return
}

function decodeRepeated(value:string){let decoded=value;for(let i=0;i<2;i++){try{const next=decodeURIComponent(decoded);if(next===decoded)break;decoded=next}catch{break}}return decoded}
