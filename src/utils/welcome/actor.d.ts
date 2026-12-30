import type { HeadGesture } from './headMotion'
import type { SingingShape } from '../pet/singingViseme'

export interface ActorLook {
  model: object
  atlas: string
  image: HTMLImageElement
}
export function softenArmClip<T extends object>(name: string, clip: T): T
export function armTiming(clip: object): { first: number; last: number; settled: number }
export function fallbackPose(name: string, voice: string, song: boolean): string
export function runtime(signal: AbortSignal): Promise<void>
export function decodeTexture(blob: Blob): Promise<HTMLImageElement>
export function defaultLook(signal: AbortSignal): Promise<ActorLook>
export type Lip = 'wait' | 'smile' | 'surp' | 'anger' | 'shy' | 'sad' | 'rebellion'
export type Face = 'wait' | 'smile1' | 'smile2' | 'close2' | 'close3' | 'anger1' | 'anger2' | 'rebellion1' | 'rebellion2' | 'sad' | 'shy' | 'serious' | 'surp' | 'excite'
export interface WelcomeActor {
  tilt?(kind?: HeadGesture, direction?: number): void
  cancelGlance?(): void
  glance(name: 'eye_left' | 'eye_right' | 'yes' | 'no'): void
  pose(name: 'wait1' | 'wait2' | 'wait3' | 'wait4' | 'touch' | 'shy1' | 'think2' | 'smile2' | 'surp2' | 'anger1' | 'sad1' | 'wait' | 'surp1' | 'smile3' | 'think1' | 'smile1', lip: Lip, face?: Face): void
  expression(lip: Lip, face?: Face): void
  speaking(value: boolean): void
  change(look: ActorLook): void
  setVocalTrack(read?: () => number | undefined, mode?: 'speech' | 'song', vowel?: () => SingingShape): void
  play(active: boolean): void
  dispose(): void
}
export function loadWelcomeActor(canvas: HTMLCanvasElement, signal: AbortSignal, ready?: Promise<void>, outfit?: ActorLook, extra?: (hash: string, signal: AbortSignal) => Promise<unknown>): Promise<WelcomeActor>
