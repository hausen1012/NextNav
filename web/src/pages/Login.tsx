import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Sun, Moon, ArrowLeft } from 'lucide-react'
import { getTheme, toggleTheme, type Theme } from '@/lib/theme'
import { useSettings } from '@/lib/query'
import { LoginForm } from '@/components/login-form'
import { SiteBrand } from '@/components/SiteBrand'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { data } = useSettings()

  const [theme, setThemeState] = useState<Theme>(getTheme())

  const logoText = data?.site.logoText || 'NextNav'
  const redirectTo = searchParams.get('redirect') || '/'

  const handleToggleTheme = () => {
    toggleTheme()
    setThemeState(getTheme())
  }

  return (
    <div className='relative container grid min-h-svh max-w-none items-center justify-center p-4'>
      <div className='absolute right-4 top-4 flex items-center gap-2 sm:right-8 sm:top-8'>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='size-9 rounded-lg text-muted-foreground hover:text-foreground'
          onClick={handleToggleTheme}
          title={theme === 'dark' ? '切换至亮色模式' : '切换至暗色模式'}
        >
          {theme === 'dark' ? <Sun className='size-4' /> : <Moon className='size-4' />}
        </Button>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          className='gap-1.5 text-xs text-muted-foreground hover:text-foreground'
          asChild
        >
          <Link to='/'>
            <ArrowLeft className='size-3.5' />
            <span>返回首页</span>
          </Link>
        </Button>
      </div>

      <div className='mx-auto flex w-full flex-col justify-center space-y-4 py-8 sm:w-[380px]'>
        <SiteBrand
          name={logoText}
          logoUrl={data?.site.logoUrl}
          logoMode={data?.site.logoMode}
          className='mb-2'
        >
          <h1 className='min-w-0 truncate text-2xl font-medium tracking-tight text-foreground'>
            {logoText}
          </h1>
        </SiteBrand>

        <Card className='max-w-sm gap-4 shadow-sm sm:w-[380px]'>
          <CardHeader className='space-y-1 text-center'>
            <CardTitle className='text-lg font-semibold tracking-tight'>登录</CardTitle>
          </CardHeader>
          <CardContent>
            <LoginForm onSuccess={() => navigate(redirectTo, { replace: true })} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
