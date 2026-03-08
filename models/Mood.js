const mongoose = require('mongoose');

const moodSchema = new mongoose.Schema({
  mood: {
    type: String,
    required: true,
    enum: ['very-sad', 'sad', 'neutral', 'happy', 'very-happy'],
    index: true
  },
  intensity: {
    type: Number,
    required: true,
    min: 1,
    max: 10,
    index: true
  },
  note: {
    type: String,
    maxlength: 500,
    trim: true
  },
  tags: [{
    type: String,
    trim: true,
    lowercase: true
  }],
  date: {
    type: Date,
    default: Date.now,
    required: true,
    index: true
  },
  userId: {
    type: String,
    required: true,
    index: true,
    default: 'anonymous' // For now, support anonymous tracking
  },
  activities: [{
    type: String,
    trim: true
  }],
  weather: {
    type: String,
    enum: ['sunny', 'cloudy', 'rainy', 'stormy', 'snowy', 'unknown'],
    default: 'unknown'
  },
  sleep: {
    hours: {
      type: Number,
      min: 0,
      max: 24
    },
    quality: {
      type: String,
      enum: ['poor', 'fair', 'good', 'excellent']
    }
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for mood numeric value (for calculations)
moodSchema.virtual('moodValue').get(function() {
  const moodValues = {
    'very-sad': 1,
    'sad': 2,
    'neutral': 3,
    'happy': 4,
    'very-happy': 5
  };
  return moodValues[this.mood];
});

// Index for efficient queries
moodSchema.index({ userId: 1, date: -1 });
moodSchema.index({ userId: 1, mood: 1 });

// Static method to get mood statistics
moodSchema.statics.getStats = function(userId, startDate, endDate) {
  const matchStage = { userId };
  
  if (startDate || endDate) {
    matchStage.date = {};
    if (startDate) matchStage.date.$gte = new Date(startDate);
    if (endDate) matchStage.date.$lte = new Date(endDate);
  }

  return this.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: null,
        totalEntries: { $sum: 1 },
        averageIntensity: { $avg: '$intensity' },
        moodDistribution: {
          $push: {
            mood: '$mood',
            intensity: '$intensity',
            date: '$date'
          }
        },
        commonTags: { $push: '$tags' },
        activities: { $push: '$activities' }
      }
    },
    {
      $project: {
        _id: 0,
        totalEntries: 1,
        averageIntensity: { $round: ['$averageIntensity', 2] },
        moodDistribution: 1,
        commonTags: {
          $reduce: {
            input: '$commonTags',
            initialValue: [],
            in: { $concatArrays: ['$$value', '$$this'] }
          }
        },
        activities: {
          $reduce: {
            input: '$activities',
            initialValue: [],
            in: { $concatArrays: ['$$value', '$$this'] }
          }
        }
      }
    }
  ]);
};

module.exports = mongoose.model('Mood', moodSchema);