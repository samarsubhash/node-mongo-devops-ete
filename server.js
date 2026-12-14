const express = require("express");
const { MongoClient } = require("mongodb");

const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || "";
const APP_VERSION = process.env.APP_VERSION || "1.0.0";

let dbCollection = null;
const memoryTasks = [
  { title: "Configure Git & GitHub Repository", status: "Done", createdAt: new Date().toISOString() },
  { title: "Run GitHub Actions CI Pipeline", status: "Done", createdAt: new Date().toISOString() }
];

async function connectMongo() {
  if (!MONGO_URI) return;
  for (let i = 1; i <= 10; i++) {
    try {
      const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 3000 });
      await client.connect();
      const db = client.db();
      dbCollection = db.collection("tasks");
      const count = await dbCollection.countDocuments();
      if (count === 0) {
        await dbCollection.insertMany(memoryTasks);
      }
      console.log("Connected to MongoDB successfully.");
      return;
    } catch (err) {
      console.log(`Waiting for MongoDB (attempt ${i}/10): ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  app.get("/health", (req, res) => {
    res.json({
      status: "ok",
      version: APP_VERSION,
      database: dbCollection ? "mongodb-connected" : "in-memory"
    });
  });

  app.get("/api/info", (req, res) => {
    res.json({
      service: "node-mongo-devops-app",
      version: APP_VERSION,
      runtime: process.version
    });
  });

  app.get("/api/tasks", async (req, res) => {
    try {
      const tasks = dbCollection
        ? await dbCollection.find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).toArray()
        : memoryTasks;
      res.json({ database: dbCollection ? "mongodb" : "in-memory", tasks });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/tasks", async (req, res) => {
    const title = (req.body.title || "").trim();
    if (!title) return res.status(400).json({ error: "Task title is required" });
    const item = { title, status: "Completed", createdAt: new Date().toISOString() };
    try {
      if (dbCollection) {
        await dbCollection.insertOne({ ...item });
      } else {
        memoryTasks.unshift(item);
      }
      res.status(201).json(item);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/", async (req, res) => {
    const tasks = dbCollection
      ? await dbCollection.find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).toArray()
      : memoryTasks;
    const rows = tasks
      .map(
        (t) =>
          `<li><span>${t.title.replace(/</g, "&lt;")}</span><span class="pill">${t.status}</span></li>`
      )
      .join("");
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Node.js + MongoDB DevOps App</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f1f5f9; color: #0f172a; display: flex; justify-content: center; padding: 40px 16px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; max-width: 680px; width: 100%; padding: 30px; box-shadow: 0 10px 26px rgba(15,23,42,0.08); }
    .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 18px; }
    h1 { font-size: 22px; }
    .badge { background: #dbeafe; color: #1d4ed8; padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .meta { display: flex; gap: 16px; flex-wrap: wrap; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; font-size: 13px; margin-bottom: 18px; }
    form { display: flex; gap: 10px; margin-bottom: 18px; }
    input { flex: 1; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; }
    button { background: #2563eb; color: #fff; border: none; padding: 10px 16px; border-radius: 8px; font-weight: 600; cursor: pointer; }
    ul { list-style: none; display: flex; flex-direction: column; gap: 8px; }
    li { display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 14px; font-size: 14px; }
    .pill { background: #dcfce7; color: #166534; font-size: 12px; font-weight: 600; padding: 3px 9px; border-radius: 999px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="top">
      <h1>Node.js + MongoDB Task Board</h1>
      <span class="badge">v${APP_VERSION}</span>
    </div>
    <div class="meta">
      <div>Database: <strong>${dbCollection ? "MongoDB (Persistent Volume)" : "In-Memory"}</strong></div>
      <div>Tasks Stored: <strong>${tasks.length}</strong></div>
      <div>Status: <strong style="color:#166534">Running</strong></div>
    </div>
    <form onsubmit="addTask(event)">
      <input id="title" placeholder="Add a DevOps task..." required />
      <button type="submit">Add Task</button>
    </form>
    <ul>${rows}</ul>
  </div>
  <script>
    async function addTask(e) {
      e.preventDefault();
      const title = document.getElementById('title').value;
      await fetch('/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }) });
      location.reload();
    }
  </script>
</body>
</html>`);
  });

  return app;
}

if (require.main === module) {
  connectMongo().then(() => {
    const app = createApp();
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Node.js app v${APP_VERSION} running on port ${PORT}`);
    });
  });
}

module.exports = { createApp };
