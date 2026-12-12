import { z } from "zod";

// Zod tests whether `new Function("")` is allowed so it can compile faster validators. The
// security policy refuses string evaluation, so the test only logs a violation; turn it off.
// Import zod from here, never from "zod" directly (src/lib/zod.test.ts checks this).
z.config({ jitless: true });

export * from "zod";
