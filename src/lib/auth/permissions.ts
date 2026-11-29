export const PERMISSIONS = {
  "church.manage": "Edit church profile, roles and settings",
  "members.manage": "Invite members and change their roles",
  "events.manage": "Create and edit events",
  "budgets.manage": "Prepare budgets and request approval",
  "budgets.approve": "Approve or reject budgets",
  "expenses.record": "Record expenses",
  "expenses.approve": "Approve or reject expenses",
  "procurement.manage": "Manage procurement",
  "tasks.manage": "Create and update tasks",
  "departments.manage": "Manage departments",
  "catalog.manage": "Manage suppliers and the price catalog",
  "reports.view": "View and export reports",
} as const;

export type Permission = keyof typeof PERMISSIONS;

export const ROLE_KEYS = [
  "church_admin",
  "pastor",
  "event_organizer",
  "finance_officer",
  "department_leader",
  "viewer",
] as const;

export type RoleKey = (typeof ROLE_KEYS)[number];
