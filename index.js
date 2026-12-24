'use strict';

const { scan, scanText } = require('./lib/scan');
const { checkLive } = require('./lib/live');
const { CHECKED } = require('./lib/endpoints');

module.exports = { scan, scanText, checkLive, checkedOn: CHECKED };
