import {aws,outputs} from './aws.mjs'
const [email]=process.argv.slice(2)
if(!email||!email.includes('@'))throw Error('Usage: node scripts/assign-admin.mjs EMAIL')
const pool=outputs().PoolId
const user=aws(['cognito-idp','admin-get-user','--user-pool-id',pool,'--username',email])
if(!user.Enabled||user.UserStatus!=='CONFIRMED')throw Error('Confirm the account before assigning administrator access.')
aws(['cognito-idp','admin-add-user-to-group','--user-pool-id',pool,'--username',email,'--group-name','beyondsteps-admins'])
console.log('Administrator access assigned to '+email+'.')
