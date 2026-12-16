import type { SimConversation, SimProject } from './types';

export const EXTENSION_ICON_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAADTUlEQVR42tWZWVZaQRCGewfuAAFRRIYntsFDnGdNoqioqLCBesoaROOQqESNcZ5RYUdZQB4qp7rrcghyze0LR+g+53v//nu663ZXCfHGimVKbdFMMRFdK2ajay8gWX2GCLHyxBQgki5AOP0I4WXiAcJLxD30EIt3itStJJS6gdACcQ2heeIKuom5S0XyQhJMnmeDs+eJ4OxZm9BdsWwpHsuU8tFMEaNrxIti9RkjxMoTU8BIuoDh9COGl4kHDC8R99hDLN4pUreSUOoGQwvENYbmiSvsJuYuFckLSTB5jsFZ4gyDM8RpvmvmNO5UHmKZEraQPHYRn38R8D/5XAvLY9enEyJn4pe35CWdH39CrT1virxi+jheWW3yhskT+cpSaZo8dk4dYWDqqE1wnTdRHgNThwnBPykT5TEweZgV/Ic1UR4Dkz9A8PXARHkMTFAAdbcxUR47JvIg+GJmojwHULdKLfk/xYCkyfLYMX5gBdCXL4eokG/E0pC3Asj7vCt5C+vLNyyAM3nsGNsHwY8RR3veNgBvm4YEcC6PfgrALynHB9ZOnvZ7I5aGPPrH9kDwM1Cr2tSSf4cDWy2P/lEZQL5hW7lU2smjf/Q7CH6AmyiP/hEZQHYPtOS//D6RNFkefSPfQHDrQ1veolLe9cF1J88BVN/GlXw5BH959wFcyaNveJcDONzz9gHUtnEdwJ08B1AdM8cH1k6e9rvb5VIefUM7KoButakl/w4HtloevRSAe5WtXCrt5NE7tA2CG60myqN3UAaQXWIteWsLNVkevYNbILjFrS1fDlEhr3Vw65dH74AMIPvzruQtrC+vHaA+eWwf+AqChwuO9vybAaaP9QLUL88B1GTE8YG1k9cN0AB5bO/f5ACa1aaW/Dsc2Gp5DqBmUq1cKu3ksb1vQwUwVB49FICngSbKo6c3lxU8yjRRnkgImsMaKo+e3nU1Q+Y5rGny+fKMjIbIhsmj58P6v4NvGiIbJF974E1DZAPkc29O62mIbNyXfxVi+jhOc9hWOrCv9ryTRXNYGmXSNJAGajSToqmIZPxAMbYPfskeUK+S2n3UMaOejWR4VzG0A17JNtBLih4jdJ+nG6Wkf1PRtwH0h6WfFNX5cqm0WX8BG3wOTAyAY24AAAAASUVORK5CYII=';

export const INITIAL_PROJECTS: SimProject[] = [
  {
    id: 'proj-hub',
    name: 'antigravity-hub',
    path: '~/work/antigravity-hub',
    defaultCollapsed: false
  },
  {
    id: 'proj-payments',
    name: 'payments-engine',
    path: '~/work/payments-engine',
    // Collapsed by default to demonstrate how native sidebar hides waiting/completed tasks
    defaultCollapsed: true
  },
  {
    id: 'proj-ui',
    name: 'console-web',
    path: '~/work/console-web',
    defaultCollapsed: false
  }
];

