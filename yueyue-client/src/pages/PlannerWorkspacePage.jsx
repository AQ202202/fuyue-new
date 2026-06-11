import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { getBattleBook } from '../api'
import { PlannerDraftProvider, getPlannerModuleStatuses, usePlannerDraft } from '../store/plannerDraft'

const moduleIcons = {
  basic: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10"/>
      <path d="M12 6v6l4 2"/>
    </svg>
  ),
  rules: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>
    </svg>
  ),
  travel: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
    </svg>
  ),
  ticket: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v2z"/>
    </svg>
  ),
  social: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
      <circle cx="9" cy="7" r="4"/>
      <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>
    </svg>
  ),
}

const plannerSteps = [
  { key: 'basic', title: '基础信息', href: '/planner/basic' },
  { key: 'rules', title: '场馆规则', href: '/planner/rules' },
  { key: 'travel', title: '路线与返程', href: '/planner/travel' },
  { key: 'ticket', title: '门票与位置', href: '/planner/ticket' },
  { key: 'social', title: '搭子/物料/汇合', href: '/planner/social' },
]

export function PlannerWorkspacePage() {
  return (
    <PlannerDraftProvider>
      <PlannerWorkspaceInner />
    </PlannerDraftProvider>
  )
}

function PlannerWorkspaceInner() {
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { draft, updateDraft } = usePlannerDraft()
  const [importState, setImportState] = useState({
    loading: Boolean(searchParams.get('from')),
    message: '',
  })
  const moduleStatuses = getPlannerModuleStatuses(draft)
  const readyCount = moduleStatuses.filter((item) => item.ready).length
  const primaryModule = moduleStatuses.find((item) => !item.ready) || moduleStatuses[0]

  // 只有在 /planner 根路径时（没有子路由）才显示入口页面
  const isIndexRoute = location.pathname === '/planner'

  useEffect(() => {
    const scene = searchParams.get('scene')
    if (!scene || !['concert', 'festival', 'match'].includes(scene)) return
    updateDraft({ sceneType: scene })
  }, [searchParams, updateDraft])

  useEffect(() => {
    const fromId = searchParams.get('from')
    if (!fromId) {
      setImportState({ loading: false, message: '' })
      return
    }

    let active = true
    setImportState({ loading: true, message: '' })

    getBattleBook(fromId)
      .then((data) => {
        if (!active || !data?.item?.input) return
        updateDraft(data.item.input)
        setImportState({
          loading: false,
          message: '上一份安排已经带过来了。',
        })
      })
      .catch(() => {
        if (!active) return
        setImportState({
          loading: false,
          message: '没找到那份安排，就从这里重新开始。',
        })
      })

    return () => {
      active = false
    }
  }, [searchParams, updateDraft])

  // 子路由页面只显示 Outlet，不显示入口
  if (!isIndexRoute) {
    return (
      <div className="planner-hub-page">
        <main className="planner-hub-content">
          <Outlet />
        </main>
      </div>
    )
  }

  // 入口页面
  return (
    <div className="planner-hub-page">
      {/* 主入口卡片 */}
      <section className="planner-hub-header planner-hub-header-mobile">
        <div>
          <p className="planner-hero-kicker">活动规划</p>
          <h1>把这场安排收好</h1>
          <p className="planner-hero-copy">路线、票务、搭子和预算，都从这里开始。</p>
          {importState.loading || importState.message ? (
            <p className="planner-hero-copy">
              {importState.loading ? '正在带入上一份安排...' : importState.message}
            </p>
          ) : null}
        </div>

        {/* 五大模块卡片 */}
        <div className="planner-module-cards">
          {plannerSteps.map((step) => {
            const status = moduleStatuses.find((m) => m.key === step.key)
            return (
              <NavLink
                key={step.key}
                to={step.href}
                className={`planner-module-card-item ${status?.ready ? 'ready' : ''}`}
              >
                <span className="planner-module-card-icon">{moduleIcons[step.key]}</span>
                <span className="planner-module-card-title">{step.title}</span>
                {status?.ready && <span className="planner-module-card-check">✓</span>}
              </NavLink>
            )
          })}
        </div>

        {/* 进度和按钮 */}
        <div className="planner-mobile-hero-foot">
          <div className="planner-mobile-progress-card">
            <span>当前进度</span>
            <strong>{readyCount}/{moduleStatuses.length}</strong>
            <p>已经收好 {readyCount} 项。</p>
          </div>

          <div className="planner-mobile-hero-actions">
            <NavLink className="hero-primary-v3" to={primaryModule.href}>
              继续{primaryModule.title}
            </NavLink>
          </div>
        </div>
      </section>

      <main className="planner-hub-content">
        <Outlet />
      </main>
    </div>
  )
}
