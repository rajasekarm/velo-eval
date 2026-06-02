/**
 * @fileoverview promptfoo native JS provider for Velo Hunt evals.
 *
 * Exports {@link HuntProvider} — a promptfoo custom-provider class that:
 *  1. Verifies `ANTHROPIC_API_KEY` is set (D7).
 *  2. Runs a preflight to confirm the `velo@local` plugin is enabled (D9).
 *  3. Copies the seed fixture into a fresh temp git repo (hermetic, D5).
 *  4. Spawns `claude -p <prompt> --output-format stream-json --verbose ...` (Contract 2).
 *  5. Parses the NDJSON stdout, concatenates assistant text, returns `{output}`.
 *  6. Returns `{error}` (never throws) on timeout, missing binary, missing key, preflight fail.
 *
 * Reference: EDD §Contract 2, D3, D5, D6, D7, D9.
 */

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// ---------------------------------------------------------------------------
// Helper: parse stream-json (NDJSON) stdout → concatenated assistant text
// ---------------------------------------------------------------------------

/**
 * Parse a stream-json NDJSON transcript and return the concatenated assistant text.
 *
 * Exported so unit tests can exercise it without spawning a subprocess.
 *
 * @param {string} ndjson  Raw stdout from `claude -p --output-format stream-json`
 * @returns {string}       Concatenated text from all `type==="assistant"` events, joined by "\n"
 */
export function parseStreamJson(ndjson) {
  /** @type {string[]} */
  const parts = [];
  for (const line of ndjson.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    /** @type {unknown} */
    let event;
    try {
      event = JSON.parse(trimmed);
    } catch {
      // Skip malformed / partial lines (D3)
      continue;
    }
    if (
      event !== null &&
      typeof event === "object" &&
      /** @type {any} */ (event).type === "assistant"
    ) {
      const msg = /** @type {any} */ (event).message;
      if (msg && Array.isArray(msg.content)) {
        for (const block of msg.content) {
          if (block && block.type === "text" && typeof block.text === "string") {
            parts.push(block.text);
          }
        }
      }
    }
  }
  return parts.join("\n");
}

// ---------------------------------------------------------------------------
// Helper: create a fresh temp git repo from a seed directory
// ---------------------------------------------------------------------------

/**
 * @typedef {(cmd: string, args: string[], opts: { cwd: string }) => void} ExecFn
 * Injectable synchronous git executor — callers may stub this in unit tests.
 */

/**
 * Default synchronous executor — wraps `spawnSync` and throws on non-zero exit.
 *
 * @type {ExecFn}
 */
function _defaultExec(cmd, args, opts) {
  const result = spawnSync(cmd, args, { cwd: opts.cwd, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `${cmd} ${args.join(" ")} exited ${result.status}: ${String(result.stderr ?? "")}`
    );
  }
}

/**
 * Copy `seedDir` into a new temp directory and initialise it as a git repo
 * with a single commit so `claude -p` (Hunt) sees a clean root with history.
 *
 * Exported so unit tests can verify the helper's contract. Pass a custom
 * `execFn` to stub out the real `git` calls.
 *
 * @param {string} seedDir   Absolute path to the seed fixture directory.
 * @param {ExecFn} [execFn]  Injectable executor (default: real spawnSync).
 * @returns {string}         Path to the fresh temp directory (caller must clean up).
 */
export function initTempRepo(seedDir, execFn = _defaultExec) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "hunt-"));
  // Copy seed fixture recursively into the temp dir
  fs.cpSync(seedDir, tempDir, { recursive: true });

  // git init + add + commit — gives Hunt a repo root with clean history (D5)
  execFn("git", ["init"], { cwd: tempDir });
  execFn("git", ["config", "user.email", "velo-eval@eval.local"], { cwd: tempDir });
  execFn("git", ["config", "user.name", "velo-eval"], { cwd: tempDir });
  execFn("git", ["add", "-A"], { cwd: tempDir });
  execFn("git", ["commit", "-m", "seed: initial fixture commit"], { cwd: tempDir });

  return tempDir;
}

// ---------------------------------------------------------------------------
// Helper: resolve the Hunt prompt from the rendered prompt / vars.symptom
// ---------------------------------------------------------------------------

