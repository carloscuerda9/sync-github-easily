import { useAuth } from "@/lib/auth-context";

export function useIsOwner() {
  const { isOwner } = useAuth();
  return isOwner;
}
