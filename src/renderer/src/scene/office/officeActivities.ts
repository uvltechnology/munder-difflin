import { OFFICE_ROLES, officeRoleOf, type OfficeIdentity } from '@shared/officeRoles';
import type { WorkerPresence } from '@shared/workerPresence';

export interface FloorAgent extends OfficeIdentity {
  id: string; status: string; ptyId?: string; sleeping?: boolean; waking?: boolean;
  exit?: unknown; neverStarted?: boolean;
}
/** Sleeping/waking and process lifetime are separate from the engine's idle status. */
export function floorMode(agent: FloorAgent): string {
  if (agent.waking) return 'waking';
  if (agent.exit || agent.neverStarted || !agent.ptyId) return 'stopped';
  if (agent.sleeping || agent.status === 'sleeping') return 'sleeping';
  return agent.status;
}
export function officeSeatName(agent: OfficeIdentity): string | undefined {
  const role = officeRoleOf(agent);
  if (!role) return undefined;
  const index = OFFICE_ROLES.indexOf(role);
  return index === 0 ? 'desk-ceo' : index === 1 ? 'desk-manager' : `pc-${index - 1}`;
}

export type RoomKind = 'sleeping' | 'pantry' | 'playstation' | 'billiards' | 'boardgames';
export type BoardGameKind = 'chess' | 'checkers';
/** Cosmetic presence only; deliberately separate from engine and task state. */
export interface RoomActivity {
  kind: RoomKind;
  phase: 'walking' | 'arrived';
  game?: BoardGameKind;
  partner?: string;
}
export const BOARD_GAME_TABLE = { x: 30, y: 16, width: 3, height: 3 } as const;
type Point = { x: number; y: number };
export interface RoomSpot {
  id: string; kind: RoomKind; tile: Point; facing: 'up' | 'down' | 'left' | 'right';
  /** A bed/sofa is solid furniture: walk beside it, then pose over the cushion. */
  offset?: Point;
  /** Draw a resting body over its mattress, rather than behind the solid bed. */
  depth?: number;
  game?: BoardGameKind;
}
const spots = (kind: RoomKind, tiles: number[][], facing: RoomSpot['facing']): RoomSpot[] =>
  tiles.map(([x, y], i) => ({ id: `${kind}-${i}`, kind, tile: { x, y }, facing }));
/** Walkable approach points in the approved Logica map; no furniture/collision edits. */
export const LOGICA_ROOM_SPOTS: readonly RoomSpot[] = [
  { id: 'bed-1', kind: 'sleeping', tile: { x: 31, y: 3 }, facing: 'down', offset: { x: -32, y: -4 }, depth: 81 },
  { id: 'bed-2', kind: 'sleeping', tile: { x: 37, y: 3 }, facing: 'down', offset: { x: -32, y: -4 }, depth: 81 },
  ...spots('pantry', [[48, 3], [54, 3], [49, 7], [51, 7], [54, 7], [56, 7]], 'up'),
  ...spots('playstation', [[47, 16], [49, 16], [55, 16], [57, 16]], 'up').map(spot => ({ ...spot, offset: { x: 0, y: -14 } })),
  ...spots('billiards', [[2, 13], [11, 13]], 'right').map((spot, i) => ({ ...spot, facing: i === 0 ? 'right' as const : 'left' as const })),
  ...spots('billiards', [[5, 16], [9, 16]], 'up').map((spot, i) => ({ ...spot, id: `billiards-south-${i}` })),
  { id: 'board-west', kind: 'boardgames', tile: { x: 29, y: 17 }, facing: 'right' },
  { id: 'board-east', kind: 'boardgames', tile: { x: 33, y: 17 }, facing: 'left' }
];

export interface RoomActor {
  getTilePosition(): Point;
  walkToAndThen(tile: Point, callback: () => void): void;
  setIdle(): void;
  sitAtDesk(working: boolean): void;
  performRoomActivity(spot: RoomSpot): void;
  showThought(text: string): void;
  /** Fade the cloud out. Optional so a plain actor (a test double) that cannot hide keeps working. */
  hideThought?(): void;
  setStatusGlyph(kind: 'none'): void;
}
interface Visit { spot: RoomSpot; arrived: boolean; elapsed: number; remaining: number }
interface Occupant { id: string; name: string; actor: RoomActor; visit?: Visit; lastKind?: RoomKind; retry: number; saying?: number }
/** How long a break-time caption stays up (seconds). The floor used to carry a permanent
 *  "Idle · …" cloud over every resting avatar, which piled up in the pantry. The caption now
 *  announces the change ("heading to billiards", "playing billiards") and then gets out of the way;
 *  what the avatar is doing stays readable from its pose and from its card. */
