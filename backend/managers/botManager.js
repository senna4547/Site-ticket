// backend/managers/botManager.js
const fs = require('fs').promises; 
const path = require('path');     
const { getBotInstance } = require('../bots/ticketBotInstance'); // Assumindo que você tem este import

// Arquivo de persistência de status (fora da pasta de cada bot)
const STATUS_FILE = path.join(__dirname, 'bot_status.json');


// --- Funções de Persistência (Internas) ---

async function loadBotStatuses() {
    try {
        const data = await fs.readFile(STATUS_FILE, 'utf-8');
        return JSON.parse(data);
    } catch (error) {
        if (error.code === 'ENOENT') {
            return {}; 
        }
        console.error('[Persistence] Erro ao carregar status de bots:', error.message);
        return {};
    }
}

async function saveBotStatus(userId, isRunning) {
    try {
        const statuses = await loadBotStatuses();
        // Salva o status e a hora da última ação para debug
        statuses[userId] = { isRunning, lastAction: new Date().toISOString() }; 
        await fs.writeFile(STATUS_FILE, JSON.stringify(statuses, null, 2), 'utf-8');
    } catch (error) {
        console.error(`[Persistence] Erro ao salvar status do bot ${userId}:`, error.message);
    }
}


// --- Funções de Controle (Com Persistência) ---

async function turnOn(userId) {
    const bot = getBotInstance(userId);
    const result = await bot.turnOn(); 

    if (result.success) {
        await saveBotStatus(userId, true);
    }
    return result;
}

function turnOff(userId) {
    const bot = getBotInstance(userId);
    const result = bot.turnOff();
    
    // Sempre salva 'false' se a ação de desligar foi chamada (independente do status anterior)
    saveBotStatus(userId, false); 
    
    return result;
}

async function restart(userId) {
    const bot = getBotInstance(userId);
    const result = await bot.restart();

    if (result.success) {
        await saveBotStatus(userId, true);
    }
    return result;
}

function getStatus(userId) {
    const bot = getBotInstance(userId);
    return bot.getStatus();
}


// --- Funções Especiais para o Servidor ---

/**
 * NOVO: Religa todos os bots que estavam 'Ligado' antes do shutdown do servidor.
 */
async function restoreBotStates() {
    console.log('[BOT MANAGER] Tentando restaurar estados de bots...');
    const statuses = await loadBotStatuses();
    let count = 0;
    
    for (const userId in statuses) {
        if (statuses[userId].isRunning) {
            // Chama a função turnOn, mas não bloqueia o startup do servidor
            turnOn(userId)
                .then(() => console.log(`[BOT MANAGER] Bot do usuário ${userId} restaurado com sucesso.`))
                .catch(err => console.error(`[BOT MANAGER] Falha ao restaurar bot ${userId}:`, err.message));
            count++;
        }
    }
    console.log(`[BOT MANAGER] Fim da restauração. ${count} bots em fila para ligar.`);
}

/**
 * NOVO: Desliga todos os bots forçadamente (para o scheduler de 4 dias)
 */
async function turnOffAll() {
    console.log('[BOT MANAGER] Desligando todos os bots forçadamente...');
    
    const statuses = await loadBotStatuses();
    const allUserIds = Object.keys(statuses); // Obtém todos os usuários com status persistido
    let shutdownCount = 0;
    
    for (const userId of allUserIds) {
        // Desliga o bot (a função turnOff já salva o estado como 'false')
        const result = turnOff(userId);
        if (result.success) {
            shutdownCount++;
        }
    }
    
    console.log(`[BOT MANAGER] Desligamento forçado de ${shutdownCount} bots concluído.`);
    return { success: true, count: shutdownCount };
}


module.exports = {
    turnOn,
    turnOff,
    restart,
    getStatus,
    restoreBotStates, 
    turnOffAll,      
    // ... outras funções (updateTokenAndStop, etc.)
};