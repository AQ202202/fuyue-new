process.env.BATTLE_BOOK_AGENT_ENABLED = 'true'
process.env.BATTLE_BOOK_AGENT_ROLLOUT_PERCENT = '100'

const { isOpenAIConfigured } = require('../src/config')

if (!isOpenAIConfigured()) {
  console.error('请先在 yueyue-server/.env 中配置 OPENAI_API_KEY。')
  process.exitCode = 1
} else {
  const { start } = require('../src/server')
  start().catch((error) => {
    console.error('Agent server failed to start:', error.message)
    process.exitCode = 1
  })
}
