import { mkdtempSync,readFileSync,writeFileSync,copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'f1-'))
const source=join(dir,'fixture.mp4')
const backup=join(dir,'backup.mp4')
const restored=join(dir,'restored.mp4')
execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=320x180:duration=1','-c:v','mpeg4',source])
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex')
const before=hash(source)
copyFileSync(source,backup)
const start=performance.now()
copyFileSync(backup,restored)
const elapsedMs=performance.now()-start
const after=hash(restored)
assert.equal(before,after)
writeFileSync('docs/f1/media.json',JSON.stringify({fixture:'local FFmpeg',count:1,before,after,elapsedMs},null,2))
