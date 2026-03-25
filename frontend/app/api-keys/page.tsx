"use client";

import { useState } from "react";
import { Key, Plus, Copy, Check, Trash2 } from "lucide-react";

/**
 * API Keys page — placeholder for MVP.
 * In production this would call /api/v1/api-keys endpoints.
 * Shown here with mock data to demonstrate the UI pattern.
 */

interface MockKey {
  id: string;
  label: string;
  prefix: string;
  created: string;
  active: boolean;
}

const MOCK_KEYS: MockKey[] = [
  { id: "1", label: "Production", prefix: "oc_live_8f3k", created: "2025-01-15", active: true },
  { id: "2", label: "Development", prefix: "oc_test_2m9x", created: "2025-02-01", active: true },
];

export default function APIKeysPage() {
  const [keys] = useState<MockKey[]>(MOCK_KEYS);
  const [copied, setCopied] = useState<string | null>(null);

  const handleCopy = (prefix: string) => {
    navigator.clipboard.writeText(prefix + "...");
    setCopied(prefix);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">API Keys</h1>
          <p className="text-sm text-zinc-500 mt-1">Manage programmatic access to your agents</p>
        </div>
        <button className="btn-primary">
          <Plus size={16} /> Generate Key
        </button>
      </div>

      <div className="card">
        <div className="divide-y divide-zinc-800">
          {keys.map((k) => (
            <div key={k.id} className="flex items-center justify-between py-4">
              <div className="flex items-center gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-3 text-zinc-400">
                  <Key size={18} />
                </div>
                <div>
                  <p className="text-sm font-medium text-zinc-200">{k.label}</p>
                  <p className="text-xs font-mono text-zinc-500">{k.prefix}••••••••</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-500">{k.created}</span>
                <button onClick={() => handleCopy(k.prefix)}
                  className="p-2 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-surface-3 transition-all">
                  {copied === k.prefix ? <Check size={14} className="text-claw-400" /> : <Copy size={14} />}
                </button>
                <button className="p-2 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-all">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
