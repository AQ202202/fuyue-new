const toolLabels = {
  lookup_venue_rules: '场馆规则',
  plan_arrival_route: '去程规划',
  assess_return_risk: '散场风险',
}

const statusLabels = {
  matched: '已匹配场馆资料',
  map: '已取得地图路线',
  estimate: '仅有离线估算',
  advisory: '通用风险建议',
  missing: '信息不足，待核实',
  error: '查询失败，待核实',
}

const reasonLabels = {
  initial_evidence: '收集初始信息',
  review_evidence: '检查已有信息',
  evidence_gap: '发现信息缺口',
  return_priority: '优先考虑返程',
}

export function AgentRunDetails({ trace }) {
  const isAgent = trace?.engine === 'langgraph'
  const tools = trace?.tools || []
  const decisions = trace?.decisions || []
  let summary = '这份手册没有可展示的执行记录。'

  if (isAgent) {
    summary = trace.outputMode === 'compact'
      ? 'Agent 已为去程、入场和散场生成建议，并填入手册。'
      : 'Agent 已生成赴约手册。'
  } else if (trace?.engine === 'fallback') {
    summary = trace.errorType === 'ModelNotConfigured'
      ? '模型服务尚未配置，本次使用基础模板。'
      : 'Agent 未能完成手册，本次使用基础模板。'
  }

  return (
    <details className="panel-v3 panel-v3-light agent-run-details">
      <summary>查看手册生成过程</summary>
      <p className="section-subcopy-v3">{summary}</p>
      {isAgent && trace.memoryUsed ? <p>本次参考了同一本手册的历史偏好。</p> : null}
      {decisions.length > 0 ? (
        <>
          <h3>规划步骤</h3>
          <ol>
            {decisions.map((step, index) => (
              <li key={index}>
                {reasonLabels[step.reason] || '检查任务'} · {step.tools?.map((name) => toolLabels[name] || name).join('、') || '结束规划'}
              </li>
            ))}
          </ol>
        </>
      ) : null}
      {tools.length > 0 ? (
        <>
          <h3>工具返回结果</h3>
          <ul>
            {tools.map(({ name, status }) => (
              <li key={name}>{toolLabels[name] || name} · {statusLabels[status] || '结果待核实'}</li>
            ))}
          </ul>
        </>
      ) : null}
    </details>
  )
}