/**
 * Resolve the full `/velo:hunt …` prompt from whatever promptfoo passes.
 *
 * promptfoo may pass `prompt` as a plain string OR as an object carrying the
 * rendered text on `.raw`.  We coerce both.  If the rendered prompt is empty
 * (e.g. a misconfigured `prompts:` template), we fall back to
 * `context.vars.symptom`.  The slash command is prepended if absent.
 *
 * Returns `{symptom, fullPrompt}` on success, or `{error}` if no symptom could
 * be resolved (a symptom-less Hunt must be a loud failure, not a silent run).
 *
 * Exported as a pure function so it is unit-testable without spawning.
 *
 * @param {unknown} prompt   The prompt promptfoo passed (string or `{raw}` object).
 * @param {{ vars?: { symptom?: unknown } }} [context]  promptfoo context object.
 * @returns {{ symptom: string, fullPrompt: string } | { error: string }}
 */
export function resolveHuntPrompt(prompt, context) {
  /** @type {string} */
  let rendered;
  if (typeof prompt === "string") {
    rendered = prompt;
  } else if (prompt && typeof prompt === "object" && typeof /** @type {any} */ (prompt).raw === "string") {
    rendered = /** @type {any} */ (prompt).raw;
  } else {
    rendered = "";
  }
  rendered = rendered.trim();

  const fromVars =
    context && context.vars && typeof context.vars.symptom === "string"
      ? context.vars.symptom.trim()
      : "";

  const symptom = rendered || fromVars;

  if (!symptom) {
    return { error: "empty symptom — check the prompts: template wiring" };
  }

  const fullPrompt = symptom.startsWith("/velo:hunt") ? symptom : `/velo:hunt ${symptom}`;
  return { symptom, fullPrompt };
}

// ---------------------------------------------------------------------------
// Preflight: verify velo@local plugin is enabled (D9)
// ---------------------------------------------------------------------------

/**
 * Run a command, capture stdout, and return it.  Never throws.
 *
 * @param {string} bin
 * @param {string[]} args
 * @returns {Promise<{stdout?: string, error?: string}>}
 */
function _runForStdout(bin, args) {
  return new Promise((resolve) => {
    let out = "";
    let errOut = "";
    /** @type {ReturnType<typeof spawn>} */
    let child;
    try {
      child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    } catch (e) {
      resolve({ error: String(e) });
      return;
    }
    child.stdout?.on("data", (/** @type {Buffer} */ d) => { out += d.toString(); });
    child.stderr?.on("data", (/** @type {Buffer} */ d) => { errOut += d.toString(); });
    child.on("error", (e) => resolve({ error: e.message }));
    child.on("close", (code) => {
      if (code === 0 || out) {
        resolve({ stdout: out });
      } else {
        resolve({ error: `exited ${code}: ${errOut}` });
      }
    });
  });
}

/**
 * @typedef {(bin: string, args: string[]) => Promise<{stdout?: string, error?: string}>} RunFn
 * Injectable "run command → capture stdout" function (default: real `spawn`).
 */

/**
 * Run `claude plugin list --json`, parse the JSON array, verify an entry with
 * `id === "velo@local"` and `enabled === true` exists.
 *
 * Returns `null` on success, or an `{error: string}` object on failure so the
 * caller can return it directly to promptfoo (never throws).
 *
 * Exported so unit tests can stub this if needed.  Pass a custom `runFn` to
 * unit-test the branches without spawning a real `claude` (mirrors the `execFn`
 * seam on {@link initTempRepo}).
 *
 * @param {string} claudeBin  Path/name of the claude binary.
 * @param {RunFn} [runFn]     Injectable runner (default: real spawn via `_runForStdout`).
 * @returns {Promise<null | {error: string}>}
 */
