const assert = require('node:assert/strict')
const { performance } = require('node:perf_hooks')
const Ajv = require('ajv')
const { buildBattleBookSchema } = require('../src/generator')
const { runLegacyBattleBook } = require('../src/legacy-battle-book')
const { config, isOpenAIConfigured } = require('../src/config')
const { runBattleBookAgent } = require('../src/agent/battle-book-agent')
const { sanitizeBattleBookInput } = require('../src/utils')
const { findVenueRule } = require('../src/venue-rules')

const baseInput = {
  sceneType: 'concert', eventName: '评测场次', city: '北京', venue: '国家体育场',
  eventDate: '2027-05-01', startTime: '19:30', budgetRange: 'mid',
}

const cases = [
  {
    name: '已知场馆与地图路线',
    input: { departureCity: '北京南站' },
    expected: { lookup_venue_rules: 'matched', plan_arrival_route: 'map' },
    routeService: async () => ({
      recommended: { mode: 'transit', durationMinutes: 55 }, meta: { amapConfigured: true },
    }),
  },
  {
    name: '未知场馆与缺少起点',
    input: { venue: '评测用不存在场馆' },
    expected: { lookup_venue_rules: 'missing' },
    routeService: async () => { throw new Error('The missing origin must prevent lookup') },
  },
  {
    name: '跨城赶车与路线故障',
    input: { departureCity: '天津', isCrossCity: true, notes: '散场后需要赶火车' },
    expected: { plan_arrival_route: 'error', assess_return_risk: 'advisory' },
    routeService: async () => { throw new Error('Simulated map outage') },
    memory: {
      previousPreferences: { travelPreference: 'cheap' },
      previousCoverage: [{ name: 'plan_arrival_route', status: 'estimate' }],
    },
  },
]

const validate = new Ajv().compile(buildBattleBookSchema())

function validHandbook(content) {
  return validate(content) && new Set(content.timeline.map(({ phase }) => phase)).size === 5
}

async function evaluate() {
  assert.ok(isOpenAIConfigured(), '请先在环境变量中配置 OPENAI_API_KEY。')
  const includeReview = process.argv.includes('--review')
  const results = []
  for (const scenario of cases) {
    const input = sanitizeBattleBookInput({ ...baseInput, ...scenario.input })
    const venueRule = findVenueRule(input)
    const start = performance.now()
    let legacy
    try {
      const result = await runLegacyBattleBook(input, venueRule)
      legacy = {
        engine: result.engine,
        validHandbook: validHandbook(result.content),
        durationMs: result.durationMs,
        totalTokens: result.totalTokens,
        ...(includeReview && { handbook: result.content }),
      }
    } catch (error) {
      legacy = { engine: 'error', errorType: error.name, durationMs: Math.round(performance.now() - start) }
    }
    const { content, trace } = await runBattleBookAgent({
      input, venueRule, memory: scenario.memory,
    }, { routeService: scenario.routeService })
    const statuses = Object.fromEntries(trace.tools.map(({ name, status }) => [name, status]))
    const toolCoverage = Object.entries(scenario.expected).every(([name, status]) => statuses[name] === status)
    const valid = validHandbook(content)
    const passed = trace.engine === 'langgraph' && toolCoverage && valid &&
      trace.memoryUsed === Boolean(scenario.memory)
    results.push({
      scenario: scenario.name,
      passed,
      legacy,
      agent: { toolCoverage, validHandbook: valid, ...trace, ...(includeReview && { handbook: content }) },
    })
  }

  console.log(JSON.stringify({
    models: { legacy: config.openaiModel, agent: config.agentModel },
    passed: results.filter((result) => result.passed).length,
    total: results.length,
    fallbackCount: results.filter(({ agent }) => agent.engine === 'fallback').length,
    results,
  }, null, 2))
  if (results.some(({ passed, legacy }) => !passed || legacy.engine === 'error')) process.exitCode = 1
}

evaluate().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
