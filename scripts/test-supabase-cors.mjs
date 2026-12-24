import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
const urlMatch = html.match(/const SUPABASE_URL\s*=\s*["'](https:\/\/[^"']+)["']/);
if (!urlMatch) throw new Error('SUPABASE_URL not found in the public app bootstrap.');
const baseUrl = urlMatch[1].replace(/\/$/, '');

const origins = ['https://localhost', 'capacitor://localhost'];
const functions = ['v54-customer-phone-auth', 'fcm-notifications'];

for (const functionName of functions) {
  for (const origin of origins) {
    const url = baseUrl + '/functions/v1/' + functionName;
    const response = await fetch(url, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,apikey,content-type,x-client-info'
      },
      signal: AbortSignal.timeout(12000)
    });
    const allowed = response.headers.get('access-control-allow-origin');
    if (!response.ok || allowed !== origin) {
      throw new Error(
        functionName + ' CORS rejected ' + origin +
        ' (HTTP ' + response.status + ', ACAO=' + String(allowed) + ')'
      );
    }
    console.log('PASS CORS ' + functionName + ' accepts ' + origin);
  }
}
console.log('All Capacitor-origin Supabase CORS checks passed.');
