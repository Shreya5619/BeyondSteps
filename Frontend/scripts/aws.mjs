import {spawnSync} from 'node:child_process'
export const region=process.env.AWS_REGION||process.env.AWS_DEFAULT_REGION||'us-east-1'
export const stack='beyondsteps-college'
export function aws(args,{interactive=false,quiet=false}={}){const p=spawnSync('aws',[...args,'--region',region,'--no-cli-pager','--output','json'],{stdio:interactive?'inherit':'pipe',encoding:'utf8',maxBuffer:8e6,windowsHide:!interactive})
 if(p.error||p.status!==0)throw Error(quiet?'AWS CLI request failed':(p.error?.message||p.stderr||'AWS CLI command failed'))
 if(interactive||!p.stdout?.trim())return;try{return JSON.parse(p.stdout)}catch{return p.stdout.trim()}}
export function outputs(){const s=aws(['cloudformation','describe-stacks','--stack-name',stack]).Stacks[0];return Object.fromEntries(s.Outputs.map(o=>[o.OutputKey,o.OutputValue]))}

