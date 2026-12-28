/** Kritik sönümlü yaklaşım: kare hızından bağımsızdır; yumuşak kalkar, yumuşak durur. */
export class Damped {
  value: number;
  goal: number;
  private velocity = 0;

  constructor(value: number) {
    this.value = value;
    this.goal = value;
  }

  update(smoothTime: number, delta: number): number {
    if (smoothTime <= 0) {
      this.value = this.goal;
      this.velocity = 0;
      return this.value;
    }
    const omega = 2 / smoothTime;
    const x = omega * delta;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = this.value - this.goal;
    const step = (this.velocity + omega * change) * delta;
    this.velocity = (this.velocity - omega * step) * decay;
    this.value = this.goal + (change + step) * decay;
    return this.value;
  }
}
