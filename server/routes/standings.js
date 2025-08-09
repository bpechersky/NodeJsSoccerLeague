const express = require('express');
const router = express.Router();
const Standing = require('../models/Standing');
const Match = require('../models/Match');
const Team = require('../models/Team');

// Initialize standings for all teams
const initializeStandings = async () => {
  const teams = await Team.find();
  for (const team of teams) {
    const existingStanding = await Standing.findOne({ team: team._id });
    if (!existingStanding) {
      await Standing.create({ team: team._id });
    }
  }
};

// Update standings based on match results
const updateStandings = async (match) => {
  if (match.status !== 'Completed') return;

  const [homeStanding, awayStanding] = await Promise.all([
    Standing.findOne({ team: match.homeTeam }),
    Standing.findOne({ team: match.awayTeam })
  ]);

  if (!homeStanding || !awayStanding) {
    console.error('Standings not found for teams in match:', match._id);
    return;
  }

  // Revert previous results if this is an update
  if (match.originalResult) {
    const { homeScore, awayScore } = match.originalResult;
    
    homeStanding.goalsFor -= homeScore;
    homeStanding.goalsAgainst -= awayScore;
    awayStanding.goalsFor -= awayScore;
    awayStanding.goalsAgainst -= homeScore;
    
    if (homeScore > awayScore) {
      homeStanding.wins -= 1;
      homeStanding.points -= 3;
      awayStanding.losses -= 1;
    } else if (homeScore < awayScore) {
      awayStanding.wins -= 1;
      awayStanding.points -= 3;
      homeStanding.losses -= 1;
    } else {
      homeStanding.draws -= 1;
      awayStanding.draws -= 1;
      homeStanding.points -= 1;
      awayStanding.points -= 1;
    }
  }

  // Apply new results
  homeStanding.matchesPlayed += 1;
  awayStanding.matchesPlayed += 1;
  
  homeStanding.goalsFor += match.homeScore;
  homeStanding.goalsAgainst += match.awayScore;
  awayStanding.goalsFor += match.awayScore;
  awayStanding.goalsAgainst += match.homeScore;

  if (match.homeScore > match.awayScore) {
    homeStanding.wins += 1;
    homeStanding.points += 3;
    awayStanding.losses += 1;
  } else if (match.homeScore < match.awayScore) {
    awayStanding.wins += 1;
    awayStanding.points += 3;
    homeStanding.losses += 1;
  } else {
    homeStanding.draws += 1;
    awayStanding.draws += 1;
    homeStanding.points += 1;
    awayStanding.points += 1;
  }

  await Promise.all([homeStanding.save(), awayStanding.save()]);
};

// Recalculate all standings from scratch
const recalculateAllStandings = async () => {
  // Reset all standings
  await Standing.updateMany({}, {
    matchesPlayed: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0
  });

  // Process all completed matches
  const matches = await Match.find({ status: 'Completed' });
  for (const match of matches) {
    await updateStandings(match);
  }
};

// Middleware to initialize standings if needed
router.use(async (req, res, next) => {
  try {
    await initializeStandings();
    next();
  } catch (err) {
    next(err);
  }
});

// GET all standings (sorted by points)
router.get('/', async (req, res) => {
  try {
    const standings = await Standing.find()
      .populate('team', 'name logo')
      .sort({ points: -1, goalsFor: -1, goalsAgainst: 1 });
    
    // Add position numbers
    const standingsWithPosition = standings.map((standing, index) => ({
      ...standing.toObject(),
      position: index + 1
    }));
    
    res.json(standingsWithPosition);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// GET standings for specific team
router.get('/team/:teamId', async (req, res) => {
  try {
    const standing = await Standing.findOne({ team: req.params.teamId })
      .populate('team', 'name logo');
    
    if (!standing) {
      return res.status(404).json({ message: 'Standing not found' });
    }
    
    res.json(standing);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST recalculate all standings (admin endpoint)
router.post('/recalculate', async (req, res) => {
  try {
    await recalculateAllStandings();
    res.json({ message: 'Standings recalculated successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;

// Export utility functions for use in match routes
module.exports.updateStandings = updateStandings;