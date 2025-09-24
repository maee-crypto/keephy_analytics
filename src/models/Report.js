/**
 * Report Model
 * Represents pre-aggregated analytics data for fast reporting
 */

import mongoose from 'mongoose';

const reportSchema = new mongoose.Schema({
  businessId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Business',
    required: true
  },
  franchiseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Franchise',
    default: null
  },
  reportType: {
    type: String,
    enum: [
      'performance_table',
      'feedback_volume',
      'performance_map',
      'category_comparison',
      'rating_over_time',
      'current_distribution',
      'distribution_trend',
      'work_schedule',
      'time_analysis_heatmap',
      'insights_summary',
      'branch_summary',
      'branch_category_trend',
      'live_snapshot',
      'live_comments'
    ],
    required: true
  },
  timeRange: {
    start: {
      type: Date,
      required: true
    },
    end: {
      type: Date,
      required: true
    },
    granularity: {
      type: String,
      enum: ['hour', 'day', 'week', 'month', 'quarter', 'year'],
      default: 'day'
    }
  },
  filters: {
    category: String,
    staffId: mongoose.Schema.Types.ObjectId,
    rating: {
      min: Number,
      max: Number
    },
    source: String,
    custom: mongoose.Schema.Types.Mixed
  },
  data: {
    type: mongoose.Schema.Types.Mixed,
    required: true
  },
  metadata: {
    totalSubmissions: {
      type: Number,
      default: 0
    },
    averageRating: {
      type: Number,
      default: 0
    },
    npsScore: {
      type: Number,
      default: 0
    },
    csatScore: {
      type: Number,
      default: 0
    },
    completionRate: {
      type: Number,
      default: 0
    },
    lastUpdated: {
      type: Date,
      default: Date.now
    },
    dataVersion: {
      type: String,
      default: '1.0'
    }
  },
  isActive: {
    type: Boolean,
    default: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Indexes
reportSchema.index({ businessId: 1, reportType: 1 });
reportSchema.index({ franchiseId: 1, reportType: 1 });
reportSchema.index({ 'timeRange.start': 1, 'timeRange.end': 1 });
reportSchema.index({ 'metadata.lastUpdated': -1 });
reportSchema.index({ isActive: 1 });

// Pre-save middleware
reportSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  this.metadata.lastUpdated = new Date();
  next();
});

// Methods
reportSchema.methods.isStale = function(maxAgeMinutes = 60) {
  const maxAge = maxAgeMinutes * 60 * 1000;
  return Date.now() - this.metadata.lastUpdated.getTime() > maxAge;
};

reportSchema.methods.updateData = function(newData, metadata = {}) {
  this.data = newData;
  this.metadata = { ...this.metadata, ...metadata, lastUpdated: new Date() };
  return this.save();
};

// Static methods
reportSchema.statics.findOrCreate = async function(query, defaultData) {
  let report = await this.findOne(query);
  
  if (!report) {
    report = new this({ ...query, ...defaultData });
    await report.save();
  }
  
  return report;
};

reportSchema.statics.getLatestReport = function(businessId, reportType, timeRange) {
  return this.findOne({
    businessId,
    reportType,
    'timeRange.start': timeRange.start,
    'timeRange.end': timeRange.end,
    isActive: true
  }).sort({ 'metadata.lastUpdated': -1 });
};

reportSchema.statics.getReportHistory = function(businessId, reportType, limit = 10) {
  return this.find({
    businessId,
    reportType,
    isActive: true
  })
  .sort({ 'metadata.lastUpdated': -1 })
  .limit(limit);
};

export default mongoose.model('Report', reportSchema);
