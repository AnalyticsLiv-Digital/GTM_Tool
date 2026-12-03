"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, Loader2, Trash2, X } from "lucide-react";
import type { ClaudeModelOption } from "@/lib/claudeModels";

type Outcome = { ok: boolean; error?: string };

export function ClaudeKeyButton({
  hasKey,
  connected,
  model,
  onClick,
  className = "",
}: {
  hasKey: boolean;
  connected: boolean;
  model: string | null;
  onClick: () => void;
  className?: string;
}) {
  const color = connected ? "var(--success)" : "var(--danger)";
  return (
    <button type="button" onClick={onClick} className={`btn-secondary ${className}`}>
      {hasKey ? <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} /> : <KeyRound size={14} />}
      {!hasKey ? "Connect Claude key" : connected ? `Claude: ${model}` : "Claude key problem"}
    </button>
  );
}

export function ApiKeyModal({
  open,
  notice,
  checking,
  hasKey,
  last4,
  model,
  models,
  onConnect,
  onChangeModel,
  onRemove,
  onClose,
}: {
  open: boolean;
  notice?: string | null;
  checking: boolean;
  hasKey: boolean;
  last4: string | null;
  model: string | null;
  models: ClaudeModelOption[];
  onConnect: (key: string, model?: string) => Promise<Outcome>;
  onChangeModel: (model: string) => Promise<Outcome>;
  onRemove: () => Promise<Outcome>;
  onClose: () => void;
}) {
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const close = () => {
    setValue("");
    setShow(false);
    setError(null);
    onClose();
  };

  const run = async (action: () => Promise<Outcome>, fallback: string, closeAfter: boolean) => {
    setError(null);
    setBusy(true);
    const result = await action();
    setBusy(false);
    if (!result.ok) setError(result.error || fallback);
    else if (closeAfter) close();
  };

  const submit = () => {
    const key = value.trim();
    if (!key) return setError("Please paste your Anthropic API key.");
    if (!key.startsWith("sk-ant-")) {
      return setError("That doesn't look like an Anthropic key (it should start with sk-ant-).");
    }
    void run(
      async () => {
        const result = await onConnect(key, model ?? undefined);
        if (result.ok) setValue("");
        return result;
      },
      "Could not connect with this key.",
      false
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 text-left">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={close} />

      <div className="relative w-full max-w-md rounded-2xl border border-line bg-card p-6 shadow-2xl">
        <button type="button" onClick={close} className="absolute top-4 right-4 text-faint hover:text-fg" aria-label="Close">
          <X size={16} />
        </button>

        <div className="flex items-center gap-2 mb-1">
          <KeyRound size={16} className="text-accent" />
          <h3 className="text-[16px] font-semibold text-fg">Your Claude API key</h3>
        </div>

        <p className="text-[13px] text-muted leading-relaxed mb-4">
          Your key is verified first, then stored encrypted for your account only. With a key saved, Run HealthCheck
          sends this workspace&apos;s container export (with detected secrets masked) to Claude.
        </p>

        {notice && (
          <div className="mb-3 px-3 py-2 rounded-md bg-(--warn)/8 border border-(--warn)/20 text-(--warn) text-[12.5px]">
            {notice}
          </div>
        )}

        {hasKey && (
          <p className="mb-3 text-[12.5px] text-muted">
            Saved key ending in <span className="font-mono text-fg">{last4}</span>. Paste a new one to replace it.
          </p>
        )}

        <div className="flex items-center gap-2 rounded-lg border border-line bg-card-hi px-3 py-2">
          <input
            type={show ? "text" : "password"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !busy) submit();
            }}
            placeholder="sk-ant-..."
            autoComplete="off"
            className="flex-1 bg-transparent text-[13.5px] text-fg placeholder:text-faint outline-none"
          />
          <button type="button" onClick={() => setShow((s) => !s)} className="text-faint hover:text-fg" aria-label={show ? "Hide key" : "Show key"}>
            {show ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>

        {hasKey && models.length > 0 && (
          <label className="mt-4 block text-[12.5px] text-muted">
            Model used for your HealthCheck
            <select
              value={model ?? ""}
              disabled={busy}
              onChange={(e) => {
                const next = e.target.value;
                void run(() => onChangeModel(next), "Could not change the model.", false);
              }}
              className="mt-1.5 w-full rounded-lg border border-line bg-card-hi px-3 py-2 text-[13.5px] text-fg outline-none"
            >
              {!models.some((m) => m.id === model) && model && <option value={model}>{model} (not available)</option>}
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {error && <p className="mt-2 text-[12.5px] text-(--danger)">{error}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={submit} disabled={busy || checking} className="btn-primary py-2! disabled:opacity-50">
            {busy || checking ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Working…
              </>
            ) : hasKey ? (
              "Replace key"
            ) : (
              "Connect & verify"
            )}
          </button>

          {hasKey && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(onRemove, "Could not remove the key.", true)}
                className="btn-secondary py-2! disabled:opacity-50"
              >
                <Trash2 size={13} />
                Remove key
              </button>
              <button type="button" onClick={close} className="btn-secondary py-2! ml-auto">
                Done
              </button>
            </>
          )}
        </div>

        <p className="mt-4 text-[11.5px] text-faint leading-relaxed">
          Get a key at console.anthropic.com → API Keys. Audits run on your key, so usage is billed to your Anthropic
          account and depends on the model you choose.
        </p>
      </div>
    </div>
  );
}
