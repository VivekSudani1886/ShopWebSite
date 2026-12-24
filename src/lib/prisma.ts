import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaClient } from '@prisma/client';

const CLIENT_VERSION_MARKER = '__shopPrismaPoolManagedV3';
const RUNTIME_DATA_MODEL_KEY = '__shopPrismaRuntimeDataModel';
const IDLE_DISCONNECT_MS = 270 * 1000; // 4.5m: avoid frequent TLS/TCP reconnects while staying under Neon's 5m idle drop

const txContext = new AsyncLocalStorage<boolean>();

function isIdleClosedConnectionMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    (lower.includes('error in postgresql connection') &&
      (lower.includes('kind: closed') || lower.includes('closed'))) ||
    lower.includes('server has closed the connection')
  );
}

function getErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String((error as { message?: unknown }).message ?? '');
  }
  return String(error ?? '');
}

function isConnectionError(error: unknown, includeTxExpired = false): boolean {
  const code = getErrorCode(error);
  if (
    code === 'P1001' || // Can't reach database server
    code === 'P1002' || // Database server reached but timed out
    code === 'P1008' || // Operations timed out
    code === 'P1017' || // Server has closed the connection
    code === 'P2024' || // Timed out fetching a new connection from the connection pool
    (includeTxExpired && code === 'P2028') // Interactive transaction timed out / closed before commit
  ) {
    return true;
  }

  const msg = getErrorMessage(error).toLowerCase();
  if (includeTxExpired && msg.includes('transaction not found')) {
    return true;
  }
  return (
    msg.includes("can't reach database") ||
    msg.includes('connection closed') ||
    msg.includes('kind: closed') ||
    msg.includes('error in postgresql connection') ||
    msg.includes('server has closed the connection') ||
    msg.includes('connection refused') ||
    msg.includes('connection reset') ||
    msg.includes('connection terminated') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('epipe') ||
    msg.includes('broken pipe') ||
    msg.includes('socket hang up') ||
    msg.includes('timed out')
  );
}

function createPrismaClient() {
  const baseClient = new PrismaClient({
    log: [
      { level: 'warn', emit: 'event' },
      { level: 'error', emit: 'event' },
    ],
  });

  let activeOps = 0;
  let activeTransactions = 0;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  let disconnectPromise: Promise<void> | null = null;
  let lastPoolResetAt = 0;

  const clearIdleTimer = () => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };

  const disconnectInternal = (): Promise<void> => {
    if (disconnectPromise) return disconnectPromise;
    clearIdleTimer();
    disconnectPromise = baseClient
      .$disconnect()
      .catch(() => {
        // Ignore errors when disconnecting already-closed sockets
      })
      .finally(() => {
        disconnectPromise = null;
        lastPoolResetAt = Date.now();
      });
    return disconnectPromise;
  };

  const scheduleIdleDisconnect = () => {
    clearIdleTimer();
    if (activeOps > 0 || activeTransactions > 0) return;

    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (activeOps === 0 && activeTransactions === 0) {
        void disconnectInternal();
      }
    }, IDLE_DISCONNECT_MS);

    // Do not keep Node.js event loop alive during builds or graceful shutdown
    if (typeof idleTimer.unref === 'function') {
      idleTimer.unref();
    }
  };

  baseClient.$on('error', (event) => {
    const message = event?.message || '';
    if (isIdleClosedConnectionMessage(message)) {
      // Neon compute auto-suspended or PgBouncer closed idle TCP sockets.
      // Flush remaining stale pooled sockets immediately when idle, without spamming the console.
      if (activeOps === 0 && activeTransactions === 0 && Date.now() - lastPoolResetAt > 2000) {
        void disconnectInternal();
      }
      return;
    }
    console.error('[Prisma Error]', message);
  });

  baseClient.$on('warn', (event) => {
    if (process.env.NODE_ENV === 'development') {
      console.warn('[Prisma Warn]', event?.message || event);
    }
  });

  const executeWithRetry = async <T>(
    label: string,
    fn: () => Promise<T>,
    isTx = false
  ): Promise<T> => {
    const maxRetries = 4;
    let delay = 350;

    if (disconnectPromise) {
      await disconnectPromise;
    }
    clearIdleTimer();
    activeOps++;
    if (isTx) activeTransactions++;

    try {
      for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
          return await fn();
        } catch (error: unknown) {
          if (isConnectionError(error, isTx) && attempt < maxRetries) {
            if (process.env.NODE_ENV === 'development') {
              const code = getErrorCode(error) || 'Closed';
              console.warn(
                `[Prisma Auto-Retry] Connection closed or DB waking (${code}). Retrying ${label} in ${delay}ms (attempt ${attempt}/${maxRetries})...`
              );
            }

            const canSafelyResetPool = isTx
              ? activeOps === 1 && activeTransactions === 1
              : activeOps === 1 && activeTransactions === 0;

            if (canSafelyResetPool) {
              await disconnectInternal();
            }

            await new Promise((resolve) => setTimeout(resolve, delay));
            delay = Math.round(delay * 1.5);
            continue;
          }

          throw error;
        }
      }
      throw new Error(`Prisma retry exhausted for ${label}`);
    } finally {
      if (isTx) activeTransactions = Math.max(0, activeTransactions - 1);
      activeOps = Math.max(0, activeOps - 1);
      scheduleIdleDisconnect();
    }
  };

  const extendedClient = baseClient.$extends({
    query: {
      $allOperations({ operation, model, args, query }) {
        // Inside $transaction, let the outer $transaction wrapper handle retries cleanly
        if (txContext.getStore()) {
          return query(args);
        }

        const label = model ? `${model}.${operation}` : operation;
        return executeWithRetry(label, () => query(args), false);
      },
    },
  });

  return new Proxy(extendedClient, {
    get(target, prop) {
      if (prop === CLIENT_VERSION_MARKER) {
        return true;
      }

      if (prop === RUNTIME_DATA_MODEL_KEY) {
        return (baseClient as unknown as Record<string, unknown>)._runtimeDataModel;
      }

      if (prop === '$transaction') {
        const originalTransaction = target.$transaction.bind(target) as (
          ...args: unknown[]
        ) => Promise<unknown>;
        return (...txArgs: unknown[]) => {
          const normalizedArgs = [...txArgs];
          if (typeof normalizedArgs[0] === 'function') {
            const existingOpts =
              normalizedArgs[1] && typeof normalizedArgs[1] === 'object'
                ? (normalizedArgs[1] as Record<string, unknown>)
                : {};
            normalizedArgs[1] = {
              maxWait: 15000,
              timeout: 30000,
              ...existingOpts,
            };
          }
          return executeWithRetry(
            '$transaction',
            () => txContext.run(true, () => originalTransaction(...normalizedArgs)),
            true
          );
        };
      }

      if (prop === '$disconnect') {
        return () => disconnectInternal();
      }

      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    has(target, prop) {
      if (prop === CLIENT_VERSION_MARKER || prop === RUNTIME_DATA_MODEL_KEY) return true;
      return Reflect.has(target, prop);
    },
  });
}

