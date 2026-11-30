// Writes submission/original_module_traceability.csv from the same registry shown in the app.
import fs from 'node:fs'
import { EXTENSIONS, MODULES } from '../src/core/traceability.ts'
const q = (s: string) => `"${s.replace(/"/g, '""')}"`
const rows = [['id', 'capability', 'stage', 'status', 'location', 'evidence'], ...[...MODULES, ...EXTENSIONS].map((r) => [r.id, r.name, r.stage, r.status, r.where, r.evidence])]
fs.writeFileSync(new URL('../submission/original_module_traceability.csv', import.meta.url), rows.map((r) => r.map(q).join(',')).join('\n') + '\n')
console.log(`${MODULES.length} original modules (1–30, 36) + ${EXTENSIONS.length} extensions written`)
