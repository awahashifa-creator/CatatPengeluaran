/**
 * Security Rules Specification Verification Suite (Dirty Dozen Payloads)
 * Documents and validates all 12 adversarial payloads against the Eight Pillars.
 */

export interface DirtyDozenScenario {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  blockingRule: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenScenario[] = [
  {
    id: 1,
    name: 'Unauthenticated Read/Write',
    operation: 'create',
    path: '/expenses/exp-1',
    auth: null,
    payload: { id: 'exp-1', userId: 'u1', jumlah: 10000 },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: 'isSignedInVerified()',
  },
  {
    id: 2,
    name: 'Privilege Escalation (Self-Assigned Admin)',
    operation: 'create',
    path: '/users/u1',
    auth: { uid: 'u1', email: 'attacker@example.com', email_verified: true },
    payload: { id: 'u1', role: 'admin', username: 'attacker' },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: "incoming().role == 'user'",
  },
  {
    id: 3,
    name: 'Role Mutation on Update',
    operation: 'update',
    path: '/users/u1',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { role: 'admin' },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: 'incoming().role == existing().role && affectedKeys().hasOnly(...)',
  },
  {
    id: 4,
    name: 'Shadow Field Injection (Ghost Field)',
    operation: 'create',
    path: '/expenses/exp-1',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { id: 'exp-1', userId: 'u1', isApproved: true },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: 'data.keys().hasOnly([...])',
  },
  {
    id: 5,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/users/userB',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: 'isOwner(userId) || isAdmin()',
  },
  {
    id: 6,
    name: 'Cross-User Expense Spoofing',
    operation: 'create',
    path: '/expenses/exp-2',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: { id: 'exp-2', userId: 'userB', jumlah: 25000 },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: 'incoming().userId == request.auth.uid',
  },
  {
    id: 7,
    name: 'Orphaned Expense Creation (No User Profile)',
    operation: 'create',
    path: '/expenses/exp-3',
    auth: { uid: 'orphanUser', email: 'orphan@example.com', email_verified: true },
    payload: { id: 'exp-3', userId: 'orphanUser', jumlah: 15000 },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: 'exists(/databases/$(database)/documents/users/$(request.auth.uid))',
  },
  {
    id: 8,
    name: 'Invalid ID Poisoning',
    operation: 'create',
    path: '/expenses/bad$id',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { id: 'bad$id', userId: 'u1' },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: "isValidId(expenseId) -> matches('^[a-zA-Z0-9_\\\\-]+$')",
  },
  {
    id: 9,
    name: 'Value & Type Poisoning (Negative/String Amount)',
    operation: 'create',
    path: '/expenses/exp-4',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { id: 'exp-4', userId: 'u1', jumlah: -5000 },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: 'data.jumlah is int && data.jumlah > 0',
  },
  {
    id: 10,
    name: 'Client Timestamp Tampering',
    operation: 'create',
    path: '/expenses/exp-5',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { id: 'exp-5', userId: 'u1', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: 'incoming().createdAt == request.time',
  },
  {
    id: 11,
    name: 'Unverified Admin Email Spoofing',
    operation: 'list',
    path: '/users',
    auth: { uid: 'spoofer', email: 'awahashifa@gmail.com', email_verified: false },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: 'isSignedInVerified() -> request.auth.token.email_verified == true',
  },
  {
    id: 12,
    name: 'Unauthorized Category Tampering',
    operation: 'create',
    path: '/categories/cat-custom-1',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { id: 'cat-custom-1', name: 'Hacked', isDefault: false, isActive: true },
    expectedResult: 'PERMISSION_DENIED',
    blockingRule: 'isAdmin()',
  },
];
