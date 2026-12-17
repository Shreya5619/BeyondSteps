import {z} from 'zod'
import {areaKey,Engine,fail,write} from './engine'
import {metres} from '../../packages/contracts/catalog'

const rating=z.number().int().min(1).max(5).optional()
const schema=z.object({
  safety:rating,surface:rating,footpath:rating,lighting:rating,traffic:rating,
  potholes:z.boolean().optional(),danger:z.boolean().optional(),
  section:z.number().int().nonnegative().optional()
}).strict()
const weights={safety:3,surface:2,footpath:2,lighting:1,traffic:1}
type Profile={sum:number,count:number,at:number}
const decay=(p:Profile,now:number)=>2**(-Math.max(0,now-p.at)/(60*86400000))

export async function feedback(e:Engine,id:string,input:unknown){
  const data=schema.parse(input)
  let sum=0,total=0
  for(const key of Object.keys(weights) as (keyof typeof weights)[]){
    const value=data[key]
    if(value){sum+=(value-3)*weights[key]/2;total+=weights[key]}
  }
  if(!total&&!data.danger&&!data.potholes)fail(422,'EMPTY','Choose a rating or report an issue.')
  const signal=data.danger?-1:Math.max(-1,sum/Math.max(1,total)-(data.potholes?0.7:0))
  return e.atomic(async()=>{
    const row=await e.owned(id),j=row.data,at=e.now()
    if(j.state!=='used'||j.reviewed)fail(409,'REVIEW','Feedback requires an unreviewed redeemed coupon.')
    const keys=Object.keys(j.areas??{})
    if(data.section!==undefined&&!keys[data.section])fail(422,'SECTION','Unknown walking section.')
    const selected=data.section===undefined?keys:[keys[data.section]]
    const changes=await Promise.all(selected.map(async key=>{
      const pk=e.key('roads'),old=await e.db.get(pk,key)
      const p:Profile=old?.data??{sum:0,count:0,at},factor=decay(p,at)
      // Spread imprecise reports lightly across the walk.
      const weight=selected.length>1?0.25:1
      return write(pk,key,old,{sum:p.sum*factor+signal*weight,count:p.count*factor+weight,at})
    }))
    changes.push(write(e.key('feedback'),id,undefined,{data,at,sections:selected.length}),
      write(row.pk,id,row,{...j,reviewed:true,areas:undefined}))
    return [{ok:true},changes]
  })
}

function coverage(line:number[][]){
  const cells=new Map<string,number>()
  for(let i=1;i<line.length;i++){
    const [x,y]=line[i-1],[u,v]=line[i]
    const length=metres({lat:y,lon:x},{lat:v,lon:u})
    const n=Math.min(500,Math.ceil(length/20))
    for(let k=0;k<n;k++){
      const t=(k+.5)/n,key=areaKey(y+(v-y)*t,x+(u-x)*t)
      cells.set(key,(cells.get(key)??0)+length/n)
    }
  }
  return cells
}

export async function balanced<T extends {distance:number,line:number[][],steps:unknown[]}>(e:Engine,routes:T[],target:number){
  const eligible=routes.filter(r=>r.distance>=target)
  if(!eligible.length)return {...routes.slice().sort((a,b)=>b.distance-a.distance)[0],reason:'No candidate meets the remaining distance.'}
  const choices=eligible.map(route=>({route,cells:coverage(route.line)}))
  const scores=new Map<string,number>(),now=e.now()
  const keys=[...new Set(choices.flatMap(c=>[...c.cells.keys()]))].slice(0,320)
  for(let i=0;i<keys.length;i+=32)await Promise.all(keys.slice(i,i+32).map(async key=>{
    const p:Profile|undefined=(await e.db.get(e.key('roads'),key))?.data
    if(p){const factor=decay(p,now);scores.set(key,p.sum*factor/(3+p.count*factor))}
  }))
  const shortest=Math.max(1,Math.min(...eligible.map(r=>r.distance)))
  const ranked=choices.map(({route,cells})=>{
    let quality=0,worst=0
    for(const [key,length] of cells){
      const score=scores.get(key)??0
      quality+=score*length/Math.max(1,route.distance)
      worst=Math.min(worst,score)
    }
    return {route,score:quality+0.4*worst-(route.distance-shortest)/shortest-route.steps.length*.002}
  }).sort((a,b)=>b.score-a.score)
  return {...ranked[0].route,reason:scores.size?'Balanced distance, turns and recent walker feedback.':'Based on distance and turns. No local ratings yet.'}
}
