import { useEffect, useState } from "react";
import { getMyStaffAccessFn } from "@/lib/admin.functions";
import { useAuth } from "@/hooks/useAuth";

const KEY = "cannaplug.staffLink";
const FRESH_MS = 10 * 60_000;

function remembered(userId: string): boolean | null {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(KEY) ?? "null") as {
      id: string;
      staff: boolean;
      at: number;
    } | null;
    return v && v.id === userId && Date.now() - v.at < FRESH_MS ? v.staff : null;
  } catch {
    return null;
  }
}

/**
 * Whether to show the link to /admin on the shop. The server says if the signed-in person is staff; the answer is
 * remembered for ten minutes so shoppers don't trigger a check on every page. This only shows or hides a link:
 * /admin and every action in it check the role again on the server.
 */
export function useStaffLink(): boolean {
  const { user } = useAuth();
  const id = user?.id ?? null;
  const [staff, setStaff] = useState<{ id: string; staff: boolean } | null>(null);
  useEffect(() => {
    if (!id) return;
    const known = remembered(id);
    if (known !== null) {
      setStaff({ id, staff: known });
      return;
    }
    let alive = true;
    getMyStaffAccessFn()
      .then(({ role }) => {
        if (!alive) return;
        setStaff({ id, staff: role !== null });
        try {
          window.sessionStorage.setItem(
            KEY,
            JSON.stringify({ id, staff: role !== null, at: Date.now() }),
          );
        } catch {
          /* private mode */
        }
      })
      .catch(() => {
        /* no link this time; the next page tries again */
      });
    return () => {
      alive = false;
    };
  }, [id]);
  return !!id && staff?.id === id && staff.staff;
}
