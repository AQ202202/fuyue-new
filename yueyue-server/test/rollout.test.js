const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const { resolve } = require('node:path')
const { test } = require('node:test')
const { parseRolloutPercent, selectCohort } = require('../src/agent/rollout')
const { understandTask } = require('../src/agent/task')

test('rollout honors boundaries, fails closed on invalid settings and assigns stable cohorts', () => {
  assert.equal(parseRolloutPercent(undefined), 100)
  assert.equal(parseRolloutPercent('10'), 10)
  for (const invalid of ['-1', '101', '10%', '', '0.4']) {
    assert.equal(parseRolloutPercent(invalid), 0)
  }
  const ids = Array.from({ length: 1000 }, (_, index) => `book-${index}`)
  assert.ok(ids.every((id) => selectCohort(id, 0) === 'legacy' && selectCohort(id, 100) === 'agent'))
  const treatment = ids.filter((id) => selectCohort(id, 20) === 'agent')
  assert.ok(treatment.length > 150 && treatment.length < 250)
  assert.deepEqual(ids.filter((id) => selectCohort(id, 20) === 'agent'), treatment)
})

test('task understanding distinguishes missing origin, cross-city estimate and urgent return', () => {
  assert.equal(understandTask({}).arrival, 'missing_origin')
  assert.equal(understandTask({ originInput: '五道口' }).arrival, 'local_route')
  const crossCity = understandTask({ departureCity: '天津', isCrossCity: true, notes: '散场后赶火车' })
  assert.equal(crossCity.arrival, 'cross_city_estimate')
  assert.equal(crossCity.returnPriority, 'high')
})

test('metrics aggregate by cohort and operation, including failures and fallback cases', () => {
  const base = { event: 'battle_book_generation', cohort: 'agent', operation: 'generate' }
  const events = [
    { ...base, outcome: 'langgraph', durationMs: 10, toolCalls: 2, replannedAfterGap: true, totalTokens: 100 },
    { ...base, outcome: 'fallback', durationMs: 30 },
    { ...base, cohort: 'legacy', outcome: 'error', durationMs: 40 },
    { ...base, operation: 'regenerate', outcome: 'langgraph', durationMs: 25 },
  ]
  const result = spawnSync(process.execPath, [resolve(__dirname, '../scripts/summarize-agent-metrics.js')], {
    encoding: 'utf8', input: 'non-json log line\n' + events.map((event) => JSON.stringify(event)).join('\n'),
  })
  assert.equal(result.status, 0)
  const metrics = JSON.parse(result.stdout)
  assert.deepEqual(metrics['agent/generate'], {
    count: 2, fallbackRate: 0.5, errorRate: 0, p50Ms: 10, p95Ms: 30,
    meanTools: 1, tokenSamples: 1, meanTokens: 100, replannedAfterGapRate: 0.5,
  })
  assert.equal(metrics['legacy/generate'].errorRate, 1)
  assert.equal(metrics['agent/regenerate'].count, 1)
})
