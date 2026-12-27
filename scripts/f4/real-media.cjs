// Local, read-only endpoint for the conserved F3 master. No other key is served.
const {createRequire}=require('node:module')
const web=createRequire(require('node:path').resolve('apps/web/package.json'))
const {S3Client,GetObjectCommand}=web('@aws-sdk/client-s3')
const {getSignedUrl}=web('@aws-sdk/s3-request-presigner')
const env=require('../../dist/f4-master/env.json')
const link=require('../../docs/f3/master-linkage.json')
const Bucket=env.R2_BUCKET_NAME, Key=link.storageKeys.maestro
const client=new S3Client({endpoint:env.R2_ENDPOINT,region:'auto',credentials:{
 accessKeyId:env.R2_ACCESS_KEY_ID, secretAccessKey:env.R2_SECRET_ACCESS_KEY
}})
module.exports=async req=>{
 if(req.method!=='GET'||req.headers.host!==new URL(env.R2_ENDPOINT).host)return null
 const url=new URL(req.url,env.R2_ENDPOINT)
 if(url.pathname!=='/'+Bucket+'/'+Key)return null
 const raw=url.searchParams.get('X-Amz-Date')||''
 const signingDate=new Date(raw.replace(/^(....)(..)(..)T(..)(..)(..)Z$/,'$1-$2-$3T$4:$5:$6Z'))
 const age=Date.now()-signingDate.getTime()
 if(!Number.isFinite(age)||age< -5000||age>=600000)return null
 const expected=await getSignedUrl(client,new GetObjectCommand({Bucket,Key}),{signingDate,expiresIn:600})
 if(url.href!==expected)return null
 return link.conservedFiles.masterMp4
}
