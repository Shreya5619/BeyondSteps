import {defineConfig,loadEnv} from 'vite'
import {LocalStore} from './services/api/store'
import {dispatch,sweep} from './services/api/http'
export default defineConfig(({mode})=>{
 const env=loadEnv(mode,process.cwd(),'')
 for(const name of ['AWS_PROFILE','AWS_REGION','AWS_DEFAULT_REGION','USE_AWS_ROUTES']){
  if(!process.env[name]&&env[name])process.env[name]=env[name]
 }
 return {root:'apps/web',envDir:'../..',build:{outDir:'../../dist/web',emptyOutDir:true},esbuild:{jsx:'automatic'},plugins:[{name:'local-demo-api',configureServer(server){
  const db=new LocalStore('.local/demo.json')
  const timer=setInterval(()=>sweep(db).catch(()=>console.error('Local expiry sweep failed.')),60000);timer.unref();server.httpServer?.once('close',()=>clearInterval(timer))
  server.middlewares.use('/api',async(req,res)=>{const url=new URL(req.url??'/', 'http://localhost');let body='';for await(const part of req){body+=part;if(body.length>(url.pathname.endsWith('/feedback')?115000:url.pathname==='/demo/merchant/signup'?196000:16000)){res.statusCode=413;res.end();return}}
  const r=await dispatch(db,{path:url.pathname,method:req.method??'GET',headers:req.headers as Record<string,string>,body,query:Object.fromEntries(url.searchParams)});res.writeHead(r.statusCode,{'content-type':'application/json','cache-control':'no-store'});res.end(r.body)})
 }}]}
})
