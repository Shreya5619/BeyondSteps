import * as webpush from 'web-push'
import {mkdirSync,writeFileSync} from 'node:fs'
const subject=process.argv[2]
if(!subject||!(/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(subject)))throw Error('Usage: node scripts/setup-push.mjs mailto:your-real-contact@example.com')
const {publicKey,privateKey}=webpush.generateVAPIDKeys()
mkdirSync('.local',{recursive:true})
// Never log private keys or overwrite the key used by existing subscriptions.
writeFileSync('.local/push-parameters.json',JSON.stringify([
 {ParameterKey:'VapidPublicKey',ParameterValue:publicKey},
 {ParameterKey:'VapidPrivateKey',ParameterValue:privateKey},
 {ParameterKey:'VapidSubject',ParameterValue:subject}
],null,2),{flag:'wx',mode:0o600})
console.log('Saved push configuration to .local/push-parameters.json. Keep it private and retain it for future deployments.')
