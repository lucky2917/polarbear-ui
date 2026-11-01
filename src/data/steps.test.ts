import { afterEach, describe, expect, test, vi } from 'vitest'
import { ApiError } from './api.ts'
import { applyLine, emptyLog, lineSplitter, parseLine, Paused, postStreamed, StreamCut, type Log, type LogLine } from './steps.ts'

const apply = (lines: string[], start = 0) =>
  lines.reduce<Log>((log, text, i) => {
    const line = parseLine(text) as LogLine
    return line.type === 'step' || line.type === 'check' ? applyLine(log, line, start + (i + 1) * 100) : log
  }, emptyLog(start))

describe('reading the stream into lines', () => {
  test('a line cut across chunks is put back together, and several lines in one chunk come apart', () => {
    const split = lineSplitter()
    expect(split('{"type":"step","id":"s1",')).toEqual([])
    expect(split('"label":"Reading your question","state":"running"}\n{"type":"ch')).toEqual(['{"type":"step","id":"s1","label":"Reading your question","state":"running"}'])
    expect(split('eck","label":"x","passed":1,"total":1}\n\n')).toEqual(['{"type":"check","label":"x","passed":1,"total":1}', ''])
  })

  test('the last line is kept until the stream ends, even without a newline', () => {
    const split = lineSplitter()
    expect(split('{"type":"result","body":{}}')).toEqual([])
    expect(split('', true)).toEqual(['{"type":"result","body":{}}'])
  })
})

describe('parsing a line', () => {
  test('steps, checks, results and errors, with the 402 fields', () => {
    expect(parseLine('{"type":"step","id":"s3","label":"Looking up daily prices for TCS","state":"running"}')).toEqual({
      type: 'step', id: 's3', label: 'Looking up daily prices for TCS', state: 'running', detail: undefined,
    })
    expect(parseLine('{"type":"check","label":"Checking every figure against NSE data","passed":4,"total":4}')).toEqual({
      type: 'check', label: 'Checking every figure against NSE data', passed: 4, total: 4,
    })
    expect(parseLine('{"type":"result","body":{"answer":"x"}}')).toEqual({ type: 'result', body: { answer: 'x' } })
    expect(parseLine('{"type":"error","status":402,"code":"payment_required","error":"You need 3 credits for this; you have 1.","balance":1,"cost":3}')).toEqual({
      type: 'error', status: 402, code: 'payment_required', error: 'You need 3 credits for this; you have 1.', balance: 1, cost: 3,
    })
  })

  test('a blank line or a type this UI does not know is skipped; a broken line throws', () => {
    expect(parseLine('  ')).toBeUndefined()
    expect(parseLine('{"type":"heartbeat"}')).toBeUndefined()
    expect(() => parseLine('{"type":"step"')).toThrow()
    expect(() => parseLine('{"type":"step","id":"s1","state":"thinking"}')).toThrow()
    expect(() => parseLine('{"type":"check","label":"x","passed":-1,"total":2}')).toThrow()
  })
})

