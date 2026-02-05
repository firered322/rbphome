import React, { useEffect, useMemo, useState } from "react";
import StatCard from "./StatCard.jsx";

const API_URL = import.meta.env.VITE_STATS_API || "http://localhost:8080/api/stats";

function formatBytes(bytes) {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(2)} ${sizes[i]}`;
}

function formatPercent(value) {
  if (value == null || Number.isNaN(value)) return "—";
  return `${value.toFixed(1)}%`;
}

export default function StatsPage() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  useEffect(() => {
    let mounted = true;

    async function fetchStats() {
      try {
        const res = await fetch(API_URL);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!mounted) return;
        setStats(data);
        setError(null);
        setLastUpdated(new Date());
      } catch (err) {
        if (!mounted) return;
        setError(err.message || "Failed to fetch stats");
      }
    }

    fetchStats();
    const interval = setInterval(fetchStats, 2000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const cpuCores = stats?.cpu?.cores || [];
  const totalUsed = stats?.memory?.usedBytes ?? 0;
  const totalMem = stats?.memory?.totalBytes ?? 0;
  const totalFree = stats?.memory?.freeBytes ?? 0;
  const memPercent = totalMem ? (totalUsed / totalMem) * 100 : null;

  const headerMeta = useMemo(() => {
    if (!stats) return null;
    return {
      hostname: stats?.host?.hostname,
      platform: stats?.host?.platform,
      uptime: stats?.host?.uptimeSeconds,
      ip: stats?.host?.primaryIp
    };
  }, [stats]);

  return (
    <div className="page">
      <header className="hero">
        <div>
          <p className="eyebrow">Raspberry Pi 5 • Home Server</p>
          <h1>System Telemetry</h1>
          <p className="subtitle">Real-time view of CPU, memory, and network health.</p>
          <div className="meta">
            <div><span>Host</span>{headerMeta?.hostname || "—"}</div>
            <div><span>Platform</span>{headerMeta?.platform || "—"}</div>
            <div><span>Uptime</span>{headerMeta ? `${Math.floor(headerMeta.uptime / 60)} min` : "—"}</div>
            <div><span>IP</span>{headerMeta?.ip || "—"}</div>
          </div>
        </div>
        <div className="glow" />
      </header>

      <section className="grid">
        <StatCard
          title="Memory"
          value={formatPercent(memPercent)}
          caption={`Used ${formatBytes(totalUsed)} / ${formatBytes(totalMem)}`}
          trend={`${formatBytes(totalFree)} free`}
          accent="mint"
        />
        <StatCard
          title="Load Average"
          value={stats?.cpu?.loadAvg?.map((v) => v.toFixed(2)).join(" • ") || "—"}
          caption="1m • 5m • 15m"
          trend={`Cores ${cpuCores.length}`}
          accent="violet"
        />
        <StatCard
          title="CPU Aggregate"
          value={formatPercent(stats?.cpu?.totalUsagePercent)}
          caption="Mean across all cores"
          trend={`Temp ${stats?.cpu?.temperatureC ?? "—"}°C`}
          accent="amber"
        />
      </section>

      <section className="panel">
        <div className="panel-header">
          <h2>Core Utilization</h2>
          <span className="muted">Updated {lastUpdated ? lastUpdated.toLocaleTimeString() : "—"}</span>
        </div>
        <div className="core-list">
          {cpuCores.map((core) => (
            <div key={core.id} className="core-row">
              <div className="core-label">Core {core.id}</div>
              <div className="core-bar">
                <div className="core-bar-fill" style={{ width: `${core.usagePercent}%` }} />
              </div>
              <div className="core-value">{formatPercent(core.usagePercent)}</div>
            </div>
          ))}
        </div>
      </section>

      {error && (
        <div className="error">
          <strong>Telemetry Link Down:</strong> {error}
        </div>
      )}
    </div>
  );
}