export async function veloPluginPreflight(claudeBin, runFn = _runForStdout) {
  const jsonResult = await runFn(claudeBin, ["plugin", "list", "--json"]);

  if (jsonResult.error !== undefined) {
    const plain = await runFn(claudeBin, ["plugin", "list"]);
    return {
      error:
        `velo@local plugin preflight failed — ` +
        `could not run 'claude plugin list --json': ${jsonResult.error}\n` +
        `plain output: ${plain.stdout ?? ""}`,
    };
  }

  /** @type {unknown} */
  let plugins;
  try {
    plugins = JSON.parse(jsonResult.stdout ?? "");
  } catch {
    const plain = await runFn(claudeBin, ["plugin", "list"]);
    return {
      error:
        `velo@local plugin preflight failed — ` +
        `could not parse JSON from 'claude plugin list --json'.\n` +
        `raw stdout: ${jsonResult.stdout ?? ""}\n` +
        `plain output: ${plain.stdout ?? ""}`,
    };
  }

  if (!Array.isArray(plugins)) {
    const plain = await runFn(claudeBin, ["plugin", "list"]);
    return {
      error:
        `velo@local plugin preflight failed — expected JSON array, got: ${JSON.stringify(plugins)}\n` +
        `plain output: ${plain.stdout ?? ""}`,
    };
  }

  const found = plugins.find(
    (/** @type {any} */ p) => p && p.id === "velo@local" && p.enabled === true
  );
  if (!found) {
    const plain = await runFn(claudeBin, ["plugin", "list"]);
    return {
      error:
        `velo@local plugin preflight failed — plugin not found or not enabled.\n` +
        `Parsed list: ${JSON.stringify(plugins)}\n` +
        `plain 'claude plugin list' output:\n${plain.stdout ?? ""}`,
    };
  }

  return null; // success
}

// ---------------------------------------------------------------------------
// Provider class
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} ProviderConfig
 * @property {string} [claudeBin]    Path or name of the claude binary (default: "claude").
 * @property {number} [timeoutSec]   Timeout in seconds (default: 420).
 */

/**
 * @typedef {Object} ProviderOptions
 * @property {string}         [id]          Provider id string (from promptfoo YAML `id:`).
 * @property {ProviderConfig} [config]      Config block from promptfoo YAML `config:` key.
 * @property {(claudeBin: string) => Promise<null | {error: string}>} [preflightFn]
 *   Test-only injectable seam for the plugin preflight (default: real
 *   {@link veloPluginPreflight}). Lets unit tests stub preflight-success so the
 *   spawn path can be exercised distinctly. NOT set by promptfoo.
 */

/**
 * @typedef {Object} CallContext
 * @property {{ seedDir?: string, symptom?: string, [k: string]: unknown }} vars  Scenario vars from promptfoo.
 */

/**
 * @typedef {Object} ProviderResult
 * @property {string} [output]
 * @property {string} [error]
 */

/**
 * Promptfoo native JS provider for Velo Hunt evals.
 *
 * Promptfoo instantiates this with `new HuntProvider(options)` where `options`
 * carries the YAML `config:` block as `options.config` and the provider id as
 * `options.id`.
 *
 * Reference: promptfooconfig.yaml → `providers[].config` → `{claudeBin, timeoutSec}`.
 */
export class HuntProvider {
  /** @type {string} */
  #claudeBin;
  /** @type {number} */
  #timeoutMs;
  /** @type {string} */
  #providerId;
  /** @type {(claudeBin: string) => Promise<null | {error: string}>} */
  #preflightFn;

  /** @param {ProviderOptions} options */
  constructor(options) {
    const cfg = options?.config ?? {};
    this.#claudeBin = cfg.claudeBin ?? "claude";
    this.#timeoutMs = (cfg.timeoutSec ?? 420) * 1000;
    // Use options.id if provided (promptfoo sets this to the YAML `id:` string).
    // Fall back to a stable derived id so tests can instantiate without an id.
    this.#providerId = options?.id ?? `hunt-provider:${this.#claudeBin}`;
    // Test-only injectable preflight; defaults to the real one. promptfoo never sets this.
    this.#preflightFn = options?.preflightFn ?? veloPluginPreflight;
  }

  /** @returns {string} */
  id() {
    return this.#providerId;
  }

