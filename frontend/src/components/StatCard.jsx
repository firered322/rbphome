import React from "react";

export default function StatCard({ title, value, caption, trend, accent }) {
  return (
    <div className={`stat-card ${accent || ""}`}>
      <div className="stat-title">{title}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-caption">{caption}</div>
      <div className="stat-trend">{trend}</div>
    </div>
  );
}
