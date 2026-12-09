import { Container, Graphics, Text } from 'pixi.js';
import { colors } from '@/design/tokens';
import { toolIcon } from './ToolBubble';
import { FLOOR_FONT, floorTextResolution, loadFloorFont } from './floorText';

// A comic "thought cloud" pinned above an avatar's head showing what it's doing
// RIGHT NOW (the agent's live `action`, e.g. "edit App.tsx" / "bash npm test").
// Distinct from the darker ToolBubble speech bubble: a light cream cloud with a
// trailing-puff tail — the visual shorthand for "thinking". Built to DESIGN.md:
// integer pixels, hard 1px ink outline, limited palette, no soft shadows.
//
// Shares ToolBubble's fade state machine and word-wrapping so behaviour reads
// consistently; the differences are the look (cloud + tail, light fill) and that
// it stays put until the action changes (no auto-linger while the agent works).

// Everything below is in SCREEN px: the container is counter-scaled by 1/zoom (see
// setZoom), so the cloud is the same readable size at any camera zoom, and its text is
// rasterised at the renderer's density (floorText.ts), one texel per device pixel.
const PADDING_X = 9;
const PADDING_Y = 5;
const CORNER_RADIUS = 8;
const MAX_WIDTH = 220;
const FILL_COLOR = colors.cream[50];   // light cloud
const OUTLINE_COLOR = colors.ink[700];
const TEXT_COLOR = '#1e1433';           // ink-900: AAA on the cloud
const FONT_SIZE = 12;
const RENDER_SCALE = 1;                 // the inner space IS screen px
const OFFSET_Y = -50;                   // base height of the cloud's bottom edge above the feet
const HEAD_TOP = 42;                    // feet → crown of a standing avatar (world px): where the tail aims
const FADE_IN_DURATION = 0.15;
const FADE_OUT_DURATION = 0.3;
const LINGER_DURATION = 1.2;            // only used when hide() is requested
const DOTS_CYCLE_SPEED = 0.45;
// Word-wrap width in the inner space (= screen px). breakWords splits unbroken
// tokens (long paths/hashes) that would otherwise still spill past the cloud.
const WRAP_WIDTH = MAX_WIDTH / RENDER_SCALE - PADDING_X * 2;
// Hard cap on raw characters so a pathological action string wraps to a few
// lines instead of a runaway-tall cloud (~4 lines at this width).
const MAX_CHARS = 160;

type BubbleState = 'hidden' | 'fading-in' | 'visible' | 'lingering' | 'fading-out';

export class ThoughtBubble {
  readonly container: Container;
  private inner: Container;
  private bg: Graphics;
  private tail: Graphics;
  private label: Text;
  private state: BubbleState = 'hidden';
  private fadeElapsed = 0;
  private lingerElapsed = 0;
  private bgW = 0;
  private bgH = 0;
  private isThinking = false;
  private dotsElapsed = 0;
  private dotsPhase = 0;
  // Extra upward shift (px) applied on top of OFFSET_Y so two nearby bubbles can
  // stack instead of overlapping. Set each frame by the scene's overlap pass.
  private extraLift = 0;
  // Seconds left before a passing remark fades by itself (0 = stays until replaced).
  private autoHide = 0;
  // Current camera zoom. The bubble lives inside the zoomed world container, so its
  // text used to scale with the map: at this map's fit (~0.7-1.3x) a "12px" cloud was
  // 6px on screen and ragged. Counter-scale by 1/zoom so it is ALWAYS its designed
  // screen size, whatever the window or the zoom.
  private zoom = 1;
  // World bounds (map size in px). An avatar near the map edge — Michael's CEO
  // room sits in the top-left corner — would otherwise push its cloud out of
  // the visible world. setPosition clamps the rect back inside, tooltip-style.
  private boundsW = 0;
  private boundsH = 0;
  private boundsX = 0;
  private boundsY = 0;
  // Where the tail aims, in cloud (screen) px: the avatar's x measured from the cloud's
  // left edge, and the drop from the cloud's bottom edge to the avatar's crown. The cloud
  // slides (edge clamp) and rises (overlap lift), so the tail has to follow the head
  // rather than sit at a fixed spot, or it points at nobody.
  private aimX = Number.NaN;
  private aimDrop = 12;