describe('building the log', () => {
  test('a step opens with its label and a later line for its id closes it with its detail', () => {
    const log = apply([
      '{"type":"step","id":"s1","label":"Reading your question","state":"running"}',
      '{"type":"step","id":"s1","state":"done"}',
      '{"type":"step","id":"s2","label":"Looking up daily prices for TCS","state":"running"}',
      '{"type":"step","id":"s2","state":"done","detail":"248 sessions, 1 Jan to 31 Dec 2024"}',
      '{"type":"check","label":"Checking every figure against NSE data","passed":4,"total":4}',
    ])
    expect(log.steps).toEqual([
      { id: 's1', label: 'Reading your question', state: 'done', detail: undefined, startedT: 100, endedT: 200 },
      { id: 's2', label: 'Looking up daily prices for TCS', state: 'done', detail: '248 sessions, 1 Jan to 31 Dec 2024', startedT: 300, endedT: 400 },
    ])
    expect(log.checks).toEqual([{ label: 'Checking every figure against NSE data', passed: 4, total: 4 }])
  })

  test('running updates replace the detail on the live line, and the closing line brings its own', () => {
    const lines = [
      '{"type":"step","id":"w","label":"Waking the research engine","state":"running"}',
      '{"type":"step","id":"w","state":"running","detail":"15 s so far"}',
      '{"type":"step","id":"w","state":"running","detail":"1 min 15 s so far"}',
    ]
    const live = apply(lines)
    expect(live.steps).toHaveLength(1)
    expect(live.steps[0]).toMatchObject({ state: 'running', detail: '1 min 15 s so far', endedT: undefined })
    const closed = apply([...lines, '{"type":"step","id":"w","state":"done","detail":"ready after 3 min 52 s"}'])
    expect(closed.steps[0]).toMatchObject({ state: 'done', detail: 'ready after 3 min 52 s' })
    const bare = apply([...lines, '{"type":"step","id":"w","state":"done"}'])
    expect(bare.steps[0].detail).toBeUndefined()
  })

  test('a line for a step never named is dropped rather than shown without a label; a check updates by label', () => {
    const log = apply([
      '{"type":"step","id":"s9","state":"done","detail":"x"}',
      '{"type":"check","label":"Checking every figure against NSE data","passed":3,"total":4}',
      '{"type":"check","label":"Checking every figure against NSE data","passed":4,"total":4}',
    ])
    expect(log.steps).toEqual([])
    expect(log.checks).toEqual([{ label: 'Checking every figure against NSE data', passed: 4, total: 4 }])
  })

  test('failed and skipped steps keep their state', () => {
    const log = apply([
      '{"type":"step","id":"s1","label":"Reading your tradebook","state":"running"}',
      '{"type":"step","id":"s1","state":"failed","detail":"the file needs columns for side"}',
      '{"type":"step","id":"s2","label":"Entering one session late","state":"skipped"}',
    ])
    expect(log.steps.map((s) => [s.state, s.detail])).toEqual([['failed', 'the file needs columns for side'], ['skipped', undefined]])
  })
})

