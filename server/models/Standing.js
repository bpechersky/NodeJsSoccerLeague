const mongoose = require('mongoose');

const StandingSchema = new mongoose.Schema({
  team: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Team', 
    required: true,
    unique: true 
  },
  matchesPlayed: { type: Number, default: 0 },
  wins: { type: Number, default: 0 },
  draws: { type: Number, default: 0 },
  losses: { type: Number, default: 0 },
  goalsFor: { type: Number, default: 0 },
  goalsAgainst: { type: Number, default: 0 },
  points: { type: Number, default: 0 }
});

// ====== NEW ADDITIONS START HERE ======
StandingSchema.statics.updateFromMatch = async function(match) {
  if (match.status !== 'Completed') return;

  const [homeStanding, awayStanding] = await Promise.all([
    this.findOne({ team: match.homeTeam }),
    this.findOne({ team: match.awayTeam })
  ]);

  // Remove old results if this is an update
  if (match.originalResult) {
    const { homeScore: oldHome, awayScore: oldAway } = match.originalResult;
    homeStanding.goalsFor -= oldHome;
    homeStanding.goalsAgainst -= oldAway;
    awayStanding.goalsFor -= oldAway;
    awayStanding.goalsAgainst -= oldHome;
    
    if (oldHome > oldAway) {
      homeStanding.wins -= 1;
      homeStanding.points -= 3;
      awayStanding.losses -= 1;
    } else if (oldHome < oldAway) {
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

  // Add new results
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

StandingSchema.statics.recalculateAll = async function() {
  const Match = require('./Match');
  const standings = await this.find();
  
  // Reset all standings
  for (const standing of standings) {
    standing.matchesPlayed = 0;
    standing.wins = 0;
    standing.draws = 0;
    standing.losses = 0;
    standing.goalsFor = 0;
    standing.goalsAgainst = 0;
    standing.points = 0;
    await standing.save();
  }

  // Re-process all completed matches
  const matches = await Match.find({ status: 'Completed' });
  for (const match of matches) {
    await this.updateFromMatch(match);
  }
};
// ====== NEW ADDITIONS END HERE ======

// Add to server/models/Standing.js
StandingSchema.statics.revertMatchResult = async function(match) {
  const [homeStanding, awayStanding] = await Promise.all([
    this.findOne({ team: match.homeTeam }),
    this.findOne({ team: match.awayTeam })
  ]);

  if (!homeStanding || !awayStanding) return;

  // Revert match statistics
  homeStanding.matchesPlayed -= 1;
  awayStanding.matchesPlayed -= 1;
  
  homeStanding.goalsFor -= match.homeScore;
  homeStanding.goalsAgainst -= match.awayScore;
  awayStanding.goalsFor -= match.awayScore;
  awayStanding.goalsAgainst -= match.homeScore;

  if (match.homeScore > match.awayScore) {
    homeStanding.wins -= 1;
    homeStanding.points -= 3;
    awayStanding.losses -= 1;
  } else if (match.homeScore < match.awayScore) {
    awayStanding.wins -= 1;
    awayStanding.points -= 3;
    homeStanding.losses -= 1;
  } else {
    homeStanding.draws -= 1;
    awayStanding.draws -= 1;
    homeStanding.points -= 1;
    awayStanding.points -= 1;
  }

  await Promise.all([homeStanding.save(), awayStanding.save()]);
};

module.exports = mongoose.model('Standing', StandingSchema);