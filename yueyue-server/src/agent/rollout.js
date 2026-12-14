const { createHash } = require('node:crypto')

function parseRolloutPercent(value) {
  if (value === undefined) return 100
  if (!/^\d{1,3}$/.test(value) || Number(value) > 100) return 0
  return Number(value)
}

function selectCohort(id, percent) {
  const hash = createHash('sha256').update(id).digest().readUInt32BE(0)
  return hash / 2 ** 32 * 100 < percent ? 'agent' : 'legacy'
}

module.exports = { parseRolloutPercent, selectCohort }
