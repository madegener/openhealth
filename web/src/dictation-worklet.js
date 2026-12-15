// The audio thread enforces the limit independently of UI timers. No
// playback, recognition, network access or persistent recording takes place here.
class DictationProcessor extends AudioWorkletProcessor {
  remaining=sampleRate*60
  process(inputs) {
    const channel=inputs[0]?.[0]
    if (channel?.length && this.remaining>0) {
      const samples=channel.slice(0,this.remaining)
      this.remaining-=samples.length
      this.port.postMessage(samples,[samples.buffer])
    }
    return this.remaining>0
  }
}
registerProcessor('local-dictation',DictationProcessor)
