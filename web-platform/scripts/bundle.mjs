import {build} from 'esbuild'
import {mkdirSync} from 'node:fs'
mkdirSync('.artifacts/lambda',{recursive:true})
await build({entryPoints:['services/api/http.ts'],bundle:true,platform:'node',target:'node22',format:'cjs',outfile:'.artifacts/lambda/index.js',minify:true,legalComments:'eof'})

