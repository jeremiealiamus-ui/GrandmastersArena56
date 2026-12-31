export interface StockfishLine {
  multipv: number;
  depth: number;
  evalCp: number; // White's perspective centipawns
  mate: number | null; // Positive = White mates in N, Negative = Black mates in N
  pvUci: string[];
}

export interface StockfishEvalResult {
  bestMoveUci: string | null;
  evalCp: number; // White's perspective centipawns
  mate: number | null;
  depth: number;
  pvUci: string[];
  lines: StockfishLine[];
}

interface QueuedSearch {
  fen: string;
  depth: number;
  multiPv: number;
  movetimeMs: number;
  resolve: (res: StockfishEvalResult) => void;
  reject: (err: Error) => void;
}

const STOCKFISH_WORKER_URL = '/stockfish/stockfish-19-lite-single.js';

function getSideToMoveFromFen(fen: string): 'w' | 'b' {
  const parts = fen.trim().split(/\s+/);
  return parts[1] === 'b' ? 'b' : 'w';
}

function mateToCp(mate: number): number {
  if (mate > 0) return Math.max(9000, 10000 - mate * 20);
  return Math.min(-9000, -10000 - mate * 20);
}

class StockfishWasmClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<boolean> | null = null;
  private failed = false;
  private queue: QueuedSearch[] = [];
  private active: {
    job: QueuedSearch;
    sideToMove: 'w' | 'b';
    linesByPv: Map<number, StockfishLine>;
    timeoutId: number;
  } | null = null;
  private lastMultiPv = 1;

  public isSupportedEnvironment(): boolean {
    return typeof window !== 'undefined' && typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined';
  }

  public async ensureReady(): Promise<boolean> {
    if (this.failed || !this.isSupportedEnvironment()) return false;
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise<boolean>((resolve) => {
      try {
        const w = new Worker(STOCKFISH_WORKER_URL);
        this.worker = w;
        let resolved = false;

        const finish = (ok: boolean) => {
          if (resolved) return;
          resolved = true;
          window.clearTimeout(initTimer);
          if (!ok) {
            this.failed = true;
            try {
              w.terminate();
            } catch {
              // Ignore
            }
            this.worker = null;
          }
          resolve(ok);
        };

        const initTimer = window.setTimeout(() => finish(false), 7000);

        w.onerror = () => {
          if (!resolved) {
            finish(false);
          } else {
            this.handleWorkerCrash();
          }
        };

        w.onmessage = (event: MessageEvent<string>) => {
          const line = typeof event.data === 'string' ? event.data.trim() : '';
          if (!line) return;

          if (!resolved) {
            if (line === 'uciok') {
              w.postMessage('setoption name Threads value 1');
              w.postMessage('setoption name Hash value 16');
              w.postMessage('isready');
            } else if (line === 'readyok') {
              finish(true);
            }
            return;
          }

          this.handleEngineLine(line);
        };

        w.postMessage('uci');
      } catch {
        this.failed = true;
        resolve(false);
      }
    });

    return this.readyPromise;
  }

  private handleWorkerCrash() {
    this.failed = true;
    if (this.active) {
      window.clearTimeout(this.active.timeoutId);
      const err = new Error('Stockfish WASM worker interrupted');
      this.active.job.reject(err);
      this.active = null;
    }
    while (this.queue.length > 0) {
      const next = this.queue.shift();
      next?.reject(new Error('Stockfish WASM unavailable'));
    }
  }

  private handleEngineLine(line: string) {
    if (!this.active) return;

    if (line.startsWith('info ')) {
      const pvMatch = line.match(/\spv\s+(.+)$/);
      const scoreMatch = line.match(/\sscore\s+(cp|mate)\s+(-?\d+)/);
      if (!pvMatch || !scoreMatch) return;

      const depthMatch = line.match(/\sdepth\s+(\d+)/);
      const multipvMatch = line.match(/\smultipv\s+(\d+)/);

      const depth = depthMatch ? Number(depthMatch[1]) : 1;
      const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;
      const rawType = scoreMatch[1];
      const rawVal = Number(scoreMatch[2]);
      const sign = this.active.sideToMove === 'w' ? 1 : -1;

      const mate = rawType === 'mate' ? rawVal * sign : null;
      const evalCp = rawType === 'cp' ? rawVal * sign : mateToCp(mate ?? 1);
      const pvUci = pvMatch[1]
        .trim()
        .split(/\s+/)
        .filter((m) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))
        .slice(0, 6);

      if (pvUci.length > 0) {
        this.active.linesByPv.set(multipv, {
          multipv,
          depth,
          evalCp,
          mate,
          pvUci,
        });
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      const parts = line.split(/\s+/);
      const rawBest = parts[1];
      const bestMoveUci = rawBest && rawBest !== '(none)' ? rawBest : null;
      this.finishActiveSearch(bestMoveUci);
    }
  }

  private finishActiveSearch(bestMoveUci: string | null) {
    if (!this.active) return;
    const {job, linesByPv, timeoutId} = this.active;
    window.clearTimeout(timeoutId);
    this.active = null;

    const lines = Array.from(linesByPv.values()).sort((a, b) => a.multipv - b.multipv);
    const top = lines[0];

    job.resolve({
      bestMoveUci: bestMoveUci || top?.pvUci[0] || null,
      evalCp: top?.evalCp ?? 0,
      mate: top?.mate ?? null,
      depth: top?.depth ?? job.depth,
      pvUci: top?.pvUci ?? (bestMoveUci ? [bestMoveUci] : []),
      lines,
    });

    this.pumpQueue();
  }

  private pumpQueue() {
    if (this.active || this.queue.length === 0 || !this.worker) return;
    const job = this.queue.shift()!;
    const sideToMove = getSideToMoveFromFen(job.fen);

    const timeoutId = window.setTimeout(() => {
      if (this.worker && this.active?.job === job) {
        this.worker.postMessage('stop');
      }
    }, Math.max(800, job.movetimeMs + 900));

    this.active = {
      job,
      sideToMove,
      linesByPv: new Map(),
      timeoutId,
    };

    if (this.lastMultiPv !== job.multiPv) {
      this.worker.postMessage(`setoption name MultiPV value ${job.multiPv}`);
      this.lastMultiPv = job.multiPv;
    }

    this.worker.postMessage(`position fen ${job.fen}`);
    this.worker.postMessage(`go depth ${job.depth} movetime ${job.movetimeMs}`);
  }

  public async analyzePosition(
    fen: string,
    opts?: {depth?: number; multiPv?: number; movetimeMs?: number}
  ): Promise<StockfishEvalResult | null> {
    const ok = await this.ensureReady();
    if (!ok || !this.worker) return null;

    const depth = opts?.depth ?? 10;
    const multiPv = Math.max(1, Math.min(8, opts?.multiPv ?? 1));
    const movetimeMs = opts?.movetimeMs ?? 180;

    return new Promise<StockfishEvalResult>((resolve, reject) => {
      this.queue.push({fen, depth, multiPv, movetimeMs, resolve, reject});
      this.pumpQueue();
    }).catch(() => null);
  }
}

export const stockfishClient = new StockfishWasmClient();
