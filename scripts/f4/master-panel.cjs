const env=require('../../dist/f4-master/env.json')
const link=require('../../docs/f3/master-linkage.json')
require('node:assert/strict').equal(env.NEXT_PUBLIC_SUPABASE_URL,'http://127.0.0.1:46200')
Object.assign(process.env,env,{F4_REVIEW_DATE:link.episodeDate,F4_LOCAL_MASTER:'1',NEXT_TELEMETRY_DISABLED:'1'})
process.chdir('apps/web')
process.argv=[process.execPath,'next','dev','-H','127.0.0.1','-p','46203']
require('../../apps/web/node_modules/next/dist/bin/next')