const CAPTION_SECONDS = 6;
export interface BoardGameSession { players: [string, string]; game: BoardGameKind; elapsed: number; duration: number; turn: number }
const IDLE_KINDS: readonly RoomKind[] = ['pantry', 'playstation', 'billiards', 'sleeping', 'boardgames'];
const labels: Record<RoomKind, string> = {
  sleeping: 'Sleeping · zzz', pantry: 'Idle · pantry break',
  playstation: 'Idle · playing PlayStation', billiards: 'Idle · playing billiards', boardgames: 'Idle · waiting for a board-game partner'
};

/** Owns only cosmetic room visits. Never writes engine status, tasks or employee progress. */
export class OfficeActivities {
  private occupants = new Map<string, Occupant>();
  private claims = new Map<string, string>();
  private boardGame?: BoardGameSession;
  constructor(private readonly locations: readonly RoomSpot[],
    private readonly reachable: (from: Point, to: Point) => boolean,
    private readonly random: () => number = Math.random,
    private readonly onActivity?: (id: string, activity: RoomActivity | undefined) => void) {}

  has(id: string): boolean { return this.occupants.has(id); }
  getBoardGame(): Readonly<BoardGameSession> | undefined { return this.boardGame; }

  sync(agent: FloorAgent, actor: RoomActor, presence?: Pick<WorkerPresence, 'keepAtDesk'>): boolean {
    const mode = floorMode(agent);
    const owns = !presence?.keepAtDesk && (mode === 'idle' || mode === 'success' || mode === 'sleeping');
    const current = this.occupants.get(agent.id);
    if (!owns) { if (current) this.remove(agent.id); return false; }
    // Engine sleep saves resources; an unassigned avatar can still enjoy any
    // idle activity. Waking/actual work above always interrupts the visit.
    if (current && current.actor === actor) return true;
    if (current) this.remove(agent.id);
    const occupant: Occupant = { id: agent.id, name: agent.name ?? agent.id, actor, retry: 0 };
    this.occupants.set(agent.id, occupant);
    this.begin(agent.id, occupant);
    return true;
  }

  remove(id: string): void {
    const occupant = this.occupants.get(id);
    if (!occupant) return;
    this.release(occupant);
    this.occupants.delete(id);
    occupant.actor.setIdle(); // cancel movement/pose before the live state takes over
  }

  private release(occupant: Occupant): void {
    if (occupant.visit) {
      this.claims.delete(occupant.visit.spot.id);
      occupant.lastKind = occupant.visit.spot.kind;
      occupant.visit = undefined; // invalidates callbacks from an interrupted walk
      this.onActivity?.(occupant.id, undefined);
      if (this.boardGame?.players.includes(occupant.id)) {
        const partnerId = this.boardGame.players.find(id => id !== occupant.id)!;
        this.boardGame = undefined;
        const partner = this.occupants.get(partnerId);
        if (partner?.visit?.spot.kind === 'boardgames') {
          this.release(partner);
          partner.actor.setIdle();
          this.begin(partnerId, partner);
        }
      }
    }
  }

  private begin(id: string, occupant: Occupant): void {
    const available = IDLE_KINDS.map(kind => ({ kind, spots: this.locations.filter(spot => spot.kind === kind
      && !this.claims.has(spot.id) && this.reachable(occupant.actor.getTilePosition(), spot.tile)) })).filter(room => room.spots.length > 0);
    const different = available.filter(room => room.kind !== occupant.lastKind);
    const choices = different.length ? different : available;
    const room = choices[Math.floor(this.random() * choices.length)];
    const spot = room?.spots[Math.floor(this.random() * room.spots.length)];
    occupant.actor.setStatusGlyph('none');
    if (!spot) {
      occupant.retry = 3;
      occupant.actor.sitAtDesk(false);
      this.say(occupant, 'Idle · waiting for a free break spot');
      this.onActivity?.(id, undefined);
      return;
    }
    this.visit(id, occupant, spot);
  }