describe('posting with a streamed answer', () => {
  afterEach(() => vi.unstubAllGlobals())

  function respond(chunks: string[], type = 'application/x-ndjson', status = 200) {
    const body = new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk))
        controller.close()
      },
    })
    vi.stubGlobal('document', { cookie: 'pb_csrf=abc' })
    vi.stubGlobal('location', { assign: vi.fn() })
    const fetch = vi.fn(async () => new Response(body, { status, headers: { 'Content-Type': type } }))
    vi.stubGlobal('fetch', fetch)
    return fetch
  }

  test('sends the stream header, tells every change and returns the result body', async () => {
    const fetch = respond([
      '{"type":"step","id":"s1","label":"Reading your question","state":"running"}\n{"type":"step","id":"s1","sta',
      'te":"done"}\n{"type":"result","body":{"answer":"RELIANCE fell"}}\n',
    ])
    const seen: number[] = []
    const answer = await postStreamed<{ answer: string }>('/v0/ask', { question: 'q' }, (log) => seen.push(log.steps.length))
    expect(answer).toEqual({ answer: 'RELIANCE fell' })
    expect(seen).toEqual([0, 1, 1])
    const [path, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(path).toBe('/v0/ask')
    expect(init.headers).toMatchObject({ Accept: 'application/x-ndjson', 'X-PB-CSRF': 'abc' })
  })

  test("an error line is the engine's refusal, with its code and 402 fields", async () => {
    respond(['{"type":"error","status":402,"code":"payment_required","error":"You need 3 credits for this; you have 1.","balance":1,"cost":3}\n'])
    const error = await postStreamed('/v0/ask', {}, () => {}).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 402, code: 'payment_required', message: 'You need 3 credits for this; you have 1.', body: { balance: 1, cost: 3 } })
  })

  test('usage lines keep a running spend, and the result line brings the final one', async () => {
    respond([
      '{"type":"step","id":"s1","label":"Reading your question","state":"running"}\n{"type":"usage","spent":3}\n',
      '{"type":"usage","spent":7}\n{"type":"result","body":{"answer":"x"},"spent":10}\n',
    ])
    const spent: (number | undefined)[] = []
    await postStreamed('/v0/ask', {}, (log) => spent.push(log.spent))
    expect(spent).toEqual([undefined, undefined, 3, 7, 10])
  })

  test('a pause for credits keeps what was spent and the resume id, and a resumed log continues the same steps', async () => {
    respond(['{"type":"step","id":"s1","label":"Reading your question","state":"done"}\n{"type":"paused","reason":"credits","resume":"r1","spent":3,"estimate":7}\n'])
    let log: Log | undefined
    const paused = await postStreamed('/v0/ask', {}, (l) => (log = l)).catch((e: unknown) => e)
    expect(paused).toBeInstanceOf(Paused)
    expect(paused).toMatchObject({ resume: 'r1', spent: 3, estimate: 7 })
    expect(log?.spent).toBe(3)
    respond(['{"type":"step","id":"s2","label":"Studying the results","state":"done"}\n{"type":"result","body":{},"spent":10}\n'])
    await postStreamed('/v0/ask/resume', { resume: 'r1' }, (l) => (log = l), log)
    expect(log?.steps.map((s) => s.label)).toEqual(['Reading your question', 'Studying the results'])
    expect(log?.spent).toBe(10)
  })

  test('a stream that ends without a result is cut, so nothing is shown as an answer', async () => {
    respond(['{"type":"step","id":"s1","label":"Reading your question","state":"running"}\n'])
    await expect(postStreamed('/v0/ask', {}, () => {})).rejects.toBeInstanceOf(StreamCut)
  })

  test('an engine that does not stream answers as JSON, read as before', async () => {
    respond(['{"answer":"plain"}'], 'application/json')
    expect(await postStreamed('/v0/ask', {}, () => {})).toEqual({ answer: 'plain' })
    respond(['{"answer":"plain","spent":9}'], 'application/json')
    let log: Log | undefined
    await postStreamed('/v0/ask', {}, (l) => (log = l))
    expect(log?.spent).toBe(9)
    respond(['{"code":"core_busy","message":"busy"}'], 'application/json', 503)
    await expect(postStreamed('/v0/ask', {}, () => {})).rejects.toMatchObject({ status: 503, code: 'core_busy' })
  })

  test('without a stream, a question that ran out of credits answers 402 answer_paused and pauses the same way', async () => {
    respond(['{"code":"answer_paused","message":"You are out of credits.","resume":"r2","spent":4,"estimate":6}'], 'application/json', 402)
    const paused = await postStreamed('/v0/ask', {}, () => {}).catch((e: unknown) => e)
    expect(paused).toBeInstanceOf(Paused)
    expect(paused).toMatchObject({ resume: 'r2', spent: 4, estimate: 6 })
    respond(['{"code":"payment_required","message":"You are out of credits.","balance":0,"cost":1}'], 'application/json', 402)
    await expect(postStreamed('/v0/ask', {}, () => {})).rejects.toMatchObject({ status: 402, code: 'payment_required' })
  })

  test('a session that ended mid-stream goes back to sign in', async () => {
    respond(['{"type":"error","status":401,"code":"unauthenticated","error":"Sign in required."}\n'])
    await expect(postStreamed('/v0/ask', {}, () => {})).rejects.toMatchObject({ status: 401 })
    expect(location.assign).toHaveBeenCalledWith('/signin?error=session_ended')
    respond(['{"type":"error","status":403,"code":"csrf","error":"Missing or wrong CSRF header."}\n'])
    await expect(postStreamed('/v0/ask', {}, () => {})).rejects.toMatchObject({ code: 'csrf' })
    expect(location.assign).toHaveBeenCalledTimes(1)
  })
})
