import { Link } from 'react-router-dom'

const plannerSteps = [
  { key: 'basic', title: '基础信息', href: '/planner/basic' },
  { key: 'rules', title: '场馆规则', href: '/planner/rules' },
  { key: 'travel', title: '路线与返程', href: '/planner/travel' },
  { key: 'ticket', title: '门票与位置', href: '/planner/ticket' },
  { key: 'social', title: '搭子 / 物料 / 会合', href: '/planner/social' },
]

function getStepMeta(stepKey) {
  const currentIndex = plannerSteps.findIndex((step) => step.key === stepKey)

  if (currentIndex === -1) {
    return {
      previousStep: null,
      nextStep: null,
      currentIndex: -1,
      totalSteps: plannerSteps.length,
    }
  }

  return {
    previousStep: plannerSteps[currentIndex - 1] || null,
    nextStep: plannerSteps[currentIndex + 1] || null,
    currentIndex,
    totalSteps: plannerSteps.length,
  }
}

export function PlannerStepActions({ stepKey }) {
  const { previousStep, nextStep, currentIndex, totalSteps } = getStepMeta(stepKey)

  if (currentIndex === -1) return null

  return (
    <>
      {/* 桌面端内联导航 */}
      <section className="planner-step-actions planner-step-actions-desktop" aria-label="模块分页跳转">
        <div className="planner-step-actions-copy">
          <p className="planner-section-title">模块跳转</p>
          <strong>
            第 {currentIndex + 1} 步 / 共 {totalSteps} 步
          </strong>
        </div>

        <div className="planner-step-actions-buttons">
          {previousStep ? (
            <Link className="planner-secondary-link" to={previousStep.href}>
              上一步：{previousStep.title}
            </Link>
          ) : (
            <span className="planner-step-actions-spacer" aria-hidden="true" />
          )}

          <Link className="hero-primary-v3" to={nextStep ? nextStep.href : '/planner/overview'}>
            {nextStep ? `下一步：${nextStep.title}` : '查看整份计划'}
          </Link>
        </div>
      </section>

      {/* 移动端悬浮下一步按钮 */}
      <div className="planner-float-next">
        <Link className="planner-float-next-btn" to={nextStep ? nextStep.href : '/planner/overview'}>
          {nextStep ? (
            <>
              <span>{nextStep.title}</span>
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M7.5 5L12.5 10L7.5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </>
          ) : (
            '完成'
          )}
        </Link>
      </div>
    </>
  )
}
