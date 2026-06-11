import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { listVenueRules } from '../../api'
import { PlannerStepActions } from '../../components/planner/PlannerStepActions'
import { searchEventCatalog } from '../../data/eventCatalog'
import { usePlannerDraft } from '../../store/plannerDraft'

export function BasicModulePage() {
  const [searchParams] = useSearchParams()
  const { draft, updateDraft } = usePlannerDraft()
  const [catalog, setCatalog] = useState([])

  // 加载场馆数据库
  useEffect(() => {
    let ignore = false

    async function loadCatalog() {
      try {
        const data = await listVenueRules()
        if (!ignore) {
          setCatalog(data.items || [])
        }
      } catch {
        if (!ignore) {
          setCatalog([])
        }
      }
    }

    loadCatalog()

    return () => {
      ignore = true
    }
  }, [])

  // 城市选项（从数据库提取并去重排序）
  const cityOptions = useMemo(() => {
    const cities = catalog
      .filter((item) => item.scenes?.includes(draft.sceneType))
      .map((item) => item.city)
      .filter(Boolean)
    return [...new Set([...cities, draft.city].filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, 'zh-CN'),
    )
  }, [catalog, draft.sceneType, draft.city])

  // 场馆选项（根据所选城市过滤）
  const venueOptions = useMemo(() => {
    const venues = catalog
      .filter((item) => {
        if (!draft.city) return true
        return item.city === draft.city
      })
      .map((item) => item.venueName || item.venue)
      .filter(Boolean)
    return [...new Set([...venues, draft.venue].filter(Boolean))]
  }, [catalog, draft.city, draft.venue])

  // 活动名称联想
  const eventSuggestions = useMemo(
    () => searchEventCatalog(draft.eventName, draft.sceneType),
    [draft.eventName, draft.sceneType],
  )
  const hasSearchKeyword = String(draft.eventName || '').trim().length >= 2

  // 监听场景类型参数
  useEffect(() => {
    const scene = searchParams.get('scene')
    if (scene && ['concert', 'festival', 'match'].includes(scene) && scene !== draft.sceneType) {
      updateDraft({ sceneType: scene })
    }
  }, [draft.sceneType, searchParams, updateDraft])

  // 选择建议项时自动填充
  function handleSelectSuggestion(item) {
    updateDraft({
      eventName: item.eventName,
      city: item.city,
      venue: item.venue,
      eventDate: item.eventDate,
      startTime: item.startTime,
    })
  }

  // 清除城市时同时清除场馆
  function handleCityChange(city) {
    updateDraft({ city, venue: '' })
  }

  return (
    <section className="planner-module-card">
      <div className="planner-module-header">
        <div>
          <p className="planner-section-title">基础信息</p>
          <h2>填写活动信息</h2>
        </div>
      </div>

      <div className="planner-module-form">
        {/* 场景选择 */}
        <label className="planner-field">
          <span>活动类型</span>
          <select
            onChange={(event) => updateDraft({ sceneType: event.target.value })}
            value={draft.sceneType}
          >
            <option value="concert">演唱会</option>
            <option value="festival">音乐节</option>
            <option value="match">球赛</option>
          </select>
        </label>

        {/* 活动名称 */}
        <label className="planner-field">
          <span>活动名称</span>
          <input
            onChange={(event) => updateDraft({ eventName: event.target.value })}
            placeholder="输入活动名称搜索，如：周杰伦演唱会"
            type="text"
            value={draft.eventName}
          />
        </label>

        {/* 搜索建议 */}
        {eventSuggestions.length > 0 && (
          <div className="planner-suggestion-list">
            <div className="planner-suggestion-head">
              <strong>选择场次自动填充</strong>
            </div>
            {eventSuggestions.map((item) => (
              <button
                className="planner-suggestion-item"
                key={item.id}
                onClick={() => handleSelectSuggestion(item)}
                type="button"
              >
                <strong>{item.eventName}</strong>
                <span>{[item.city, item.venue].filter(Boolean).join(' · ')}</span>
                <span className="planner-suggestion-meta">{[item.eventDate, item.startTime].filter(Boolean).join(' ')}</span>
              </button>
            ))}
          </div>
        )}

        {/* 城市选择 */}
        <label className="planner-field">
          <span>城市</span>
          <select
            onChange={(event) => handleCityChange(event.target.value)}
            value={draft.city}
          >
            <option value="">请选择城市</option>
            {cityOptions.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </label>

        {/* 场馆选择 */}
        <label className="planner-field">
          <span>场馆</span>
          {venueOptions.length > 0 ? (
            <select
              onChange={(event) => updateDraft({ venue: event.target.value })}
              value={draft.venue}
            >
              <option value="">请选择场馆</option>
              {venueOptions.map((venue) => (
                <option key={venue} value={venue}>
                  {venue}
                </option>
              ))}
            </select>
          ) : (
            <input
              onChange={(event) => updateDraft({ venue: event.target.value })}
              placeholder={draft.city ? '该城市暂无预置场馆，请手动输入' : '请先选择城市'}
              type="text"
              value={draft.venue}
            />
          )}
        </label>

        {/* 活动日期 */}
        <label className="planner-field">
          <span>活动日期</span>
          <input
            onChange={(event) => updateDraft({ eventDate: event.target.value })}
            type="date"
            value={draft.eventDate}
          />
        </label>

        {/* 活动时间 */}
        <label className="planner-field">
          <span>活动时间</span>
          <input
            onChange={(event) => updateDraft({ startTime: event.target.value })}
            placeholder="例如：19:30"
            type="time"
            value={draft.startTime}
          />
        </label>
      </div>

      <PlannerStepActions stepKey="basic" />
    </section>
  )
}
