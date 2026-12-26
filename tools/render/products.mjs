import { PRODUCTS } from '../../src/lib/products.ts'
import fs from 'node:fs'
fs.writeFileSync(process.argv[2], JSON.stringify(PRODUCTS))
