#!/bin/sh
# Only synthetic input. Do not print model output, credentials or user data.
set -eu
cd "$(dirname "$0")/.."
docker compose -f compose.yaml -f compose.ai.yaml exec -T app node --input-type=module <<'JS'
import assert from 'node:assert/strict'
const model = process.env.OLLAMA_MODEL
assert(model && !/cloud/i.test(model))
assert.equal(process.env.OLLAMA_URL, 'http://ollama:11434')
assert.equal(process.env.WHISPER_URL, 'http://whisper:8080')
const post = async (url, body) => {
  const res = await fetch(url, {
    method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(120000),
    headers: typeof body === 'string' ? { 'content-type': 'application/json' } : {},
  })
  assert(res.ok, 'HTTP ' + res.status)
  return res.json()
}
// 1 second, mono, signed 16-bit PCM, 16 kHz. A quiet synthetic tone tests
// multipart and decoding. It is not a recognition-quality benchmark.
const wav = Buffer.alloc(32044)
wav.write('RIFF')
wav.writeUInt32LE(wav.length - 8, 4)
wav.write('WAVEfmt ', 8)
wav.writeUInt32LE(16, 16)
wav.writeUInt16LE(1, 20)
wav.writeUInt16LE(1, 22)
wav.writeUInt32LE(16000, 24)
wav.writeUInt32LE(32000, 28)
wav.writeUInt16LE(2, 32)
wav.writeUInt16LE(16, 34)
wav.write('data', 36)
wav.writeUInt32LE(32000, 40)
for (let i=0; i<16000; i++) wav.writeInt16LE(Math.round(600*Math.sin(2*Math.PI*440*i/16000)),44+2*i)
const form = new FormData()
form.set('language', 'de')
form.set('response_format', 'json')
form.set('file', new Blob([wav], {type:'audio/wav'}), 'test.wav')
assert.equal(typeof (await post('http://whisper:8080/inference', form)).text, 'string')
console.log('Whisper hat die synthetische WAV-Datei verarbeitet.')
const response = await post('http://ollama:11434/api/generate', JSON.stringify({
  model, prompt: 'Antworte nur mit dem Wort Test.', stream: false, options: {temperature:0, num_predict:16},
}))
assert(typeof response.response === 'string' && response.response.trim())
console.log('Ollama hat lokal Text erzeugt.')
JS
