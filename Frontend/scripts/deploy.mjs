import {spawnSync} from 'node:child_process'
import {mkdirSync,readdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {relative,join} from 'node:path'
import {zipSync} from 'fflate'
import {aws,region,stack,outputs} from './aws.mjs'
import {smoke} from './smoke.mjs'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function runNode(path,args){const r=spawnSync(process.execPath,[path,...args],{stdio:'inherit'});if(r.status!==0)throw Error('Local build failed.')}
function collect(root,dir=root){const files={};for(const item of readdirSync(dir,{withFileTypes:true})){const p=join(dir,item.name);if(item.isDirectory())Object.assign(files,collect(root,p));else files[relative(root,p).replaceAll('\\','/')]=new Uint8Array(readFileSync(p))}return files}
async function deploy(){runNode('node_modules/typescript/bin/tsc',['--noEmit']);runNode('node_modules/vite/bin/vite.js',['build']);await import('./bundle.mjs')
 let identity;try{identity=aws(['sts','get-caller-identity'],{quiet:true})}catch{aws(['login'],{interactive:true});identity=aws(['sts','get-caller-identity'])}
 const bucket='beyondsteps-artifacts-'+identity.Account+'-'+region
 try{aws(['s3api','head-bucket','--bucket',bucket,'--expected-bucket-owner',identity.Account],{quiet:true})}catch{aws(['s3api','create-bucket','--bucket',bucket,...(region==='us-east-1'?[]:['--create-bucket-configuration','LocationConstraint='+region])])}
 aws(['s3api','put-public-access-block','--bucket',bucket,'--expected-bucket-owner',identity.Account,'--public-access-block-configuration','BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true'])
 mkdirSync('.artifacts',{recursive:true});aws(['cloudformation','package','--template-file','infra/template.yaml','--s3-bucket',bucket,'--s3-prefix','lambda','--output-template-file','.artifacts/packaged.yaml'])
 const pushParameters=existsSync('.local/push-parameters.json')?['--parameter-overrides','file://.local/push-parameters.json']:[]
 console.log('Provisioning beyondsteps in '+region+'…');aws(['cloudformation','deploy','--template-file','.artifacts/packaged.yaml','--stack-name',stack,'--capabilities','CAPABILITY_IAM','CAPABILITY_AUTO_EXPAND','--no-fail-on-empty-changeset',...pushParameters],{interactive:true})
 const o=outputs(),mapKey=aws(['location','describe-key','--key-name',o.MapKeyName]).Key
 if(!mapKey)throw Error('Amazon Location did not return the deployed browser map key.')
 const cfg={api:o.ApiUrl,issuer:o.Issuer,client:o.ClientId,domain:o.LoginDomain,mapKey,mapRegion:region}
 writeFileSync('dist/web/config.js','window.FROST = '+JSON.stringify(cfg)+';')
 const bytes=zipSync(collect('dist/web'),{level:5});writeFileSync('.artifacts/web.zip',bytes)
 const target=['--app-id',o.AppId,'--branch-name','main'];const job=aws(['amplify','create-deployment',...target])
 const upload=await fetch(job.zipUploadUrl,{method:'PUT',headers:{'Content-Type':'application/zip'},body:bytes});if(!upload.ok)throw Error('Amplify rejected artifact upload: '+upload.status)
 aws(['amplify','start-deployment',...target,'--job-id',job.jobId]);let status
 for(let i=0;i<120;i++){status=aws(['amplify','get-job',...target,'--job-id',job.jobId]).job.summary.status;if(status==='SUCCEED')break;if(['FAILED','CANCELLED'].includes(status))throw Error('Amplify '+status);await sleep(5000)}
 if(status!=='SUCCEED')throw Error('Amplify deployment is still pending. Inspect the branch job.')
 await smoke(o.ApiUrl);let ready=false;for(let i=0;i<24&&!ready;i++){try{const res=await fetch(o.SiteUrl+'/config.js');ready=res.ok&&(await res.text()).includes(o.ClientId)}catch{}if(!ready)await sleep(5000)}
 if(!ready)throw Error('API smoke passed. Hosting configuration has not propagated yet.')
 console.log('beyondsteps is ready at '+o.SiteUrl)}
deploy().catch(e=>{console.error(e.message);process.exitCode=1})