  private visit(id: string, occupant: Occupant, spot: RoomSpot): void {
    this.claims.set(spot.id, id);
    const visit: Visit = { spot, arrived: false, elapsed: 0,
      remaining: spot.kind === 'sleeping' ? 35 + this.random() * 60 : 20 + this.random() * 45 };
    occupant.visit = visit;
    this.onActivity?.(id, { kind: spot.kind, phase: 'walking' });
    this.say(occupant, `Idle · heading to ${spot.kind === 'playstation' ? 'PlayStation' : spot.kind === 'sleeping' ? 'a free bed' : spot.kind}`);
    occupant.actor.walkToAndThen(spot.tile, () => {
      if (this.occupants.get(id) !== occupant || occupant.visit !== visit) return;
      visit.arrived = true;
      visit.elapsed = 0;
      occupant.actor.performRoomActivity(spot);
      this.say(occupant, labels[spot.kind]);
      this.onActivity?.(id, { kind: spot.kind, phase: 'arrived' });
      if (spot.kind === 'boardgames') this.findGame(occupant);
    });
  }

  private findGame(player: Occupant): void {
    if (this.boardGame) return;
    const seated = [...this.occupants.values()].filter(o => o.visit?.arrived && o.visit.spot.kind === 'boardgames');
    if (seated.length === 2) {
      const game = this.random() < 0.5 ? 'chess' : 'checkers';
      this.boardGame = { players: [seated[0].id, seated[1].id], game, elapsed: 0, duration: 35 + this.random() * 45, turn: 0 };
      seated.forEach((o, i) => {
        o.actor.performRoomActivity({ ...o.visit!.spot, game });
        this.say(o, `Idle · ${game} with ${seated[1 - i].name}`);
        this.onActivity?.(o.id, { kind: 'boardgames', phase: 'arrived', game, partner: seated[1 - i].name });
      });
      return;
    }
    // Someone is already on the way: never pull a third worker into this table.
    if ([...this.occupants.values()].some(o => o !== player && o.visit?.spot.kind === 'boardgames')) return;
    const candidates = [...this.occupants.values()].filter(o => o !== player && o.visit && o.visit.spot.kind !== 'boardgames');
    const partner = candidates[Math.floor(this.random() * candidates.length)];
    if (!partner) return;
    const seat = this.locations.find(s => s.kind === 'boardgames' && !this.claims.has(s.id) && this.reachable(partner.actor.getTilePosition(), s.tile));
    if (!seat) return;
    this.release(partner);
    partner.actor.setIdle();
    this.visit(partner.id, partner, seat);
  }

  private say(occupant: Occupant, text: string): void {
    occupant.actor.showThought(text);
    occupant.saying = CAPTION_SECONDS;
  }

  tick(dt: number): void {
    for (const [id, occupant] of this.occupants) {
      if (occupant.saying !== undefined) {
        occupant.saying -= dt;
        if (occupant.saying <= 0) { occupant.saying = undefined; occupant.actor.hideThought?.(); }
      }
      const visit = occupant.visit;
      if (!visit) {
        occupant.retry -= dt;
        if (occupant.retry <= 0) this.begin(id, occupant);
      } else if (!visit.arrived) {
        visit.elapsed += dt;
        if (visit.elapsed > 90) { this.release(occupant); occupant.actor.setIdle(); this.begin(id, occupant); }
      } else if (!(visit.spot.kind === 'boardgames' && this.boardGame?.players.includes(id))) {
        visit.remaining -= dt;
        if (visit.remaining <= 0) { this.release(occupant); this.begin(id, occupant); }
      }
    }
    const game = this.boardGame;
    if (game) {
      game.elapsed += dt;
      game.turn = Math.floor(game.elapsed / 3) % 2;
      if (game.elapsed >= game.duration) {
        const player = this.occupants.get(game.players[0]);
        if (player) { this.release(player); player.actor.setIdle(); this.begin(player.id, player); }
      }
    }
  }
}
