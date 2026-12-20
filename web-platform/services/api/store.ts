import {DynamoDBClient} from '@aws-sdk/client-dynamodb'
import {DynamoDBDocumentClient,GetCommand,QueryCommand,TransactWriteCommand} from '@aws-sdk/lib-dynamodb'
import {mkdirSync,readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs'
import {dirname} from 'node:path'
export type Row<T=any>={pk:string,sk:string,version:number,data:T}
export type Change={pk:string,sk:string,before:number,data?:any}
export interface Store {get(pk:string,sk:string):Promise<Row|undefined>; list(pk:string):Promise<Row[]>; commit(changes:Change[]):Promise<boolean>}
const key=(p:string,s:string)=>JSON.stringify([p,s])
export class LocalStore implements Store{
 private rows=new Map<string,Row>()
 constructor(private file?:string){if(file&&existsSync(file))this.rows=new Map(JSON.parse(readFileSync(file,'utf8')))}
 async get(p:string,s:string){return structuredClone(this.rows.get(key(p,s)))}
 async list(p:string){return structuredClone([...this.rows.values()].filter(r=>r.pk===p))}
 async commit(changes:Change[]){
  if(changes.some(c=>(this.rows.get(key(c.pk,c.sk))?.version??0)!==c.before))return false
  const next=new Map(this.rows)
  for(const c of changes){if(c.data===undefined)next.delete(key(c.pk,c.sk));else next.set(key(c.pk,c.sk),{pk:c.pk,sk:c.sk,version:c.before+1,data:structuredClone(c.data)})}
  if(this.file){mkdirSync(dirname(this.file),{recursive:true});writeFileSync(this.file+'.tmp',JSON.stringify([...next]));renameSync(this.file+'.tmp',this.file)}
  this.rows=next;return true
 }
}
export class CloudStore implements Store{
 private db=DynamoDBDocumentClient.from(new DynamoDBClient({}),{marshallOptions:{removeUndefinedValues:true}})
 constructor(private TableName:string){}
 async get(pk:string,sk:string){return (await this.db.send(new GetCommand({TableName:this.TableName,Key:{pk,sk},ConsistentRead:true}))).Item as Row|undefined}
 async list(pk:string){const rows:Row[]=[];let cursor:Record<string,any>|undefined
 do{const page=await this.db.send(new QueryCommand({TableName:this.TableName,KeyConditionExpression:'pk = :p',ExpressionAttributeValues:{':p':pk},ExclusiveStartKey:cursor,ConsistentRead:true})); rows.push(...(page.Items as Row[]));cursor=page.LastEvaluatedKey}while(cursor);return rows}
 async commit(changes:Change[]){try{await this.db.send(new TransactWriteCommand({TransactItems:changes.map(c=>{
 const check={TableName:this.TableName,ConditionExpression:c.before?'#v = :v':'attribute_not_exists(pk)',...(c.before?{ExpressionAttributeNames:{'#v':'version'},ExpressionAttributeValues:{':v':c.before}}:{})}
 return c.data===undefined?{Delete:{...check,Key:{pk:c.pk,sk:c.sk}}}:{Put:{...check,Item:{pk:c.pk,sk:c.sk,version:c.before+1,data:c.data,...(c.data.ttl?{ttl:c.data.ttl}:{})}}}
 })}));return true}catch(e){if((e as Error).name==='TransactionCanceledException')return false;throw e}}
}

