const assert = require('node:assert/strict')
const { test } = require('node:test')
const { AIMessage } = require('@langchain/core/messages')
const { runBattleBookAgent } = require('../src/agent/battle-book-agent')
const { buildFallbackBattleBookContent } = require('../src/generator')
const { sanitizeBattleBookInput } = require('../src/utils')
const { findVenueRule } = require('../src/venue-rules')

const input = sanitizeBattleBookInput({
  sceneType: 'concert', eventName: '示例演唱会', city: '北京', venue: '国家体育场',
  eventDate: '2027-05-01', startTime: '19:30', departureCity: '北京南站', budgetRange: 'mid',
})
const venueRule = findVenueRule(input)
const validBook = buildFallbackBattleBookContent(input, venueRule)

function scriptedModel(plan, write = () => validBook) {
  let turn = 0
  return {
    bindTools(tools) {
      assert.deepEqual(tools.map((item) => item.name), [
        'lookup_venue_rules', 'plan_arrival_route', 'assess_return_risk',
      ])
      return {
        invoke: async (messages) => {
          const actions = plan(messages, turn++)
          return new AIMessage({
            content: actions.length ? '' : '已收集所需信息',
            usage_metadata: { input_tokens: 5, output_tokens: 5, total_tokens: 10 },
            tool_calls: actions.map((name, i) => ({ name, args: {}, id: `call_${turn}_${i}` })),
          })
        },
      }
    },
    withStructuredOutput(_schema, options) {
      assert.equal(options.method, 'jsonSchema')
      return {
        invoke: async (messages) => ({
          parsed: write(JSON.parse(messages.at(-1).content)),
          raw: new AIMessage({
            content: '', usage_metadata: { input_tokens: 20, output_tokens: 10, total_tokens: 30 },
          }),
        }),
      }
    },
  }
}

test('matches venue and replans using real graph messages and route service evidence', async () => {
  let writerInput
  const model = scriptedModel((messages, turn) => {
    if (turn === 0) return ['lookup_venue_rules']
    if (turn === 1) {
      assert.equal(JSON.parse(messages.at(-1).content).status, 'matched')
      return ['plan_arrival_route']
    }
    assert.equal(JSON.parse(messages.at(-1).content).status, 'map')
    return []
  }, (payload) => {
    writerInput = payload
    return validBook
  })
  const result = await runBattleBookAgent({ input, venueRule }, {
    model,
    routeService: async ({ origin, destination }) => {
      assert.equal(origin.name, '北京南站')
      assert.equal(destination.name, input.venue)
      return { recommended: { mode: 'transit', durationMinutes: 55 }, meta: { amapConfigured: true } }
    },
  })
  assert.equal(result.trace.engine, 'langgraph')
  assert.equal(result.trace.planningTurns, 3)
  assert.equal(result.trace.totalTokens, 60)
  assert.deepEqual(result.trace.tools.map(({ status }) => status), ['matched', 'map'])
  assert.equal(writerInput.evidence[1].recommended.durationMinutes, 55)
})

test('replans to return risk after route failure and passes scoped memory to the writer', async () => {
  const memory = { previousPreferences: { budgetRange: 'mid' } }
  let recordedMemory
  const model = scriptedModel((messages, turn) => {
    if (turn === 0) return ['plan_arrival_route']
    if (turn === 1) {
      assert.equal(JSON.parse(messages.at(-1).content).status, 'error')
      return ['assess_return_risk']
    }
    return []
  }, (payload) => {
    recordedMemory = payload.memory
    return validBook
  })
  const result = await runBattleBookAgent({ input, venueRule, memory }, {
    model,
    routeService: async () => { throw new Error('map temporarily unavailable') },
  })
  assert.equal(result.trace.engine, 'langgraph')
  assert.equal(result.trace.memoryUsed, true)
  assert.deepEqual(result.trace.decisions[1], {
    reason: 'evidence_gap', action: 'query', tools: ['assess_return_risk'],
  })
  assert.deepEqual(recordedMemory, memory)
  assert.deepEqual(result.trace.tools.map(({ status }) => status), ['error', 'advisory'])
})

test('records missing data and executes a repeated tool only once', async () => {
  const model = scriptedModel(() => ['lookup_venue_rules', 'plan_arrival_route'])
  const result = await runBattleBookAgent({
    input: { ...input, departureCity: '' }, venueRule: null,
  }, { model })
  assert.equal(result.trace.engine, 'langgraph')
  assert.equal(result.trace.planningTurns, 4)
  assert.deepEqual(result.trace.tools.map(({ status }) => status), ['missing', 'missing'])
})

test('labels offline cross-city data as estimates', async () => {
  const model = scriptedModel((_messages, turn) => turn === 0 ? ['plan_arrival_route'] : [])
  const result = await runBattleBookAgent({
    input: { ...input, isCrossCity: true, departureCity: '天津' }, venueRule,
  }, { model })
  assert.equal(result.trace.engine, 'langgraph')
  assert.deepEqual(result.trace.tools, [{ name: 'plan_arrival_route', status: 'estimate' }])
})

test('falls back on invalid timeline and preserves completed tool trace', async () => {
  const model = scriptedModel(
    (_messages, turn) => turn === 0 ? ['lookup_venue_rules'] : [],
    () => ({ ...validBook, timeline: Array(5).fill(validBook.timeline[0]) }),
  )
  const result = await runBattleBookAgent({ input, venueRule }, { model })
  assert.equal(result.trace.engine, 'fallback')
  assert.deepEqual(result.trace.tools, [{ name: 'lookup_venue_rules', status: 'matched' }])
  assert.equal(new Set(result.content.timeline.map(({ phase }) => phase)).size, 5)
})

test('falls back on model outage', async () => {
  const model = scriptedModel(() => { throw new Error('provider unavailable') })
  const result = await runBattleBookAgent({ input, venueRule }, { model })
  assert.equal(result.trace.engine, 'fallback')
  assert.equal(result.content.timeline.length, 5)
})
