
'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { LockKeyhole } from 'lucide-react'
import { Menu, X } from 'lucide-react'
import { useState } from 'react'

export default function NavigationMenu({ isAuthenticated = false }: { isAuthenticated?: boolean }) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)

  const navItems = [
    { label: 'Feed', href: '/' },
    { label: 'Create', href: '/new', gated: true },
    { label: 'Saved', href: '/favorites', gated: true },
    { label: 'Liked', href: '/liked', gated: true },
  ]

  return (
    <nav className="relative flex items-center" aria-label="Main navigation">
      <button
        type="button"
        className={cn(
          'grid h-10 w-10 place-items-center rounded-xl text-foreground hover:bg-accent sm:hidden',
          isAuthenticated && 'hidden')}
        aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen((open) => !open)}
      >
        {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>
      <div className="hidden items-center gap-2 sm:flex lg:gap-4">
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
              'inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-medium',
              'transition-colors hover:bg-accent hover:text-primary sm:px-2.5 sm:text-sm',
              isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground'
            )}
          >
            {item.label}
            {item.gated && !isAuthenticated && (
              <LockKeyhole aria-label="Sign in required" className="h-3 w-3 opacity-70" />
            )}
          </Link>
        )
      })}
      </div>
      {mobileOpen && (
        <div className="absolute right-0 top-full z-50 mt-2 flex min-w-44 flex-col rounded-xl
          border border-border bg-popover p-2 text-popover-foreground shadow-xl sm:hidden">
          {navItems.map((item) => {
            const isActive = item.href === '/'
              ? pathname === '/' || pathname?.startsWith('/top-100')
              : pathname === item.href || pathname?.startsWith(item.href)
            return (
              <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}
                className={cn('flex items-center justify-between rounded-lg px-3 py-2.5 text-sm',
                  isActive ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-accent')}>
                {item.label}
                {item.gated && !isAuthenticated && <LockKeyhole className="h-3.5 w-3.5" />}
              </Link>
            )
          })}
          {!isAuthenticated && <p className="px-3 pb-1 pt-2 text-xs text-muted-foreground">
            Sign in to create, vote, and save.
          </p>}
        </div>
      )}
    </nav>
  )
}
