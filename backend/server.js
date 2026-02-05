import http from "http";
import os from "os";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const PORT = process.env.PORT ? Number(process.env.PORT) : 8080;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIST = process.env.FRONTEND_DIST || path.resolve(__dirname, "../frontend/dist");

let previousCpu = snapshotCpu();
let lastComputed = computeCpuUsage(previousCpu, snapshotCpu());

setInterval(() => {
  const current = snapshotCpu();
  lastComputed = computeCpuUsage(previousCpu, current);
  previousCpu = current;
}, 1000);

function snapshotCpu() {
  return os.cpus().map((cpu) => ({
    model: cpu.model,
    speed: cpu.speed,
    times: { ...cpu.times }
  }));
}

function computeCpuUsage(prev, next) {
  const cores = next.map((core, index) => {
    const prevTimes = prev[index]?.times || { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 };
    const totalPrev = sumTimes(prevTimes);
    const totalNext = sumTimes(core.times);
    const totalDiff = totalNext - totalPrev;
    const idleDiff = core.times.idle - prevTimes.idle;
    const usage = totalDiff === 0 ? 0 : ((totalDiff - idleDiff) / totalDiff) * 100;
    return {
      id: index,
      model: core.model,
      speedMHz: core.speed,
      usagePercent: Number(usage.toFixed(2))
    };
  });

  const totalUsage = cores.length
    ? cores.reduce((sum, core) => sum + core.usagePercent, 0) / cores.length
    : 0;

  return { cores, totalUsagePercent: Number(totalUsage.toFixed(2)) };
}

function sumTimes(times) {
  return times.user + times.nice + times.sys + times.idle + times.irq;
}

function getPrimaryIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}

function readTemperatureC() {
  try {
    const raw = fs.readFileSync("/sys/class/thermal/thermal_zone0/temp", "utf8");
    const milliC = Number(raw.trim());
    if (Number.isFinite(milliC)) return Math.round(milliC / 100) / 10;
  } catch {
    return null;
  }
  return null;
}

function serveStatic(req, res) {
  if (!fs.existsSync(FRONTEND_DIST)) return false;

  let filePath = path.join(FRONTEND_DIST, req.url.split("?")[0]);
  if (req.url === "/") filePath = path.join(FRONTEND_DIST, "index.html");

  if (!fs.existsSync(filePath)) {
    const fallback = path.join(FRONTEND_DIST, "index.html");
    if (fs.existsSync(fallback)) {
      res.writeHead(200, { "Content-Type": "text/html" });
      res.end(fs.readFileSync(fallback));
      return true;
    }
    return false;
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = {
    ".html": "text/html",
    ".js": "application/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon"
  }[ext] || "application/octet-stream";

  res.writeHead(200, { "Content-Type": mime });
  res.end(fs.readFileSync(filePath));
  return true;
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/stats")) {
    const totalBytes = os.totalmem();
    const freeBytes = os.freemem();
    const usedBytes = totalBytes - freeBytes;

    const payload = {
      host: {
        hostname: os.hostname(),
        platform: `${os.platform()} ${os.arch()}`,
        uptimeSeconds: Math.floor(os.uptime()),
        primaryIp: getPrimaryIp()
      },
      memory: {
        totalBytes,
        freeBytes,
        usedBytes
      },
      cpu: {
        cores: lastComputed.cores,
        totalUsagePercent: lastComputed.totalUsagePercent,
        loadAvg: os.loadavg(),
        temperatureC: readTemperatureC()
      },
      timestamp: new Date().toISOString()
    };

    res.writeHead(200, {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*"
    });
    res.end(JSON.stringify(payload));
    return;
  }

  if (serveStatic(req, res)) return;

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not Found");
});

server.listen(PORT, () => {
  console.log(`Pi stats server listening on :${PORT}`);
  console.log(`Serving frontend from: ${FRONTEND_DIST}`);
});
