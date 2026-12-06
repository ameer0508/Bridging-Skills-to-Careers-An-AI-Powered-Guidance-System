import axios from 'axios';
import env from '../config/env.js';

export const INTERNAL_KEY_HEADER = 'X-Internal-Service-Key';

/** Base URL of the internal AI service (resolved per request so it can be re-pointed in tests). */
export const getAiServiceUrl = (): string => process.env.AI_SERVICE_URL || env.AI_SERVICE_URL;

/**
 * The single HTTP client for backend -> AI service calls.
 * Every request carries the shared service credential; the AI service rejects calls without it.
 */
export const aiHttp = axios.create();

aiHttp.interceptors.request.use(config => {
  config.baseURL = getAiServiceUrl();
  config.headers.set(INTERNAL_KEY_HEADER, process.env.INTERNAL_SERVICE_KEY || env.INTERNAL_SERVICE_KEY);
  return config;
});

export default aiHttp;
