
const fs = require('fs');
const path = require('path');

function log(message) {
    const logPath = path.join(__dirname, '../logs/bot.log');
    const logMessage = `[${new Date().toISOString()}] ${message}\n`;
    fs.appendFileSync(logPath, logMessage);
    console.log(message);
}

module.exports = { log };
