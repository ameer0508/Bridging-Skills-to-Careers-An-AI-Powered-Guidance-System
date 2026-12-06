import mongoose from 'mongoose';
import env from '../config/env.js';
import { Career } from '../models/Career.js';
import { CareerRequirement } from '../models/CareerRequirement.js';
import { Recommendation } from '../models/Recommendation.js';
import { SavedOpportunity } from '../models/SavedOpportunity.js';

/**
 * Infrastructure telemetry for the local status page and GET /api/v1/realtime: uptime, memory,
 * database host and global record counts. Callers guard access (middlewares/diagnostics.ts).
 */
export const getBackendRealtimeData = async () => {
  const dbConnected = mongoose.connection.readyState === 1;
  let careerCount = 0;
  let recommendationCount = 0;
  let requirementCount = 0;
  let opportunityCount = 0;

  if (dbConnected) {
    try {
      const [careers, recs, reqs, opps] = await Promise.all([
        Career.countDocuments().catch(() => 0),
        Recommendation.countDocuments().catch(() => 0),
        CareerRequirement.countDocuments().catch(() => 0),
        SavedOpportunity.countDocuments().catch(() => 0),
      ]);
      careerCount = careers;
      recommendationCount = recs;
      requirementCount = reqs;
      opportunityCount = opps;
    } catch {
      // fallback
    }
  }

  const memory = process.memoryUsage();
  return {
    success: true,
    service: 'SkillBridge Career Intelligence Platform - Backend Core',
    status: dbConnected ? 'LIVE_OPERATIONAL' : 'DEGRADED',
    timestamp: new Date().toISOString(),
    uptime_seconds: Math.round(process.uptime()),
    database: {
      status: dbConnected ? 'CONNECTED' : 'DISCONNECTED',
      host: dbConnected ? mongoose.connection.host : null,
      careers_count: careerCount,
      requirements_count: requirementCount,
      recommendations_count: recommendationCount,
      saved_opportunities_count: opportunityCount,
    },
    system: {
      node_version: process.version,
      platform: process.platform,
      memory_rss_mb: Math.round((memory.rss / (1024 * 1024)) * 10) / 10,
      heap_used_mb: Math.round((memory.heapUsed / (1024 * 1024)) * 10) / 10,
      heap_total_mb: Math.round((memory.heapTotal / (1024 * 1024)) * 10) / 10,
    },
    ai_service: {
      url: env.AI_SERVICE_URL || 'http://127.0.0.1:8000',
      health_url: `${env.AI_SERVICE_URL || 'http://127.0.0.1:8000'}/api/v1/health`,
    },
    endpoints: {
      frontend_ui: 'http://localhost:3000',
      health: 'http://localhost:5000/health',
      realtime_api: 'http://localhost:5000/api/v1/realtime',
      api_root: 'http://localhost:5000/api/v1',
    },
  };
};

export type BackendRealtimeData = Awaited<ReturnType<typeof getBackendRealtimeData>>;
