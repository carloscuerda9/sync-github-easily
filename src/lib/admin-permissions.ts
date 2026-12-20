export function canDeleteAccount(callerId: string, targetId: string, targetIsOwner: boolean) {
  return callerId !== targetId && !targetIsOwner;
}