export function createInitialConversations(): SimConversation[] {
  const now = Date.now();
  return [
    {
      cascadeId: '68fffb43-3736-4838-8f9d-207ee00356a1',
      projectId: 'proj-hub',
      projectLabel: 'antigravity-hub',
      title: 'Refactor WebSocket session multiplex',
      status: 'IDLE',
      pendingAction: null,
      lastModifiedMs: now - 3 * 60_000,
      lastUserViewMs: now - 10_000,
      markedAsUnread: false,
      messages: [
        {
          id: 'm-1',
          role: 'user',
          text: 'Split the cascade event bus out of the HTTP hub handler so multiple tabs share one upstream stream without duplicating subscriptions.',
          timestamp: '12:24 PM'
        },
        {
          id: 'm-2',
          role: 'agent',
          text: 'I extracted `SessionMultiplexer` into `server/hub/multiplexer.ts` and wired heartbeat pruning for idle tabs. All 28 integration tests in `@hub/transport` pass with zero connection leaks.',
          codeBlock: {
            language: 'ts',
            content: `export class SessionMultiplexer {\n  private readonly subscribers = new Map<string, Set<StreamSink>>();\n\n  attach(cascadeId: string, sink: StreamSink): () => void {\n    const bucket = this.subscribers.get(cascadeId) ?? new Set();\n    bucket.add(sink);\n    this.subscribers.set(cascadeId, bucket);\n    return () => this.detach(cascadeId, sink);\n  }\n}`
          },
          timestamp: '12:27 PM'
        }
      ]
    },
    {
      cascadeId: 'a91c4e02-5c11-4f88-90b2-8f22c910a401',
      projectId: 'proj-payments',
      projectLabel: 'payments-engine',
      title: 'Migrate Postgres pool to pgBouncer',
      status: 'IDLE',
      pendingAction: {
        type: 'command',
        label: 'Command approval',
        detail: 'pnpm test --filter @payments/db-pool --runInBand',
        prompt: 'Run the connection-pool stress suite against the local pgBouncer transaction pool?'
      },
      lastModifiedMs: now - 55_000,
      lastUserViewMs: now - 14 * 60_000,
      markedAsUnread: true,
      messages: [
        {
          id: 'm-3',
          role: 'user',
          text: 'Switch the ledger service from direct Postgres connections to transaction-mode pgBouncer and disable prepared statement caching.',
          timestamp: '12:18 PM'
        },
        {
          id: 'm-4',
          role: 'agent',
          text: 'Updated `packages/db-pool/src/client.ts` to set `prepare: false` and tuned idle timeout to 15s. Ready to verify transaction isolation under load.',
          timestamp: '12:31 PM'
        }
      ]
    },
    {
      cascadeId: 'b74d19f1-82de-4b10-b933-4a910de772c4',
      projectId: 'proj-payments',
      projectLabel: 'payments-engine',
      title: 'Patch Stripe webhook idempotency key',
      status: 'IDLE',
      pendingAction: null,
      lastModifiedMs: now - 4 * 60_000,
      lastUserViewMs: now - 22 * 60_000,
      markedAsUnread: true,
      messages: [
        {
          id: 'm-5',
          role: 'user',
          text: 'Prevent duplicate refund retries when Stripe delivers out-of-order `charge.refund.updated` events.',
          timestamp: '12:09 PM'
        },
        {
          id: 'm-6',
          role: 'agent',
          text: 'Completed. Added a composite unique constraint on `(stripe_event_id, refund_attempt)` and verified replay handling across 6 edge-case fixtures. Ready for your review.',
          timestamp: '12:29 PM'
        }
      ]
    },
    {
      cascadeId: 'c18e90b3-14aa-4d21-8c77-99e018fa3312',
      projectId: 'proj-ui',
      projectLabel: 'console-web',
      title: 'Verify OAuth callback spec docs',
      status: 'IDLE',
      pendingAction: {
        type: 'permission',
        label: 'URL permission',
        detail: 'https://docs.antigravity.google/auth/oauth-callbacks',
        prompt: 'Allow reading this URL to cross-check allowed redirect origins?'
      },
      lastModifiedMs: now - 2 * 60_000,
      lastUserViewMs: now - 19 * 60_000,
      markedAsUnread: true,
      messages: [
        {
          id: 'm-7',
          role: 'user',
          text: 'Tighten allowed origins for the preview OAuth callback route and verify against the latest Antigravity spec.',
          timestamp: '12:14 PM'
        },
        {
          id: 'm-8',
          role: 'agent',
          text: 'Prepared strict origin matcher regex. Waiting for permission to read the upstream OAuth documentation URL.',
          timestamp: '12:30 PM'
        }
      ]
    },
    {
      cascadeId: 'd42f77a0-91ce-4990-a611-22c871bb9050',
      projectId: 'proj-ui',
      projectLabel: 'console-web',
      title: 'Benchmark virtualized log stream table',
      status: 'RUNNING',
      pendingAction: null,
      lastModifiedMs: now - 15_000,
      lastUserViewMs: now - 8 * 60_000,
      markedAsUnread: false,
      messages: [
        {
          id: 'm-9',
          role: 'user',
          text: 'Profile 50k streaming build log rows and eliminate layout thrashing on auto-scroll.',
          timestamp: '12:25 PM'
        },
        {
          id: 'm-10',
          role: 'agent',
          text: 'Running frame-time benchmark across 50,000 rows with fixed row-height virtualization...',
          timestamp: '12:32 PM'
        }
      ]
    },
    {
      cascadeId: 'e55a10d9-44ab-40e2-910a-77a901cc4188',
      projectId: 'proj-hub',
      projectLabel: 'antigravity-hub',
      title: 'Fix TanStack Router scroll restoration',
      status: 'RUNNING',
      pendingAction: null,
      lastModifiedMs: now - 20_000,
      lastUserViewMs: now - 12 * 60_000,
      markedAsUnread: false,
      messages: [
        {
          id: 'm-11',
          role: 'user',
          text: 'Preserve per-conversation scroll offset when switching rapidly between cascades.',
          timestamp: '12:26 PM'
        },
        {
          id: 'm-12',
          role: 'agent',
          text: 'Instrumenting router history state snapshots and testing rapid `/c/:id` switches...',
          timestamp: '12:32 PM'
        }
      ]
    }
  ];
}

