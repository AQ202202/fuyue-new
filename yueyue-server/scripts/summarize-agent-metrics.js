const { createInterface } = require('node:readline')

async function main() {
  const cohorts = new Map()
  for await (const line of createInterface({ input: process.stdin })) {
    let event
    try {
      event = JSON.parse(line)
    } catch {
      continue
    }
    if (event?.event !== 'battle_book_generation' || !['agent', 'legacy'].includes(event.cohort) ||
        !['generate', 'regenerate'].includes(event.operation) || !Number.isFinite(event.durationMs)) continue
    const key = `${event.cohort}/${event.operation}`
    const group = cohorts.get(key) || { latency: [], fallback: 0, errors: 0, toolCalls: 0, replans: 0, tokenSum: 0, tokenSamples: 0 }
    group.latency.push(event.durationMs)
    group.fallback += Number(event.outcome === 'fallback')
    group.errors += Number(event.outcome === 'error')
    group.toolCalls += Number(event.toolCalls) || 0
    group.replans += Number(event.replannedAfterGap === true)
    if (Number.isFinite(event.totalTokens)) {
      group.tokenSum += event.totalTokens
      group.tokenSamples += 1
    }
    cohorts.set(key, group)
  }

  const result = Object.fromEntries([...cohorts].map(([key, group]) => {
    const { latency, fallback, errors, toolCalls, replans, tokenSum, tokenSamples } = group
    latency.sort((a, b) => a - b)
    const count = latency.length
    return [key, {
      count,
      fallbackRate: fallback / count,
      errorRate: errors / count,
      p50Ms: latency[Math.ceil(count * 0.5) - 1],
      p95Ms: latency[Math.ceil(count * 0.95) - 1],
      meanTools: toolCalls / count,
      tokenSamples,
      meanTokens: tokenSamples ? tokenSum / tokenSamples : null,
      replannedAfterGapRate: replans / count,
    }]
  }))

  console.log(JSON.stringify(result, null, 2))
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
