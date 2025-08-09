const express = require('express');
const router = express.Router();
const Player = require('../models/Player');

// GET all players
router.get('/', async (req, res) => {
  try {
    const players = await Player.find().populate('team');
    res.json(players);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST create player
router.post('/', async (req, res) => {
  const player = new Player({
    name: req.body.name,
    team: req.body.team,
    position: req.body.position,
    jerseyNumber: req.body.jerseyNumber,
    nationality: req.body.nationality,
    dateOfBirth: req.body.dateOfBirth
  });

  try {
    const newPlayer = await player.save();
    res.status(201).json(newPlayer);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Add PUT and DELETE routes similar to teams.js

module.exports = router;