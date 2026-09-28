// Dad's laptop is on Eastern time. Pin it so date tests mean the same on any machine
// (a UTC runner would let a toISOString() "today" bug pass unnoticed).
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env['TZ'] = 'America/New_York';
