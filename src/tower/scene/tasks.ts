/**
 * Parçalara bölünmüş iş. Her `yield` bir duraktır; "wait" dönerse iş dış bir olayı (yazı tipi, gölgelendirici
 * derlemesi) bekliyordur ve kuyruk o karede üstelemez.
 */
export type Task<T = void> = Generator<"wait" | void, T, void>;

const LONG_SLICE = 8;

type Job = { key: string; task: Task; hasStarted: boolean };

/** Uzun hazırlıkları karelere yayar; ana iş parçacığını bir karede verilen süreden fazla tutmaz. */
export class TaskQueue {
  private readonly jobs: Job[] = [];

  get isIdle() {
    return this.jobs.length === 0;
  }

  has(key: string) {
    return this.jobs.some((job) => job.key === key);
  }

  add(key: string, task: Task) {
    if (!this.has(key)) this.jobs.push({ key, task, hasStarted: false });
  }

  /** Okurun gözü bu kattaysa sıranın başına alır. */
  prioritize(key: string) {
    const index = this.jobs.findIndex((job) => job.key === key);
    if (index > 0) this.jobs.unshift(...this.jobs.splice(index, 1));
  }

  /** Henüz başlamamış işlerden vazgeçer; başlamış iş yarım bırakılmaz. */
  dropWaiting(isUnwanted: (key: string) => boolean) {
    for (let i = this.jobs.length - 1; i >= 0; i -= 1) if (!this.jobs[i]!.hasStarted && isUnwanted(this.jobs[i]!.key)) this.jobs.splice(i, 1);
  }

  run(budget: number) {
    const start = performance.now();
    let last = start;
    while (this.jobs.length > 0) {
      this.jobs[0]!.hasStarted = true;
      const { value, done } = this.jobs[0]!.task.next();
      const now = performance.now();
      // Uzun dilimler tarayıcının başarım panelinde adıyla görünür.
      if (now - last > LONG_SLICE) performance.measure(`kule:${this.jobs[0]!.key}`, { start: last, end: now });
      last = now;
      if (done) this.jobs.shift();
      if (value === "wait" || now - start >= budget) return;
    }
  }

  clear() {
    this.jobs.length = 0;
  }
}

/** İşi durmadan bitirir; açılışta zaten perde kapalıyken kullanılır. */
export function finish<T>(task: Task<T>): T {
  for (;;) {
    const step = task.next();
    if (step.done) return step.value;
  }
}
