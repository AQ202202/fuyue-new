const { performance } = require('node:perf_hooks')
const { nanoid } = require('nanoid')
const { config, isOpenAIConfigured } = require('./config')
const {
  normalizeBattleBookContent,
  buildFallbackBattleBookContent,
} = require('./generator')
const { runBattleBookAgent } = require('./agent/battle-book-agent')
const { selectCohort } = require('./agent/rollout')
const { runLegacyBattleBook } = require('./legacy-battle-book')
const { sanitizeBattleBookInput } = require('./utils')
const { findVenueRule, listVenueRules } = require('./venue-rules')
const {
  deleteStoredBattleBookById,
  getStoredBattleBookById,
  getStoredBattleBookByShareToken,
  listStoredBattleBooks,
  saveBattleBook,
} = require('./storage')

async function buildAndSaveBattleBook(input, options = {}) {
  const normalizedInput = sanitizeBattleBookInput(input)
  const venueRule = findVenueRule(normalizedInput)

  const id = options.id || nanoid(10)
  const shareToken = options.shareToken || nanoid(12)
  const configured = isOpenAIConfigured()
  const tracked = configured && config.agentEnabled
  const cohort = selectCohort(id, tracked ? config.agentRolloutPercent : 0)
  const startedAt = performance.now()
  let parsed
  let engine
  let agentTrace
  let completed = false
  let totalTokens = null

  try {
    if (!configured) {
      parsed = buildFallbackBattleBookContent(normalizedInput, venueRule)
      engine = 'fallback'
      if (config.agentEnabled) {
        agentTrace = { engine, errorType: 'ModelNotConfigured', tools: [], decisions: [] }
      }
    } else if (cohort === 'agent') {
      const result = await runBattleBookAgent({
        input: normalizedInput,
        venueRule,
        memory: options.memory,
      })
      parsed = result.content
      agentTrace = result.trace
      engine = agentTrace.engine
      totalTokens = agentTrace.totalTokens
    } else {
      const result = await runLegacyBattleBook(normalizedInput, venueRule)
      parsed = result.content
      engine = result.engine
      totalTokens = result.totalTokens
    }

    parsed = normalizeBattleBookContent(parsed, normalizedInput)
    completed = true
  } finally {
    if (tracked) {
      console.info(JSON.stringify({
        event: 'battle_book_generation',
        cohort,
        operation: options.id ? 'regenerate' : 'generate',
        outcome: completed ? engine : 'error',
        durationMs: Math.round(performance.now() - startedAt),
        totalTokens,
        toolCalls: agentTrace?.tools.length || 0,
        replannedAfterGap: agentTrace?.decisions.some(({ reason, action }) => reason === 'evidence_gap' && action === 'query') || false,
      }))
    }
  }

  const item = {
    id,
    userId: 'demo-user',
    input: normalizedInput,
    venueRules: venueRule,
    ...parsed,
    ...(agentTrace && { agentTrace }),
    shareToken,
    createdAt: options.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }

  await saveBattleBook(item)
  return item
}

async function generateBattleBook(input) {
  return buildAndSaveBattleBook(input)
}

async function regenerateBattleBookById(id, overrides = {}) {
  const existing = await getStoredBattleBookById(id)

  if (!existing) {
    const error = new Error('没有找到要重新生成的赴约手册。')
    error.statusCode = 404
    throw error
  }

  return buildAndSaveBattleBook(
    {
      ...existing.input,
      ...overrides,
    },
    {
      id: existing.id,
      shareToken: existing.shareToken,
      createdAt: existing.createdAt,
      memory: {
        previousPreferences: {
          travelPreference: existing.input.travelPreference,
          budgetRange: existing.input.budgetRange,
        },
        previousCoverage: existing.agentTrace?.tools || [],
        instruction: '优先使用本次输入。历史工具状态仅用于规划复查，不能作为当前事实。',
      },
    }
  )
}

async function listBattleBooks() {
  return listStoredBattleBooks()
}

async function getBattleBookById(id) {
  return getStoredBattleBookById(id)
}

async function deleteBattleBookById(id) {
  return deleteStoredBattleBookById(id)
}

async function getSharedBattleBook(token) {
  return getStoredBattleBookByShareToken(token)
}

module.exports = {
  deleteBattleBookById,
  generateBattleBook,
  getBattleBookById,
  getSharedBattleBook,
  listBattleBooks,
  listVenueRules,
  regenerateBattleBookById,
}
