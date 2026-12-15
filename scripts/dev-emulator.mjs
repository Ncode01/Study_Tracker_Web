import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import net from "node:net";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { renderRules } from "./deployment-config.mjs";

const projectId = "demo-studyforge";
const apiKey = "fake-api-key";
const authPort = 9099;
const firestorePort = 8180;
const appPort = 5180;
const emulatorConfig = JSON.parse(await readFile("firebase.emulator.json", "utf8"));
if (
  emulatorConfig.emulators?.host !== "127.0.0.1" ||
  emulatorConfig.emulators?.auth?.port !== authPort ||
  emulatorConfig.emulators?.firestore?.port !== firestorePort ||
  emulatorConfig.firestore?.rules !== "firestore.rules"
) {
  throw new Error("Expected the approved local Auth/Firestore emulator configuration.");
}

const firebaseCli = "node_modules/firebase-tools/lib/bin/firebase.js";
const emulator = spawn(
  process.execPath,
  [firebaseCli, "--config", "firebase.emulator.json", "emulators:start", "--only", "auth,firestore", "--project", projectId],
  { stdio: ["inherit", "pipe", "pipe"], env: { ...process.env, FIREBASE_CLI_DISABLE_UPDATE_CHECK: "1" } },
);
let emulatorOutput = "";
const emulatorReady = new Promise((resolve, reject) => {
  const capture = (stream, output) => stream.on("data", (chunk) => {
    const text = chunk.toString();
    output(text);
    emulatorOutput += text;
    if (emulatorOutput.includes("All emulators ready!")) resolve();
  });
  capture(emulator.stdout, (text) => process.stdout.write(text));
  capture(emulator.stderr, (text) => process.stderr.write(text));
  emulator.once("error", reject);
  emulator.once("exit", (code) => reject(new Error(`Local Firebase emulators exited with code ${code}.`)));
});
let vite;
let shuttingDown = false;
let resolveVite;
const viteExit = new Promise((resolve) => { resolveVite = resolve; });
let rulesEnvironment;
const stop = () => {
  if (shuttingDown) return;
  shuttingDown = true;
  vite?.kill("SIGTERM");
  emulator.kill("SIGTERM");
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
emulator.once("exit", (code) => {
  if (!shuttingDown) {
    console.error(`Local Firebase emulators exited with code ${code}.`);
    stop();
    resolveVite(code ?? 1);
  }
});

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect(port, "127.0.0.1");
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("error", () => resolve(false));
  });
}
async function waitForPorts() {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline && !shuttingDown) {
    if (await portOpen(authPort) && await portOpen(firestorePort)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Local Auth/Firestore emulators did not become ready.");
}
async function createAccount(name) {
  const response = await fetch(
    `http://127.0.0.1:${authPort}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: `${name}@studyforge.example`, password: "emulator-fixture" }),
    },
  );
  if (!response.ok) throw new Error(`Could not create synthetic ${name} emulator account.`);
  return (await response.json()).localId;
}

try {
  await emulatorReady;
  await waitForPorts();
  const nadulaUid = await createAccount("nadula");
  const hesaraUid = await createAccount("hesara");
  rulesEnvironment = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: "127.0.0.1",
      port: firestorePort,
      rules: renderRules(await readFile("firestore.rules", "utf8"), nadulaUid, hesaraUid),
    },
  });

  const appEnv = {
    ...process.env,
    VITE_FIREBASE_API_KEY: apiKey,
    VITE_FIREBASE_AUTH_DOMAIN: `${projectId}.firebaseapp.com`,
    VITE_FIREBASE_PROJECT_ID: projectId,
    VITE_FIREBASE_APP_ID: "demo-studyforge-web",
    VITE_FIREBASE_USE_EMULATORS: "true",
    VITE_FIREBASE_NADULA_UID: nadulaUid,
    VITE_FIREBASE_HESARA_UID: hesaraUid,
  };
  vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(appPort), "--strictPort"], {
    stdio: "inherit",
    env: appEnv,
  });
  vite.once("exit", (code) => {
    if (!shuttingDown) stop();
    resolveVite(code ?? 0);
  });
  console.log(`Synthetic emulator app: http://127.0.0.1:${appPort} (demo-studyforge; password: emulator-fixture)`);
  process.exitCode = await viteExit;
} catch (error) {
  console.error(error);
  stop();
  process.exitCode = 1;
} finally {
  await rulesEnvironment?.cleanup();
}
