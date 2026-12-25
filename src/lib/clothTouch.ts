import type { Fabric } from './fabrics'

/**
 * The sound and pulse of a hand on cloth: filtered noise whose pitch and
 * loudness follow the stroke. Nothing plays until the visitor turns sound on.
 */
export function createClothTouch() {
  let ctx: AudioContext | null = null
  let band: BiquadFilterNode
  let out: GainNode
  let on = false
  let travelled = 0

  const start = () => {
    ctx = new AudioContext()
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    noise.loop = true
    band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    out = ctx.createGain()
    out.gain.value = 0
    noise.connect(band).connect(out).connect(ctx.destination)
    noise.start()
  }

  return {
    async setSound(next: boolean) {
      if (next && !ctx) start()
      on = next
      if (next) await ctx?.resume()
      else await ctx?.suspend()
    },
    /** `px` is the distance the hand moved, `ms` the time it took. */
    move(fabric: Fabric, px: number, ms: number, isTouch: boolean) {
      const speed = Math.min(1, px / Math.max(ms, 1) / 2.2)
      travelled += px
      if (travelled >= fabric.haptic.every) {
        travelled = 0
        // iOS Safari has no Vibration API; there the cloth is seen and heard only
        if (isTouch) navigator.vibrate?.(fabric.haptic.pulse)
      }
      if (!on || !ctx) return
      const { hz, q, gain, grain } = fabric.sound
      const t = ctx.currentTime
      const rough = 1 - grain * Math.random()
      band.Q.setTargetAtTime(q, t, 0.02)
      band.frequency.setTargetAtTime(hz * (0.65 + 0.6 * speed), t, 0.03)
      out.gain.setTargetAtTime(gain * speed * rough * 0.55, t, 0.015)
      out.gain.setTargetAtTime(0, t + 0.05, 0.07)
    },
    dispose() {
      void ctx?.close()
      ctx = null
    },
  }
}
