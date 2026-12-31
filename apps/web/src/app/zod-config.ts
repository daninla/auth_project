import { z } from 'zod';

// Zod's compiled parsers need eval, which the Content-Security-Policy forbids.
// Must be imported before any module that creates a schema.
z.config({ jitless: true });
