// Maintenance only. Builds and deployments use the checked-in files.
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

const blog = fileURLToPath(new URL('..', import.meta.url))
const home = resolve(process.argv[2] || join(blog, '../tonks-home'))
const audio = join(blog, 'src/assets/first-visit')
const ffmpeg = (args, input) => execFileSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', ...args],
  { input, maxBuffer: 16 * 1024 * 1024, windowsHide: true })
const pcm = (path, rate) => ffmpeg(['-i', path, '-ac', '1', '-ar', String(rate), '-f', 's16le', '-'])

// Use the decoded delivery file (including the real silent lead-in) as the 24 Hz lip clock.
function mouthTrack(data) {
  const levels = []
  const samples = data.length / 2
  for (let i = 0; i < samples; i += 1000) {
    const end = Math.min(i + 1000, samples)
    let energy = 0
    for (let j = i; j < end; j++) energy += data.readInt16LE(j * 2) ** 2
    levels.push(10 * Math.log10(Math.max(1, energy / (end - i))))
  }
  const target = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * .92)]
  const env = levels.map(v => Math.min(1, Math.max(0, (v - target + 25) / 26)))
  return Buffer.from(env.map((v, i) =>
    Math.round(255 * (.16 * (env[i-1] ?? 0) + .68 * v + .16 * (env[i+1] ?? 0)))))
}

const tracks = {}
for (const name of ['hello', 'declined']) {
  tracks[name] = Array.from(mouthTrack(pcm(join(audio, name + '.mp3'), 24000)))
}
async function sync(from, to, names) {
  await mkdir(join(blog, to), { recursive: true })
  for (const name of names) await copyFile(join(home, from, name), join(blog, to, name))
}
await sync('public/assets/welcome', 'public/assets/welcome',
  ['LICENSE', 'spine-webgl.js', 'sheet.webp', 'stand.json', 'stand.atlas'])
await sync('src/components/layout/welcome', 'src/utils/welcome',
  ['actor.js', 'actor.d.ts', 'frameRate.ts', 'mouthMotion.ts'])
await writeFile(join(audio, 'mouth.json'), JSON.stringify(tracks) + '\n')
console.log('Synced welcome actor and 24 Hz mouth tracks:', tracks.hello.length, tracks.declined.length)
