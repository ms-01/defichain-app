/**
 * Lightweight O(1) process liveness check using signal 0.
 * Avoids spawning OS utilities (such as wmic.exe on Windows or ps on Unix)
 * during shutdown polling loops.
 */
export const isProcessAlive = (pid: number): boolean => {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err: any) {
    return err?.code === 'EPERM';
  }
};
