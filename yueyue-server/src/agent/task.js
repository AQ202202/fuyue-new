function understandTask(input) {
  const localOrigin = String(input.originInput || input.departureCity || '').trim()
  const hasOrigin = input.isCrossCity ? Boolean(input.departureCity) : Boolean(localOrigin)
  const urgentReturn = /赶车|赶火车|高铁|火车|航班|飞机|末班|当天返回/.test(input.notes || '')
  return {
    scene: input.sceneType,
    arrival: hasOrigin ? (input.isCrossCity ? 'cross_city_estimate' : 'local_route') : 'missing_origin',
    returnPriority: urgentReturn || input.isCrossCity ? 'high' : 'normal',
    budgetRange: input.budgetRange,
  }
}

function describePlanningDecision(task, observations) {
  const last = observations.at(-1)
  if (!last) return 'initial_evidence'
  if (['missing', 'error', 'estimate'].includes(last.status)) return 'evidence_gap'
  if (task.returnPriority === 'high' && !observations.some(({ tool }) => tool === 'assess_return_risk')) {
    return 'return_priority'
  }
  return 'review_evidence'
}

module.exports = { understandTask, describePlanningDecision }
