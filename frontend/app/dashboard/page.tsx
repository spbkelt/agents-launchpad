"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api, Gateway, HealthStatus, isAuthenticated } from "@/lib/api";
import { navigateToLoginPreservingReturn } from "@/lib/navigation";
import {
  Server, Activity, AlertCircle, Plus, Cpu,
  Brain, Zap, Truck, MessageCircle,
} from "lucide-react";

const ROLE_ICONS: Record<string, typeof Brain> = {
  orchestrator: Brain, specialist: Zap, executor: Truck,
};

function InfraCard({ name, detail, ok }: { name: string; detail: string; ok: boolean }) {
  return (
    <div className={`rounded-lg border px-4 py-3 ${ok ? "border-claw-700/30 bg-claw-900/10" : "border-red-800/30 bg-red-900/10"}`}>
      <div className="flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${ok ? "bg-claw-400" : "bg-red-400"}`} />
        <span className={`text-sm font-medium ${ok ? "text-claw-400" : "text-red-400"}`}>{name}</span>
      </div>
      <span className="text-zinc-500 mt-0.5 block text-xs">{detail}</span>
    </div>
  );
}

export default function DashboardPage() {
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [providers, setProviders] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated()) { window.location.href = "/login"; return; }
    Promise.all([
      api.get<Gateway[]>("/gateways"),
      api.get<HealthStatus>("/health"),
      api.get<{ configured_providers: string[] }>("/settings"),
    ]).then(([g, h, s]) => {
      setGateways(g);
      setHealth(h);
      setProviders(s.configured_providers || []);
    }).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-claw-500 border-t-transparent" />
      </div>
    );
  }

  const totalAgents = gateways.reduce((sum, gw) => sum + gw.agents.length, 0);
  const running = gateways.filter(gw => gw.status === "running").length;
  const errored = gateways.filter(gw => gw.status === "error").length;

  return (
    <div className="max-w-6xl">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">Fleet Dashboard</h1>
          <p className="text-sm text-zinc-500 mt-1">
            {gateways.length} gateway{gateways.length !== 1 ? "s" : ""} · {totalAgents} agents · {running} running
          </p>
        </div>
        <Link href="/agents?new=1" className="btn-primary">
          <Plus size={16} /> Deploy Gateway
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-3 mb-6">
        {[
          { label: "Gateways", value: gateways.length, icon: Server, color: "text-claw-400" },
          { label: "Total Agents", value: totalAgents, icon: Activity, color: "text-emerald-400" },
          { label: "Running", value: running, icon: Activity, color: "text-emerald-400" },
          { label: "Errors", value: errored, icon: AlertCircle, color: "text-red-400" },
        ].map(s => (
          <div key={s.label} className="card flex items-center gap-3">
            <s.icon size={20} className={s.color} />
            <div>
              <p className="text-2xl font-bold text-zinc-100">{s.value}</p>
              <p className="text-xs text-zinc-500">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Infrastructure */}
      <div className="grid grid-cols-3 gap-3 mb-8">
        <InfraCard name="Database" detail="SQLite" ok={health?.db_connected ?? false} />
        <InfraCard name="Platform" detail={`v${health?.version || "0.1.0"}`} ok={health?.status === "ok"} />
        <InfraCard
          name="LLM Providers"
          detail={providers.length > 0 ? providers.join(", ") : "No keys configured"}
          ok={providers.length > 0}
        />
      </div>

      {providers.length === 0 && (
        <div className="mb-6 p-4 rounded-lg bg-amber-500/10 border border-amber-500/20 text-sm text-amber-400">
          No LLM API keys configured. Add ANTHROPIC_API_KEY, OPENAI_API_KEY, or GOOGLE_API_KEY to .env and restart.
        </div>
      )}

      {/* Gateway cards */}
      {gateways.length === 0 ? (
        <div className="card p-12 text-center">
          <Server size={32} className="mx-auto mb-4 text-zinc-600" />
          <p className="text-zinc-400 mb-4">No gateways deployed yet. Deploy a fleet preset to get started.</p>
          <Link href="/agents?new=1" className="btn-primary inline-flex items-center gap-2">
            <Plus size={14} /> Deploy Gateway
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {gateways.map(gw => (
            <Link key={gw.id} href="/agents" className="card block p-4 hover:bg-surface-3/50 transition-all">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <Server size={16} className="text-claw-400" />
                  <span className="font-medium text-zinc-200">{gw.name}</span>
                  <span className="text-xs text-zinc-500">{gw.slug} · port {gw.host_port}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    gw.status === "running" ? "bg-emerald-500/15 text-emerald-400" :
                    gw.status === "error" ? "bg-red-500/15 text-red-400" : "bg-zinc-500/15 text-zinc-400"
                  }`}>{gw.status}</span>
                  {gw.endpoint_url && (
                    <a href={gw.endpoint_url} target="_blank" rel="noopener" onClick={e => e.stopPropagation()}
                      className="px-2 py-0.5 rounded text-xs bg-claw-600/15 text-claw-400 hover:bg-claw-600/25">
                      <MessageCircle size={10} className="inline mr-1" />Chat
                    </a>
                  )}
                </div>
              </div>
              <div className="flex gap-2 flex-wrap">
                {gw.agents.map(agent => {
                  const Icon = ROLE_ICONS[agent.role] || Zap;
                  return (
                    <span key={agent.id} className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-2/50 text-xs text-zinc-300 border border-zinc-800/50">
                      <Icon size={10} className={
                        agent.role === "orchestrator" ? "text-purple-400" :
                        agent.role === "executor" ? "text-amber-400" : "text-blue-400"
                      } />
                      {agent.name}
                    </span>
                  );
                })}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
