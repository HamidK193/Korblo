import { useEffect, useRef, useState } from "react";
import { familyErrorText } from "./cloudLists";
import { clearPendingInvite, readPendingInvite, type LinkInvite } from "./invite";
import type { CloudBasket } from "./useCloudBasket";

const INVALID_LINK = "Die Einladung ist ungültig oder abgelaufen.";

type InviteState =
  | { kind: "pending"; code: string }
  | { kind: "joining"; code: string; userId: string }
  | { kind: "error"; message: string; code?: string }
  | { kind: "joined"; groupId: string; userId: string };

export function useLinkInvite(initial: LinkInvite | null, basket: CloudBasket) {
  const [invite, setInvite] = useState<InviteState | null>(() => {
    if (initial && !initial.code) return { kind: "error", message: INVALID_LINK };
    const code = initial?.code ?? readPendingInvite();
    return code ? { kind: "pending", code } : null;
  });
  const running = useRef<symbol | null>(null);
  const { userId, account, mode } = basket;

  useEffect(() => {
    if (invite?.kind === "joining" && invite.userId !== userId) {
      running.current = null;
      setInvite({ kind: "pending", code: invite.code });
      return;
    }
    if (invite?.kind !== "pending" || !userId || !account || mode === "connecting" || running.current) return;

    const { code } = invite;
    const memberships = account.overview.members;
    const attempt = Symbol();
    running.current = attempt;
    setInvite({ kind: "joining", code, userId });

    const join = async () => {
      try {
        const preview = await basket.previewInvite(code);
        if (running.current !== attempt) return;
        if (!preview) {
          clearPendingInvite(code);
          setInvite({ kind: "error", message: INVALID_LINK });
          return;
        }
        let groupId = preview.householdId;
        if (!memberships.some((member) => member.householdId === groupId && member.userId === userId)) {
          try {
            // Ein automatischer Beitritt verwendet einen neutralen Anzeigenamen.
            groupId = await basket.joinGroup(code, "Mitglied");
          } catch (error) {
            // Eine Adress-Einladung kann gleichzeitig in einem anderen Tab eingelöst worden sein.
            if (familyErrorText(error) !== "Der Code ist ungültig oder abgelaufen.") throw error;
            const overview = await basket.refreshOverview();
            if (!overview?.members.some((member) => member.householdId === groupId && member.userId === userId)) throw error;
          }
        }
        if (running.current !== attempt) return;
        clearPendingInvite(code);
        setInvite({ kind: "joined", groupId, userId });
      } catch (error) {
        if (running.current !== attempt) return;
        const message = familyErrorText(error);
        if (message === "Der Code ist ungültig oder abgelaufen.") {
          clearPendingInvite(code);
          setInvite({ kind: "error", message: INVALID_LINK });
        } else {
          setInvite({ kind: "error", message, code });
        }
      } finally {
        if (running.current === attempt) running.current = null;
      }
    };

    void join();
  }, [invite, userId, account, mode, basket]);

  const retryCode = invite?.kind === "error" ? invite.code : undefined;
  return {
    waiting: invite?.kind === "pending" || invite?.kind === "joining",
    error: invite?.kind === "error" ? invite.message : "",
    retry: retryCode ? () => setInvite({ kind: "pending", code: retryCode }) : undefined,
    groupId: invite?.kind === "joined" && invite.userId === userId ? invite.groupId : null,
    dismiss: () => {
      running.current = null;
      if (invite && "code" in invite && invite.code) clearPendingInvite(invite.code);
      setInvite(null);
    }
  };
}

export type LinkInviteState = ReturnType<typeof useLinkInvite>;
