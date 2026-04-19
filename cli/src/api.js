import axios from 'axios';

const N8N_API_URL = process.env.N8N_API_URL || 'http://localhost:8090';
const N8N_USER   = process.env.N8N_BASIC_AUTH_USER || 'admin';
const N8N_PASS   = process.env.N8N_BASIC_AUTH_PASSWORD || 'changeme';
const N8N_KEY    = process.env.N8N_API_KEY || '';

export const api = axios.create({
  baseURL: `${N8N_API_URL}/api/v1`,
  auth: N8N_KEY ? undefined : { username: N8N_USER, password: N8N_PASS },
  headers: N8N_KEY
    ? { 'X-N8N-API-KEY': N8N_KEY }
    : {},
  timeout: 30000,
});

export const webhookCall = axios.create({
  baseURL: N8N_API_URL,
  timeout: 30000,
});
