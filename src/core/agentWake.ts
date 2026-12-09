import type { AgentSpawnOptions } from './spawnAgent';
import type { HarnessConfig } from '../main/config';
import { buildWorkerLaunch } from '../main/workerLaunch';
import { inferAgentProvider, providerPreset, type AgentProvider } from '../shared/agentProvider';
import { tokenizeCommand } from '../shared/commandLine';
import { commandWithModel } from '../shared/liveModel';

export interface WakeCard {
  command?: string; provider?: unknown; model?: string; cwd?: string;
  worktreePath?: string; ptyId?: string;
}

/** A paused process remembers yesterday's recipe; the roster holds the person's
 * latest engine/model choice. Reconcile them before resuming, without changing
 * any stored session or consuming inbox work. */
interface WakeInput {
  agent: NonNullable<AgentSpawnOptions['hive']>;
  card?: WakeCard;
  saved?: AgentSpawnOptions;
  config: Pick<HarnessConfig, 'defaultCommand' | 'autoMode' | 'godCommand' | 'godProvider' | 'godModel'>;
  exists(path: string): boolean;
}

const executableProvider = (binary?: string): AgentProvider => binary
  ? inferAgentProvider(binary.split(/[\\/]/).pop()) : 'custom';

/** A recipe is replayable only if the command tokenizer reads back every byte
 * of every argument. This is not shell quoting for hook command strings. */
function recipeFor(parts: string[]): string | undefined {
  const quoted: string[] = [];
  for (const part of parts) {
    if (part && !/[\s"']/.test(part)) quoted.push(part);
    else if (!part.includes('"')) quoted.push(`"${part}"`);
    else if (!part.includes("'")) quoted.push(`'${part}'`);
    else return undefined;
  }
  const line = quoted.join(' ');
  const read = tokenizeCommand(line);
  return read.length === parts.length && read.every((p, i) => p === parts[i]) ? line : undefined;
}

function argsWithModel(args: string[], model: string | undefined, provider: AgentProvider): string[] {
  const preset = providerPreset(provider);
  const want = model?.trim();
  if (!want || !preset.supportsModel || !preset.modelFlag) return [...args];
  const flag = preset.modelFlag;
  const short = provider === 'codex' || provider === 'kimi' ? '-m' : undefined;
  const result: string[] = [];
  let inserted = false;
  const insert = () => { if (!inserted) { result.push(flag, want); inserted = true; } };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { insert(); result.push(...args.slice(i)); return result; }
    if (arg === flag || (short && arg === short)) {
      insert();
      if (args[i + 1] !== undefined && !args[i + 1].startsWith('-')) i++;
    } else if (arg.startsWith(`${flag}=`)) insert();
    else result.push(arg);
  }
  insert();
  return result;
}

export function agentWakePlan(input: WakeInput): { options: AgentSpawnOptions; recipeCommand?: string } {
  const { agent, card, saved, config } = input;
  const line = card?.command?.trim() || (!saved && agent.isGod ? config.godCommand?.trim() : '') || '';
  const identified = executableProvider(line ? tokenizeCommand(line)[0] : saved?.command);
  // A known executable is stronger evidence than stale registry metadata. A
  // private wrapper still needs the provider that the person selected.
  const provider = identified !== 'custom' ? identified
    : inferAgentProvider(line || undefined, card?.provider ?? saved?.provider ?? agent.provider);
  const fallback = buildWorkerLaunch({ requestProvider: provider, defaultCommand: config.defaultCommand, autoMode: config.autoMode });
  const model = card?.model ?? (agent.isGod && provider === (config.godProvider ?? 'claude') ? config.godModel : undefined);
  const command = line || !saved ? commandWithModel(line || fallback.command, model, provider) : undefined;
  const [bin, ...args] = command !== undefined ? tokenizeCommand(command)
    : [saved!.command, ...argsWithModel(saved!.args ?? [], model, provider)];
  if (!bin) throw new Error(`${agent.id}: no saved start command`);
  const previousBinaryProvider = executableProvider(saved?.command);
  const previousProvider = previousBinaryProvider !== 'custom' ? previousBinaryProvider
    : inferAgentProvider(undefined, saved?.provider ?? agent.provider);
  const sameEngine = previousProvider === provider;
  return { recipeCommand: command ?? recipeFor([bin, ...args]), options: {
    ...saved,
    id: card?.ptyId ?? saved?.id ?? `pty-${agent.id}`,
    cwd: card?.worktreePath && input.exists(card.worktreePath) ? card.worktreePath : card?.cwd ?? saved?.cwd ?? agent.cwd,
    command: bin, args, provider, hive: { ...agent, provider },
    cols: saved?.cols ?? 120, rows: saved?.rows ?? 32,
    resume: sameEngine, resumeSessionId: sameEngine ? saved?.resumeSessionId : undefined,
    requireResume: false, isolate: false
  } };
}

export function agentWakeOptions(input: WakeInput): AgentSpawnOptions { return agentWakePlan(input).options; }
