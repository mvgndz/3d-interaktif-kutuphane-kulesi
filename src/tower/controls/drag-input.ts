const DRAG_THRESHOLD = 6;

export type DragHandler = {
  /** Ekran oranında kayma; dokunmada parmak daha kısa yol alır. */
  drag: (dx: number, dy: number, isTouch: boolean) => void;
  zoom: (factor: number) => void;
};

/** Fare, dokunma ve tekerleği tek dile çevirir; hangi kameranın dinlediğini bilmez. */
export class DragInput {
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private travelled = 0;
  handler: DragHandler | null = null;

  get isDragging() {
    return this.pointers.size > 0 && this.travelled > DRAG_THRESHOLD;
  }

  /** Son basış sürüklemeye dönüştü mü? Parmak kalktıktan sonra gelen `click` bununla ayırt edilir. */
  get wasDragged() {
    return this.travelled > DRAG_THRESHOLD;
  }

  get isPressed() {
    return this.pointers.size > 0;
  }

  attach(element: HTMLElement): () => void {
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      if (this.pointers.size === 0) this.travelled = 0;
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    };
    const move = (event: PointerEvent) => {
      const previous = this.pointers.get(event.pointerId);
      if (!previous) return;
      const [dx, dy] = [event.clientX - previous.x, event.clientY - previous.y];
      const before = this.spread();
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      this.travelled += Math.abs(dx) + Math.abs(dy);
      if (this.pointers.size > 1) {
        const after = this.spread();
        if (before > 0 && after > 0) this.handler?.zoom(before / after);
      } else if (this.isDragging) this.handler?.drag(dx / element.clientWidth, dy / element.clientHeight, event.pointerType === "touch");
    };
    const up = (event: PointerEvent) => {
      this.pointers.delete(event.pointerId);
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
      this.handler?.zoom(Math.exp(Math.min(160, Math.max(-160, pixels)) * 0.0011));
    };
    element.addEventListener("pointerdown", down);
    element.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      this.pointers.clear();
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("wheel", wheel);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }

  private spread(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
}
