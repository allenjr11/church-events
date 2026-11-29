import {
  Bell,
  CalendarDays,
  CalendarRange,
  FileBarChart2,
  LayoutDashboard,
  ListChecks,
  Receipt,
  Settings,
  ShoppingCart,
  Sparkles,
  Tags,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Roadmap stage that delivers the module; omitted once it is live. */
  stage?: number;
};

export type NavSection = { title: string; items: NavItem[] };

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Overview",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "Notifications", href: "/notifications", icon: Bell },
    ],
  },
  {
    title: "Planning",
    items: [
      { label: "Events", href: "/events", icon: CalendarDays, stage: 2 },
      { label: "Event Calendar", href: "/calendar", icon: CalendarRange, stage: 2 },
      { label: "Planning Assistant", href: "/assistant", icon: Sparkles, stage: 6 },
      { label: "Tasks & Timeline", href: "/tasks", icon: ListChecks, stage: 4 },
      { label: "Departments", href: "/departments", icon: Users, stage: 4 },
    ],
  },
  {
    title: "Finance",
    items: [
      { label: "Budgets", href: "/budgets", icon: Wallet, stage: 3 },
      { label: "Expenses", href: "/expenses", icon: Receipt, stage: 5 },
      { label: "Procurement", href: "/procurement", icon: ShoppingCart, stage: 5 },
      { label: "Price Catalog", href: "/price-catalog", icon: Tags, stage: 3 },
    ],
  },
  {
    title: "Workspace",
    items: [
      { label: "Reports", href: "/reports", icon: FileBarChart2, stage: 7 },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
];
