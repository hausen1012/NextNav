import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, type ReactNode } from 'react'
import { ApiError, api, type AboutDTO, type IconListParams } from './api'
import {
  getCacheSnapshot,
  invalidatePwaData,
  observeSession,
  resetPwaCache,
  type CacheStateChangeDetail,
  type CacheUpdateDetail,
} from './pwa-cache'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, err) => {
        if (err instanceof ApiError && err.status < 500) return false
        return count < 2
      },
    },
  },
})

export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    const refresh = (event: Event) => {
      const { scopeChanged } = (event as CustomEvent<CacheStateChangeDetail>).detail
      void queryClient.cancelQueries({ queryKey: ['home'] })
      void queryClient.invalidateQueries({ queryKey: ['home'] })
      if (scopeChanged) {
        void queryClient.cancelQueries({ queryKey: ['me'] })
        void queryClient.invalidateQueries({ queryKey: ['me'] })
      }
    }
    const update = (event: Event) => {
      const { path, data } = (event as CustomEvent<CacheUpdateDetail>).detail
      if (path === '/api/home') queryClient.setQueryData(['home'], data)
      if (path === '/api/me') queryClient.setQueryData(['me'], data)
    }

    window.addEventListener('nextnav-cache-state', refresh)
    window.addEventListener('nextnav-cache-updated', update)
    return () => {
      window.removeEventListener('nextnav-cache-state', refresh)
      window.removeEventListener('nextnav-cache-updated', update)
    }
  }, [])

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const requestState = getCacheSnapshot()
      const me = await api.me()
      const current = getCacheSnapshot()
      if (current.scope === requestState.scope && current.epoch === requestState.epoch) {
        await observeSession(me)
      }
      return me
    },
    staleTime: 30_000,
    retry: false,
  })
}

// 首页数据由 Service Worker 缓存兜底，查询层只负责内存中的新鲜度与重连回源。
export function useHome() {
  return useQuery({
    queryKey: ['home'],
    queryFn: api.home,
    staleTime: 30_000,
    retry: false,
    // 跨会话返回时后台校验，显示缓存数据不阻塞。
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  })
}

export function useSettings(enabled = true) {
  return useQuery({
    queryKey: ['settings'],
    queryFn: api.settings,
    enabled,
  })
}

export function useAppearanceSettings(enabled = true) {
  return useQuery({
    queryKey: ['appearance-settings'],
    queryFn: api.appearanceSettings,
    select: (data) => data.appearance,
    enabled,
  })
}

export function useFetchSettings(enabled = true) {
  return useQuery({
    queryKey: ['fetch-settings'],
    queryFn: api.fetchSettings,
    enabled,
  })
}

export function useSecuritySettings() {
  return useQuery({
    queryKey: ['security-settings'],
    queryFn: api.securitySettings,
    select: (data) => data.security,
  })
}

export function useApiToken() {
  return useQuery({
    queryKey: ['api-token'],
    queryFn: api.getToken,
    select: (data) => data.token,
  })
}

export function useAdminCategories() {
  return useQuery({
    queryKey: ['admin-categories'],
    queryFn: api.adminCategories,
    refetchOnWindowFocus: true,
  })
}

export function useAdminLinks() {
  return useQuery({
    queryKey: ['admin-links'],
    queryFn: api.adminLinks,
    refetchOnWindowFocus: true,
  })
}

export function useAbout() {
  return useQuery({
    queryKey: ['about'],
    queryFn: api.about,
  })
}

// 手动检查更新，结果写回关于信息缓存，避免整页重新请求。
export function useCheckUpdate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.checkUpdate,
    onSuccess: (data) => {
      qc.setQueryData<AboutDTO>(['about'], (prev) =>
        prev
          ? { ...prev, update: data.update }
          : { version: data.update.currentVersion, update: data.update },
      )
    },
  })
}

export function useIcons(params: IconListParams) {
  return useQuery({
    queryKey: ['icons', params],
    queryFn: () => api.icons(params),
  })
}

export function useCheckStatus(polling = false) {
  return useQuery({
    queryKey: ['check-status'],
    queryFn: api.getCheckStatus,
    refetchInterval: (query) => {
      return query.state.data?.running || polling ? 1000 : false
    },
  })
}

export async function clearSessionCache() {
  await resetPwaCache('public', 0, false)
  await invalidateSession()
}

const NAVIGATION_QUERY_KEYS = [['admin-categories'], ['admin-links']] as const
const SETTINGS_QUERY_KEYS = [['settings'], ['appearance-settings'], ['fetch-settings'], ['security-settings']] as const

// 清 PWA 缓存并重新拉取首页数据，用于站点设置、分类或链接变更。
export function useRefreshHomeData() {
  const qc = useQueryClient()
  return useCallback(async () => {
    void qc.cancelQueries({ queryKey: ['home'] })
    await invalidatePwaData(false)
    void qc.invalidateQueries({ queryKey: ['home'] })
  }, [qc])
}

// 分类或链接变更后刷新导航数据与首页。
export function useInvalidateNavigationData() {
  const qc = useQueryClient()
  const refreshHome = useRefreshHomeData()
  return useCallback(() => {
    NAVIGATION_QUERY_KEYS.forEach((queryKey) => void qc.invalidateQueries({ queryKey }))
    return refreshHome()
  }, [qc, refreshHome])
}

// 备份导入或手动刷新时失效所有管理端缓存。
export function useInvalidateAllData() {
  const qc = useQueryClient()
  const refreshHome = useRefreshHomeData()
  return useCallback(() => {
    SETTINGS_QUERY_KEYS.forEach((queryKey) => void qc.invalidateQueries({ queryKey }))
    NAVIGATION_QUERY_KEYS.forEach((queryKey) => void qc.invalidateQueries({ queryKey }))
    return refreshHome()
  }, [qc, refreshHome])
}

// 仅触发后台校验，保留已有缓存，服务不可用时仍能展示已缓存数据。
export function useRefreshNavigationData() {
  const qc = useQueryClient()
  return useCallback(() => {
    void qc.cancelQueries({ queryKey: ['home'] })
    return qc.invalidateQueries({ queryKey: ['home'] })
  }, [qc])
}

export async function invalidateSession() {
  void queryClient.cancelQueries({ queryKey: ['me'] })
  await queryClient.invalidateQueries({ queryKey: ['me'] })
}
