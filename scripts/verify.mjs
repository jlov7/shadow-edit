import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
function run(...args) {
  const result=spawnSync(process.execPath,args,{stdio:'inherit'})
  if(result.status!==0) process.exit(result.status || 1)
}
for(const dir of ['.','web','lib','scripts']) {
  for(const name of readdirSync(dir)) if(name.endsWith('.mjs')) run('--check',dir+'/'+name)
}
run('--test')
run('scripts/controls.mjs')
run('scripts/order.mjs')
run('scripts/factors.mjs')
if(process.env.PLAYWRIGHT_MODULE || process.argv.includes('--browser')) {
  run('scripts/journey.mjs')
  run('scripts/study-journey.mjs')
  run('scripts/portable-journey.mjs')
}
else process.stdout.write('Browser journey NOT RUN. Pass --browser with installed Playwright.\n')
