const assert = require("assert");
const http = require("http");
const { createApp } = require("./server");

async function runTests() {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    const healthRes = await fetch(`http://127.0.0.1:${port}/health`);
    assert.strictEqual(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.strictEqual(healthJson.status, "ok");

    const homeRes = await fetch(`http://127.0.0.1:${port}/`);
    assert.strictEqual(homeRes.status, 200);
    const html = await homeRes.text();
    assert.ok(html.includes("Node.js + MongoDB Task Board"));

    const tasksRes = await fetch(`http://127.0.0.1:${port}/api/tasks`);
    assert.strictEqual(tasksRes.status, 200);
    const tasksJson = await tasksRes.json();
    assert.ok(Array.isArray(tasksJson.tasks));

    const infoRes = await fetch(`http://127.0.0.1:${port}/api/info`);
    assert.strictEqual(infoRes.status, 200);
    const infoJson = await infoRes.json();
    assert.strictEqual(infoJson.service, "node-mongo-devops-app");

    console.log("All 4 Node.js application tests passed!");
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
