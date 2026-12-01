import type { CategoryInitialState, GroupDTO } from './api'

export type GroupOpenState = Record<number, boolean>

/** 按站点配置生成分组初始展开状态，仅带子分类的分组参与展开。 */
export function initialGroupOpenState(groups: GroupDTO[], mode: CategoryInitialState): GroupOpenState {
  const state: GroupOpenState = {}
  if (mode !== 'expanded') return state
  for (const group of groups) {
    if (group.categories?.length) state[group.id] = true
  }
  return state
}

/** 数据刷新后补齐新增分组的默认值，保留访客已手动调整的状态。 */
export function mergeGroupOpenState(
  current: GroupOpenState,
  groups: GroupDTO[],
  mode: CategoryInitialState,
): GroupOpenState {
  return { ...initialGroupOpenState(groups, mode), ...current }
}

/** 切换分组展开状态；手风琴模式下展开时会收缩其他分组。 */
export function toggleGroupOpenState(
  current: GroupOpenState,
  groupId: number,
  groups: GroupDTO[],
  accordion: boolean,
): GroupOpenState {
  const open = !current[groupId]
  if (!open || !accordion) return { ...current, [groupId]: open }
  const next: GroupOpenState = { ...current, [groupId]: true }
  for (const group of groups) {
    if (group.id !== groupId && group.categories?.length) next[group.id] = false
  }
  return next
}
