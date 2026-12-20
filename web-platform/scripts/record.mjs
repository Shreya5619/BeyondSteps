import {chromium} from '@playwright/test'
import {createServer} from 'vite'
import {existsSync,mkdirSync} from 'node:fs'
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const server=await createServer({server:{host:'127.0.0.1',port:4183,strictPort:true}})
await server.listen()
let browser
try{
 browser=await chromium.launch(existsSync(edge)?{executablePath:edge}:{})
 const size={width:1440,height:900},context=await browser.newContext({viewport:size,baseURL:'http://127.0.0.1:4183',recordVideo:{dir:'.artifacts/video',size}})
 const page=await context.newPage(),pause=(ms=1600)=>new Promise(resolve=>setTimeout(resolve,ms))
 await page.goto('/');await page.getByRole('heading',{name:'Winter specials'}).waitFor();await page.evaluate(()=>document.fonts.ready);await pause()
 mkdirSync('docs/media',{recursive:true});await page.screenshot({path:'docs/media/field-guide.jpg',quality:80})
 await page.getByRole('link',{name:'Explore winter rewards'}).click();await pause();await page.locator('.cardBody').first().click();await pause(2500)
 await page.getByRole('button',{name:'Reserve offer'}).click();await pause();await page.getByRole('button',{name:'Simulate demo walk'}).click();await pause()
 await page.getByRole('button',{name:'Confirm arrival'}).click();await page.getByRole('button',{name:'Show redemption code'}).click()
 const token=await page.locator('code').innerText();await pause(2500)
 await page.getByRole('link',{name:'Merchant',exact:true}).click();await page.getByRole('link',{name:'Redeem',exact:true}).click();await page.getByLabel('Coupon code').fill(token)
 await page.getByRole('button',{name:'Preview coupon'}).click();await pause();await page.getByRole('button',{name:'Confirm redemption'}).click();await pause()
 await page.getByRole('button',{name:'Preview coupon'}).click();await pause();await page.getByRole('link',{name:'Overview'}).click();await pause(2400)
 const video=page.video();await context.close();await video.saveAs('docs/media/beyondsteps-demo.webm')
 const mobile=await browser.newPage({viewport:{width:390,height:844}});await mobile.goto('http://127.0.0.1:4183');await mobile.locator('.cardBody').first().waitFor();await mobile.evaluate(()=>document.fonts.ready);await mobile.screenshot({path:'docs/media/mobile-guide.jpg',quality:80})
 console.log('Saved desktop, mobile and recorded workflow under docs/media.')
}finally{await browser?.close();await server.close()}