export const EXTRA_STRESS_TEMPLATES: Array<{
  projectId: string;
  projectLabel: string;
  title: string;
  pendingType: 'command' | 'file' | 'question' | 'permission' | 'interaction';
  pendingLabel: string;
  pendingDetail: string;
  pendingPrompt: string;
}> = [
  {
    projectId: 'proj-hub',
    projectLabel: 'antigravity-hub',
    title: 'Add gRPC streaming retry jitter',
    pendingType: 'question',
    pendingLabel: 'Question',
    pendingDetail: 'Should max retry backoff cap at 15s or 30s?',
    pendingPrompt: 'Choose the maximum exponential backoff cap for reconnects:'
  },
  {
    projectId: 'proj-payments',
    projectLabel: 'payments-engine',
    title: 'Reconcile multi-currency FX rounding',
    pendingType: 'command',
    pendingLabel: 'Command approval',
    pendingDetail: 'cargo test --package fx-ledger -- --nocapture',
    pendingPrompt: 'Run Rust ledger precision suite across 18 currency pairs?'
  },
  {
    projectId: 'proj-ui',
    projectLabel: 'console-web',
    title: 'Extract keyboard shortcut registry',
    pendingType: 'file',
    pendingLabel: 'File permission',
    pendingDetail: 'src/hooks/useGlobalShortcuts.ts',
    pendingPrompt: 'Create shared global keybinding registry module?'
  },
  {
    projectId: 'proj-hub',
    projectLabel: 'antigravity-hub',
    title: 'Fetch RFC 9110 caching headers guide',
    pendingType: 'permission',
    pendingLabel: 'URL permission',
    pendingDetail: 'https://httpwg.org/specs/rfc9110.html',
    pendingPrompt: 'Allow reading this URL to validate cache-control directives?'
  },
  {
    projectId: 'proj-payments',
    projectLabel: 'payments-engine',
    title: 'Backfill invoice tax jurisdiction field',
    pendingType: 'question',
    pendingLabel: 'Question',
    pendingDetail: 'Skip voided invoices older than 2024?',
    pendingPrompt: 'Confirm backfill scope for historical voided invoices:'
  },
  {
    projectId: 'proj-ui',
    projectLabel: 'console-web',
    title: 'Optimize diff viewer syntax workers',
    pendingType: 'interaction',
    pendingLabel: 'Action required',
    pendingDetail: 'Confirm WebWorker bundle split in vite.config.ts',
    pendingPrompt: 'Proceed with dedicated Shiki WebWorker chunk?'
  },
  {
    projectId: 'proj-hub',
    projectLabel: 'antigravity-hub',
    title: 'Prune stale subagent telemetry buffers',
    pendingType: 'command',
    pendingLabel: 'Command approval',
    pendingDetail: 'node scripts/bench-memory.mjs --agents=12',
    pendingPrompt: 'Run 12-agent heap snapshot benchmark?'
  },
  {
    projectId: 'proj-ui',
    projectLabel: 'console-web',
    title: 'Fix Safari sticky table header jitter',
    pendingType: 'file',
    pendingLabel: 'File permission',
    pendingDetail: 'src/components/DataGrid.tsx',
    pendingPrompt: 'Apply GPU transform compositing patch to DataGrid?'
  }
];
