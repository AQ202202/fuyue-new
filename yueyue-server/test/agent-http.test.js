const assert = require('node:assert/strict')
const { once } = require('node:events')
const { createServer } = require('node:http')
const { test } = require('node:test')
const { buildFallbackBattleBookContent } = require('../src/generator')
const { sanitizeBattleBookInput } = require('../src/utils')
const { findVenueRule } = require('../src/venue-rules')

const input = {
  sceneType: 'concert', eventName: '端到端演唱会', city: '北京', venue: '国家体育场',
  eventDate: '2027-05-01', budgetRange: 'low',
}

async function listen(server, t) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))
  return `http://127.0.0.1:${server.address().port}`
}

test('original HTTP flow works with the LangChain OpenAI adapter and scoped regeneration memory', async (t) => {
  const received = []
  const provider = createServer(async (request, response) => {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString())
    received.push({ path: request.url, body })
    if (request.url === '/v1/responses') {
      const sanitized = sanitizeBattleBookInput(input)
      const text = JSON.stringify(buildFallbackBattleBookContent(sanitized, findVenueRule(sanitized)))
      response.setHeader('Content-Type', 'application/json')
      response.end(JSON.stringify({ object: 'response', output: [{ type: 'message', content: [{ type: 'output_text', text }] }] }))
      return
    }
    let message
    if (body.response_format?.json_schema?.schema?.properties?.arrival) {
      message = { role: 'assistant', content: JSON.stringify({
        arrival: '出发前核对当天导航。',
        entry: '按照票面分区寻找入口。',
        departure: '提前核对散场后的末班车。',
      }) }
    } else if (body.response_format?.type === 'json_schema') {
      const sanitized = sanitizeBattleBookInput(input)
      message = { role: 'assistant', content: JSON.stringify(buildFallbackBattleBookContent(sanitized, findVenueRule(sanitized))) }
    } else if (body.messages.some(({ role }) => role === 'tool')) {
      message = { role: 'assistant', content: '场馆资料已收集' }
    } else {
      message = {
        role: 'assistant', content: null,
        tool_calls: [{
          id: 'call_venue', type: 'function',
          function: { name: 'lookup_venue_rules', arguments: '{}' },
        }],
      }
    }
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify({
      id: 'chatcmpl-test', object: 'chat.completion', created: 0, model: body.model,
      choices: [{ index: 0, message, finish_reason: message.tool_calls ? 'tool_calls' : 'stop' }],
    }))
  })
  const providerBase = await listen(provider, t)
  // Node's test runner isolates this file in its own process.
  process.env.OPENAI_API_KEY = 'local-test-key'
  process.env.OPENAI_BASE_URL = `${providerBase}/v1`
  process.env.AGENT_MODEL = 'gpt-4o-mini'
  process.env.BATTLE_BOOK_AGENT_ENABLED = 'true'
  process.env.BATTLE_BOOK_AGENT_ROLLOUT_PERCENT = '100'
  process.env.DATABASE_URL = ''
  const { app } = require('../src/server')
  const base = await listen(createServer(app), t)
  const post = (url, payload) => fetch(base + url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })

  assert.equal((await (await fetch(base + '/api/health')).json()).battleBookAgentEnabled, true)
  assert.equal((await post('/api/battle-books/generate', {})).status, 400)
  const creation = await post('/api/battle-books/generate', input)
  assert.equal(creation.status, 201)
  const { item } = await creation.json()
  assert.equal(item.agentTrace.engine, 'langgraph')
  assert.equal(item.agentTrace.memoryUsed, false)
  assert.equal(item.timeline.length, 5)
  assert.equal(item.agentTrace.tools[0].name, 'lookup_venue_rules')

  const regeneration = await post(`/api/battle-books/${item.id}/regenerate`, { budgetRange: 'high' })
  assert.equal(regeneration.status, 200)
  const { item: updated } = await regeneration.json()
  assert.equal(updated.id, item.id)
  assert.equal(updated.shareToken, item.shareToken)
  assert.equal(updated.input.budgetRange, 'high')
  assert.equal(updated.agentTrace.memoryUsed, true)

  const shared = await fetch(base + '/api/shared/' + updated.shareToken)
  assert.equal(shared.status, 200)
  assert.equal((await shared.json()).item.id, item.id)

  const writerRequests = received.filter(({ body }) => body.response_format?.type === 'json_schema')
  assert.equal(writerRequests.length, 2)
  assert.equal(JSON.parse(writerRequests[1].body.messages.at(-1).content).memory.previousPreferences.budgetRange, 'low')
  assert.ok(received.every(({ path }) => path === '/v1/chat/completions'))

  const { config } = require('../src/config')
  config.agentCompactOutput = true
  const compact = await post('/api/battle-books/generate', input)
  assert.equal(compact.status, 201)
  const compactItem = (await compact.json()).item
  assert.equal(compactItem.agentTrace.engine, 'langgraph')
  assert.equal(compactItem.agentTrace.outputMode, 'compact')
  assert.match(compactItem.timeline.find(({ phase }) => phase === 'after_event').note, /提前核对散场后的末班车/)

  config.agentRolloutPercent = 0
  const control = await post('/api/battle-books/generate', input)
  assert.equal(control.status, 201)
  assert.equal((await control.json()).item.agentTrace, undefined)
  assert.equal(received.at(-1).path, '/v1/responses')
  assert.equal((await (await fetch(base + '/api/health')).json()).battleBookAgentEnabled, false)
})
