import { Link } from 'react-router-dom'
import { LayoutDashboard, FolderTree, Link2, Images, SlidersHorizontal, Info } from 'lucide-react'
import { SiteBrand } from '@/components/SiteBrand'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarRail,
} from '@/components/ui/sidebar'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'
import type { NavGroup as NavGroupType } from './types'
import type { MeResponse } from '@/lib/api'

interface AppSidebarProps {
  me?: MeResponse
}

const ADMIN_BRAND_NAME = 'NextNav'

const navGroups: NavGroupType[] = [
  {
    title: '导航与内容',
    items: [
      { title: '概览看板', url: '/admin', icon: LayoutDashboard },
      { title: '分类管理', url: '/admin/categories', icon: FolderTree },
      { title: '链接管理', url: '/admin/links', icon: Link2 },
      { title: '图标管理', url: '/admin/icons', icon: Images },
    ],
  },
  {
    title: '系统与配置',
    items: [
      { title: '系统设置', url: '/admin/settings', icon: SlidersHorizontal },
      { title: '关于项目', url: '/admin/about', icon: Info },
    ],
  },
]

export function AppSidebar({ me }: AppSidebarProps) {
  return (
    <Sidebar collapsible='icon'>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size='lg' asChild tooltip={ADMIN_BRAND_NAME} className='group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-0! group-data-[collapsible=icon]:justify-center'>
              <Link to='/admin' className='w-full'>
                <SiteBrand
                  name={ADMIN_BRAND_NAME}
                  logoClassName='group-data-[collapsible=icon]:size-8!'
                >
                  <div className='grid min-w-0 text-start text-base leading-tight group-data-[collapsible=icon]:hidden'>
                    <span className='truncate font-semibold'>{ADMIN_BRAND_NAME}</span>
                    <span className='truncate text-xs text-muted-foreground'>管理控制台</span>
                  </div>
                </SiteBrand>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {navGroups.map((group) => (
          <NavGroup key={group.title} {...group} />
        ))}
      </SidebarContent>

      <SidebarFooter>
        <NavUser me={me} />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
