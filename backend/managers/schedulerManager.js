// backend/managers/schedulerManager.js
const fs = require('fs').promises; 
const path = require('path');
const botManager = require('./botManager'); 

// 4 dias em milissegundos
const SHUTDOWN_INTERVAL = 4 * 24 * 60 * 60 * 1000; 
const SCHEDULE_FILE = path.join(__dirname, 'schedule.json');

let lastShutdownTime;
let countdownTimeout = null; 

// --- Persistência do Agendamento ---

async function loadSchedule() {
    try {
        const data = await fs.readFile(SCHEDULE_FILE, 'utf-8');
        return JSON.parse(data);
    } catch (error) {
        if (error.code === 'ENOENT') {
            // Se não existe, define o último desligamento para 4 dias atrás para que dispare imediatamente
            const initialTime = Date.now() - SHUTDOWN_INTERVAL; 
            return { lastShutdown: new Date(initialTime).toISOString() };
        }
        console.error('[Scheduler] Erro ao carregar agendamento:', error.message);
        return { lastShutdown: new Date(Date.now() - SHUTDOWN_INTERVAL).toISOString() };
    }
}

async function saveSchedule(lastShutdown) {
    try {
        await fs.writeFile(SCHEDULE_FILE, JSON.stringify({ lastShutdown }, null, 2), 'utf-8');
    } catch (error) {
        console.error('[Scheduler] Erro ao salvar agendamento:', error.message);
    }
}


// --- Lógica do Agendador ---

function getRemainingTime() {
    if (!lastShutdownTime) return SHUTDOWN_INTERVAL;

    const nextShutdownTime = lastShutdownTime + SHUTDOWN_INTERVAL;
    const remaining = nextShutdownTime - Date.now();
    
    // Retorna o tempo restante ou 0 se já passou
    return Math.max(0, remaining); 
}

async function performScheduledShutdown() {
    console.log('[SCHEDULER] Executando desligamento forçado de 4 dias...');
    
    await botManager.turnOffAll();
    
    // Atualiza o tempo do último desligamento
    lastShutdownTime = Date.now();
    await saveSchedule(new Date(lastShutdownTime).toISOString());
    
    console.log(`[SCHEDULER] Desligamento concluído. Próximo agendado em 4 dias.`);

    // Configura o próximo ciclo
    setupNextShutdown();
}

function setupNextShutdown() {
    const timeToWait = getRemainingTime();
    
    if (countdownTimeout) {
        clearTimeout(countdownTimeout);
    }
    
    if (timeToWait <= 0) {
        // Se já passou, executa imediatamente
        performScheduledShutdown();
        return;
    }
    
    console.log(`[SCHEDULER] Próximo evento em ${Math.round(timeToWait / (1000 * 3600))} horas.`);

    countdownTimeout = setTimeout(() => {
        performScheduledShutdown();
    }, timeToWait);
}


async function initializeScheduler() {
    const scheduleData = await loadSchedule();
    lastShutdownTime = new Date(scheduleData.lastShutdown).getTime();

    console.log(`[SCHEDULER] Último desligamento: ${new Date(lastShutdownTime).toLocaleString()}`);

    // Inicia o agendamento
    setupNextShutdown();
}


module.exports = {
    initializeScheduler,
    getRemainingTime,
};