  /**
   * Run a single Hunt shot and return the transcript or an error.
   *
   * NEVER throws — all error paths return `{error: string}`.
   *
   * @param {string}      prompt   Rendered prompt from promptfoo (should start with `/velo:hunt`)
   * @param {CallContext} context  Context object with `vars`
   * @returns {Promise<ProviderResult>}
   */
  async callApi(prompt, context) {
    // ── D7: env preflight ──────────────────────────────────────────────────────
    if (!process.env.ANTHROPIC_API_KEY) {
      return { error: "ANTHROPIC_API_KEY not set" };
    }

    // ── Symptom resolution (fail loud if empty — never run a symptom-less Hunt) ─
    const resolved = resolveHuntPrompt(prompt, context);
    if ("error" in resolved) return resolved;
    const normalizedPrompt = resolved.fullPrompt;

    // ── D9: plugin preflight ───────────────────────────────────────────────────
    const preflightErr = await this.#preflightFn(this.#claudeBin);
    if (preflightErr) return preflightErr;

    // ── D5: fixture isolation — fresh temp git repo ────────────────────────────
    const seedDir = context?.vars?.seedDir;
    if (!seedDir || typeof seedDir !== "string") {
      return { error: "context.vars.seedDir is required but was not provided" };
    }

    /** @type {string | null} */
    let tempDir = null;
    try {
      tempDir = initTempRepo(seedDir);
    } catch (e) {
      return {
        error: `Failed to initialise temp repo from seedDir "${seedDir}": ${String(e)}`,
      };
    }

    // ── Build argv (Contract 2 — PROVEN argv, do not change) ──────────────────
    const argv = [
      "-p", normalizedPrompt,
      "--output-format", "stream-json",
      "--verbose",
      "--allowedTools", "Read,Glob,Grep,Bash(git log:*),Bash(git blame:*),Bash(ls:*)",
    ];

    // ── Env allowlist (Contract 2) ─────────────────────────────────────────────
    /** @type {Record<string, string>} */
    const env = {};
    for (const key of ["PATH", "HOME", "TMPDIR", "TERM", "LANG", "LC_ALL", "ANTHROPIC_API_KEY"]) {
      const val = process.env[key];
      if (val !== undefined) env[key] = val;
    }

    // ── Spawn + timeout (D6) ───────────────────────────────────────────────────
    return new Promise((resolve) => {
      /**
       * Guard flag: exactly one settle call wins (handles timer/error/close races).
       * @type {boolean}
       */
      let settled = false;

      /**
       * Resolve exactly once and clean up the temp dir (except on timeout,
       * where we leave it for post-mortem debugging).
       *
       * @param {ProviderResult} result
       * @param {boolean} [isTimeout]
       */
      const settle = (result, isTimeout = false) => {
        if (settled) return;
        settled = true;
        if (!isTimeout && tempDir) {
          try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch { /* best-effort */ }
        }
        resolve(result);
      };

      /** @type {ReturnType<typeof spawn>} */
      let child;
      try {
        child = spawn(this.#claudeBin, argv, {
          cwd: /** @type {string} */ (tempDir),
          env,
          detached: true,
          stdio: ["ignore", "pipe", "pipe"],
        });
      } catch (spawnErr) {
        settle({ error: `Failed to spawn claude: ${String(spawnErr)}` });
        return;
      }

      let stdout = "";
      let stderr = "";

      child.stdout?.on("data", (/** @type {Buffer} */ chunk) => { stdout += chunk.toString(); });
      child.stderr?.on("data", (/** @type {Buffer} */ chunk) => { stderr += chunk.toString(); });

      // D6: timeout — kill the whole process group (detached: true assigns a new pgid)
      const timer = setTimeout(() => {
        if (child.pid) {
          try { process.kill(-child.pid, "SIGKILL"); } catch { /* process may have already exited */ }
        }
        settle({ error: `TIMEOUT after ${this.#timeoutMs / 1000}s` }, /* isTimeout */ true);
      }, this.#timeoutMs);

      // Missing/wrong binary: ENOENT fires before stdout data (D7)
      child.on("error", (err) => {
        clearTimeout(timer);
        if (/** @type {any} */ (err).code === "ENOENT") {
          settle({ error: `claude binary not found on PATH (${this.#claudeBin})` });
        } else {
          settle({ error: `claude spawn error: ${err.message}` });
        }
      });

      child.on("close", (code) => {
        clearTimeout(timer);

        // D3: parse stream-json stdout (stderr is diagnostics only — never merged)
        const transcript = parseStreamJson(stdout);

        if (!transcript) {
          const stderrSnippet = stderr.slice(0, 500);
          settle({
            error: `no assistant output (exit ${code})` +
              (stderrSnippet ? ` — stderr: ${stderrSnippet}` : ""),
          });
          return;
        }

        settle({ output: transcript });
      });
    });
  }
}

export default HuntProvider;
