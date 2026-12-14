const { tool } = require('langchain')
const { z } = require('zod')
const { getRoutePlan } = require('../map-service')

function createPlanningTools(input, venueRule, routeService = getRoutePlan) {
  return [
    tool(() => ({
      status: venueRule ? 'matched' : 'missing',
      rule: venueRule,
    }), {
      name: 'lookup_venue_rules',
      description: '查询本次活动场馆的规则、禁带物品、交通提示与来源。查无规则时，请提示核对本场公告。',
      schema: z.object({}),
    }),
    tool(async () => {
      const origin = !input.isCrossCity && (input.originInput || input.departureCity)
      if (!origin && !(input.isCrossCity && input.departureCity)) {
        return { status: 'missing', reason: '缺少出发地点或跨城出发城市' }
      }
      const result = await routeService({
        origin: origin ? { name: String(origin).slice(0, 150), city: input.city } : null,
        destination: { name: input.venue, city: input.city },
        departureCity: input.departureCity,
        isCrossCity: Boolean(input.isCrossCity),
        eventDate: input.eventDate,
        startTime: input.startTime,
        arrivalBufferMinutes: Number(input.arrivalBufferMinutes) || 90,
        travelPreference: input.travelPreference,
      })
      if (result.recommended && result.meta?.amapConfigured && !result.meta.source) {
        const { mode, durationMinutes, departureTimeRecommended } = result.recommended
        return { status: 'map', recommended: { mode, durationMinutes, departureTimeRecommended } }
      }
      return {
        status: 'estimate',
        reason: input.isCrossCity
          ? '只可提供跨城交通方式和时间估算，未查询车次、实时票价或余票'
          : '地图路线暂不可用，请以当天导航为准',
      }
    }, {
      name: 'plan_arrival_route',
      description: '使用用户填写的出发地规划去程，区分地图路线与离线估算。没有出发地时无法规划。',
      schema: z.object({}),
    }),
    tool(() => ({
      status: 'advisory',
      crossCity: Boolean(input.isCrossCity),
      priorities: [
        '提前确认本场散场时间和返程末班车',
        '预留安检、散场人流和换乘缓冲',
        '准备散场后可步行到达的备用上车点',
      ],
    }), {
      name: 'assess_return_risk',
      description: '在跨城、赶车或地图信息不足时提供散场风险兜底建议。此工具没有实时班次信息。',
      schema: z.object({}),
    }),
  ]
}

module.exports = { createPlanningTools }
