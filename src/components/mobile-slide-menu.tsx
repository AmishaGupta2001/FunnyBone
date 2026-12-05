
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  X,
  Menu,
  Heart,
  Bookmark,
  Image as ImageIcon,
  Rss,
  Sparkles,
} from "lucide-react";
import { UserHeaderMenu } from "./user-header-menu";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

interface MobileSlideMenuProps {
  email: string;
  firstName: string | null;
  lastName: string | null;
}

export default function MobileSlideMenu({
                                          email,
                                          firstName,
                                          lastName,
                                        }: MobileSlideMenuProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const isTop100Route =
    pathname === "/" || pathname?.startsWith("/top-100");

  const closeMenu = () => setMenuOpen(false);
  const toggleMenu = () => setMenuOpen((prev) => !prev);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";

    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  const formatName = () => {
    if (firstName && lastName) {
      return `${firstName} ${lastName}`;
    }
    if (firstName) {
      return firstName;
    }
    if (lastName) {
      return lastName;
    }
    return "User";
  };

  const navItems = [
    { label: "Feed", href: "/", icon: Rss },
    { label: "Create", href: "/new", icon: Sparkles },
    { label: "Saved", href: "/favorites", icon: Bookmark },
    { label: "Liked", href: "/liked", icon: Heart },
  ];

  const accountItems = [
    {
      label: "Images",
      href: "/my-images",
      icon: ImageIcon,
    },
  ];

  return (
    <div className="sm:hidden flex items-center">
      <button
        onClick={toggleMenu}
        className="p-2 hover:bg-accent rounded-lg transition-colors z-50"
        aria-label={menuOpen ? "Close menu" : "Open menu"}
      >
        {menuOpen ? (
          <X className="w-6 h-6 text-foreground" />
        ) : (
          <Menu className="w-6 h-6 text-foreground" />
        )}
      </button>

      <AnimatePresence>
        {menuOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40"
              onClick={closeMenu}
            />

            {/* Sidebar */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="fixed top-0 right-0 h-full w-80 bg-background text-foreground
                border-l border-border z-50 flex flex-col shadow-2xl"
            >
              {/* Header */}
              <div className="flex items-center justify-end p-6 border-b border-border">
                <button
                  onClick={closeMenu}
                  className="p-2 hover:bg-accent rounded-lg transition-colors"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>

              {/* Navigation Items */}
              <div className="flex-1 overflow-y-auto px-4 py-6 space-y-2">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.href === "/"
                      ? isTop100Route
                      : pathname === item.href ||
                      pathname?.startsWith(item.href);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeMenu}
                      className={cn(
                        "flex items-center gap-4 p-4 rounded-lg transition-all",
                        "hover:bg-accent",
                        isActive ? "bg-accent" : ""
                      )}
                    >
                      <Icon
                        className={cn(
                          "w-6 h-6 transition-colors",
                          isActive
                            ? "text-primary"
                            : "text-muted-foreground"
                        )}
                      />
                      <div className="flex-1">
                        <div
                          className={cn(
                            "text-base font-medium",
                            isActive ? "text-primary" : "text-foreground"
                          )}
                        >
                          {item.label}
                        </div>
                      </div>
                    </Link>
                  );
                })}

                {/* Account Items */}
                <div className="space-y-2">
                  {accountItems.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      pathname === item.href ||
                      pathname?.startsWith(item.href);

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={closeMenu}
                        className={cn(
                          "flex items-center gap-4 p-4 rounded-lg transition-all",
                          "hover:bg-accent",
                          isActive ? "bg-accent" : ""
                        )}
                      >
                        <Icon
                          className={cn(
                            "w-6 h-6 transition-colors",
                            isActive
                              ? "text-primary"
                              : "text-muted-foreground"
                          )}
                        />
                        <div
                          className={cn(
                            "text-base font-medium",
                            isActive ? "text-primary" : "text-foreground"
                          )}
                        >
                          {item.label}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* User Profile Footer */}
              <div className="border-t border-border bg-background">
                <div className="flex items-center gap-4 p-4">
                  <UserHeaderMenu
                    email={email}
                    firstName={firstName}
                    lastName={lastName}
                    showOnMobile
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-foreground truncate">
                      {formatName()}
                    </div>
                    <div className="text-xs py-1 text-muted-foreground truncate">
                      {email}
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