type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>;

interface RuntimeDataModelShape {
  models?: Record<string, { fields?: Array<{ name?: string }> }>;
}

function clientSupportsField(
  client: unknown,
  modelName: string,
  fieldName: string
): boolean {
  try {
    if (!client || typeof client !== 'object') return false;
    const dataModel = (client as Record<string, unknown>)[RUNTIME_DATA_MODEL_KEY] as
      | RuntimeDataModelShape
      | undefined;
    const fields = dataModel?.models?.[modelName]?.fields;
    if (!Array.isArray(fields)) return false;
    return fields.some((f) => f.name === fieldName);
  } catch {
    return false;
  }
}

const globalForPrisma = globalThis as unknown as { prisma?: ExtendedPrismaClient };

// Invalidate stale in-memory dev client if it lacks new models, fields, or connection manager
if (
  globalForPrisma.prisma &&
  (!('googleSheet' in globalForPrisma.prisma) ||
    !('passwordResetRequest' in globalForPrisma.prisma) ||
    !(CLIENT_VERSION_MARKER in globalForPrisma.prisma) ||
    !clientSupportsField(globalForPrisma.prisma, 'Product', 'nameGu') ||
    !clientSupportsField(globalForPrisma.prisma, 'Customer', 'nameGu') ||
    !clientSupportsField(globalForPrisma.prisma, 'Customer', 'addressGu') ||
    !clientSupportsField(globalForPrisma.prisma, 'Owner', 'passwordUpdatedAt'))
) {
  const staleClient = globalForPrisma.prisma as unknown as {
    $disconnect?: () => Promise<void>;
  };
  void staleClient.$disconnect?.().catch(() => {});
  delete globalForPrisma.prisma;
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

export function hasPrismaField(modelName: string, fieldName: string): boolean {
  return clientSupportsField(prisma, modelName, fieldName);
}

// Always cache client on globalThis across all environments (production & dev)
// to prevent connection pool exhaustion and memory leaks
globalForPrisma.prisma = prisma;

export default prisma;
