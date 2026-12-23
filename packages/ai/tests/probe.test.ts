import { appendFileSync } from 'node:fs'
import { wrapGoogleGenAI } from '../src/gemini'

const image = { inlineData: { mimeType: 'image/png', data: 'iVBORw0KGgo=' } }
const response = {
  text: 'ok',
  candidates: [{ content: { parts: [{ text: 'ok' }] }, finishReason: 'STOP' }],
  usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
}

const shapes: [string, unknown][] = [
  ['a string', 'A. '],
  ['one part, bare', { text: 'A. ' }],
  ['Content, one part', { parts: [{ text: 'A. ' }] }],
  ['Content, two parts', { parts: [{ text: 'A. ' }, { text: 'B.' }] }],
  ['Content, two parts without a space', { parts: [{ text: 'A.' }, { text: 'B.' }] }],
  ['array, one string', ['A. ']],
  ['array, two strings', ['A. ', 'B.']],
  ['array, two parts', [{ text: 'A. ' }, { text: 'B.' }]],
  ['array, string and part', ['A. ', { text: 'B.' }]],
  ['Content, image then text', { parts: [image, { text: 'A. ' }] }],
  ['Content, text, image, text', { parts: [{ text: 'A. ' }, image, { text: 'B.' }] }],
  ['Content, only an image', { parts: [image] }],
  ['Content, empty text then text', { parts: [{ text: '' }, { text: 'B.' }] }],
  ['Content, only empty text', { parts: [{ text: '' }] }],
  ['Content, no parts', { parts: [] }],
  ['empty array', []],
  ['Content, null part then text', { parts: [null, { text: 'A. ' }] }],
  ['null', null],
  ['undefined', undefined],
]

describe('probe', () => {
  test.each(shapes)('%s', async (name, systemInstruction) => {
    const capture = vi.fn()
    const posthog: any = { capture, captureImmediate: vi.fn(), privacyMode: false }
    const raw: any = {
      models: {
        generateContent: vi.fn().mockResolvedValue(response),
        generateContentStream: vi.fn().mockImplementation(async () =>
          (async function* () {
            yield response
          })()
        ),
        embedContent: vi.fn(),
      },
      apiClient: { clientOptions: { httpOptions: {} } },
    }
    const client: any = wrapGoogleGenAI(raw, { posthog })
    const params = { model: 'm', contents: 'Q', config: { systemInstruction }, posthogDistinctId: 'p' }
    const seen: string[] = []
    const read = () => JSON.stringify(capture.mock.calls.at(-1)?.[0].properties['$ai_input'])
    await client.models.generateContent(params)
    seen.push(read())
    capture.mockClear()
    for await (const _ of await client.models.generateContentStream(params)) {
      // drain
    }
    seen.push(read())
    appendFileSync('/tmp/probe.txt', `PROBE ${name} | ${seen[0]} | stream ${seen[0] === seen[1] ? 'same' : seen[1]}\n`)
  })
})
