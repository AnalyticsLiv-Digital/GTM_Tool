"use client";

import { useCallback, useEffect, useState } from "react";
import type { ClaudeModelOption } from "@/lib/claudeModels";

export type AnthropicKeyStatus =
  | "unknown"
  | "no_key"
  | "checking"
  | "connected"
  | "disconnected";

type KeyState = {
  status: AnthropicKeyStatus;
  /** null until the server has answered: the page must not guess which HealthCheck to run. */
  hasKey: boolean | null;
  last4: string | null;
  model: string | null;
  models: ClaudeModelOption[];
  error: string | null;
};

type KeyResponse = {
  hasKey?: boolean;
  connected?: boolean;
  last4?: string;
  model?: string;
  models?: ClaudeModelOption[];
  error?: string;
};

const URL = "/api/auth/healthcheck/verify";

const fromResponse = (data: KeyResponse): KeyState => ({
  status: !data.hasKey ? "no_key" : data.connected ? "connected" : "disconnected",
  hasKey: Boolean(data.hasKey),
  last4: data.last4 ?? null,
  model: data.model ?? null,
  models: data.models ?? [],
  error: data.hasKey ? (data.error ?? null) : null,
});

const NO_KEY = fromResponse({ hasKey: false });

// The key is stored on the server, so this hook only ever sees its status.
export function useAnthropicKey() {
  const [state, setState] = useState<KeyState>({ ...NO_KEY, status: "unknown", hasKey: null });
  const [checking, setChecking] = useState(false);

  const load = useCallback(async (): Promise<KeyState> => {
    try {
      const res = await fetch(URL, { cache: "no-store" });
      const data = (await res.json()) as KeyResponse;
      if (!res.ok) throw new Error(data.error || "Could not check your Claude key.");
      return fromResponse(data);
    } catch (error) {
      return {
        ...NO_KEY,
        status: "disconnected",
        hasKey: null,
        error: error instanceof Error ? error.message : "Could not check your Claude key.",
      };
    }
  }, []);

  const refresh = useCallback(async () => {
    setChecking(true);
    setState(await load());
    setChecking(false);
  }, [load]);

  useEffect(() => {
    let active = true;
    void load().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [load]);

  // The server verifies BEFORE storing, so a bad key is never saved.
  const connect = useCallback(async (key: string, model?: string): Promise<{ ok: boolean; error?: string }> => {
    setChecking(true);
    try {
      const res = await fetch(URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-anthropic-key": key.trim() },
        body: JSON.stringify({ model }),
      });
      const data = (await res.json()) as KeyResponse;
      if (!res.ok || !data.connected) return { ok: false, error: data.error || "Could not connect with this API key." };
      setState(fromResponse(data));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Connection failed." };
    } finally {
      setChecking(false);
    }
  }, []);

  const changeModel = useCallback(async (model: string): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch(URL, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model }),
      });
      const data = (await res.json()) as KeyResponse;
      if (!res.ok) return { ok: false, error: data.error || "Could not change the model." };
      setState((current) => ({ ...current, model }));
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Could not change the model." };
    }
  }, []);

  const disconnect = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch(URL, { method: "DELETE" });
      if (!res.ok) return { ok: false, error: "Could not remove the key." };
      setState(NO_KEY);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "Could not remove the key." };
    }
  }, []);

  return { ...state, checking, refresh, connect, changeModel, disconnect };
}