  constructor() {
    loadFloorFont();
    this.container = new Container();
    this.container.zIndex = 100000;
    this.container.eventMode = 'none';
    this.container.alpha = 0;
    this.container.visible = false;

    this.inner = new Container();
    this.inner.scale.set(RENDER_SCALE);
    this.container.addChild(this.inner);

    this.tail = new Graphics();
    this.bg = new Graphics();
    this.label = new Text({
      text: '',
      resolution: floorTextResolution(),
      style: {
        fontSize: FONT_SIZE,
        fontWeight: '600',
        fill: TEXT_COLOR,
        fontFamily: FLOOR_FONT,
        align: 'left',
        lineHeight: 16,
        wordWrap: true,
        wordWrapWidth: WRAP_WIDTH,
        breakWords: true
      }
    });
    this.label.x = PADDING_X;
    this.label.y = PADDING_Y;

    // tail first so it sits behind the body
    this.inner.addChild(this.tail, this.bg, this.label);
  }

  /** Show the current activity. Empty text → an animated "…" (model thinking).
   *  `tool` (an agent's `carrying`) prefixes a small glyph when present.
   *  `hideAfter` (seconds) makes it a passing remark that fades by itself; 0 keeps it until replaced or hidden. */
  show(text: string, tool?: string, hideAfter = 0): void {
    this.autoHide = hideAfter;
    this.isThinking = !text.trim();
    if (this.isThinking) {
      this.dotsElapsed = 0;
      this.dotsPhase = 0;
      this.label.text = '.';
    } else {
      const display = tool ? `${toolIcon(tool)} ${text}` : text;
      // Word-wrap (style.wordWrap) handles the horizontal fit, so the card can no
      // longer overflow; we only cap the raw length so a very long action wraps to
      // a few lines rather than a wall of text.
      this.label.text = display.length > MAX_CHARS
        ? display.slice(0, MAX_CHARS - 1).trimEnd() + '…'
        : display;
    }
    this.redraw();
    this.reveal();
  }

  private reveal(): void {
    if (this.state === 'hidden' || this.state === 'fading-out') {
      this.state = 'fading-in';
      this.fadeElapsed = 0;
      this.container.visible = true;
    } else {
      // already up — swap text in place without re-fading
      this.state = 'visible';
      this.container.alpha = 1;
    }
    this.lingerElapsed = 0;
  }

  /** Begin fading out (after a short linger) — call when the agent goes quiet. */
  startLinger(): void {
    if (this.state === 'hidden') return;
    this.state = 'lingering';
    this.lingerElapsed = 0;
  }

  /** Update for the camera zoom: counter-scale so the bubble keeps its screen size. */
  setZoom(z: number): void {
    if (!(z > 0) || z === this.zoom) return;
    this.zoom = z;
    this.container.scale.set(this.compensation());
  }

  /** World-units multiplier that cancels the camera zoom (a world unit is `zoom` screen px). */
  private compensation(): number {
    return 1 / Math.min(Math.max(this.zoom, 0.25), 8);
  }

  /** The world rect the bubble must stay inside, in map px: the map, or the part shown inside the edge. */
  setBounds(w: number, h: number, x = 0, y = 0): void {
    this.boundsW = w;
    this.boundsH = h;
    this.boundsX = x;
    this.boundsY = y;
  }

  setPosition(px: number, py: number): void {
    const comp = this.compensation();
    const w = this.bgW * RENDER_SCALE * comp;
    const h = this.bgH * RENDER_SCALE * comp;
    let x = px - w / 2;
    let y = py + OFFSET_Y - h - this.extraLift;
    if (this.boundsW > 0) {
      // Clamp into the world, tooltip-style: slide horizontally, and a cloud
      // that would poke above the top edge slides down instead (it may then
      // cover the avatar's hat — better than being unreadable off-world).
      const x0 = this.boundsX + 1, y0 = this.boundsY + 1;
      x = Math.min(Math.max(x, x0), Math.max(x0, this.boundsX + this.boundsW - w - 1));
      y = Math.min(Math.max(y, y0), Math.max(y0, this.boundsY + this.boundsH - h - 1));
    }
    this.container.x = Math.round(x);
    this.container.y = Math.round(y);
    // 1/comp = screen px per world px; aim the tail at the crown of the avatar standing at (px, py).
    const toScreen = 1 / comp;
    this.aim((px - this.container.x) * toScreen, (py - HEAD_TOP - (this.container.y + h)) * toScreen);
  }

  /** Point the tail at the avatar; repaint only when the aim moved by a whole pixel. */
  private aim(x: number, drop: number): void {
    const ax = Math.round(x), ad = Math.max(0, Math.round(drop));
    if (ax === this.aimX && ad === this.aimDrop) return;
    this.aimX = ax;
    this.aimDrop = ad;
    this.drawTail();
  }

  /** Extra upward shift (px), set by the scene's bubble-overlap pass. */
  setLift(px: number): void {
    this.extraLift = px;
  }

