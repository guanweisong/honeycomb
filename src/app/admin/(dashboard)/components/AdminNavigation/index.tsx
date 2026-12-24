"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { NavigationItem } from "@/app/admin/(dashboard)/components/AdminNavigation/NavigationItem";
import styles from "./navigation.module.css";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { clsx } from "cn";

export interface AdminNavigationItem {
  name: string;
  icon?: React.ReactNode;
  path: string;
  children?: AdminNavigationItem[];
}

export interface AdminNavigationProps {
  data?: AdminNavigationItem[];
  pendingPath?: string | null;
  onNavigateStart?: (path: string) => void;
}

export const AdminNavigation = (props: AdminNavigationProps) => {
  const pathname = usePathname();
  const { data = [], pendingPath, onNavigateStart } = props;
  const [openMenus, setOpenMenus] = useState<string[]>([]);

  useEffect(() => {
    const activeGroups: string[] = [];
    const visit = (items: AdminNavigationItem[]): boolean => {
      let hasActive = false;
      for (const item of items) {
        const activeChild = item.children ? visit(item.children) : false;
        const active =
          pathname === item.path || pathname.startsWith(`${item.path}/`);
        if (item.children && (activeChild || active))
          activeGroups.push(item.path);
        hasActive ||= activeChild || active;
      }
      return hasActive;
    };
    visit(data);
    setOpenMenus((prev) => {
      const next = [...new Set([...prev, ...activeGroups])];
      return next.length === prev.length ? prev : next;
    });
  }, [pathname, data]);

  const setMenuOpen = (path: string, open: boolean) => {
    setOpenMenus((previous) =>
      open
        ? previous.includes(path)
          ? previous
          : [...previous, path]
        : previous.filter((value) => value !== path),
    );
  };

  const renderMenu = (menuItems: AdminNavigationItem[], depth: number = 0) => {
    return menuItems.map((item, index) => {
      const isOpen = openMenus.includes(item.path);
      const delay = index * 0.05;

      const navigationItem = (
        <div className={styles.item} style={{ animationDelay: `${delay}s` }}>
          <NavigationItem
            item={item}
            openMenus={openMenus}
            isPending={pendingPath === item.path}
            onNavigateStart={onNavigateStart}
            className={clsx({
              "pl-3": depth === 0,
              "pl-8": depth === 1,
              "pl-16": depth === 2,
              "pl-24": depth === 3,
              "pl-32": depth === 4,
            })}
          />
        </div>
      );
      if (!item.children) return <div key={item.path}>{navigationItem}</div>;
      return (
        <Collapsible
          key={item.path}
          open={isOpen}
          onOpenChange={(open) => setMenuOpen(item.path, open)}
        >
          {navigationItem}
          <CollapsibleContent className={styles.content} inert={!isOpen}>
            {renderMenu(item.children, depth + 1)}
          </CollapsibleContent>
        </Collapsible>
      );
    });
  };

  return <div className="my-3">{renderMenu(data)}</div>;
};
