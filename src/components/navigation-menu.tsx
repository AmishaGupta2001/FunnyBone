
'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

export default function NavigationMenu() {
  const pathname = usePathname()

  const navItems = [
    { label: 'Feed', href: '/' },
    { label: 'Create', href: '/new' },
    { label: 'Saved', href: '/favorites' },
    { label: 'Liked', href: '/liked' },
  ]

  return (
    <nav className="hidden sm:flex items-center gap-4 lg:gap-6">
      {navItems.map((item) => {
        const isActive =
          item.href === '/'
            ? pathname === '/' || pathname?.startsWith('/top-100')
            : pathname === item.href || pathname?.startsWith(item.href)

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'text-base font-medium transition-colors hover:text-primary',
              isActive ? 'text-primary' : 'text-muted-foreground'
            )}
          >
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}
