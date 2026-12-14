const { performance } = require('node:perf_hooks')
const { config } = require('./config')
const { buildBattleBookPrompt, buildBattleBookSchema, buildFallbackBattleBookContent } = require('./generator')
const { getOpenAIClient } = require('./openai-client')

async function runLegacyBattleBook(input, venueRule) {
  const start = performance.now()
  const response = await getOpenAIClient().responses.create({
    model: config.openaiModel,
    reasoning: { effort: 'low' },
    input: buildBattleBookPrompt(input, venueRule),
    max_output_tokens: 2200,
    text: {
      format: {
        type: 'json_schema',
        name: 'battle_book',
        strict: true,
        schema: buildBattleBookSchema(),
      },
    },
  })

  const totalTokens = response.usage?.total_tokens ?? null
  let content
  try {
    content = JSON.parse(response.output_text)
  } catch {
    content = buildFallbackBattleBookContent(input, venueRule)
    return { content, totalTokens, engine: 'fallback', durationMs: Math.round(performance.now() - start) }
  }

  return { content, totalTokens, engine: 'legacy', durationMs: Math.round(performance.now() - start) }
}

module.exports = { runLegacyBattleBook }
