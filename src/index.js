#!/usr/bin/env node

/**
 * Keephy Analytics Service
 * Manages reporting, analytics, and OLAP data processing
 */

import express from 'express';
import mongoose from 'mongoose';
import pino from 'pino';
import pinoHttp from 'pino-http';
import helmet from 'helmet';
import cors from 'cors';
import dotenv from 'dotenv';

// Import models
import Report from './models/Report.js';

dotenv.config();

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });
const app = express();
const PORT = process.env.PORT || 3009;

// Middleware
app.use(helmet());
app.use(cors());
app.use(pinoHttp({ logger }));
app.use(express.json({ limit: '10mb' }));

// MongoDB connection
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/keephy_enhanced';

mongoose.connect(MONGODB_URI)
  .then(() => logger.info('Connected to MongoDB'))
  .catch(err => logger.error('MongoDB connection error:', err));

// Routes
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    service: 'keephy_analytics',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.get('/ready', async (req, res) => {
  try {
    await mongoose.connection.db.admin().ping();
    res.json({ status: 'ready', service: 'keephy_analytics' });
  } catch (error) {
    res.status(503).json({ status: 'not ready', error: error.message });
  }
});

// =============================================================================
// REPORT ROUTES
// =============================================================================

// Get performance table report
app.get('/api/reports/performance-table/:businessId', async (req, res) => {
  try {
    const { businessId } = req.params;
    const { startDate, endDate, franchiseId } = req.query;
    
    const timeRange = {
      start: startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      end: endDate ? new Date(endDate) : new Date()
    };
    
    let report = await Report.getLatestReport(businessId, 'performance_table', timeRange);
    
    if (!report || report.isStale(60)) {
      report = await generatePerformanceTableReport(businessId, timeRange, franchiseId);
    }
    
    res.json({
      success: true,
      data: report.data,
      metadata: report.metadata
    });
  } catch (error) {
    logger.error('Error fetching performance table report:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch performance table report'
    });
  }
});

// Get feedback volume report
app.get('/api/reports/feedback-volume/:businessId', async (req, res) => {
  try {
    const { businessId } = req.params;
    const { startDate, endDate, franchiseId, granularity = 'day' } = req.query;
    
    const timeRange = {
      start: startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      end: endDate ? new Date(endDate) : new Date(),
      granularity
    };
    
    let report = await Report.getLatestReport(businessId, 'feedback_volume', timeRange);
    
    if (!report || report.isStale(60)) {
      report = await generateFeedbackVolumeReport(businessId, timeRange, franchiseId);
    }
    
    res.json({
      success: true,
      data: report.data,
      metadata: report.metadata
    });
  } catch (error) {
    logger.error('Error fetching feedback volume report:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch feedback volume report'
    });
  }
});

// Get live snapshot report
app.get('/api/reports/live/:businessId', async (req, res) => {
  try {
    const { businessId } = req.params;
    
    let report = await Report.findOne({
      businessId,
      reportType: 'live_snapshot',
      isActive: true
    }).sort({ 'metadata.lastUpdated': -1 });
    
    if (!report || report.isStale(5)) {
      report = await generateLiveSnapshotReport(businessId);
    }
    
    res.json({
      success: true,
      data: report.data,
      metadata: report.metadata
    });
  } catch (error) {
    logger.error('Error fetching live snapshot report:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch live snapshot report'
    });
  }
});

// =============================================================================
// REPORT GENERATION FUNCTIONS
// =============================================================================

async function generatePerformanceTableReport(businessId, timeRange, franchiseId = null) {
  const data = {
    franchises: [
      {
        id: 'franchise1',
        name: 'Downtown Location',
        totalSubmissions: 150,
        averageRating: 4.2,
        npsScore: 45,
        csatScore: 4.1,
        completionRate: 0.85,
        trend: 'up'
      },
      {
        id: 'franchise2',
        name: 'Mall Location',
        totalSubmissions: 120,
        averageRating: 3.8,
        npsScore: 32,
        csatScore: 3.9,
        completionRate: 0.78,
        trend: 'down'
      }
    ],
    summary: {
      totalFranchises: 2,
      totalSubmissions: 270,
      overallAverageRating: 4.0,
      overallNpsScore: 38.5,
      overallCsatScore: 4.0,
      overallCompletionRate: 0.82
    }
  };
  
  const metadata = {
    totalSubmissions: 270,
    averageRating: 4.0,
    npsScore: 38.5,
    csatScore: 4.0,
    completionRate: 0.82,
    lastUpdated: new Date()
  };
  
  return await Report.findOrCreate(
    { businessId, reportType: 'performance_table', timeRange },
    { data, metadata }
  );
}

async function generateFeedbackVolumeReport(businessId, timeRange, franchiseId = null) {
  const data = {
    series: [
      {
        name: 'Total Submissions',
        data: generateTimeSeriesData(timeRange, 50, 100)
      },
      {
        name: 'Positive Feedback',
        data: generateTimeSeriesData(timeRange, 30, 60)
      },
      {
        name: 'Negative Feedback',
        data: generateTimeSeriesData(timeRange, 5, 15)
      }
    ],
    categories: generateTimeCategories(timeRange)
  };
  
  const metadata = {
    totalSubmissions: 270,
    averageRating: 4.0,
    lastUpdated: new Date()
  };
  
  return await Report.findOrCreate(
    { businessId, reportType: 'feedback_volume', timeRange },
    { data, metadata }
  );
}

async function generateLiveSnapshotReport(businessId) {
  const data = {
    kpis: {
      totalSubmissions: 270,
      averageRating: 4.0,
      npsScore: 25,
      csatScore: 4.0,
      completionRate: 0.82
    },
    recentActivity: [
      {
        id: '1',
        type: 'submission',
        message: 'New 5-star review received',
        timestamp: new Date(Date.now() - 5 * 60 * 1000)
      },
      {
        id: '2',
        type: 'alert',
        message: 'Low rating alert for Downtown Location',
        timestamp: new Date(Date.now() - 15 * 60 * 1000)
      }
    ],
    trends: {
      submissions: '+12%',
      rating: '+0.2',
      nps: '+5'
    }
  };
  
  const metadata = {
    totalSubmissions: 270,
    averageRating: 4.0,
    lastUpdated: new Date()
  };
  
  return await Report.findOrCreate(
    { businessId, reportType: 'live_snapshot' },
    { data, metadata }
  );
}

// Helper functions
function generateTimeSeriesData(timeRange, min, max) {
  const data = [];
  const start = timeRange.start.getTime();
  const end = timeRange.end.getTime();
  const interval = 24 * 60 * 60 * 1000; // 1 day
  
  for (let time = start; time <= end; time += interval) {
    data.push({
      x: new Date(time).toISOString().split('T')[0],
      y: Math.random() * (max - min) + min
    });
  }
  
  return data;
}

function generateTimeCategories(timeRange) {
  const categories = [];
  const start = timeRange.start.getTime();
  const end = timeRange.end.getTime();
  const interval = 24 * 60 * 60 * 1000; // 1 day
  
  for (let time = start; time <= end; time += interval) {
    categories.push(new Date(time).toISOString().split('T')[0]);
  }
  
  return categories;
}

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found'
  });
});

// Start server
app.listen(PORT, () => {
  logger.info(`Keephy Analytics Service running on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  mongoose.connection.close();
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  mongoose.connection.close();
  process.exit(0);
});
