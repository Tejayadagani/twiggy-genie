"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CartState, ChatEntry, Dish, OrderRecord, UserProfile } from "@/lib/types";

interface Ctx {
  ready: boolean;
  token: string;
  profile: UserProfile | null;
  cities: string[];
  cuisines: string[];
  cart: CartState;
  orders: OrderRecord[];
  chatLog: ChatEntry[];
  sending: boolean;
  toastMsg: string;
  setTokenAndStart: (tok: string) => void;
  logout: () => void;
  showToast: (msg: string) => void;
  apiCall: <T = Record<string, unknown>>(path: string, body?: unknown, tok?: string) => Promise<{ status: number; data: T }>;
  refreshAll: (tok?: string) => Promise<void>;
  refreshOrdersOnly: () => Promise<void>;
  setDishQty: (dishId: string, qty: number) => Promise<{ ok: boolean; message?: string; alternatives?: Dish[] }>;
  sendChat: (text: string) => Promise<string>;
  pushChat: (entries: ChatEntry[]) => void;
  resetChat: (msg?: string, clearServer?: boolean) => void;
  setProfileDirect: (p: UserProfile) => void;
}

const AppContext = createContext<Ctx | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

const DEFAULT_CHAT: ChatEntry[] = [
  {
    kind: "msg",
    cls: "bot",
    text: "Hi! I'm Genie. Toggle your diet, budget, or allergies anytime — or just tell me what you're craving.",
  },
];

export function AppProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState("");
  const [cities, setCities] = useState<string[]>(["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"]);
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<CartState>({ items: [], total: 0, budget: null, eta: null });
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [chatLog, setChatLog] = useState<ChatEntry[]>(DEFAULT_CHAT);
  const [sending, setSending] = useState(false);
  const [toastMsg, setToastMsg] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 2600);
  }, []);

  const resetAccountState = useCallback(() => {
    setProfile(null);
    setCart({ items: [], total: 0, budget: null, eta: null });
    setOrders([]);
    setChatLog(DEFAULT_CHAT);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("twiggy_token");
    sessionStorage.removeItem("twiggy_token");
    setToken("");
    resetAccountState();
    router.push("/auth");
  }, [router, resetAccountState]);

  const apiCall = useCallback(
    async <T = Record<string, unknown>,>(path: string, body?: unknown, tok?: string) => {
      const activeTok = tok ?? token;
      const r = await fetch(`/api/${path}`, {
        method: body !== undefined ? "POST" : "GET",
        headers: {
          "content-type": "application/json",
          ...(activeTok ? { authorization: `Bearer ${activeTok}` } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      if (r.status === 401 && activeTok && !path.startsWith("auth/")) logout();
      const data = (await r.json().catch(() => ({}))) as T;
      return { status: r.status, data };
    },
    [token, logout],
  );

  const refreshAll = useCallback(
    async (tok?: string) => {
      const active = tok ?? token;
      if (!active) return;
      const [cartRes, meRes] = await Promise.all([
        apiCall<{ ok: boolean; data?: CartState }>("view_cart", {}, active),
        apiCall<{ profile?: UserProfile; orders?: OrderRecord[] }>("me", undefined, active),
      ]);
      if (cartRes.data.data) setCart(cartRes.data.data);
      if (meRes.data.profile) setProfile(meRes.data.profile);
      if (meRes.data.orders) setOrders(meRes.data.orders);
    },
    [apiCall, token],
  );

  const refreshOrdersOnly = useCallback(async () => {
    if (!token) return;
    const res = await apiCall<{ orders?: OrderRecord[] }>("orders");
    if (res.status === 200 && res.data.orders) setOrders(res.data.orders);
  }, [apiCall, token]);

  useEffect(() => {
    const saved = localStorage.getItem("twiggy_token") || sessionStorage.getItem("twiggy_token") || "";
    if (saved) setToken(saved);
    fetch("/api/meta")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.cities) && d.cities.length) setCities(d.cities);
        if (Array.isArray(d.cuisines)) setCuisines(d.cuisines);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (token) refreshAll(token);
  }, [token, refreshAll]);

  const setTokenAndStart = useCallback(
    (tok: string) => {
      resetAccountState();
      localStorage.setItem("twiggy_token", tok);
      sessionStorage.removeItem("twiggy_token");
      setToken(tok);
    },
    [resetAccountState],
  );

  const pushChat = useCallback((entries: ChatEntry[]) => {
    setChatLog((prev) => [...prev, ...entries]);
  }, []);

  const resetChat = useCallback((msg?: string, clearServer?: boolean) => {
    setChatLog(msg ? [{ kind: "msg", cls: "bot", text: msg }] : DEFAULT_CHAT);
    if (clearServer && token) {
      fetch("/api/chat/reset", { method: "POST", headers: { authorization: `Bearer ${token}` } }).catch(() => {});
    }
  }, [token]);

  const setDishQty = useCallback(
    async (dishId: string, qty: number) => {
      const res = await apiCall<{ ok: boolean; message?: string; alternatives?: Dish[]; data?: CartState }>("add_to_cart", {
        dish_id: dishId,
        quantity: qty,
      });
      if (!res.data.ok) {
        const msg = res.data.message || "Blocked by your dietary/budget rules";
        showToast(msg);
        pushChat([
          { kind: "msg", cls: "err", text: msg },
          ...(res.data.alternatives?.length ? [{ kind: "alts" as const, alternatives: res.data.alternatives }] : []),
        ]);
      } else if (res.data.data) {
        setCart(res.data.data);
      }
      return { ok: Boolean(res.data.ok), message: res.data.message, alternatives: res.data.alternatives };
    },
    [apiCall, showToast, pushChat],
  );

  const sendChat = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || sending || !token) return "";
      pushChat([{ kind: "msg", cls: "me", text: clean }]);
      setSending(true);
      let replyText = "";
      try {
        const r = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
          body: JSON.stringify({ text: clean }),
        });
        if (!r.body) throw new Error("No stream");
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const parts = buf.split("\n\n");
          buf = parts.pop() || "";
          for (const p of parts) {
            if (!p.startsWith("data: ")) continue;
            const ev = JSON.parse(p.slice(6));
            if (ev.type === "tool") {
              pushChat([{ kind: "tool", name: ev.name, args: ev.args, ok: ev.ok }]);
            } else if (ev.type === "preview") {
              pushChat([
                {
                  kind: "preview",
                  total: ev.total,
                  eta: ev.eta,
                  items: ev.items,
                  needsSecond: ev.needs_second_confirmation,
                },
              ]);
            } else if (ev.type === "reply") {
              replyText = ev.text;
              pushChat([{ kind: "msg", cls: ev.error ? "err" : "bot", text: ev.text }]);
            }
          }
        }
      } catch {
        pushChat([{ kind: "msg", cls: "err", text: "Network error. Please try again." }]);
      } finally {
        setSending(false);
      }
      await refreshAll();
      return replyText;
    },
    [token, sending, pushChat, refreshAll],
  );

  return (
    <AppContext.Provider
      value={{
        ready,
        token,
        profile,
        cities,
        cuisines,
        cart,
        orders,
        chatLog,
        sending,
        toastMsg,
        setTokenAndStart,
        logout,
        showToast,
        apiCall,
        refreshAll,
        refreshOrdersOnly,
        setDishQty,
        sendChat,
        pushChat,
        resetChat,
        setProfileDirect: setProfile,
      }}
    >
      {children}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#282c3f] px-5 py-2.5 text-xs font-bold text-white shadow-xl"
        >
          {toastMsg}
        </div>
      )}
    </AppContext.Provider>
  );
}
