import { open } from 'node:fs/promises'
import { constants as flags } from 'node:fs'
import { check, decode, parse, limit } from '../web/core.mjs'

export async function load(path,max=limit) {
  const file=await open(path,flags.O_RDONLY|flags.O_NONBLOCK)
  try {
    const stat=await file.stat()
    check(stat.isFile() && stat.size<=max)
    const bytes=Buffer.alloc(max+1)
    let length=0
    while(length<=max) {
      const {bytesRead}=await file.read(bytes,length,bytes.length-length)
      if(!bytesRead) break
      length+=bytesRead
    }
    check(length<=max)
    return parse(decode(bytes.subarray(0,length)),max)
  } finally { await file.close() }
}
