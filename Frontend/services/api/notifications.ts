import {SNSClient,PublishCommand} from '@aws-sdk/client-sns'
import type {Store} from './store'
const DAY=86400000
export async function runNotifications(db:Store,kind:string,now=Date.now()){
 const topic=process.env.NOTIFICATION_TOPIC_ARN;if(!topic)return {sent:0,skipped:true};const sns=new SNSClient({}),out:any[]=[]
 const journeys=(await db.list('live#journeys')).map(r=>r.data as any),users=new Set(journeys.map(j=>j.user))
 if(kind==='coupon-check')for(const j of journeys){if(!['reserved','active','available'].includes(j.state))continue;const left=j.distanceLeft??Math.max(0,j.targetKm*1000-j.distance);if(left>0&&left<=j.targetKm*1000*.2)await queue({user:j.user,type:'coupon-near',title:'You are nearly there',message:`Only ${Math.ceil(left)} m left to unlock ${j.title}.`,data:{journeyId:j.id}});if(j.expires-now<=DAY&&j.expires>now)await queue({user:j.user,type:'coupon-expiring',title:'Your coupon expires soon',message:`Your ${j.title} reward expires within 24 hours.`,data:{journeyId:j.id}})}
 if(kind==='engagement')for(const user of users){const latest=Math.max(...journeys.filter(j=>j.user===user).map(j=>j.created??0));if(latest&&now-latest>=14*DAY)await queue({user,type:'inactive',title:'Your next walk is waiting',message:'Discover a new walking challenge and earn a reward.'})}
 if(kind==='campaign')for(const r of await db.list('live#campaigns'))for(const user of users){const c:any=r.data;await queue({user,type:'campaign:'+r.sk,title:c.title??'New walking challenge',message:c.message??'A restaurant has a limited-time offer for you.',data:{venue:c.venue??''}})}
 for(const n of out)await sns.send(new PublishCommand({TopicArn:topic,Message:JSON.stringify({default:n.message,title:n.title,data:n.data??{}}),MessageStructure:'json',MessageAttributes:{type:{DataType:'String',StringValue:n.type}}}));return {sent:out.length}
 async function queue(n:any){const sk=`${n.user}|${n.type}|${new Date(now).toISOString().slice(0,10)}`;if(await db.get('notification#sent',sk))return;if(await db.commit([{pk:'notification#sent',sk,before:0,data:{...n,at:now,ttl:Math.ceil((now+35*DAY)/1000)}}]))out.push(n)}
}
