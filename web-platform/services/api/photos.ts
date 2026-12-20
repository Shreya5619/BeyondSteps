import {randomUUID} from 'node:crypto'
import {GetObjectCommand,PutObjectCommand,S3Client} from '@aws-sdk/client-s3'
import {getSignedUrl} from '@aws-sdk/s3-request-presigner'
import {z} from 'zod'
import {fail,hash} from './engine'

const s3=new S3Client({})
const maxBytes=5*1024*1024
const extensions={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'} as const

export async function uploadRestaurantPhoto(user:string,input:unknown){
 const {contentType,data}=z.object({contentType:z.enum(['image/jpeg','image/png','image/webp']),data:z.string().min(1).max(7000000)}).parse(input)
 const body=Buffer.from(data,'base64')
 if(!body.length||body.length>maxBytes||body.toString('base64')!==data)fail(422,'INVALID_IMAGE','Use a valid image under 5 MB.')
 const valid=contentType==='image/jpeg'?body[0]===0xff&&body[1]===0xd8&&body[2]===0xff:contentType==='image/png'?body.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):body.toString('ascii',0,4)==='RIFF'&&body.toString('ascii',8,12)==='WEBP'
 if(!valid)fail(422,'INVALID_IMAGE','The image content does not match its file type.')
 const bucket=process.env.PHOTO_BUCKET;if(!bucket)fail(500,'PHOTO_STORAGE','Restaurant photo storage is not configured.')
 const imageKey=`restaurants/${hash(user).slice(0,32)}/${randomUUID()}.${extensions[contentType]}`
 await s3.send(new PutObjectCommand({Bucket:bucket,Key:imageKey,Body:body,ContentType:contentType,CacheControl:'private, max-age=3600'}))
 return {imageKey}
}

export function ownsRestaurantPhoto(user:string,imageKey:string){return imageKey.startsWith(`restaurants/${hash(user).slice(0,32)}/`)&&/^restaurants\/[a-f0-9]{32}\/[a-f0-9-]+\.(jpg|png|webp)$/.test(imageKey)}

export async function signedPhotoUrl(imageKey:string){
 const bucket=process.env.PHOTO_BUCKET;if(!bucket)fail(500,'PHOTO_STORAGE','Restaurant photo storage is not configured.')
 return getSignedUrl(s3,new GetObjectCommand({Bucket:bucket,Key:imageKey}),{expiresIn:3600})
}
