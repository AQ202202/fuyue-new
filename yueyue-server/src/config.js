const dotenv = require('dotenv')
const { parseRolloutPercent } = require('./agent/rollout')

dotenv.config()

const timeoutOverride = Number(process.env.AGENT_TIMEOUT_MS)
const agentTimeoutMs = Number.isInteger(timeoutOverride) && timeoutOverride >= 5000 && timeoutOverride <= 240000
  ? timeoutOverride
  : null

const config = {
  agentTimeoutMs,
  agentCompactOutput: process.env.AGENT_OUTPUT_MODE === 'compact',
  port: Number(process.env.PORT || 4000),
  openaiApiKey: process.env.OPENAI_API_KEY || '',
  openaiBaseUrl: process.env.OPENAI_BASE_URL || '',
  openaiModel: process.env.OPENAI_MODEL || 'gpt-5.4-mini',
  agentEnabled: process.env.BATTLE_BOOK_AGENT_ENABLED === 'true',
  agentRolloutPercent: parseRolloutPercent(process.env.BATTLE_BOOK_AGENT_ROLLOUT_PERCENT),
  agentModel: process.env.AGENT_MODEL || process.env.OPENAI_MODEL || 'gpt-5.4-mini',
  databaseUrl: process.env.DATABASE_URL || '',
  amapWebKey: process.env.AMAP_WEB_KEY || '',
}

function isOpenAIConfigured() {
  return Boolean(config.openaiApiKey)
}

function isAmapConfigured() {
  return Boolean(config.amapWebKey)
}

module.exports = {
  config,
  isAmapConfigured,
  isOpenAIConfigured,
}
