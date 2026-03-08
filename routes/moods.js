const express = require('express');
const router = express.Router();
const Mood = require('../models/Mood');
const Joi = require('joi');
const moment = require('moment');

// Validation schema for mood creation
const moodSchema = Joi.object({
  mood: Joi.string().valid('very-sad', 'sad', 'neutral', 'happy', 'very-happy').required(),
  intensity: Joi.number().integer().min(1).max(10).required(),
  note: Joi.string().max(500).optional().allow(''),
  tags: Joi.array().items(Joi.string().trim().max(50)).optional(),
  userId: Joi.string().optional().default('anonymous'),
  activities: Joi.array().items(Joi.string().trim().max(100)).optional(),
  weather: Joi.string().valid('sunny', 'cloudy', 'rainy', 'stormy', 'snowy', 'unknown').optional(),
  sleep: Joi.object({
    hours: Joi.number().min(0).max(24).optional(),
    quality: Joi.string().valid('poor', 'fair', 'good', 'excellent').optional()
  }).optional(),
  date: Joi.date().optional()
});

// GET /api/moods - Get all mood entries with optional filtering
router.get('/', async (req, res) => {
  try {
    const { 
      userId = 'anonymous', 
      startDate, 
      endDate, 
      mood, 
      limit = 50, 
      offset = 0,
      sortBy = 'date',
      sortOrder = 'desc'
    } = req.query;

    // Build query
    const query = { userId };
    
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }
    
    if (mood) {
      query.mood = mood;
    }

    // Execute query
    const moods = await Mood.find(query)
      .sort({ [sortBy]: sortOrder === 'desc' ? -1 : 1 })
      .limit(parseInt(limit))
      .skip(parseInt(offset))
      .lean();

    const total = await Mood.countDocuments(query);

    res.json({
      success: true,
      data: moods,
      pagination: {
        total,
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: total > (parseInt(offset) + parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Error fetching moods:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch mood entries',
      message: error.message 
    });
  }
});

// POST /api/moods - Create a new mood entry
router.post('/', async (req, res) => {
  try {
    // Validate request body
    const { error, value } = moodSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: error.details.map(d => d.message)
      });
    }

    // Create new mood entry
    const mood = new Mood(value);
    await mood.save();

    res.status(201).json({
      success: true,
      message: 'Mood entry created successfully',
      data: mood
    });
  } catch (error) {
    console.error('Error creating mood:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to create mood entry',
      message: error.message
    });
  }
});

// GET /api/moods/stats - Get mood statistics
router.get('/stats', async (req, res) => {
  try {
    const { userId = 'anonymous', startDate, endDate, period = '30d' } = req.query;

    // Calculate date range if not provided
    let start = startDate ? new Date(startDate) : null;
    let end = endDate ? new Date(endDate) : new Date();

    if (!start) {
      switch (period) {
        case '7d':
          start = moment().subtract(7, 'days').toDate();
          break;
        case '30d':
          start = moment().subtract(30, 'days').toDate();
          break;
        case '90d':
          start = moment().subtract(90, 'days').toDate();
          break;
        case '1y':
          start = moment().subtract(1, 'year').toDate();
          break;
        default:
          start = moment().subtract(30, 'days').toDate();
      }
    }

    // Get comprehensive stats
    const stats = await Mood.getStats(userId, start, end);
    
    if (!stats || stats.length === 0) {
      return res.json({
        success: true,
        data: {
          totalEntries: 0,
          averageIntensity: 0,
          moodDistribution: {},
          trends: [],
          commonTags: [],
          activities: [],
          period: { start, end }
        }
      });
    }

    const data = stats[0];

    // Process mood distribution
    const moodCounts = {};
    const dailyMoods = {};
    
    data.moodDistribution.forEach(entry => {
      // Count moods
      moodCounts[entry.mood] = (moodCounts[entry.mood] || 0) + 1;
      
      // Group by day for trend analysis
      const dayKey = moment(entry.date).format('YYYY-MM-DD');
      if (!dailyMoods[dayKey]) {
        dailyMoods[dayKey] = [];
      }
      dailyMoods[dayKey].push(entry);
    });

    // Calculate daily averages for trends
    const trends = Object.keys(dailyMoods)
      .sort()
      .map(day => {
        const dayMoods = dailyMoods[day];
        const avgIntensity = dayMoods.reduce((sum, m) => sum + m.intensity, 0) / dayMoods.length;
        const moodValues = { 'very-sad': 1, 'sad': 2, 'neutral': 3, 'happy': 4, 'very-happy': 5 };
        const avgMoodValue = dayMoods.reduce((sum, m) => sum + moodValues[m.mood], 0) / dayMoods.length;
        
        return {
          date: day,
          averageIntensity: Math.round(avgIntensity * 100) / 100,
          averageMoodValue: Math.round(avgMoodValue * 100) / 100,
          entryCount: dayMoods.length
        };
      });

    // Process tags frequency
    const tagCounts = {};
    data.commonTags.forEach(tag => {
      if (tag) {
        tagCounts[tag] = (tagCounts[tag] || 0) + 1;
      }
    });
    
    const topTags = Object.entries(tagCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10)
      .map(([tag, count]) => ({ tag, count }));

    // Process activities frequency
    const activityCounts = {};
    data.activities.forEach(activity => {
      if (activity) {
        activityCounts[activity] = (activityCounts[activity] || 0) + 1;
      }
    });
    
    const topActivities = Object.entries(activityCounts)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 10)
      .map(([activity, count]) => ({ activity, count }));

    res.json({
      success: true,
      data: {
        totalEntries: data.totalEntries,
        averageIntensity: data.averageIntensity,
        moodDistribution: moodCounts,
        trends,
        commonTags: topTags,
        activities: topActivities,
        period: { start, end }
      }
    });

  } catch (error) {
    console.error('Error fetching mood stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch mood statistics',
      message: error.message
    });
  }
});

// GET /api/moods/:id - Get specific mood entry
router.get('/:id', async (req, res) => {
  try {
    const mood = await Mood.findById(req.params.id);
    
    if (!mood) {
      return res.status(404).json({
        success: false,
        error: 'Mood entry not found'
      });
    }

    res.json({
      success: true,
      data: mood
    });
  } catch (error) {
    console.error('Error fetching mood:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch mood entry',
      message: error.message
    });
  }
});

// DELETE /api/moods/:id - Delete a mood entry
router.delete('/:id', async (req, res) => {
  try {
    const mood = await Mood.findByIdAndDelete(req.params.id);
    
    if (!mood) {
      return res.status(404).json({
        success: false,
        error: 'Mood entry not found'
      });
    }

    res.json({
      success: true,
      message: 'Mood entry deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting mood:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete mood entry',
      message: error.message
    });
  }
});

module.exports = router;