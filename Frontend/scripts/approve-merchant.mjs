import {aws,outputs} from './aws.mjs'
const [email,venue]=process.argv.slice(2)
if(!email||!['ember','crumb','bowl','cocoa','rye','kettle'].includes(venue))throw Error('Usage: node scripts/approve-merchant.mjs EMAIL VENUE_ID')
const o=outputs(),user=aws(['cognito-idp','admin-get-user','--user-pool-id',o.PoolId,'--username',email])
if(!user.Enabled||user.UserStatus!=='CONFIRMED')throw Error('Confirm the account before assigning venue access.')
const sub=user.UserAttributes.find(x=>x.Name==='sub').Value
import {writeFileSync,mkdirSync,unlinkSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
mkdirSync('.artifacts',{recursive:true});const file='.artifacts/member-'+randomUUID()+'.json'
try{writeFileSync(file,JSON.stringify({pk:{S:'members#'+venue},sk:{S:sub},version:{N:'1'},data:{M:{approved:{BOOL:true}}}}));aws(['dynamodb','put-item','--table-name',o.TableName,'--item','file://'+file]);console.log('Venue access assigned.')}finally{unlinkSync(file)}

