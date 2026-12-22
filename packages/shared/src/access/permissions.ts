export const PERMISSIONS = [
  "book:create",
  "book:update:own",
  "book:update:any",
  "book:delete:own",
  "book:delete:any",
  "book:publish",
  "book:import",
  "genre:manage",
  "review:delete:any",
  "user:read",
  "user:ban",
  "role:manage",
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number];

export const PERMISSION_DESCRIPTIONS: Record<PermissionKey, string> = {
  "book:create": "Create new books and upload chapters",
  "book:update:own": "Edit books they created",
  "book:update:any": "Edit any book",
  "book:delete:own": "Archive books they created",
  "book:delete:any": "Archive any book",
  "book:publish": "Publish or unpublish books",
  "book:import": "Import books from LibriVox",
  "genre:manage": "Create, rename and delete genres",
  "review:delete:any": "Remove any user's review",
  "user:read": "View the user list and profiles",
  "user:ban": "Ban and unban users",
  "role:manage": "Create, edit and assign roles",
};

export const SEED_ROLES: ReadonlyArray<{
  key: "listener" | "moderator" | "author";
  name: string;
  isSystem: boolean;
  permissions: PermissionKey[];
}> = [
  { key: "listener", name: "Listener", isSystem: true, permissions: [] },
  {
    key: "moderator",
    name: "Moderator",
    isSystem: false,
    permissions: ["book:publish", "review:delete:any", "user:read"],
  },
  {
    key: "author",
    name: "Author",
    isSystem: false,
    permissions: ["book:create", "book:update:own", "book:delete:own"],
  },
];
