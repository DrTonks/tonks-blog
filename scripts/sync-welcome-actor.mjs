// Maintenance only. Builds and deployments use the checked-in files.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'

const blog = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const home = resolve(args.find(arg => !arg.startsWith('--')) || join(blog, '../tonks-home'))
const actorOnly = args.includes('--actor-only')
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

// The notice uses the same rig but has no wardrobe or music player. Embed
// just the three face timelines belonging to the default skeleton.
const assets = 'public/assets/welcome'
const renderer = 'src/components/layout/welcome'
const model = JSON.parse(await readFile(join(home, assets, 'stand.json'), 'utf8'))
const key = model.skeleton.hash.replace(/[^a-zA-Z0-9]/g, '_')
const pack = JSON.parse(gunzipSync(await readFile(join(home, 'src/assets/nichika-motions', key + '.bin'))))
for (const name of ['face_wait', 'face_excite', 'face_shy']) {
  if (!pack[name]) throw Error('Missing notice expression: ' + name)
  model.animations[name] = pack[name]
}

// Keep the shared renderer's type contract without importing the homepage
// lyric parser, music store or path aliases.
const visemes = await readFile(join(home, 'src/components/layout/pet/singingViseme.ts'), 'utf8')
const shape = visemes.match(/^export type SingingShape = .+$/m)?.[0]
if (!shape) throw Error('Check the homepage SingingShape declaration')
const tracks = {}
if (!actorOnly) {
  for (const name of ['hello', 'declined']) {
    tracks[name] = Array.from(mouthTrack(pcm(join(audio, name + '.mp3'), 24000)))
  }
}
async function sync(from, to, names) {
  await mkdir(join(blog, to), { recursive: true })
  for (const name of names) await copyFile(join(home, from, name), join(blog, to, name))
}
await sync(assets, assets, ['LICENSE', 'spine-webgl.js', 'sheet.webp', 'stand.atlas'])
await writeFile(join(blog, assets, 'stand.json'), JSON.stringify(model) + '\n')
await sync(renderer, 'src/utils/welcome',
  ['actor.js', 'actor.d.ts', 'frameRate.ts', 'headMotion.ts', 'mouthMotion.ts'])
await mkdir(join(blog, 'src/utils/pet'), { recursive: true })
await writeFile(join(blog, 'src/utils/pet/singingViseme.d.ts'), shape + '\n')
if (!actorOnly) {
  await writeFile(join(audio, 'mouth.json'), JSON.stringify(tracks) + '\n')
  console.log('Synced 24 Hz mouth tracks:', tracks.hello.length, tracks.declined.length)
}
console.log('Synced welcome actor and notice expressions:', key)
