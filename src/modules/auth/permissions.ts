import type { Role } from "@/generated/prisma/enums";

export type Permission =
  | "dashboard:view"
  | "catalog:manage"
  | "inventory:manage"
  | "orders:manage"
  | "reviews:manage"
  | "payments:manage"
  | "discounts:manage"
  | "users:manage"
  | "reports:view";

const STAFF: Permission[] = ["dashboard:view", "catalog:manage", "inventory:manage", "orders:manage", "reviews:manage"];

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  CUSTOMER: [],
  STAFF,
  ADMIN: [...STAFF, "payments:manage", "discounts:manage", "users:manage", "reports:view"],
};

export const permissionsOf = (role: Role) => ROLE_PERMISSIONS[role];
export const hasPermission = (role: Role, permission: Permission) => ROLE_PERMISSIONS[role].includes(permission);

export const ROLE_LABELS: Record<Role, string> = { CUSTOMER: "Müşteri", STAFF: "Mağaza personeli", ADMIN: "Yönetici" };
