import { useState, useMemo, useRef, useEffect } from 'react'
import { Link, Navigate } from 'react-router-dom'
import QRCode from 'qrcode'
import {
  useHome,
  useMe,
  useSettings,
  useInvalidateNavigationData,
  useRefreshNavigationData,
  clearSessionCache,
} from '@/lib/query'
import {
  ApiError,
  api,
  type CardDensity,
  type CategoryDTO,
  type GroupDTO,
  type LinkDTO,
  type SiteDTO,
  type SubCategoryLayout,
} from '@/lib/api'
import { notifyError, notifySuccess } from '@/lib/toast'
import { buildCategoryTree } from '@/lib/category-tree'
import { AnnouncementBar } from '@/components/AnnouncementBar'
import { LinkCard } from '@/components/LinkCard'
import { CategoryIcon } from '@/components/CategoryIcon'
import { CategoryIconPicker } from '@/components/CategoryIconPicker'
import { CategoryContextMenu } from '@/components/CategoryContextMenu'
import { Logo } from '@/components/Logo'
import { LoginDialog } from '@/components/login-dialog'
import { LinkDialog } from '@/components/LinkDialog'
import { clearPreferences, loadPreferences, resolveAppearance, savePreference, type VisitorPreferences } from '@/lib/preferences'
import { applyTheme, getTheme, readSavedTheme, resetTheme, resolveTheme, type Theme } from '@/lib/theme'
import { hostOf, resolveActiveSubCategory } from '@/lib/utils'
import { AppearanceMenu } from '@/components/AppearanceMenu'
import {
  Search,
  X,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  Settings,
  Plus,
  ArrowUp,
  User,
  LogOut,
  Menu,
  SquarePen,
  Download,
  Copy,
  Check,
  AlertTriangle,
  Trash2,
  ExternalLink,
} from 'lucide-react'

// 卡片密度映射到响应式列数与间距。
const CARD_GRID: Record<SiteDTO['cardDensity'], string> = {
  comfortable: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5',
  compact: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3',
  dense: 'grid-cols-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-2.5',
}

