import { trial, type Run } from './lab.ts';

self.onmessage = ({ data }: MessageEvent<{ run: Run; start: number }>) => {
  const { run, start } = data;
  for (let i = start; i < run.games; ++i) {
    const result = trial(run, i, run.games === 1);
    self.postMessage(result);
  }
};
