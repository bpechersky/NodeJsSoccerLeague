const mongoose = require('mongoose');

const MatchSchema = new mongoose.Schema({
  homeTeam: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Team',
    required: [true, 'Home team is required'],
    validate: {
      validator: async function(value) {
        const team = await mongoose.model('Team').findById(value);
        return team !== null;
      },
      message: props => `Team ${props.value} does not exist`
    }
  },
  awayTeam: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Team',
    required: [true, 'Away team is required'],
    validate: {
      validator: async function(value) {
        const team = await mongoose.model('Team').findById(value);
        return team !== null;
      },
      message: props => `Team ${props.value} does not exist`
    }
  },
  homeScore: {
    type: Number,
    default: 0,
    min: [0, 'Score cannot be negative']
  },
  awayScore: {
    type: Number,
    default: 0,
    min: [0, 'Score cannot be negative']
  },
  date: {
    type: Date,
    required: [true, 'Match date is required'],
    validate: {
      validator: function(value) {
        return value > new Date(1900, 0, 1);
      },
      message: 'Invalid date'
    }
  },
  status: {
    type: String,
    enum: {
      values: ['Scheduled', 'In Progress', 'Completed', 'Postponed', 'Cancelled'],
      message: 'Invalid match status'
    },
    default: 'Scheduled'
  },
  matchday: {
    type: Number,
    required: [true, 'Matchday number is required'],
    min: [1, 'Matchday must be at least 1']
  },
  venue: {
    type: String,
    maxlength: [100, 'Venue name too long']
  },
  referees: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Referee'
  }],
  events: [{
    minute: Number,
    type: {
      type: String,
      enum: ['goal', 'yellow-card', 'red-card', 'substitution', 'penalty']
    },
    player: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Player'
    },
    description: String
  }],
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Validate homeTeam and awayTeam are different
MatchSchema.pre('validate', function(next) {
  if (this.homeTeam && this.awayTeam && this.homeTeam.equals(this.awayTeam)) {
    this.invalidate('homeTeam', 'Home and away teams cannot be the same', this.homeTeam);
    this.invalidate('awayTeam', 'Home and away teams cannot be the same', this.awayTeam);
  }
  next();
});

// Update timestamp on save
MatchSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

// Virtual for match result
MatchSchema.virtual('result').get(function() {
  if (this.status !== 'Completed') return null;
  return `${this.homeScore}-${this.awayScore}`;
});

// Virtual for populated home/away team names (useful for queries)
MatchSchema.virtual('homeTeamName', {
  ref: 'Team',
  localField: 'homeTeam',
  foreignField: '_id',
  justOne: true,
  options: { select: 'name' }
});

MatchSchema.virtual('awayTeamName', {
  ref: 'Team',
  localField: 'awayTeam',
  foreignField: '_id',
  justOne: true,
  options: { select: 'name' }
});

// Indexes for better query performance
MatchSchema.index({ homeTeam: 1 });
MatchSchema.index({ awayTeam: 1 });
MatchSchema.index({ date: -1 });
MatchSchema.index({ status: 1 });
MatchSchema.index({ matchday: 1 });
MatchSchema.index({ 'events.player': 1 });

// Static method to find matches by team
MatchSchema.statics.findByTeam = function(teamId) {
  return this.find({
    $or: [
      { homeTeam: teamId },
      { awayTeam: teamId }
    ]
  }).sort({ date: -1 });
};

// Static method to find completed matches
MatchSchema.statics.findCompleted = function() {
  return this.find({ status: 'Completed' });
};

module.exports = mongoose.model('Match', MatchSchema);