export function HomePage() {
  const { data, isLoading, error } = useHome()
  const { data: me } = useMe()
  const { data: siteSettings } = useSettings()
  const invalidate = useInvalidateNavigationData()
  const refreshData = useRefreshNavigationData()
  const isAdmin = me?.auth === 'admin'

  // 站内搜索固定在首位，其后为管理端配置的外部搜索引擎。
  const searchEngines = useMemo(
    () => [
      { id: 'local', name: '站内', url: '' },
      ...(data?.site.searchEngines ?? []).map((engine, index) => ({
        id: `engine-${index}`,
        name: engine.name,
        url: engine.url,
      })),
    ],
    [data?.site.searchEngines],
  )

  const [keyword, setKeyword] = useState('')
  const [engineIndex, setEngineIndex] = useState(0)
  const [showEngineDropdown, setShowEngineDropdown] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const engineDropdownRef = useRef<HTMLDivElement>(null)

  const [activeId, setActiveId] = useState<string>('')
  const [openGroupIds, setOpenGroupIds] = useState<Record<number, boolean>>({})
  const [activeSubIds, setActiveSubIds] = useState<Record<number, number>>({})
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const [theme, setThemeState] = useState<Theme>(getTheme())
  const [preferences, setPreferences] = useState<VisitorPreferences>(() => loadPreferences())
  const [refreshing, setRefreshing] = useState(false)
  const [showScrollTop, setShowScrollTop] = useState(false)

  useEffect(() => {
    const siteDefault = data?.site.defaultTheme
    if (!siteDefault) return
    const next = resolveTheme({
      siteDefault,
      saved: readSavedTheme(),
      prefersDark: window.matchMedia('(prefers-color-scheme: dark)').matches,
    })
    applyTheme(next, false)
    setThemeState(next)
  }, [data?.site.defaultTheme])

  const [loginOpen, setLoginOpen] = useState(false)

  const [qrModal, setQrModal] = useState<{ open: boolean; url: string; title: string }>({
    open: false,
    url: '',
    title: '',
  })
  const [qrCopied, setQrCopied] = useState(false)
  const [qrCopyFailed, setQrCopyFailed] = useState(false)
  const qrCanvasRef = useRef<HTMLCanvasElement>(null)

  const [deletingLink, setDeletingLink] = useState<LinkDTO | null>(null)
  const [isDeletingLink, setIsDeletingLink] = useState(false)

  const [linkDialog, setLinkDialog] = useState<{
    open: boolean
    link?: LinkDTO | null
    defaultCategoryId?: number
  }>({ open: false })

  const [categoryModal, setCategoryModal] = useState<{
    open: boolean
    mode: 'create' | 'edit'
    id?: number
    name: string
    parentId: number | null
    icon: string
    description: string
    sort: number
    isPrivate: boolean
  }>({
    open: false,
    mode: 'create',
    name: '',
    parentId: null,
    icon: '',
    description: '',
    sort: 0,
    isPrivate: false,
  })
  const [categorySubmitting, setCategorySubmitting] = useState(false)
  const [iconPickerOpen, setIconPickerOpen] = useState(false)

  const [deletingCategory, setDeletingCategory] = useState<{ id: number; name: string } | null>(null)
  const [deleteCategoryMode, setDeleteCategoryMode] = useState<'delete' | 'move'>('delete')
  const [moveTargetCatId, setMoveTargetCatId] = useState<number | undefined>(undefined)
  const [isDeletingCat, setIsDeletingCat] = useState(false)

  const [openAllConfirm, setOpenAllConfirm] = useState<{
    open: boolean
    categoryName: string
    links: LinkDTO[]
  } | null>(null)

  const handleOpenAll = (categoryName: string, links: LinkDTO[]) => {
    if (!links || links.length === 0) return
    setOpenAllConfirm({
      open: true,
      categoryName,
      links,
    })
  }

  const confirmOpenAll = () => {
    if (!openAllConfirm) return
    const { links } = openAllConfirm
    setOpenAllConfirm(null)
    for (const l of links) {
      if (l.url) {
        window.open(l.url, '_blank', 'noopener,noreferrer')
      }
    }
  }

  // 首次拿到站点配置后应用默认搜索引擎，后续刷新不覆盖用户选择。
  const engineInitRef = useRef(false)
  useEffect(() => {
    if (!data || engineInitRef.current) return
    engineInitRef.current = true
    const preferred = data.site.searchEngine
    setEngineIndex(preferred >= 0 && preferred < searchEngines.length ? preferred : 0)
  }, [data, searchEngines.length])

  // 默认展开所有带子分类的分组
  useEffect(() => {
    if (data?.groups) {
      const initialMap: Record<number, boolean> = {}
      data.groups.forEach((g) => {
        if (g.categories && g.categories.length > 0) {
          initialMap[g.id] = true
        }
      })
      setOpenGroupIds((prev) => ({ ...initialMap, ...prev }))
    }
  }, [data?.groups])

  // 快捷键支持：按 '/' 或 'F1' 聚焦搜索
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const isInputActive = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)
      if ((e.key === 'F1' || e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) && !isInputActive) {
        e.preventDefault()
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
      } else if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        setKeyword('')
        searchInputRef.current?.blur()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // 监听滚动以高亮左侧分类与显示回到顶部
  useEffect(() => {
    function handleScroll() {
      setShowScrollTop(window.scrollY > 300)
      if (keyword.trim()) return

      const sections = document.querySelectorAll<HTMLElement>('[data-nav-section]')
      let currentActive = ''
      const scrollPos = window.scrollY + 140

      sections.forEach((sec) => {
        const top = sec.offsetTop
        const height = sec.offsetHeight
        if (scrollPos >= top && scrollPos < top + height) {
          currentActive = sec.id
        }
      })

      if (currentActive) {
        setActiveId(currentActive)
      }
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [keyword])

  // 点击外部关闭搜索引擎选择框
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (engineDropdownRef.current && !engineDropdownRef.current.contains(e.target as Node)) {
        setShowEngineDropdown(false)
      }
    }
    window.addEventListener('mousedown', handleClickOutside)
    return () => window.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    if (!qrModal.open || !qrCanvasRef.current || !qrModal.url) return
    QRCode.toCanvas(
      qrCanvasRef.current,
      qrModal.url,
      {
        width: 200,
        margin: 2,
        color: { dark: '#000000', light: '#ffffff' },
      },
      (err) => {
        if (err) console.error('QR code generation error:', err)
      },
    )
  }, [qrModal.open, qrModal.url])

  // 二级分类到一级分类的映射，供标签页模式下侧边栏跳转定位。
  const subGroupMap = useMemo(() => {
    const map = new Map<number, number>()
    data?.groups.forEach((g) => g.categories.forEach((c) => map.set(c.id, g.id)))
    return map
  }, [data?.groups])

  // 展开所有分类选项用于表单下拉 (扁平化)
  const { flatCategoryOptions, rootCategoryOptions } = useMemo(() => {
    const flat: { id: number; name: string }[] = []
    const roots: { id: number; name: string }[] = []
    if (data?.groups) {
      for (const g of data.groups) {
        roots.push({ id: g.id, name: g.name })
        flat.push({ id: g.id, name: g.name })
        for (const c of g.categories || []) {
          flat.push({ id: c.id, name: `${g.name} / ${c.name}` })
        }
      }
    }
    return { flatCategoryOptions: flat, rootCategoryOptions: roots }
  }, [data?.groups])

  const categoryTree = useMemo(
    () => buildCategoryTree(data?.groups ?? []),
    [data?.groups],
  )

  const { filteredGroups, totalMatched } = useMemo(() => {
    if (!data?.groups) return { filteredGroups: [], totalMatched: 0 }
    const q = keyword.trim().toLowerCase()
    if (!q) {
      const count = data.groups.reduce((acc, g) => {
        return acc + g.links.length + g.categories.reduce((cAcc, c) => cAcc + c.links.length, 0)
      }, 0)
      return { filteredGroups: data.groups, totalMatched: count }
    }

    let matchCount = 0
    const groups: GroupDTO[] = []

    for (const group of data.groups) {
      const groupNameMatch = group.name.toLowerCase().includes(q)

      const matchedDirectLinks = group.links.filter((l) => {
        return (
          groupNameMatch ||
          l.title.toLowerCase().includes(q) ||
          l.url.toLowerCase().includes(q) ||
          hostOf(l.url).toLowerCase().includes(q) ||
          (l.description && l.description.toLowerCase().includes(q))
        )
      })

      const matchedCategories: CategoryDTO[] = []
      for (const cat of group.categories) {
        const catNameMatch = groupNameMatch || cat.name.toLowerCase().includes(q)
        const matchedCatLinks = cat.links.filter((l) => {
          return (
            catNameMatch ||
            l.title.toLowerCase().includes(q) ||
            l.url.toLowerCase().includes(q) ||
            hostOf(l.url).toLowerCase().includes(q) ||
            (l.description && l.description.toLowerCase().includes(q))
          )
        })
        if (matchedCatLinks.length > 0) {
          matchCount += matchedCatLinks.length
          matchedCategories.push({
            ...cat,
            links: matchedCatLinks,
          })
        }
      }

      matchCount += matchedDirectLinks.length
      if (matchedDirectLinks.length > 0 || matchedCategories.length > 0) {
        groups.push({
          ...group,
          links: matchedDirectLinks,
          categories: matchedCategories,
        })
      }
    }

    return { filteredGroups: groups, totalMatched: matchCount }
  }, [data?.groups, keyword])

  const appearance = data ? resolveAppearance(data.site, preferences) : null

  // 标签页模式下二级分类折叠为标签；检索时恢复堆叠以展示全部命中项。
  const tabsLayout = appearance?.subCategoryLayout === 'tabs' && !keyword.trim()

  // 当前选中的二级分类，缺省取第一个。
  const activeSubOf = (group: GroupDTO) => resolveActiveSubCategory(group.categories, activeSubIds[group.id])

  const scrollToCategory = (targetId: string) => {
    setSidebarOpen(false)
    let scrollTarget = targetId
    const subId = targetId.startsWith('cat-') ? Number(targetId.slice(4)) : 0
    const groupId = subId ? subGroupMap.get(subId) : undefined
    // 标签页模式下先切换到目标二级分类，再定位到所属一级分类。
    if (tabsLayout && groupId) {
      setActiveSubIds((prev) => ({ ...prev, [groupId]: subId }))
      scrollTarget = `group-${groupId}`
    }
    setActiveId(scrollTarget)
    document.getElementById(scrollTarget)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    const trimmed = keyword.trim()
    const currentEngine = searchEngines[engineIndex] ?? searchEngines[0]

    if (currentEngine.id !== 'local' && trimmed) {
      window.open(currentEngine.url + encodeURIComponent(trimmed), '_blank')
    } else {
      searchInputRef.current?.focus()
    }
  }

  const handleThemeChange = (value: Theme) => {
    applyTheme(value)
    setThemeState(value)
  }

  const handleCardDensityChange = (value: CardDensity) => {
    setPreferences(savePreference('cardDensity', value))
  }

  const handleSubCategoryLayoutChange = (value: SubCategoryLayout) => {
    setPreferences(savePreference('subCategoryLayout', value))
  }

  const handleSearchEnabledChange = (value: boolean) => {
    if (!value) setKeyword('')
    setPreferences(savePreference('searchEnabled', value))
  }

  const handleResetAppearance = () => {
    resetTheme()
    clearPreferences()
    setPreferences({})
    const next = resolveTheme({
      siteDefault: data?.site.defaultTheme,
      saved: null,
      prefersDark: window.matchMedia('(prefers-color-scheme: dark)').matches,
    })
    applyTheme(next, false)
    setThemeState(next)
  }

  // 刷新导航数据：保留离线缓存，由 Service Worker 后台校验更新
  const handleRefresh = async () => {
    if (refreshing) return
    setRefreshing(true)
    try {
      await refreshData()
      notifySuccess('导航数据已刷新')
    } catch (err) {
      notifyError(err, '刷新失败，请重试')
    } finally {
      setRefreshing(false)
    }
  }

  const toggleGroup = (groupId: number) => {
    setOpenGroupIds((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }))
  }

  const openCreateLinkModal = (defaultCatId?: number) => {
    setLinkDialog({
      open: true,
      link: null,
      defaultCategoryId: defaultCatId || flatCategoryOptions[0]?.id,
    })
  }

  const openEditLinkModal = (link: LinkDTO) => {
    setLinkDialog({ open: true, link })
  }

  const handleDeleteLink = async () => {
    if (!deletingLink) return
    setIsDeletingLink(true)
    try {
      await api.deleteLink(deletingLink.id)
      await invalidate()
      setDeletingLink(null)
      notifySuccess('链接已删除')
    } catch (err) {
      notifyError(err, '删除链接失败')
    } finally {
      setIsDeletingLink(false)
    }
  }

  const openCreateCategoryModal = (defaultParentId?: number | null) => {
    setCategoryModal({
      open: true,
      mode: 'create',
      name: '',
      parentId: defaultParentId ?? null,
      icon: '',
      description: '',
      sort: 0,
      isPrivate: false,
    })
  }

  const openEditCategoryModal = (cat: {
    id: number
    name: string
    parentId?: number | null
    icon?: string | null
    description?: string | null
    sort?: number
    isPrivate?: boolean
  }) => {
    setCategoryModal({
      open: true,
      mode: 'edit',
      id: cat.id,
      name: cat.name,
      parentId: cat.parentId ?? null,
      icon: cat.icon || '',
      description: cat.description || '',
      sort: cat.sort ?? 0,
      isPrivate: !!cat.isPrivate,
    })
  }

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!categoryModal.name.trim()) {
      notifyError('请输入分类名称')
      return
    }

    setCategorySubmitting(true)
    try {
      const payload = {
        name: categoryModal.name.trim(),
        parentId: categoryModal.parentId ? Number(categoryModal.parentId) : null,
        icon: categoryModal.icon.trim() || null,
        description: categoryModal.description.trim() || null,
        sort: Number(categoryModal.sort) || 0,
        isPrivate: categoryModal.isPrivate,
      }

      if (categoryModal.mode === 'create') {
        await api.createCategory(payload)
      } else if (categoryModal.id) {
        await api.updateCategory(categoryModal.id, payload)
      }

      await invalidate()
      setCategoryModal((prev) => ({ ...prev, open: false }))
      notifySuccess(categoryModal.mode === 'create' ? '分类已新建' : '分类已更新')
    } catch (err) {
      notifyError(err, '保存分类失败')
    } finally {
      setCategorySubmitting(false)
    }
  }

  const handleDeleteCategory = async () => {
    if (!deletingCategory) return
    setIsDeletingCat(true)
    try {
      await api.deleteCategory(
        deletingCategory.id,
        deleteCategoryMode,
        deleteCategoryMode === 'move' ? moveTargetCatId : undefined,
      )
      await invalidate()
      setDeletingCategory(null)
      setCategoryModal((prev) => ({ ...prev, open: false }))
      notifySuccess('分类已删除')
    } catch (err) {
      notifyError(err, '删除分类失败')
    } finally {
      setIsDeletingCat(false)
    }
  }

  const handleDownloadQR = () => {
    if (!qrCanvasRef.current) return
    const a = document.createElement('a')
    a.href = qrCanvasRef.current.toDataURL('image/png')
    a.download = `${qrModal.title || 'qrcode'}.png`
    a.click()
  }

  const handleCopyQRLink = async () => {
    try {
      await navigator.clipboard.writeText(qrModal.url)
      setQrCopied(true)
      setQrCopyFailed(false)
      setTimeout(() => setQrCopied(false), 2000)
    } catch {
      setQrCopied(false)
      setQrCopyFailed(true)
      setTimeout(() => setQrCopyFailed(false), 2000)
    }
  }

  if (siteSettings?.site.requireLogin && me && me.auth !== 'admin') {
    const redirect = encodeURIComponent(window.location.pathname + window.location.search)
    return <Navigate to={`/login?redirect=${redirect}`} replace />
  }

  if (isLoading) {
    return (
      <div className='flex min-h-screen items-center justify-center bg-[#f4f5f7] dark:bg-[#0f1114]'>
        <div className='flex flex-col items-center gap-3 text-zinc-400'>
          <RefreshCw className='size-8 animate-spin text-zinc-600 dark:text-zinc-300' />
          <p className='text-sm font-medium'>正在加载导航数据...</p>
        </div>
      </div>
    )
  }

  if (error) {
    if (error instanceof ApiError && error.status === 401) {
      const redirect = encodeURIComponent(window.location.pathname + window.location.search)
      return <Navigate to={`/login?redirect=${redirect}`} replace />
    }
    return (
      <div className='flex min-h-screen items-center justify-center bg-[#f4f5f7] dark:bg-[#0f1114] p-4'>
        <div className='max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900'>
          <div className='flex items-center gap-3 text-red-500'>
            <AlertTriangle className='size-6' />
            <h2 className='text-base font-semibold text-zinc-900 dark:text-zinc-100'>加载失败</h2>
          </div>
          <p className='mt-2 text-sm text-zinc-500 dark:text-zinc-400'>{error.message}</p>
          <button
            type='button'
            onClick={() => window.location.reload()}
            className='mt-4 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200'
          >
            重新加载
          </button>
        </div>
      </div>
    )
  }

  if (!data) return null

  const isInitialEmpty = data.groups.every(
    (g) => g.links.length === 0 && g.categories.every((c) => c.links.length === 0),
  )
  const cardGrid = CARD_GRID[appearance?.cardDensity ?? 'comfortable'] ?? CARD_GRID.comfortable
  const searchEnabled = appearance?.searchEnabled ?? data.site.searchEnabled

  return (
    <div
      className='min-h-screen bg-[#f4f5f7] dark:bg-[#0f1114] text-zinc-800 dark:text-zinc-100 transition-colors duration-200 font-sans'
      style={{
        background: (theme === 'dark' ? data.site.backgroundDark : data.site.backgroundLight) || undefined,
      }}
    >
      {sidebarOpen && (
        <div
          className='fixed inset-0 z-40 bg-black/40 backdrop-blur-xs md:hidden'
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 flex w-60 flex-col border-r border-zinc-200/80 bg-[#fafafa] transition-transform duration-300 ease-in-out dark:border-zinc-800/80 dark:bg-[#15171a] md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className='flex h-16 items-center px-4 border-b border-zinc-200/60 dark:border-zinc-800/60'>
          <div className='flex items-center gap-2.5 truncate'>
            <Logo src={data.site.logoUrl} alt={data.site.name} className='size-8' />
            <button
              type='button'
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className='truncate text-left text-base font-bold text-zinc-900 transition hover:text-zinc-600 dark:text-zinc-100 dark:hover:text-zinc-300'
            >
              {data.site.name || 'NextNav'}
            </button>
          </div>
        </div>

        <nav className='flex-1 overflow-y-auto px-3 py-4 space-y-1 select-none no-scrollbar hover:scrollbar-thin'>
          {data.groups.map((group) => {
            const hasSub = group.categories && group.categories.length > 0
            const isGroupOpen = !!openGroupIds[group.id]
            const isGroupActive = activeId === `group-${group.id}`
            // 标签页模式下高亮当前选中的标签，堆叠模式下按滚动定位高亮。
            const activeSubId = tabsLayout ? activeSubOf(group)?.id : undefined

            return (
              <div key={group.id} className='space-y-0.5'>
                {isAdmin ? (
                  <CategoryContextMenu
                    className={`group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition cursor-pointer ${
                      isGroupActive
                        ? 'bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800/80 dark:text-zinc-100 font-semibold shadow-2xs'
                        : 'text-zinc-600 hover:bg-zinc-200/40 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100'
                    }`}
                    onClick={() => scrollToCategory(`group-${group.id}`)}
                    onEdit={() => openEditCategoryModal(group)}
                    onDelete={() => setDeletingCategory({ id: group.id, name: group.name })}
                  >
                    <div className='flex items-center gap-2.5 truncate'>
                      <CategoryIcon
                        icon={group.icon || group.iconUrl}
                        isRoot={true}
                        className={`size-4 shrink-0 ${isGroupActive ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-300'}`}
                      />
                      <span className='truncate'>{group.name}</span>
                    </div>

                    {hasSub && (
                      <button
                        type='button'
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleGroup(group.id)
                        }}
                        className='rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200 transition'
                      >
                        {isGroupOpen ? (
                          <ChevronDown className='size-3.5' />
                        ) : (
                          <ChevronRight className='size-3.5' />
                        )}
                      </button>
                    )}
                  </CategoryContextMenu>
                ) : (
                  <div
                    className={`group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition cursor-pointer ${
                      isGroupActive
                        ? 'bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800/80 dark:text-zinc-100 font-semibold shadow-2xs'
                        : 'text-zinc-600 hover:bg-zinc-200/40 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800/50 dark:hover:text-zinc-100'
                    }`}
                    onClick={() => scrollToCategory(`group-${group.id}`)}
                  >
                    <div className='flex items-center gap-2.5 truncate'>
                      <CategoryIcon
                        icon={group.icon || group.iconUrl}
                        isRoot={true}
                        className={`size-4 shrink-0 ${isGroupActive ? 'text-zinc-900 dark:text-zinc-100' : 'text-zinc-400 group-hover:text-zinc-700 dark:text-zinc-500 dark:group-hover:text-zinc-300'}`}
                      />
                      <span className='truncate'>{group.name}</span>
                    </div>

                    {hasSub && (
                      <button
                        type='button'
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleGroup(group.id)
                        }}
                        className='rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200 transition'
                      >
                        {isGroupOpen ? (
                          <ChevronDown className='size-3.5' />
                        ) : (
                          <ChevronRight className='size-3.5' />
                        )}
                      </button>
                    )}
                  </div>
                )}

                {hasSub && isGroupOpen && (
                  <div className='pl-6 space-y-0.5 pt-0.5'>
                    {group.categories.map((sub) => {
                      const isSubActive = tabsLayout
                        ? isGroupActive && sub.id === activeSubId
                        : activeId === `cat-${sub.id}`
                      return isAdmin ? (
                        <CategoryContextMenu
                          key={sub.id}
                          onClick={() => scrollToCategory(`cat-${sub.id}`)}
                          className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition cursor-pointer ${
                            isSubActive
                              ? 'bg-zinc-200/70 text-zinc-950 dark:bg-zinc-800/60 dark:text-zinc-100 font-medium'
                              : 'text-zinc-500 hover:bg-zinc-200/40 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/40 dark:hover:text-zinc-200'
                          }`}
                          onEdit={() => openEditCategoryModal({ ...sub, parentId: group.id })}
                          onDelete={() => setDeletingCategory({ id: sub.id, name: sub.name })}
                        >
                          <CategoryIcon
                            icon={sub.icon || sub.iconUrl}
                            isRoot={false}
                            className='size-3 shrink-0 text-zinc-400 dark:text-zinc-500'
                          />
                          <span className='truncate'>{sub.name}</span>
                        </CategoryContextMenu>
                      ) : (
                        <div
                          key={sub.id}
                          onClick={() => scrollToCategory(`cat-${sub.id}`)}
                          className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition cursor-pointer ${
                            isSubActive
                              ? 'bg-zinc-200/70 text-zinc-950 dark:bg-zinc-800/60 dark:text-zinc-100 font-medium'
                              : 'text-zinc-500 hover:bg-zinc-200/40 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/40 dark:hover:text-zinc-200'
                          }`}
                        >
                          <CategoryIcon
                            icon={sub.icon || sub.iconUrl}
                            isRoot={false}
                            className='size-3 shrink-0 text-zinc-400 dark:text-zinc-500'
                          />
                          <span className='truncate'>{sub.name}</span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </nav>
      </aside>

      <main className='min-h-screen flex flex-col md:ml-60 transition-all'>
        <div className='sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-200/80 bg-white/90 px-4 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#15171a]/90 md:hidden'>
          <button
            type='button'
            onClick={() => setSidebarOpen(true)}
            className='rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
            aria-label='打开分类侧边栏'
          >
            <Menu className='size-5' />
          </button>
          <span className='font-bold text-zinc-900 dark:text-zinc-100'>
            {data.site.name || 'NextNav'}
          </span>
          <div className='w-8' />
        </div>

        <div className='w-full max-w-6xl mx-auto px-6 sm:px-10 lg:px-12 py-8 space-y-10'>
          <div className='max-w-3xl mx-auto w-full space-y-4'>
            {data.site.announcement && <AnnouncementBar text={data.site.announcement} />}
            {searchEnabled && (
            <form onSubmit={handleSearchSubmit} className='relative w-full'>
              <div className='relative flex items-center rounded-full border border-black/[0.06] bg-white shadow-xs transition-all focus-within:border-black/20 focus-within:shadow-md dark:border-white/[0.08] dark:bg-[#181a1f] dark:focus-within:border-white/20'>
                <div ref={engineDropdownRef} className='relative shrink-0'>
                  <button
                    type='button'
                    onClick={() => setShowEngineDropdown(!showEngineDropdown)}
                    className='flex items-center gap-1 pl-4 pr-3 py-3 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white transition'
                  >
                    <span>{(searchEngines[engineIndex] ?? searchEngines[0]).name}</span>
                    <ChevronDown className='size-3 text-zinc-400' />
                  </button>

                  {showEngineDropdown && (
                    <div className='absolute left-2 top-full mt-1.5 z-40 w-28 rounded-xl border border-black/[0.06] bg-white p-1 shadow-lg dark:border-white/[0.08] dark:bg-[#1c1f26] text-xs'>
                      {searchEngines.map((eng, idx) => (
                        <button
                          key={eng.id}
                          type='button'
                          onClick={() => {
                            setEngineIndex(idx)
                            setShowEngineDropdown(false)
                            searchInputRef.current?.focus()
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left transition ${
                            engineIndex === idx
                              ? 'bg-zinc-100 text-zinc-950 font-semibold dark:bg-zinc-800 dark:text-zinc-100'
                              : 'text-zinc-700 hover:bg-zinc-50 dark:text-zinc-200 dark:hover:bg-zinc-800/60'
                          }`}
                        >
                          <span>{eng.name}</span>
                          {engineIndex === idx && <Check className='size-3' />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className='h-4 w-px bg-black/[0.08] dark:bg-white/[0.1]' />

                <input
                  ref={searchInputRef}
                  type='search'
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder='请输入关键词检索或外部搜索...'
                  className='w-full bg-transparent px-3 py-3 text-sm text-zinc-900 placeholder-zinc-400 outline-hidden dark:text-zinc-100 dark:placeholder-zinc-500'
                />

                {keyword && (
                  <button
                    type='button'
                    onClick={() => {
                      setKeyword('')
                      searchInputRef.current?.focus()
                    }}
                    className='p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200'
                    title='清空输入'
                  >
                    <X className='size-4' />
                  </button>
                )}

                <button
                  type='submit'
                  className='mr-1.5 flex size-9 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white transition'
                  title='搜索'
                >
                  <Search className='size-4' />
                </button>
              </div>
            </form>
            )}

            {searchEnabled && keyword.trim() && (
              <div className='mt-2.5 flex items-center justify-between px-2 text-xs text-zinc-500 dark:text-zinc-400'>
                <span>站内匹配到 {totalMatched} 个链接</span>
                <button
                  type='button'
                  onClick={() => setKeyword('')}
                  className='text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
                >
                  清除检索
                </button>
              </div>
            )}
          </div>

          <div className='space-y-6'>
          {isInitialEmpty ? (
            <div className='rounded-2xl border border-dashed border-zinc-300 p-12 text-center dark:border-zinc-800'>
              <p className='text-sm text-zinc-500 dark:text-zinc-400'>暂无导航链接数据。</p>
              {isAdmin && (
                <div className='mt-3 flex justify-center gap-2'>
                  <button
                    type='button'
                    onClick={() => openCreateCategoryModal(null)}
                    className='rounded-xl border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200'
                  >
                    + 新建分类
                  </button>
                  <button
                    type='button'
                    onClick={() => openCreateLinkModal()}
                    className='rounded-xl bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200'
                  >
                    + 添加链接
                  </button>
                </div>
              )}
            </div>
          ) : keyword.trim() && totalMatched === 0 ? (
            <div className='rounded-2xl border border-dashed border-zinc-300 p-12 text-center dark:border-zinc-800'>
              <p className='text-sm text-zinc-500 dark:text-zinc-400'>
                未找到与 “{keyword}” 相关的站内链接。
              </p>
              <button
                type='button'
                onClick={() => {
                  setKeyword('')
                  searchInputRef.current?.focus()
                }}
                className='mt-3 text-xs text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
              >
                清空关键词
              </button>
            </div>
          ) : (
            filteredGroups.map((group) => {
              const hasGroupContent =
                group.links.length > 0 ||
                group.categories.some((c) => c.links.length > 0)

              if (!hasGroupContent) return null

              const allGroupLinks = [
                ...group.links,
                ...group.categories.flatMap((c) => c.links),
              ]
              const groupActiveSub = tabsLayout ? activeSubOf(group) : undefined

              return (
                <div
                  key={group.id}
                  id={`group-${group.id}`}
                  data-nav-section
                  className='group/root scroll-mt-6 space-y-5'
                >
                  <div className='flex items-center justify-between pt-2'>
                    <div className='flex items-baseline gap-2.5'>
                      <div className='flex items-center gap-2'>
                        <CategoryIcon
                          icon={group.icon || group.iconUrl}
                          isRoot={true}
                          className='size-4 text-zinc-800 dark:text-zinc-200'
                        />
                        <h2 className='text-lg font-bold text-zinc-900 dark:text-zinc-100'>
                          {group.name}
                        </h2>
                      </div>
                      {group.description && (
                        <span className='text-xs text-zinc-400 dark:text-zinc-500 font-normal'>
                          {group.description}
                        </span>
                      )}
                    </div>

                    <div className='flex items-center gap-1.5'>
                      {isAdmin && (
                        <button
                          type='button'
                          onClick={() => openEditCategoryModal(group)}
                          className='opacity-0 group-hover/root:opacity-100 focus-visible:opacity-100 flex size-7 items-center justify-center rounded-lg border border-black/[0.06] bg-white text-zinc-400 shadow-2xs hover:border-black/20 hover:text-zinc-900 dark:border-white/[0.08] dark:bg-zinc-800/80 dark:text-zinc-400 dark:hover:text-white dark:hover:border-white/20 transition'
                          title='编辑此分类'
                        >
                          <SquarePen className='size-3.5' />
                        </button>
                      )}
                      {allGroupLinks.length > 0 && (
                        <button
                          type='button'
                          onClick={() => handleOpenAll(group.name, allGroupLinks)}
                          className='opacity-0 group-hover/root:opacity-100 focus-visible:opacity-100 flex size-7 items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition'
                          title={`一键打开此分类下全部 ${allGroupLinks.length} 个链接`}
                          aria-label={`一键打开此分类下全部 ${allGroupLinks.length} 个链接`}
                        >
                          <ExternalLink className='size-3.5' />
                        </button>
                      )}
                    </div>
                  </div>

                  {group.links.length > 0 && (
                    <div className={`grid ${cardGrid}`}>
                      {group.links.map((link) => (
                        <LinkCard
                          key={link.id}
                          link={link}
                          newTab={data.site.openInNewTab}
                          isAdmin={isAdmin}
                          onShowQR={(url, title) => setQrModal({ open: true, url, title })}
                          onEdit={(l) => openEditLinkModal(l)}
                          onDelete={(l) => setDeletingLink(l)}
                        />
                      ))}
                    </div>
                  )}

                  {tabsLayout && group.categories.length > 0 && (
                    <div className='flex flex-wrap items-center gap-1.5'>
                      {group.categories.map((sub) => {
                        const selected = sub.id === groupActiveSub?.id
                        return (
                          <button
                            key={sub.id}
                            type='button'
                            aria-pressed={selected}
                            onClick={() => setActiveSubIds((prev) => ({ ...prev, [group.id]: sub.id }))}
                            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                              selected
                                ? 'bg-zinc-900 text-white shadow-xs dark:bg-zinc-100 dark:text-zinc-900'
                                : 'text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100'
                            }`}
                          >
                            {sub.name}
                          </button>
                        )
                      })}

                      {groupActiveSub?.description && (
                        <span className='text-xs font-normal text-zinc-400 dark:text-zinc-500'>
                          {groupActiveSub.description}
                        </span>
                      )}

                      {isAdmin && groupActiveSub && (
                        <button
                          type='button'
                          onClick={() => openEditCategoryModal({ ...groupActiveSub, parentId: group.id })}
                          className='ml-1 opacity-0 group-hover/root:opacity-100 focus-visible:opacity-100 flex size-6 items-center justify-center rounded-md border border-black/[0.06] bg-white text-zinc-400 hover:border-black/20 hover:text-zinc-900 dark:border-white/[0.08] dark:bg-zinc-800/80 dark:hover:text-white dark:hover:border-white/20 transition'
                          title='编辑此二级分类'
                        >
                          <SquarePen className='size-3' />
                        </button>
                      )}
                    </div>
                  )}

                  {group.categories.map((sub) => {
                    // 标签页模式仅渲染选中的二级分类，堆叠模式跳过空分类。
                    if (tabsLayout ? sub.id !== groupActiveSub?.id : sub.links.length === 0) return null
                    return (
                      <div
                        key={sub.id}
                        {...(tabsLayout ? {} : { id: `cat-${sub.id}`, 'data-nav-section': true })}
                        className={`group/sub scroll-mt-6 space-y-3 ${tabsLayout ? '' : 'pt-2'}`}
                      >
                        {!tabsLayout && (
                          <div className='flex items-center justify-between'>
                            <div className='flex items-center gap-2'>
                              <CategoryIcon
                                icon={sub.icon || sub.iconUrl}
                                isRoot={false}
                                className='size-3.5 text-zinc-400 dark:text-zinc-500'
                              />
                              <h3 className='text-sm font-semibold text-zinc-800 dark:text-zinc-200'>
                                {sub.name}
                              </h3>
                              {sub.description && (
                                <span className='text-xs text-zinc-400 dark:text-zinc-500 font-normal'>
                                  - {sub.description}
                                </span>
                              )}
                            </div>

                            <div className='flex items-center gap-1.5'>
                              {isAdmin && (
                                <button
                                  type='button'
                                  onClick={() => openEditCategoryModal({ ...sub, parentId: group.id })}
                                  className='opacity-0 group-hover/sub:opacity-100 focus-visible:opacity-100 flex size-6 items-center justify-center rounded-md border border-black/[0.06] bg-white text-zinc-400 hover:border-black/20 hover:text-zinc-900 dark:border-white/[0.08] dark:bg-zinc-800/80 dark:hover:text-white dark:hover:border-white/20 transition'
                                  title='编辑子分类'
                                >
                                  <SquarePen className='size-3' />
                                </button>
                              )}
                              {sub.links.length > 0 && (
                                <button
                                  type='button'
                                  onClick={() => handleOpenAll(sub.name, sub.links)}
                                  className='opacity-0 group-hover/sub:opacity-100 focus-visible:opacity-100 flex size-6 items-center justify-center rounded-md text-zinc-400 hover:text-zinc-700 dark:text-zinc-500 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition'
                                  title={`一键打开子分类下全部 ${sub.links.length} 个链接`}
                                  aria-label={`一键打开子分类下全部 ${sub.links.length} 个链接`}
                                >
                                  <ExternalLink className='size-3' />
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {sub.links.length > 0 ? (
                          <div className={`grid ${cardGrid}`}>
                            {sub.links.map((link) => (
                              <LinkCard
                                key={link.id}
                                link={link}
                                newTab={data.site.openInNewTab}
                                isAdmin={isAdmin}
                                onShowQR={(url, title) => setQrModal({ open: true, url, title })}
                                onEdit={(l) => openEditLinkModal(l)}
                                onDelete={(l) => setDeletingLink(l)}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className='rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-400 dark:border-zinc-800'>
                            暂无链接
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            })
          )}
          </div>

          {data.site.footerText && (
            <footer className='border-t border-zinc-200/70 pt-6 text-center text-xs text-zinc-400 dark:border-zinc-800/70 dark:text-zinc-500'>
              {data.site.footerText}
            </footer>
          )}
        </div>
      </main>

      <div className='fixed right-6 bottom-6 z-40 flex flex-col items-center gap-2 select-none'>
        <div className='flex flex-col items-center gap-1.5 rounded-2xl border border-black/[0.06] bg-white/95 p-1.5 shadow-xl backdrop-blur-md dark:border-white/[0.08] dark:bg-[#181a1f]/95'>
          {isAdmin && (
            <button
              type='button'
              onClick={() => openCreateLinkModal()}
              className='flex size-9 items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white transition'
              title='添加链接'
            >
              <Plus className='size-4' />
            </button>
          )}

          <AppearanceMenu
            theme={theme}
            cardDensity={appearance?.cardDensity ?? 'comfortable'}
            subCategoryLayout={appearance?.subCategoryLayout ?? 'stack'}
            searchEnabled={searchEnabled}
            onThemeChange={handleThemeChange}
            onCardDensityChange={handleCardDensityChange}
            onSubCategoryLayoutChange={handleSubCategoryLayoutChange}
            onSearchEnabledChange={handleSearchEnabledChange}
            onReset={handleResetAppearance}
          />

          <button
            type='button'
            onClick={handleRefresh}
            disabled={refreshing}
            className='flex size-9 items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white transition disabled:opacity-50'
            title='刷新导航数据'
            aria-label='刷新导航数据'
          >
            <RefreshCw className={`size-4 ${refreshing ? 'animate-spin text-zinc-900 dark:text-zinc-100' : ''}`} />
          </button>

          {isAdmin ? (
            <Link
              to='/admin'
              className='flex size-9 items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white transition'
              title='进入管理后台'
            >
              <Settings className='size-4' />
            </Link>
          ) : (
            <button
              type='button'
              onClick={() => setLoginOpen(true)}
              className='flex size-9 items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white transition'
              title='登录'
              aria-label='登录'
            >
              <User className='size-4' />
            </button>
          )}

          {isAdmin && (
            <button
              type='button'
              onClick={async () => {
                await api.logout()
                await clearSessionCache()
                window.location.reload()
              }}
              className='flex size-9 items-center justify-center rounded-xl text-zinc-600 hover:bg-red-50 hover:text-red-600 dark:text-zinc-300 dark:hover:bg-red-950/30 dark:hover:text-red-400 transition'
              title='退出登录'
            >
              <LogOut className='size-4' />
            </button>
          )}
        </div>

        {showScrollTop && (
          <button
            type='button'
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className='flex size-9 items-center justify-center rounded-full border border-zinc-200/80 bg-white/95 text-zinc-600 shadow-md backdrop-blur-md hover:bg-zinc-900 hover:text-white dark:border-zinc-800 dark:bg-[#1a1d24]/95 dark:text-zinc-300 dark:hover:bg-zinc-100 dark:hover:text-zinc-900 transition'
            title='回到顶部'
          >
            <ArrowUp className='size-4' />
          </button>
        )}
      </div>

      <LoginDialog open={loginOpen} onClose={() => setLoginOpen(false)} />

      <LinkDialog
        open={linkDialog.open}
        onOpenChange={(open) => setLinkDialog((prev) => ({ ...prev, open }))}
        link={linkDialog.link}
        defaultCategoryId={linkDialog.defaultCategoryId}
        categories={categoryTree}
        faviconServiceUrl={data.site.faviconServiceUrl}
        onSuccess={invalidate}
      />

      {categoryModal.open && (
        <div className='fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs overflow-y-auto'>
          <div className='w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-[#1a1d24] animate-in fade-in zoom-in-95 duration-150 my-8'>
            <div className='flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800'>
              <h3 className='text-base font-bold text-zinc-900 dark:text-zinc-100'>
                {categoryModal.mode === 'create' ? '新建分类' : '编辑分类'}
              </h3>
              <button
                type='button'
                onClick={() => setCategoryModal((prev) => ({ ...prev, open: false }))}
                className='rounded-md p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200'
              >
                <X className='size-4' />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className='mt-4 space-y-4 text-xs'>
              <div>
                <label className='block font-medium text-zinc-700 dark:text-zinc-300 mb-1'>
                  分类名称 <span className='text-red-500'>*</span>
                </label>
                <input
                  type='text'
                  value={categoryModal.name}
                  onChange={(e) => setCategoryModal({ ...categoryModal, name: e.target.value })}
                  placeholder='例如：在线工具'
                  required
                  className='w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-sm text-zinc-800 outline-hidden focus:border-zinc-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:border-zinc-400'
                />
              </div>

              <div>
                <label className='block font-medium text-zinc-700 dark:text-zinc-300 mb-1'>
                  父级分类
                </label>
                <select
                  value={categoryModal.parentId ?? ''}
                  onChange={(e) =>
                    setCategoryModal({
                      ...categoryModal,
                      parentId: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className='w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-sm text-zinc-800 outline-hidden focus:border-zinc-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:border-zinc-400'
                >
                  <option value=''>作为顶级分类 (一级)</option>
                  {rootCategoryOptions
                    .filter((r) => r.id !== categoryModal.id)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        作为【{r.name}】的子分类
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className='block font-medium text-zinc-700 dark:text-zinc-300 mb-1'>
                  分类图标
                </label>
                <div className='flex items-center gap-2'>
                  <div className='flex size-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50/50 dark:border-zinc-700 dark:bg-zinc-800'>
                    <CategoryIcon icon={categoryModal.icon} size={16} />
                  </div>
                  <input
                    type='text'
                    value={categoryModal.icon}
                    onChange={(e) => setCategoryModal({ ...categoryModal, icon: e.target.value })}
                    placeholder='图标名、Emoji 或图片地址'
                    className='w-full flex-1 rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-sm text-zinc-800 outline-hidden focus:border-zinc-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:border-zinc-400'
                  />
                  <button
                    type='button'
                    onClick={() => setIconPickerOpen(true)}
                    className='shrink-0 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-700 hover:border-zinc-400 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:text-white'
                  >
                    选择图标
                  </button>
                </div>
                <CategoryIconPicker
                  open={iconPickerOpen}
                  onOpenChange={setIconPickerOpen}
                  value={categoryModal.icon}
                  onSelect={(next) => setCategoryModal((prev) => ({ ...prev, icon: next }))}
                />
              </div>

              <div>
                <label className='block font-medium text-zinc-700 dark:text-zinc-300 mb-1'>
                  分类描述
                </label>
                <input
                  type='text'
                  value={categoryModal.description}
                  onChange={(e) => setCategoryModal({ ...categoryModal, description: e.target.value })}
                  placeholder='分类的简要用途说明'
                  className='w-full rounded-xl border border-zinc-200 bg-zinc-50/50 px-3 py-2 text-sm text-zinc-800 outline-hidden focus:border-zinc-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:focus:border-zinc-400'
                />
              </div>

              <div className='flex items-center justify-between pt-1'>
                <div className='flex items-center gap-2'>
                  <label className='font-medium text-zinc-700 dark:text-zinc-300'>排序:</label>
                  <input
                    type='number'
                    value={categoryModal.sort}
                    onChange={(e) => setCategoryModal({ ...categoryModal, sort: Number(e.target.value) })}
                    className='w-20 rounded-lg border border-zinc-200 bg-zinc-50/50 px-2 py-1 text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100'
                  />
                </div>

                <label className='flex items-center gap-2 cursor-pointer font-medium text-zinc-700 dark:text-zinc-300'>
                  <input
                    type='checkbox'
                    checked={categoryModal.isPrivate}
                    onChange={(e) => setCategoryModal({ ...categoryModal, isPrivate: e.target.checked })}
                    className='size-4 rounded accent-zinc-900 dark:accent-zinc-100'
                  />
                  <span>设为私有分类</span>
                </label>
              </div>

              <div className='mt-6 flex items-center justify-between pt-3 border-t border-zinc-100 dark:border-zinc-800'>
                {categoryModal.mode === 'edit' && categoryModal.id ? (
                  <button
                    type='button'
                    onClick={() => {
                      setDeletingCategory({ id: categoryModal.id!, name: categoryModal.name })
                    }}
                    className='flex items-center gap-1 text-xs text-red-600 hover:underline dark:text-red-400'
                  >
                    <Trash2 className='size-3.5' />
                    <span>删除此分类</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className='flex gap-2'>
                  <button
                    type='button'
                    onClick={() => setCategoryModal((prev) => ({ ...prev, open: false }))}
                    className='rounded-xl border border-zinc-200 px-4 py-2 font-medium text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 transition'
                  >
                    取消
                  </button>
                  <button
                    type='submit'
                    disabled={categorySubmitting}
                    className='rounded-xl bg-zinc-900 px-5 py-2 font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-50 transition'
                  >
                    {categorySubmitting ? '正在保存...' : '保存'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {deletingCategory && (
        <div className='fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs'>
          <div className='w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-[#1a1d24] animate-in fade-in zoom-in-95 duration-150'>
            <h3 className='text-base font-semibold text-zinc-900 dark:text-zinc-100'>
              确认删除分类 “{deletingCategory.name}”？
            </h3>
            <div className='mt-3 space-y-2 text-xs text-zinc-600 dark:text-zinc-300'>
              <label className='flex items-center gap-2 cursor-pointer'>
                <input
                  type='radio'
                  name='deleteCategoryMode'
                  checked={deleteCategoryMode === 'delete'}
                  onChange={() => setDeleteCategoryMode('delete')}
                />
                <span>直接删除分类及其所有链接</span>
              </label>

              <label className='flex items-center gap-2 cursor-pointer'>
                <input
                  type='radio'
                  name='deleteCategoryMode'
                  checked={deleteCategoryMode === 'move'}
                  onChange={() => setDeleteCategoryMode('move')}
                />
                <span>保留链接，转移至其他分类:</span>
              </label>

              {deleteCategoryMode === 'move' && (
                <select
                  value={moveTargetCatId ?? ''}
                  onChange={(e) => setMoveTargetCatId(e.target.value ? Number(e.target.value) : undefined)}
                  className='mt-1 w-full rounded-lg border border-zinc-200 p-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800'
                >
                  <option value=''>请选择目标分类</option>
                  {flatCategoryOptions
                    .filter((c) => c.id !== deletingCategory.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              )}
            </div>

            <div className='mt-5 flex justify-end gap-2'>
              <button
                type='button'
                onClick={() => setDeletingCategory(null)}
                disabled={isDeletingCat}
                className='rounded-xl border border-zinc-200 px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
              >
                取消
              </button>
              <button
                type='button'
                onClick={handleDeleteCategory}
                disabled={isDeletingCat || (deleteCategoryMode === 'move' && !moveTargetCatId)}
                className='rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50'
              >
                {isDeletingCat ? '正在删除...' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}

      {qrModal.open && (
        <div className='fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs'>
          <div className='w-full max-w-xs rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-[#1a1d24] text-center animate-in fade-in zoom-in-95 duration-150'>
            <div className='flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800'>
              <h3 className='text-sm font-semibold truncate text-zinc-900 dark:text-zinc-100'>
                {qrModal.title || '链接二维码'}
              </h3>
              <button
                type='button'
                onClick={() => setQrModal((prev) => ({ ...prev, open: false }))}
                className='rounded-md p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200'
              >
                <X className='size-4' />
              </button>
            </div>

            <div className='flex flex-col items-center justify-center py-4'>
              <div className='rounded-xl border border-zinc-100 bg-white p-2.5 shadow-inner'>
                <canvas ref={qrCanvasRef} className='block' />
              </div>
              <p className='mt-3 max-w-full truncate px-2 text-xs text-zinc-400 dark:text-zinc-500' title={qrModal.url}>
                {qrModal.url}
              </p>
            </div>

            <div className='grid grid-cols-2 gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800'>
              <button
                type='button'
                onClick={handleCopyQRLink}
                className='flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 transition'
              >
                {qrCopied ? (
                  <Check className='size-3.5 text-green-500' />
                ) : qrCopyFailed ? (
                  <AlertTriangle className='size-3.5 text-red-500' />
                ) : (
                  <Copy className='size-3.5' />
                )}
                <span>{qrCopied ? '已复制' : qrCopyFailed ? '复制失败' : '复制链接'}</span>
              </button>
              <button
                type='button'
                onClick={handleDownloadQR}
                className='flex items-center justify-center gap-1.5 rounded-xl bg-zinc-900 py-2 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 transition'
              >
                <Download className='size-3.5' />
                <span>下载 PNG</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingLink && (
        <div className='fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs'>
          <div className='w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-[#1a1d24] animate-in fade-in zoom-in-95 duration-150'>
            <h3 className='text-base font-semibold text-zinc-900 dark:text-zinc-100'>
              确认删除链接
            </h3>
            <p className='mt-2 text-xs text-zinc-500 dark:text-zinc-400'>
              是否确定删除 “{deletingLink.title}”？此操作不可撤销。
            </p>
            <div className='mt-5 flex justify-end gap-2'>
              <button
                type='button'
                onClick={() => setDeletingLink(null)}
                disabled={isDeletingLink}
                className='rounded-xl border border-zinc-200 px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
              >
                取消
              </button>
              <button
                type='button'
                onClick={handleDeleteLink}
                disabled={isDeletingLink}
                className='rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50'
              >
                {isDeletingLink ? '正在删除...' : '删除'}
              </button>
            </div>
          </div>
        </div>
      )}

      {openAllConfirm && (
        <div className='fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs'>
          <div className='w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-[#1a1d24] animate-in fade-in zoom-in-95 duration-150'>
            <div className='flex items-center gap-2.5 pb-2'>
              <div className='flex size-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400'>
                <ExternalLink className='size-4' />
              </div>
              <h3 className='text-base font-semibold text-zinc-900 dark:text-zinc-100'>
                批量打开链接
              </h3>
            </div>
            <p className='mt-2 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed'>
              即将批量在新标签页打开分类 <span className='font-medium text-zinc-800 dark:text-zinc-200'>“{openAllConfirm.categoryName}”</span> 下的 <span className='font-bold text-zinc-900 dark:text-zinc-100'>{openAllConfirm.links.length}</span> 个链接。
            </p>
            <p className='mt-1 text-[11px] text-zinc-400 dark:text-zinc-500'>
              提示：若浏览器提示弹窗拦截，请在地址栏允许弹出窗口。
            </p>
            <div className='mt-5 flex justify-end gap-2'>
              <button
                type='button'
                onClick={() => setOpenAllConfirm(null)}
                className='rounded-xl border border-zinc-200 px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800'
              >
                取消
              </button>
              <button
                type='button'
                onClick={confirmOpenAll}
                className='rounded-xl bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200'
              >
                确认打开
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
