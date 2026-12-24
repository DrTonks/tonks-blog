export interface ActorLook {
  model: object
  atlas: string
  image: HTMLImageElement
}
export function decodeTexture(blob: Blob): Promise<HTMLImageElement>
export function defaultLook(signal: AbortSignal): Promise<ActorLook>
export interface WelcomeActor {
  pose(name: 'wait' | 'surp1' | 'smile3' | 'think1' | 'smile1', lip: 'wait' | 'smile' | 'surp'): void
  speaking(value: boolean): void
  change(look: ActorLook): void
  setVocalTrack(read?: () => number | undefined, mode?: 'speech' | 'song'): void
  play(active: boolean): void
  dispose(): void
}
export function loadWelcomeActor(canvas: HTMLCanvasElement, signal: AbortSignal, ready?: Promise<void>, outfit?: ActorLook): Promise<WelcomeActor>