  /** The bubble's base screen rect (ignoring any lift) for a given anchor, or
   *  null when hidden. Used by the scene to detect and resolve overlaps. */
  getLayout(px: number, py: number): { x: number; y: number; w: number; h: number } | null {
    if (this.state === 'hidden') return null;
    const comp = this.compensation();
    const w = this.bgW * RENDER_SCALE * comp;
    const h = this.bgH * RENDER_SCALE * comp;
    let x = px - w / 2;
    let y = py + OFFSET_Y - h;
    if (this.boundsW > 0) {
      // Report the CLAMPED base rect so the overlap resolver stacks bubbles
      // where they actually render, not where they ideally would.
      const x0 = this.boundsX + 1, y0 = this.boundsY + 1;
      x = Math.min(Math.max(x, x0), Math.max(x0, this.boundsX + this.boundsW - w - 1));
      y = Math.min(Math.max(y, y0), Math.max(y0, this.boundsY + this.boundsH - h - 1));
    }
    return { x, y, w, h };
  }

  hide(): void {
    this.state = 'hidden';
    this.isThinking = false;
    this.container.alpha = 0;
    this.container.visible = false;
  }

  isHidden(): boolean {
    return this.state === 'hidden';
  }

  update(dt: number): void {
    if (this.isThinking && (this.state === 'visible' || this.state === 'fading-in')) {
      this.dotsElapsed += dt;
      const newPhase = Math.floor(this.dotsElapsed / DOTS_CYCLE_SPEED) % 3;
      if (newPhase !== this.dotsPhase) {
        this.dotsPhase = newPhase;
        this.label.text = ['.', '..', '...'][this.dotsPhase];
        this.redraw();
      }
    }

    if (this.autoHide > 0 && (this.state === 'visible' || this.state === 'fading-in')) {
      this.autoHide -= dt;
      if (this.autoHide <= 0) { this.autoHide = 0; this.startLinger(); }
    }

    switch (this.state) {
      case 'fading-in': {
        this.fadeElapsed += dt;
        const t = Math.min(this.fadeElapsed / FADE_IN_DURATION, 1);
        this.container.alpha = t;
        if (t >= 1) this.state = 'visible';
        break;
      }
      case 'lingering': {
        this.lingerElapsed += dt;
        if (this.lingerElapsed >= LINGER_DURATION) {
          this.state = 'fading-out';
          this.fadeElapsed = 0;
        }
        break;
      }
      case 'fading-out': {
        this.fadeElapsed += dt;
        const t = Math.min(this.fadeElapsed / FADE_OUT_DURATION, 1);
        this.container.alpha = 1 - t;
        if (t >= 1) this.hide();
        break;
      }
    }
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }

  private redraw(): void {
    // The cloud always wraps the MEASURED text. Clamping the bg to MAX_WIDTH
    // while the label keeps its real width let text paint past the bubble edge
    // whenever the measurement overshot wordWrapWidth a touch (emoji glyphs,
    // fallback-font metrics) — on the dark map that read as "horizontally cut".
    // wordWrap already bounds the label, so the bg needs no clamp of its own.
    this.bgW = this.label.width + PADDING_X * 2;
    this.bgH = this.label.height + PADDING_Y * 2;

    this.bg.clear();
    this.bg.roundRect(0, 0, this.bgW, this.bgH, CORNER_RADIUS);
    this.bg.fill({ color: FILL_COLOR });
    this.bg.stroke({ color: OUTLINE_COLOR, width: 1 });

    this.drawTail();
  }

  /** The thought-cloud tail: shrinking puffs trailing from the cloud's bottom edge to the
   *  avatar's crown (the cue that says "thinking", not "speech"). It leaves the cloud as
   *  near the avatar as the rounded corners allow, then runs straight at the head. */
  private drawTail(): void {
    this.tail.clear();
    const x = Number.isNaN(this.aimX) ? this.bgW * 0.5 : this.aimX;
    const reach = Math.max(this.aimDrop - 2, 8);                       // stop just above the hair
    const leave = Math.min(Math.max(x, CORNER_RADIUS + 4), this.bgW - CORNER_RADIUS - 4);
    const n = Math.max(2, Math.min(5, Math.round(reach / 8)));
    for (let i = 1; i <= n; i++) {
      const t = i / n, r = n === 1 ? 2.4 : 3.4 - 1.8 * ((i - 1) / (n - 1));
      this.tail.circle(leave + (x - leave) * t, this.bgH + reach * t - r * 0.5, r)
        .fill({ color: FILL_COLOR }).stroke({ color: OUTLINE_COLOR, width: 1 });
    }
  }
}
