const express = require('express');
const router = express.Router();
const Match = require('../models/Match');
const Standing = require('../models/Standing');
const Team = require('../models/Team');

// Helper function to validate teams exist
const validateTeams = async (homeTeamId, awayTeamId) => {
  const [homeTeam, awayTeam] = await Promise.all([
    Team.findById(homeTeamId),
    Team.findById(awayTeamId)
  ]);
  
  if (!homeTeam || !awayTeam) {
    throw new Error('One or both teams not found');
  }
  
  if (homeTeamId === awayTeamId) {
    throw new Error('Home and away teams cannot be the same');
  }
};

// GET all matches with pagination
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    const [matches, count] = await Promise.all([
      Match.find()
        .populate('homeTeam', 'name logo')
        .populate('awayTeam', 'name logo')
        .sort({ date: -1 })
        .skip(skip)
        .limit(limit),
      Match.countDocuments()
    ]);

    res.json({
      matches,
      totalPages: Math.ceil(count / limit),
      currentPage: page
    });
  } catch (err) {
    res.status(500).json({ 
      success: false,
      message: 'Failed to fetch matches',
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
});

// GET matches by team
router.get('/team/:teamId', async (req, res) => {
  try {
    const matches = await Match.find({
      $or: [
        { homeTeam: req.params.teamId },
        { awayTeam: req.params.teamId }
      ]
    })
    .populate('homeTeam', 'name logo')
    .populate('awayTeam', 'name logo')
    .sort({ date: -1 });

    res.json(matches);
  } catch (err) {
    res.status(500).json({ 
      success: false,
      message: 'Failed to fetch team matches'
    });
  }
});

// POST create new match
router.post('/', async (req, res) => {
  try {
    await validateTeams(req.body.homeTeam, req.body.awayTeam);

    const match = new Match({
      homeTeam: req.body.homeTeam,
      awayTeam: req.body.awayTeam,
      date: req.body.date,
      status: req.body.status || 'Scheduled',
      matchday: req.body.matchday,
      homeScore: req.body.homeScore || 0,
      awayScore: req.body.awayScore || 0
    });

    const newMatch = await match.save();
    
    if (newMatch.status === 'Completed') {
      await Standing.updateFromMatch(newMatch);
    }
    
    res.status(201).json({
      success: true,
      data: newMatch
    });
  } catch (err) {
    res.status(400).json({ 
      success: false,
      message: err.message
    });
  }
});

// PUT update match
router.put('/:id', async (req, res) => {
  try {
    const match = await Match.findById(req.params.id);
    if (!match) {
      return res.status(404).json({ 
        success: false,
        message: 'Match not found'
      });
    }

    if (req.body.homeTeam || req.body.awayTeam) {
      await validateTeams(
        req.body.homeTeam || match.homeTeam,
        req.body.awayTeam || match.awayTeam
      );
    }

    const originalResult = {
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      status: match.status
    };

    match.set(req.body);
    const updatedMatch = await match.save();

    if (originalResult.status === 'Completed' || updatedMatch.status === 'Completed') {
      if (originalResult.status === 'Completed') {
        await Standing.revertMatchResult({
          ...originalResult,
          homeTeam: match.homeTeam,
          awayTeam: match.awayTeam
        });
      }
      
      if (updatedMatch.status === 'Completed') {
        await Standing.updateFromMatch(updatedMatch);
      }
    }

    res.json({
      success: true,
      data: updatedMatch
    });
  } catch (err) {
    res.status(400).json({ 
      success: false,
      message: err.message
    });
  }
});

// DELETE match
router.delete('/:id', async (req, res) => {
  try {
    const match = await Match.findById(req.params.id);
    if (!match) {
      return res.status(404).json({ 
        success: false,
        message: 'Match not found'
      });
    }

    if (match.status === 'Completed') {
      await Standing.revertMatchResult({
        homeScore: match.homeScore,
        awayScore: match.awayScore,
        homeTeam: match.homeTeam,
        awayTeam: match.awayTeam
      });
    }

    await match.deleteOne();
    res.json({ 
      success: true,
      message: 'Match deleted successfully'
    });
  } catch (err) {
    res.status(500).json({ 
      success: false,
      message: 'Failed to delete match'
    });
  }
});

module.exports = router;